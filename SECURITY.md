# Security Policy

## Supported Versions

Zebric is currently in beta. We provide security updates for the following versions:

| Version | Supported          |
| ------- | ------------------ |
| 0.11.x  | :white_check_mark: |
| < 0.11  | :x:                |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, please report security vulnerabilities via email to:

📧 **jlinwood@gmail.com**

### What to Include

Please include the following information in your report:

1. **Description** of the vulnerability
2. **Steps to reproduce** the issue
3. **Potential impact** of the vulnerability
4. **Suggested fix** (if you have one)
5. **Your contact information** for follow-up

### What to Expect

- **Initial Response**: Within 48 hours
- **Status Update**: Within 7 days
- **Fix Timeline**: Depends on severity
  - Critical: 1-3 days
  - High: 7-14 days
  - Medium: 14-30 days
  - Low: 30-60 days

### Our Commitment

- We will confirm receipt of your vulnerability report
- We will investigate and validate the issue
- We will keep you informed of our progress
- We will credit you in the security advisory (unless you prefer to remain anonymous)
- We will release a fix as soon as possible

## Security Best Practices

### For Users

When using Zebric in production:

1. **Keep dependencies updated**: Run `pnpm update` and `pnpm audit` regularly
2. **Use environment variables**: Never hardcode secrets in Blueprint files
3. **Enable HTTPS**: Always use TLS in production
4. **Require authentication by default**: Pages require a session unless they set `auth = "none"` or `auth = "optional"`; only relax this for content that is meant to be public
5. **Configure entity access**: Page authentication does not protect entity APIs. Entities without access rules or configured permissions allow access by default; define permissions, entity policies and field restrictions for private data
6. **Configure rate limiting**: Tune `dev.rateLimit` on Node; on Workers, use Cloudflare rate limiting bindings or WAF rules
7. **Configure trusted proxies**: Behind a reverse proxy or load balancer, set `dev.rateLimit.trustedProxyIps` so client IPs are resolved correctly (see the [runtime-node README](packages/runtime-node/README.md#client-ip-and-reverse-proxies))
8. **Sign webhooks**: Use HMAC-signed webhooks rather than bearer tokens where the sender supports it
9. **Regular backups**: Backup your database regularly
10. **Monitor logs**: Review audit logs for suspicious activity

### For Developers

When contributing to Zebric:

1. **Never commit secrets**: Use `.env` files (add to `.gitignore`)
2. **Validate all inputs**: Use input validation for all user data
3. **Escape outputs and bind queries**: Escape untrusted values for their HTML context and use parameterized SQL queries
4. **Follow secure coding practices**: Review OWASP guidelines
5. **Add security tests**: Include tests for security features
6. **Review dependencies**: Check for known vulnerabilities regularly

## Known Security Considerations

### Current Limitations

- **Rate limiting is basic**: Node applies one in-memory, per-IP limit to all routes (default 100 requests per minute). It is not shared across instances and has no per-route configuration. Workers has no built-in rate limiter
- **No multi-factor authentication**: 2FA is not yet available through the built-in auth integration
- **File uploads**: No built-in virus scanning (add your own). Node serves local uploads through `/uploads/*` without a session check. When the Workers `FILES` R2 binding is configured, objects outside the reserved `_zebric/` namespace are also served without a session check. Use separate, access-controlled storage for private files
- **Audit logs**: Node writes unencrypted JSON lines to a local file (`./data/audit.log` by default); Workers stores them in D1. Forward them to a log platform for retention and tamper resistance
- **Widget update values**: Widget events restrict target entities and update fields, but values such as `$to.id`, `$index` and `$value` come from the client. Update access rules authorize the stored record; they do not validate proposed values. Follow-up widget workflows run after the update. For stricter domain validation, route mutations through a validated command or custom server handler before writing
- **Content Security Policy**: The default CSP permits inline scripts and styles (`'unsafe-inline'`). It does not provide a nonce-based barrier against injected inline scripts. Custom templates, plugins and explicitly trusted HTML still require careful output handling

### Security Roadmap

- [x] CSRF token support
- [x] Content Security Policy (CSP) headers
- [x] Webhook signature verification (HMAC-SHA256 with timestamp)
- [x] Trusted proxy configuration for client IP resolution
- [ ] Rate limiting (per-route configuration, shared across instances)
- [ ] Two-factor authentication (2FA) support
- [ ] Audit log encryption

## Security Features

### Built-in Protections

✅ **HTML Escaping**: Built-in templates escape interpolated values; custom templates and trusted HTML require application-level review
✅ **SQL Injection**: Parameterized queries via Drizzle ORM (Node) and bound D1 statements (Workers)
✅ **Input Validation**: Form and command input validation, plus reusable validation utilities; application-specific rules still need to be defined
✅ **CSRF Protection**: Double-submit tokens for state-changing browser requests on Node and Workers. Valid API keys and inbound webhook/notification routes are exempt; Workers also skips checks when neither an auth provider nor a live session is present
✅ **Security Headers**: Content Security Policy, `X-Frame-Options: DENY` and HSTS
✅ **Authentication**: Better Auth session integration, secure by default for pages, widget events and lookup searches
✅ **Access Control**: Configured entity permissions, policies and field restrictions enforced by runtime query executors; unrestricted entities remain open by default
✅ **API Keys**: Scoped credentials supplied through environment variables or Worker bindings; API-key registries retain SHA-256 verifiers rather than plaintext tokens
✅ **Webhook Authentication**: Bearer tokens or timestamped HMAC-SHA256 signatures
✅ **Rate Limiting**: Per-IP limits on Node, with trusted-proxy handling of `X-Forwarded-For`
✅ **Audit Logging**: Security and mutation events, with identity and client IP context where available. Node resolves client IPs from the socket or configured trusted proxies; Workers uses Cloudflare's `CF-Connecting-IP` header when deployed behind the Cloudflare edge
✅ **Error Sanitization**: Generic responses for unexpected runtime failures and a production error sanitizer. Development diagnostics, application-defined errors and custom handlers require separate review
✅ **HTTPS Deployment**: Deploy Node behind a TLS-terminating proxy or load balancer, and serve Workers over HTTPS

### Recommended Add-ons

- **WAF**: Use Cloudflare or AWS WAF
- **DDoS Protection**: Use Cloudflare or similar
- **Secrets Manager**: Use Vault, AWS Secrets Manager, or similar
- **Monitoring**: Use Sentry for error tracking
- **SIEM**: Send audit logs to security monitoring platform

## Vulnerability Disclosure Timeline

1. **Day 0**: Vulnerability reported
2. **Day 1-2**: Initial response and validation
3. **Day 3-7**: Investigate impact and plan remediation
4. **Remediation**: Develop, test and release a fix according to severity and the target timelines above
5. **After remediation**: Coordinate public disclosure with the reporter (CVE if applicable)

## Security Updates

Security updates are released as patch versions (e.g., 0.11.0 → 0.11.1).

Subscribe to security advisories:
- Watch this repository for security advisories
- Check our [security page](https://github.com/zapcirclehq/zebric/security)

## Bug Bounty Program

We currently do not have a formal bug bounty program, as an open source project, but we appreciate responsible disclosure and will publicly acknowledge security researchers who help us improve Zebric's security.

## Contact

- **Security issues**: jlinwood@gmail.com
- **General questions**: jlinwood@gmail.com
- **GitHub**: https://github.com/zapcirclehq/zebric

---

Thank you for helping keep Zebric and our users safe! 🔒
