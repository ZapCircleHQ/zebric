/**
 * Request Utilities
 *
 * Standalone helper functions for HTTP response building,
 * cookie/flash management, and content negotiation.
 */

import type { HttpRequest, HttpResponse, FlashMessage } from './request-ports.js'

const injectedCsrfTokens = new WeakMap<object, string>()
const injectedClientIps = new WeakMap<object, string>()

/**
 * Attach the client IP a runtime resolved from a trusted source (socket peer,
 * configured proxy chain, or platform header) to the raw request object.
 */
export function injectClientIpIntoRequest(request: object, ip: string): void {
  if (ip) injectedClientIps.set(request, ip)
}

export function getInjectedClientIpFromRequest(request: object): string | undefined {
  return injectedClientIps.get(request)
}

export function injectCsrfTokenIntoRequest(request: object, token: string): void {
  injectedCsrfTokens.set(request, token)

  try {
    Reflect.set(request, '__zebricCsrfToken', token)
  } catch {
    // Some runtime Request implementations are not extensible; the WeakMap is authoritative.
  }
}

export function getInjectedCsrfTokenFromRequest(request: object): string | undefined {
  const injectedToken = injectedCsrfTokens.get(request)
  if (injectedToken) {
    return injectedToken
  }

  try {
    const reflectedToken = Reflect.get(request, '__zebricCsrfToken')
    return typeof reflectedToken === 'string' && reflectedToken.length > 0 ? reflectedToken : undefined
  } catch {
    return undefined
  }
}

export function wantsJson(request: HttpRequest): boolean {
  const accept = request.headers.accept || ''
  if (!accept) return false
  const wantsJsonHeader = accept.includes('application/json')
  const wantsHtml = accept.includes('text/html') || accept.includes('application/xhtml+xml')
  return wantsJsonHeader && !wantsHtml
}

export function jsonResponse(status: number, data: any, headers: Record<string, string> = {}): HttpResponse {
  return {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data)
  }
}

export function htmlResponse(status: number, html: string, headers: Record<string, string> = {}): HttpResponse {
  return {
    status,
    headers: { 'Content-Type': 'text/html', ...headers },
    body: html
  }
}

export function redirectResponse(location: string, headers: Record<string, string> = {}): HttpResponse {
  return {
    status: 303,
    headers: { 'Location': location, ...headers },
    body: ''
  }
}

export function parseCookies(cookieHeader: string): Record<string, string> {
  return cookieHeader.split(';').reduce<Record<string, string>>((acc, part) => {
    const [name, ...rest] = part.split('=')
    if (!name) return acc
    acc[name.trim()] = rest.join('=').trim()
    return acc
  }, {})
}

export function getFlashMessage(request: HttpRequest): FlashMessage | undefined {
  const cookieHeader = (request.headers['cookie'] as string) || (request.headers['Cookie'] as string)
  if (!cookieHeader) {
    return undefined
  }

  const cookies = parseCookies(cookieHeader)
  const raw = cookies['flash']
  if (!raw) {
    return undefined
  }

  try {
    const decoded = decodeURIComponent(raw)
    const parsed = JSON.parse(decoded)
    if (parsed && typeof parsed.text === 'string') {
      return parsed
    }
  } catch {
    return undefined
  }

  return undefined
}

export function clearFlashCookieHeader(): string {
  return 'flash=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'
}

export function getCsrfTokenFromCookies(request: HttpRequest): string | undefined {
  const injectedToken = request.headers['x-zebric-csrf-token']
  if (typeof injectedToken === 'string' && injectedToken.length > 0) {
    return injectedToken
  }
  const cookieHeader = (request.headers['cookie'] as string) || (request.headers['Cookie'] as string)
  if (!cookieHeader) {
    return undefined
  }
  const cookies = parseCookies(cookieHeader)
  return cookies['csrf-token']
}

/**
 * Client IP for audit records. Forwarding headers are client-controlled, so
 * only the runtime-resolved `clientIp` is trusted.
 */
export function extractIp(request: HttpRequest): string {
  return request.clientIp || 'unknown'
}

export function replacePlaceholders(template: string, values: Record<string, any>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    return values[key] !== undefined ? String(values[key]) : `{${key}}`
  })
}
