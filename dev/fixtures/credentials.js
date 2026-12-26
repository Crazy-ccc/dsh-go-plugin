/**
 * Stand-in for @deepseek-ai/dsh-credentials in standalone smoke tests. It
 * mirrors the installed package's contract: a mounted credentials service is
 * authoritative, and the launch environment is consulted only when no service
 * is mounted.
 */
export function credentialRef(value) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) throw new TypeError(`invalid credential ref "${value}"`)
  return value
}

export function normalizeApiKey(raw) {
  const value = String(raw).trim()
  if (value.length === 0) return { ok: false, reason: 'empty' }
  if (!/^[\x21-\x7E]+$/.test(value)) return { ok: false, reason: 'illegalCharacters' }
  return { ok: true, value }
}

export async function resolveCredentialRef(ctx, ref) {
  const credentials = ctx.get('credentials')
  if (credentials !== undefined) return (await credentials.resolve(ref))?.value
  return undefined
}
