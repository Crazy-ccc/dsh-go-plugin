/**
 * Pure OpenCode Go catalog, usage, and profile helpers.
 *
 * Network access stays in the Host plugin; everything here is deterministic so
 * it can be tested without a running Harness or an OpenCode key.
 */

export const DEFAULT_PROVIDER = 'opencode-go'
export const DEFAULT_DISPLAY_NAME = 'OpenCode Go'
export const DEFAULT_API_KEY_ENV = 'OPENCODE_GO_API_KEY'
export const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1'
export const DEFAULT_MODELS_URL = 'https://opencode.ai/inference/go/v1/models'
export const DEFAULT_USAGE_URL = 'https://opencode.ai/inference/go/v1/usage'
export const FALLBACK_MODELS_URL = 'https://opencode.ai/zen/go/v1/models'
export const FALLBACK_USAGE_URL = 'https://opencode.ai/zen/go/v1/usage'
/**
 * Conservative per-request output cap. The inference list's `limit.output` is
 * a model capability (some models report 1M tokens); reusing it as
 * `models[].maxTokens` would make every request ask for that many tokens.
 */
export const DEFAULT_MODEL_MAX_TOKENS = 32_768
/** Context capacity assumed when neither configuration nor the list declares one. */
export const DEFAULT_MODEL_CONTEXT_WINDOW = 200_000

/** Thinking levels pi-ai accepts in a reasoning effort map, in its order. */
export const THINKING_LEVELS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const REASONING_LEVELS = ['off', ...THINKING_LEVELS]

/** One HTTP failure from an OpenCode endpoint. The message never contains a key. */
export class OpenCodeHttpError extends Error {
  constructor(status, url, detail) {
    super(`OpenCode ${url} answered HTTP ${status}${detail === undefined ? '' : `: ${detail}`}`)
    this.name = 'OpenCodeHttpError'
    this.status = status
    this.url = url
  }
}

function positiveInteger(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

/**
 * Translate the effort tokens an OpenCode model advertises into pi-ai's
 * level-to-wire map. Unknown tokens are ignored; `none` is pi-ai's `off`.
 * @param reasoning - the model's `capabilities.reasoning` object.
 * @returns a non-empty effort map, or undefined when no level can be named.
 */
export function reasoningEffortsOf(reasoning) {
  const info = record(reasoning)
  if (info === undefined || info.supported !== true) return undefined
  const advertised = Array.isArray(info.effort) ? info.effort : []
  const efforts = {}
  for (const raw of advertised) {
    if (typeof raw !== 'string') continue
    const effort = raw.trim()
    if (effort === 'none') {
      efforts.off = 'none'
      continue
    }
    if (THINKING_LEVELS.includes(effort)) efforts[effort] = effort
  }
  if (info.toggle === true && efforts.off === undefined) efforts.off = null
  const hasReasoningLevel = Object.keys(efforts).some(level => level !== 'off')
  return hasReasoningLevel ? efforts : undefined
}

/**
 * Convert one inference-list entry into a pi-ai model profile.
 * @param entry - one item of the OpenCode models response.
 * @returns the profile, or undefined for a non-chat or unusable entry.
 */
export function modelProfileOf(entry) {
  const item = record(entry)
  if (item === undefined) return undefined
  const id = nonEmptyString(item.id)
  if (id === undefined) return undefined
  if (item.type !== undefined && item.type !== 'chat') return undefined
  const capabilities = record(item.capabilities)
  if (capabilities?.tools?.supported === false) return undefined
  const modalities = record(item.modalities)
  const input = ['text']
  if (Array.isArray(modalities?.input) && modalities.input.some(value => typeof value === 'string' && value.startsWith('image/'))) {
    input.push('image')
  }
  const limit = record(item.limit)
  const contextWindow = positiveInteger(limit?.context)
  const efforts = reasoningEffortsOf(capabilities?.reasoning)
  return {
    id,
    name: nonEmptyString(item.name) ?? id,
    ...(contextWindow === undefined ? {} : { contextWindow }),
    input,
    ...(efforts === undefined ? {} : { reasoningEfforts: efforts }),
  }
}

/**
 * Keep only the known, well-formed profile fields from a cached model list.
 * This is the trust boundary for anything read back from disk: unknown keys
 * (including an old `maxTokens`) and malformed entries are dropped.
 * @param value - candidate array of model profiles.
 * @returns normalized profiles, deduplicated by id.
 */
export function sanitizeModelProfiles(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const models = []
  for (const entry of value) {
    const raw = record(entry)
    if (raw === undefined) continue
    const id = nonEmptyString(raw.id)
    if (id === undefined || seen.has(id)) continue
    const input = Array.isArray(raw.input) && raw.input.includes('image')
      ? ['text', 'image']
      : ['text']
    const contextWindow = positiveInteger(raw.contextWindow)
    const rawEfforts = record(raw.reasoningEfforts)
    const efforts = {}
    if (rawEfforts !== undefined) {
      for (const level of REASONING_LEVELS) {
        const wire = rawEfforts[level]
        if (typeof wire === 'string' && wire.length > 0) efforts[level] = wire
        else if (level === 'off' && wire === null) efforts.off = null
      }
    }
    const hasReasoningLevel = Object.keys(efforts).some(level => level !== 'off')
    seen.add(id)
    models.push({
      id,
      name: nonEmptyString(raw.name) ?? id,
      ...(contextWindow === undefined ? {} : { contextWindow }),
      input,
      ...(hasReasoningLevel ? { reasoningEfforts: efforts } : {}),
    })
  }
  return models
}

/**
 * Read the model list response and keep its usable chat models in endpoint order.
 * @param payload - parsed `/models` JSON.
 * @returns pi-ai model profiles, deduplicated by id.
 */
export function modelsFromPayload(payload) {
  return catalogFromPayload(payload).models
}

const MONTHLY_USAGE_KEYS = [['go', 'go'], ['go-plus', 'goPlus'], ['go-teams', 'goTeams']]

function priceNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function cachePricesOf(rawCache) {
  const cache = record(rawCache)
  if (cache === undefined) return {}
  const read = priceNumber(cache.read)
  let write
  if (typeof cache.write === 'number') {
    write = priceNumber(cache.write)
  } else {
    const byTtl = record(cache.write)
    if (byTtl !== undefined) {
      const values = Object.values(byTtl).map(priceNumber).filter(value => value !== undefined)
      // DSH's TokenUsage has one cache-write bucket and no TTL; use the lowest
      // published write price so the estimate stays conservative.
      if (values.length > 0) write = Math.min(...values)
    }
  }
  return {
    ...(read === undefined ? {} : { cacheRead: read }),
    ...(write === undefined ? {} : { cacheWrite: write }),
  }
}

function priceRuleOf(raw) {
  const rule = record(raw)
  if (rule === undefined) return undefined
  const price = priceNumber(rule.price)
  if (price === undefined) return undefined
  const cacheFields = fields => {
    const fromRaw = cachePricesOf(fields.cache)
    const read = priceNumber(fields.cacheRead) ?? fromRaw.cacheRead
    const write = priceNumber(fields.cacheWrite) ?? fromRaw.cacheWrite
    return {
      ...(read === undefined ? {} : { cacheRead: read }),
      ...(write === undefined ? {} : { cacheWrite: write }),
    }
  }
  const overrides = []
  if (Array.isArray(rule.overrides)) {
    for (const entry of rule.overrides) {
      const candidate = record(entry)
      if (candidate === undefined) continue
      const overridePrice = priceNumber(candidate.price)
      const when = record(candidate.when)
      if (overridePrice === undefined || when === undefined || Object.keys(when).length === 0) continue
      overrides.push({ when, price: overridePrice, ...cacheFields(candidate) })
    }
  }
  return {
    price,
    ...cacheFields(rule),
    ...(overrides.length > 0 ? { overrides } : {}),
  }
}

function sanitizePricing(value) {
  const raw = record(value)
  if (raw === undefined) return undefined
  const input = priceRuleOf(raw.input)
  const output = priceRuleOf(raw.output)
  if (input === undefined && output === undefined) return undefined
  const multipliers = []
  if (Array.isArray(raw.multipliers)) {
    for (const entry of raw.multipliers) {
      const rule = record(entry)
      const factor = priceNumber(rule?.factor)
      const when = record(rule?.when)
      if (factor !== undefined && factor > 0 && when !== undefined && Object.keys(when).length > 0) multipliers.push({ when, factor })
    }
  }
  return {
    input: input ?? { price: 0 },
    output: output ?? { price: 0 },
    ...(multipliers.length > 0 ? { multipliers } : {}),
  }
}

function pricingOf(item) {
  const cost = record(item.cost)
  const text = record(cost?.text)
  if (cost === undefined || text === undefined) return undefined
  return sanitizePricing({
    ...text,
    ...(Array.isArray(cost.multipliers) ? { multipliers: cost.multipliers } : {}),
  })
}

function monthlyUsageOf(value) {
  if (value === null) return null
  const raw = record(value)
  if (raw === undefined) return undefined
  const usage = {}
  for (const [wire, name] of MONTHLY_USAGE_KEYS) {
    const amount = positiveInteger(raw[wire] ?? raw[name])
    if (amount !== undefined) usage[name] = amount
  }
  return Object.keys(usage).length > 0 ? usage : undefined
}

/**
 * Keep the plan-facing metadata of one usable model entry. These fields never
 * reach pi-ai; they travel beside the profiles so the page can show them.
 */
function modelMetadataOf(item) {
  const go = record(item.go)
  const limit = record(item.limit)
  const outputLimit = positiveInteger(limit?.output)
  const nativeApi = nonEmptyString(item.recommended_api)
  const monthlyUsage = go === undefined ? undefined : monthlyUsageOf(go.monthly_usage)
  const pricing = pricingOf(item)
  return {
    ...(outputLimit === undefined ? {} : { outputLimit }),
    ...(nativeApi === undefined ? {} : { nativeApi }),
    ...(monthlyUsage === undefined ? {} : { monthlyUsage }),
    ...(typeof go?.training === 'boolean' ? { training: go.training } : {}),
    ...(typeof go?.zdr === 'boolean' ? { zdr: go.zdr } : {}),
    ...(typeof go?.limited_regions === 'boolean' ? { limitedRegions: go.limited_regions } : {}),
    ...(typeof go?.featured === 'boolean' ? { featured: go.featured } : {}),
    ...(pricing === undefined ? {} : { pricing }),
  }
}

/**
 * Read the model list response into both the pi-ai profiles and the
 * plan-facing metadata shown by the panel.
 * @param payload - parsed `/models` JSON.
 * @returns `{ models, meta }` where `meta` is keyed by model id.
 */
export function catalogFromPayload(payload) {
  const body = record(payload)
  const entries = Array.isArray(payload) ? payload : Array.isArray(body?.data) ? body.data : []
  const seen = new Set()
  const models = []
  const meta = {}
  for (const entry of entries) {
    const model = modelProfileOf(entry)
    if (model === undefined || seen.has(model.id)) continue
    seen.add(model.id)
    models.push(model)
    meta[model.id] = modelMetadataOf(record(entry))
  }
  return { models, meta }
}

/**
 * Validate cached plan metadata against the cached profiles so stale and
 * unknown fields never reach the page.
 * @param value - candidate metadata map keyed by model id.
 * @param models - the profiles the metadata must belong to.
 * @returns sanitized metadata for ids present in `models`.
 */
export function sanitizeModelMetadata(value, models) {
  const source = record(value)
  const result = {}
  if (source === undefined) return result
  for (const model of models) {
    const raw = record(source[model.id])
    if (raw === undefined) continue
    const out = {}
    const outputLimit = positiveInteger(raw.outputLimit)
    if (outputLimit !== undefined) out.outputLimit = outputLimit
    const nativeApi = nonEmptyString(raw.nativeApi)
    if (nativeApi !== undefined) out.nativeApi = nativeApi
    const monthlyUsage = monthlyUsageOf(raw.monthlyUsage)
    if (monthlyUsage !== undefined) out.monthlyUsage = monthlyUsage
    for (const [from, to] of [['training', 'training'], ['zdr', 'zdr'], ['limitedRegions', 'limitedRegions'], ['featured', 'featured']]) {
      if (typeof raw[from] === 'boolean') out[to] = raw[from]
    }
    const pricing = sanitizePricing(raw.pricing)
    if (pricing !== undefined) out.pricing = pricing
    if (Object.keys(out).length > 0) result[model.id] = out
  }
  return result
}

function isoInstant(value) {
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1e12 ? value * 1000 : value
    const date = new Date(ms)
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  }
  return undefined
}

function usageWindow(value) {
  const item = record(value)
  if (item === undefined) return undefined
  const rawPercent = typeof item.percent === 'number'
    ? item.percent
    : typeof item.usagePercent === 'number'
      ? item.usagePercent
      : undefined
  if (rawPercent === undefined || !Number.isFinite(rawPercent)) return undefined
  const percent = Math.max(0, Math.min(100, Math.round(rawPercent)))
  return {
    status: item.status === 'rate-limited' ? 'rate-limited' : 'ok',
    percent,
    ...(isoInstant(item.resetsAt ?? item.resets_at ?? item.resetAt) === undefined
      ? {}
      : { resetsAt: isoInstant(item.resetsAt ?? item.resets_at ?? item.resetAt) }),
  }
}

/**
 * Normalize the Go usage endpoint's three allowance windows.
 * @param payload - parsed `/usage` JSON.
 * @returns the known windows, in the endpoint's order.
 */
export function usageFromPayload(payload) {
  const body = record(payload)
  const root = record(body?.usage) ?? body
  if (root === undefined) throw new Error('OpenCode usage response was not a JSON object')
  const rolling = usageWindow(root.rolling ?? root.rollingUsage ?? root.session)
  const weekly = usageWindow(root.weekly ?? root.weeklyUsage)
  const monthly = usageWindow(root.monthly ?? root.monthlyUsage)
  if (rolling === undefined && weekly === undefined && monthly === undefined) {
    throw new Error('OpenCode usage response contained no recognizable allowance window')
  }
  return {
    ...(rolling === undefined ? {} : { rolling }),
    ...(weekly === undefined ? {} : { weekly }),
    ...(monthly === undefined ? {} : { monthly }),
  }
}

function formatReset(value) {
  if (value === undefined) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `，重置于 ${date.toLocaleString('zh-CN', { hour12: false })}（本地时间）`
}

/**
 * Render the three Go windows as short human-readable lines.
 * @param usage - a value from {@link usageFromPayload}.
 * @returns a multi-line report.
 */
export function formatUsage(usage) {
  const labels = { rolling: '5 小时', weekly: '本周', monthly: '本月' }
  const lines = ['OpenCode Go 套餐额度：']
  for (const key of ['rolling', 'weekly', 'monthly']) {
    const window = usage?.[key]
    if (window === undefined) {
      lines.push(`- ${labels[key]}：不可用`)
      continue
    }
    const limited = window.status === 'rate-limited' ? '（已达上限）' : ''
    lines.push(`- ${labels[key]}：已用 ${window.percent}%${limited}${formatReset(window.resetsAt)}`)
  }
  return lines.join('\n')
}

/**
 * Count what a refresh changed, for the command and tool result.
 * @param previous - profiles currently served.
 * @param next - profiles just fetched.
 */
export function modelDiff(previous, next) {
  const before = new Map(previous.map(model => [model.id, JSON.stringify(model)]))
  const after = new Map(next.map(model => [model.id, JSON.stringify(model)]))
  let added = 0
  let removed = 0
  let updated = 0
  for (const [id, value] of after) {
    if (!before.has(id)) added += 1
    else if (before.get(id) !== value) updated += 1
  }
  for (const id of before.keys()) if (!after.has(id)) removed += 1
  return { added, removed, updated }
}

/**
 * Build the pi-ai provider profile for the OpenCode Go route.
 * @param models - current model profiles; an empty list serves the installed catalog.
 * @param options - resolved route options.
 */
export function providerProfile(models, options) {
  const defaultMaxTokens = Math.min(
    positiveInteger(options.defaultMaxTokens) ?? DEFAULT_MODEL_MAX_TOKENS,
    DEFAULT_MODEL_MAX_TOKENS,
  )
  const defaultContextWindow = positiveInteger(options.defaultContextWindow) ?? DEFAULT_MODEL_CONTEXT_WINDOW
  // DSH 0.4 treats a route's `defaultMaxTokens` as a capability fallback only;
  // a model entry's explicit `maxTokens` is what becomes its per-request
  // default. Spell the conservative cap on every served model.
  const servedModels = models.map(model => ({ ...model, maxTokens: defaultMaxTokens }))
  return {
    displayName: options.displayName,
    apiKeyEnv: options.apiKeyEnv,
    api: 'openai-completions',
    baseURL: options.baseURL,
    ...(servedModels.length === 0 ? {} : { models: servedModels }),
    compat: {
      supportsDeveloperRole: false,
      supportsReasoningEffort: true,
      supportsUsageInStreaming: true,
      maxTokensField: 'max_tokens',
      thinkingFormat: 'openai',
    },
    defaultContextWindow,
    defaultMaxTokens,
    defaultInput: ['text'],
    retryPolicy: { mode: 'normal', maxRetries: 3 },
  }
}

/** Whether a URL belongs to OpenCode, for scoping the session header. */
export function isOpenCodeUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase()
    return host === 'opencode.ai' || host.endsWith('.opencode.ai')
  } catch {
    return false
  }
}

/**
 * Fetch and parse JSON with a bounded timeout.
 * @param url - endpoint to read.
 * @param init - optional key, caller signal, timeout, and fetch implementation.
 */
export async function fetchJson(url, init = {}) {
  const { apiKey, signal, timeoutMs = 15_000, fetchImpl = fetch } = init
  const timeout = AbortSignal.timeout(timeoutMs)
  const combined = signal === undefined ? timeout : AbortSignal.any([signal, timeout])
  let response
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        ...(apiKey === undefined || apiKey.length === 0 ? {} : { authorization: `Bearer ${apiKey}` }),
      },
      signal: combined,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error(`无法连接 ${url}${error instanceof Error && error.message ? `：${error.message}` : ''}`, { cause: error })
  }
  const text = await response.text()
  if (!response.ok) {
    let detail
    try {
      const body = JSON.parse(text)
      detail = body?.error?.message ?? body?.message ?? body?.error?.type
    } catch {
      detail = text.trim().slice(0, 240) || response.statusText
    }
    throw new OpenCodeHttpError(response.status, url, detail)
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new Error(`${url} 没有返回 JSON`, { cause: error })
  }
}
