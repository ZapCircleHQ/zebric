/**
 * Zebric Runtime Core
 *
 * Platform-agnostic runtime engine and interfaces.
 * No Node.js or platform-specific dependencies.
 */

// Platform Ports
export * from './ports.js'
export { ZEBRIC_VERSION } from './version.generated.js'
export * from './live/live.js'
export * from './live/change-journal.js'
export * from './audit/types.js'

// Blueprint Types & Schemas
export * from './types/blueprint.js'
export * from './types/plugin.js'
export * from './blueprint/schema.js'
export * from './blueprint/loader.js'
export * from './blueprint/validation-error.js'
export * from './blueprint/workflow-analysis.js'
export * from './blueprint/audit.js'
export * from './blueprint/diagram.js'

// Database
export * from './database/access-control.js'
export * from './database/query-normalization.js'
export * from './conditions.js'
export * from './behaviors.js'
// schema-generator and schema-diff moved to runtime-node (Drizzle-specific)
// query-executor moved to runtime-node (depends on connection, metrics)

// Security
export * from './security/html-escape.js'
export * from './security/error-sanitizer.js'
export * from './security/input-validator.js'

// Rendering
export * from './renderer/theme.js'
export * from './renderer/design-system.js'
export * from './renderer/html-renderer.js'
export * from './renderer/template-system.js'
export * from './renderer/default-templates.js'
export * from './renderer/handlebars-engine.js'
export * from './renderer/liquid-engine.js'

// Cache Interface
export * from './cache/cache-interface.js'

// Auth Interfaces
export * from './auth/provider.js'
export * from './auth/permissions.js'
export * from './auth/session.js'
export * from './auth/actor.js'

// Domain execution
export * from './commands/index.js'
export * from './errors/domain-errors.js'
export * from './policy/index.js'
export * from './services/index.js'

// API
export * from './api/openapi-generator.js'

// Routing
export * from './routing/route-matcher.js'
export * from './routing/request-handler.js'
export * from './routing/request-ports.js'
export * from './routing/request-utils.js'

// Widgets
export * from './widgets/index.js'

// Controls (shared between form fields and widgets)
export * from './controls/index.js'

export * from './monitoring/metrics.js'
export * from './monitoring/query-metrics.js'
