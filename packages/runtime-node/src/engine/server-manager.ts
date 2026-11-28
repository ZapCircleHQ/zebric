import { NodeCommandEffects } from '../database/command-effects.js'
import { Hono } from 'hono'
import { serve, type ServerType } from '@hono/node-server'
import type { Context } from 'hono'
import type { NotificationManager } from '@zebric/notifications'
import { AuditEventType, AuditSeverity, type AuditLogger } from '../security/index.js'
import { createRequestId, type Logger } from '@zebric/observability'
import {
  createHonoLoggerMiddleware,
} from '@zebric/observability/hono'
import type { AuthProvider, ExecutionObserverPort, SessionManager } from '@zebric/runtime-core'
import { CommandExecutor, injectClientIpIntoRequest, type Blueprint, type CommandHandler } from '@zebric/runtime-core'
import type { EngineConfig, EngineState } from '../types/index.js'
import type { SchemaDiffResult } from '../database/index.js'
import type { WorkflowManager } from '../workflows/index.js'
import type { QueryExecutor } from '../database/index.js'
import type { PluginRegistry } from '../plugins/index.js'
import type { MetricsRegistry } from '../monitoring/metrics.js'
import type { RequestTracer } from '../monitoring/request-tracer.js'
import { SpanType, SpanStatus } from '../monitoring/request-tracer.js'
import type { ErrorHandler } from '../errors/index.js'
import { BlueprintHttpAdapter } from '@zebric/runtime-hono'
import {
  getClientIp,
  applyRateLimiting,
  applyCsrfProtection,
  applySecurityHeaders,
  initApiKeys,
  type ApiKeyCredential,
} from './server-security.js'
import {
  registerStaticUploads,
  registerAuthPages,
  registerAuthRoutes,
  registerWebhookRoutes,
  registerNotificationRoutes,
  registerActionRoutes,
  registerSkillRoutes,
  registerWorkflowJobRoutes,
  registerAgentEventStreamRoute,
  registerAPIRoutes,
  registerAuditRoutes,
  registerCommandRoutes,
  registerOpenAPIRoute,
  registerPageRoutes,
  registerWidgetRoutes,
} from './server-routes.js'
import { registerSearchRoutes } from '@zebric/runtime-hono'
import { AgentEventBus } from './agent-event-bus.js'
import { createServiceRegistry } from '../services/service-registry.js'
import { isFileHandlerReference, loadCommandHandler } from '../commands/command-handler-loader.js'

export interface ServerManagerDependencies {
  blueprint: Blueprint
  config: EngineConfig
  state: EngineState
  authProvider: AuthProvider
  sessionManager: SessionManager
  queryExecutor: QueryExecutor
  workflowManager?: WorkflowManager
  plugins: PluginRegistry
  blueprintAdapter: BlueprintHttpAdapter
  metrics: MetricsRegistry
  tracer: RequestTracer
  logger: Logger
  errorHandler: ErrorHandler
  pendingSchemaDiff: SchemaDiffResult | null
  notificationManager?: NotificationManager
  auditLogger?: AuditLogger
  getHealthStatus?: () => Promise<any>
  agentEventBus?: AgentEventBus
  /** Source TOML file for each command, used for directory-relative handler files. */
  commandSourceFiles?: ReadonlyMap<string, string>
}

function getCorrelationId(c: Context): string | undefined {
  return (c as any).get('correlationId') as string | undefined
    ?? c.req.header('x-correlation-id')
    ?? undefined
}

function getRequestId(c: Context): string | undefined {
  return (c as any).get('requestId') as string | undefined
    ?? undefined
}

function setCorrelationId(c: Context, correlationId: string): void {
  (c as any).set('correlationId', correlationId)
}

function setRequestId(c: Context, requestId: string): void {
  (c as any).set('requestId', requestId)
}

export class ServerManager {
  private app!: Hono
  private server?: ServerType
  private blueprint: Blueprint
  private config: EngineConfig
  private state: EngineState
  private authProvider: AuthProvider
  private sessionManager: SessionManager
  private queryExecutor: QueryExecutor
  private workflowManager?: WorkflowManager
  private plugins: PluginRegistry
  private blueprintAdapter: BlueprintHttpAdapter
  private metrics: MetricsRegistry
  private tracer: RequestTracer
  private logger: Logger
  private errorHandler: ErrorHandler
  private getHealthStatusFn?: () => Promise<any>
  private notificationManager?: NotificationManager
  private auditLogger?: AuditLogger
  private rateLimitStore = new Map<string, { count: number; resetAt: number }>()
  private apiKeys = new Map<string, ApiKeyCredential>()
  private csrfCookieName = 'csrf-token'
  private commandEffects?: NodeCommandEffects
  private readonly agentEventBus: AgentEventBus
  private commandExecutor: CommandExecutor
  private commandSourceFiles: ReadonlyMap<string, string>
  private readonly commandHandlers = new Map<string, CommandHandler>()

  constructor(deps: ServerManagerDependencies) {
    this.blueprint = deps.blueprint
    this.config = deps.config
    this.state = deps.state
    this.authProvider = deps.authProvider
    this.sessionManager = deps.sessionManager
    this.queryExecutor = deps.queryExecutor
    this.workflowManager = deps.workflowManager
    this.plugins = deps.plugins
    this.blueprintAdapter = deps.blueprintAdapter
    this.metrics = deps.metrics
    this.tracer = deps.tracer
    this.logger = deps.logger
    this.errorHandler = deps.errorHandler
    this.notificationManager = deps.notificationManager
    this.auditLogger = deps.auditLogger
    this.agentEventBus = deps.agentEventBus ?? new AgentEventBus()
    this.getHealthStatusFn = deps.getHealthStatus
    this.commandSourceFiles = deps.commandSourceFiles ?? new Map()
    this.commandExecutor = this.createCommandExecutor()
    this.bindCommandAvailability()
    this.workflowManager?.setCommandExecutor?.(this.commandExecutor, this.commandExecutionObserver())
    this.bindAgentEvents(this.workflowManager)
  }

  private commandExecutionObserver(): ExecutionObserverPort {
    return {
      startSpan: (name, attributes, correlationId) => {
        if (!correlationId) return undefined
        const ownsTrace = typeof (this.tracer as any).getTrace === 'function'
          ? !(this.tracer as any).getTrace(correlationId)
          : false
        if (ownsTrace) this.tracer.startTrace(correlationId, 'INTERNAL', name)
        const spanType = {
          'zebric.command': SpanType.COMMAND,
          'zebric.policy': SpanType.POLICY,
          'zebric.workflow': SpanType.WORKFLOW,
          'zebric.workflow.step': SpanType.WORKFLOW_STEP,
          'zebric.service': SpanType.SERVICE,
        }[name]
        return {
          spanId: this.tracer.startSpan(correlationId, spanType, name, attributes),
          traceId: correlationId,
          ownsTrace,
        }
      },
      endSpan: (handle, error) => {
        if (!handle || typeof handle !== 'object') return
        const span = handle as { spanId: string; traceId: string; ownsTrace: boolean }
        if (!span.spanId) return
        this.tracer.endSpan(span.spanId, error ? SpanStatus.ERROR : SpanStatus.OK, error
          ? { error: error instanceof Error ? error.message : String(error) }
          : {})
        if (span.ownsTrace) this.tracer.endTrace(
          span.traceId,
          error ? 500 : 200,
          error instanceof Error ? error.message : error ? String(error) : undefined,
        )
      },
    }
  }

  private createCommandExecutor(): CommandExecutor {
    const services = this.workflowManager?.getServiceRegistry?.()
      ?? createServiceRegistry(this.blueprint, this.plugins, this.commandExecutionObserver())
    if (!this.commandEffects && typeof this.queryExecutor.queryRuntime === 'function')
      this.commandEffects = new NodeCommandEffects(this.queryExecutor, this.agentEventBus, this.auditLogger,
        error => this.logger.error('Command effects delivery failed; intents remain pending', { error }))
    const executor = new CommandExecutor(this.blueprint, {
      commandEffects: this.commandEffects,
      queryExecutor: this.queryExecutor,
      services,
      auditLogger: this.auditLogger ? {
        log: event => this.auditLogger!.log({
          ...event,
          eventType: AuditEventType.DOMAIN_COMMAND,
          severity: AuditSeverity.INFO,
        }),
      } : undefined,
      eventPublisher: {
        publish: event => {
          this.agentEventBus.publish({
            type: `domain.${event.name}`,
            subject: `${event.entity}:${event.recordId}`,
            audienceId: event.actor.credentialId,
            data: {
              command: event.command,
              entity: event.entity,
              recordId: event.recordId,
              actor: { id: event.actor.id, type: event.actor.type },
              delegatedBy: event.actor.delegatedBy,
              correlationId: event.correlationId,
            },
          })
        },
      },
      executionObserver: this.commandExecutionObserver(),
    })
    for (const [reference, handler] of this.commandHandlers) executor.registerHandler(reference, handler)
    return executor
  }

  private bindCommandAvailability(): void {
    if (typeof this.blueprintAdapter.setCommandAvailability !== 'function') return
    this.blueprintAdapter.setCommandAvailability({
      list: async ({ entity, record, session }) => {
        const commands = (this.blueprint.commands ?? []).filter(command => command.entity === entity)
        const availability = await Promise.all(commands.map(command =>
          this.commandExecutor.isAvailable(command.name, record, { session, source: 'ui' })
        ))
        return commands.filter((_, index) => availability[index]).map(command => command.name)
      },
    })
  }

  private bindAgentEvents(workflowManager?: WorkflowManager): void {
    if (!workflowManager || typeof workflowManager.on !== 'function') return
    const publishJob = (status: string) => (job: any) => this.agentEventBus.publish({
      type: `workflow.${status}`,
      subject: `workflow-job:${job.id}`,
      audienceId: job.context?.session?.actor?.credentialId ?? job.context?.session?.user?.id,
      data: { jobId: job.id, workflow: job.workflowName, status },
    })
    workflowManager.on('job:enqueued', publishJob('enqueued'))
    workflowManager.on('job:started', publishJob('started'))
    workflowManager.on('job:completed', publishJob('completed'))
    workflowManager.on('job:failed', publishJob('failed'))
    workflowManager.on('job:cancelled', publishJob('cancelled'))
    workflowManager.on('entity:changed', (change: any) => this.agentEventBus.publish({
      type: `entity.${change.event}`,
      subject: `${change.entity}:${change.id ?? 'unknown'}`,
      data: { entity: change.entity, action: change.event, id: change.id },
    }))
  }

  registerCommandHandler(reference: string, handler: CommandHandler): void {
    this.commandHandlers.set(reference, handler)
    this.commandExecutor.registerHandler(reference, handler)
  }

  private async loadFileCommandHandlers(): Promise<void> {
    for (const command of this.blueprint.commands ?? []) {
      if (!command.handler || !isFileHandlerReference(command.handler)) continue
      const sourceFile = this.commandSourceFiles.get(command.name) ?? this.config.blueprintPath
      try {
        this.commandExecutor.registerHandler(command.handler, await loadCommandHandler({
          command,
          sourceFile,
          rootBlueprintPath: this.config.blueprintPath,
        }))
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(`Unable to load handler for command ${command.name}: ${message}`, { cause: error })
      }
    }
  }

  async updateDependencies(updates: Partial<ServerManagerDependencies>): Promise<void> {
    if (updates.blueprint) this.blueprint = updates.blueprint
    if (updates.config) this.config = updates.config
    if (updates.state) this.state = updates.state
    if (updates.authProvider) this.authProvider = updates.authProvider
    if (updates.sessionManager) this.sessionManager = updates.sessionManager
    if (updates.queryExecutor && updates.queryExecutor !== this.queryExecutor) {
      await this.commandEffects?.stop()
      this.commandEffects = undefined
      this.queryExecutor = updates.queryExecutor
    }
    if (updates.workflowManager !== undefined) this.workflowManager = updates.workflowManager
    if (updates.plugins) this.plugins = updates.plugins
    if (updates.blueprintAdapter) this.blueprintAdapter = updates.blueprintAdapter
    if (updates.metrics) this.metrics = updates.metrics
    if (updates.tracer) this.tracer = updates.tracer
    if (updates.logger) this.logger = updates.logger
    if (updates.errorHandler) this.errorHandler = updates.errorHandler
    if (updates.notificationManager !== undefined) this.notificationManager = updates.notificationManager
    if (updates.getHealthStatus) this.getHealthStatusFn = updates.getHealthStatus
    if (updates.commandSourceFiles) this.commandSourceFiles = updates.commandSourceFiles
    this.commandExecutor = this.createCommandExecutor()
    if (this.server) this.commandEffects?.start()
    await this.loadFileCommandHandlers()
    this.bindCommandAvailability()
    this.workflowManager?.setCommandExecutor?.(this.commandExecutor, this.commandExecutionObserver())
    if (this.server) this.workflowManager?.start?.()
  }

  async start(): Promise<ServerType> {
    this.commandEffects?.start()
    await this.loadFileCommandHandlers()
    this.workflowManager?.start?.()
    this.app = new Hono()
    this.app.onError(this.errorHandler.toHonoHandler())
    this.apiKeys = initApiKeys(this.blueprint)
    this.registerGlobalMiddleware()
    this.registerRoutes()

    const port = this.config.port ?? 3000
    const host = this.config.host || '0.0.0.0'
    this.server = serve(
      {
        fetch: this.app.fetch,
        port,
        hostname: host
      },
      () => {
        this.logger.info('HTTP server listening', { host, port })
      }
    )

    return this.server
  }

  async stop(): Promise<void> {
    await this.commandEffects?.stop()
    if (this.server && 'close' in this.server) {
      await new Promise<void>((resolve, reject) => {
        this.server!.close((err?: Error) => {
          if (err) reject(err)
          else resolve()
        })
      })
    }
  }

  getServer(): ServerType | undefined {
    return this.server
  }

  private registerGlobalMiddleware(): void {
    this.app.use('*', createHonoLoggerMiddleware(this.logger, {
      logStart: false,
      logEnd: true,
    }))

    this.app.use('*', async (c, next) => {
      const traceId = getCorrelationId(c) ?? 'unknown-correlation-id'
      const requestId = getRequestId(c) ?? createRequestId()
      setCorrelationId(c, traceId)
      setRequestId(c, requestId)
      Reflect.set(c.req.raw, 'requestId', requestId)
      Reflect.set(c.req.raw, 'traceId', traceId)

      const now = this.metrics.now()
      const url = new URL(c.req.url)
      const clientIp = getClientIp(c, this.config.dev?.rateLimit?.trustedProxyIps)
      injectClientIpIntoRequest(c.req.raw, clientIp)

      this.tracer.startTrace(traceId, c.req.method, url.pathname)
      const spanId = this.tracer.startSpan(
        traceId,
        SpanType.HTTP_REQUEST,
        `${c.req.method} ${url.pathname}`,
        {
          method: c.req.method,
          url: c.req.url,
          headers: Array.from(c.req.raw.headers.keys()),
          ip: clientIp,
          userAgent: c.req.header('user-agent'),
          requestId,
        }
      )

      const rateLimitResponse = applyRateLimiting(c, this.rateLimitStore, {
        max: this.config.dev?.rateLimit?.max,
        windowMs: this.config.dev?.rateLimit?.windowMs,
        trustedProxyIps: this.config.dev?.rateLimit?.trustedProxyIps,
      })
      if (rateLimitResponse) {
        return rateLimitResponse
      }

      const csrfResponse = await applyCsrfProtection(c, this.csrfCookieName, this.apiKeys, this.config.dev)
      if (csrfResponse) {
        return csrfResponse
      }

      let response: Response | void
      try {
        response = await next()
      } finally {
        const duration = this.metrics.now() - now
        const statusCode = c.res.status ?? 200
        this.metrics.recordRequest(url.pathname, statusCode, duration)

        const spanStatus = statusCode >= 400 ? SpanStatus.ERROR : SpanStatus.OK
        this.tracer.endSpan(spanId, spanStatus, {
          statusCode
        })
        this.tracer.endTrace(
          traceId,
          statusCode,
          statusCode >= 500 ? `HTTP ${statusCode}` : undefined
        )

        applySecurityHeaders(c, requestId, traceId)
      }

      return response
    })
  }

  private registerRoutes(): void {
    this.app.get('/health', async () => {
      const health = this.getHealthStatusFn ? await this.getHealthStatusFn() : this.getHealthStatus()
      return Response.json(health, { status: health.healthy ? 200 : 503 })
    })

    this.app.get('/metrics', async () => {
      return new Response(this.metrics.toPrometheus(), {
        status: 200,
        headers: { 'Content-Type': 'text/plain; version=0.0.4' }
      })
    })

    registerStaticUploads(this.app)
    if (this.blueprint.auth) {
      registerAuthPages(this.app, this.blueprint, this.config)
      registerAuthRoutes(this.app, this.authProvider)
    }
    registerWebhookRoutes(this.app, this.workflowManager)
    registerNotificationRoutes(this.app, this.notificationManager, this.workflowManager)
    registerActionRoutes(this.app, {
      blueprint: this.blueprint,
      sessionManager: this.sessionManager,
      queryExecutor: this.queryExecutor,
      workflowManager: this.workflowManager,
    })
    registerWorkflowJobRoutes(this.app, {
      sessionManager: this.sessionManager,
      workflowManager: this.workflowManager,
      apiKeys: this.apiKeys,
    })
    registerAgentEventStreamRoute(this.app, {
      sessionManager: this.sessionManager,
      apiKeys: this.apiKeys,
      eventBus: this.agentEventBus,
    })
    registerSkillRoutes(this.app, {
      blueprint: this.blueprint,
      sessionManager: this.sessionManager,
      queryExecutor: this.queryExecutor,
      workflowManager: this.workflowManager,
      apiKeys: this.apiKeys,
      auditLogger: this.auditLogger,
      onEntityChanged: change => this.agentEventBus.publish({
        type: `entity.${change.event}`,
        subject: `${change.entity}:${change.id ?? 'unknown'}`,
        data: { entity: change.entity, action: change.event, id: change.id },
      }),
    })
    registerAPIRoutes(this.app, {
      blueprint: this.blueprint,
      sessionManager: this.sessionManager,
      queryExecutor: this.queryExecutor,
      workflowManager: this.workflowManager,
      apiKeys: this.apiKeys,
    })
    registerCommandRoutes(this.app, {
      queryExecutor: this.queryExecutor,
      blueprint: this.blueprint,
      commandExecutor: this.commandExecutor,
      getBlueprint: () => this.blueprint,
      getCommandExecutor: () => this.commandExecutor,
      sessionManager: this.sessionManager,
      workflowManager: this.workflowManager,
      apiKeys: this.apiKeys,
    })
    registerAuditRoutes(this.app, {
      auditLogger: this.auditLogger,
      sessionManager: this.sessionManager,
      queryExecutor: this.queryExecutor,
      apiKeys: this.apiKeys,
    })
    registerWidgetRoutes(this.app, {
      blueprint: this.blueprint,
      sessionManager: this.sessionManager,
      queryExecutor: this.queryExecutor,
      workflowManager: this.workflowManager,
    })
    registerSearchRoutes(this.app, {
      blueprint: this.blueprint,
      sessionManager: this.sessionManager,
      queryExecutor: this.queryExecutor,
    })
    registerOpenAPIRoute(this.app, this.blueprint, this.config, true)
    registerPageRoutes(this.app, this.blueprintAdapter)

    this.app.notFound(() => {
      return Response.json(
        {
          error: 'Not Found',
          message: 'The requested page does not exist'
        },
        { status: 404 }
      )
    })
  }

  private getHealthStatus(): { healthy: boolean; database: boolean; status: string; timestamp: string } {
    const databaseHealthy = !!this.queryExecutor
    const isHealthy = this.state.status === 'running' && databaseHealthy

    return {
      healthy: isHealthy,
      database: databaseHealthy,
      status: this.state.status,
      timestamp: new Date().toISOString()
    }
  }
}
