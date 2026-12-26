/**
 * Cost estimation and the durable per-period ledger.
 *
 * Prices come from the OpenCode model list (`cost.text`), including its
 * context-window overrides and time multipliers. The estimate is based on the
 * token usage DSH exposes through the LLM seam; OpenCode's own per-request
 * allowance figure is not part of that seam, so the value here is an estimate.
 */

export const LEDGER_VERSION = 1

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

function nonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

function parseTimeToMinutes(value) {
  if (typeof value !== 'string') return undefined
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (match === null) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) return undefined
  return hours * 60 + minutes
}

function matchesNumeric(value, condition) {
  const cond = record(condition)
  if (cond === undefined) return false
  const entries = Object.entries(cond)
  if (entries.length === 0) return false
  for (const [op, target] of entries) {
    if (typeof target !== 'number' || !Number.isFinite(target)) return false
    if (op === 'gt' && !(value > target)) return false
    else if (op === 'gte' && !(value >= target)) return false
    else if (op === 'lt' && !(value < target)) return false
    else if (op === 'lte' && !(value <= target)) return false
    else if (op === 'eq' && value !== target) return false
    else if (!['gt', 'gte', 'lt', 'lte', 'eq'].includes(op)) return false
  }
  return true
}

function matchesHours(condition, now) {
  const cond = record(condition)
  if (cond === undefined) return false
  const current = now.getUTCHours() * 60 + now.getUTCMinutes()
  const entries = Object.entries(cond)
  if (entries.length === 0) return false
  for (const [op, raw] of entries) {
    const target = parseTimeToMinutes(raw)
    if (target === undefined) return false
    if (op === 'gt' && !(current > target)) return false
    else if (op === 'gte' && !(current >= target)) return false
    else if (op === 'lt' && !(current < target)) return false
    else if (op === 'lte' && !(current <= target)) return false
    else if (op === 'eq' && current !== target) return false
    else if (!['gt', 'gte', 'lt', 'lte', 'eq'].includes(op)) return false
  }
  return true
}

function matchesDays(condition, now) {
  const cond = record(condition)
  if (cond === undefined) return false
  const day = DAY_NAMES[now.getUTCDay()]
  const entries = Object.entries(cond)
  if (entries.length === 0) return false
  for (const [op, target] of entries) {
    if (!Array.isArray(target)) return false
    if (op === 'in' && !target.includes(day)) return false
    else if (op === 'not_in' && target.includes(day)) return false
    else if (op !== 'in' && op !== 'not_in') return false
  }
  return true
}

/**
 * Evaluate one models.dev style condition. Unknown keys fail closed so an
 * unfamiliar rule never raises the estimate silently.
 * @param when - condition object from `cost.multipliers` or a price override.
 * @param now - the instant the request was made.
 * @param contextTokens - prompt tokens (uncached + cache read + cache write).
 */
export function matchesWhen(when, now = new Date(), contextTokens = 0) {
  const cond = record(when)
  if (cond === undefined) return false
  const entries = Object.entries(cond)
  if (entries.length === 0) return false
  for (const [key, value] of entries) {
    if (key === 'any') {
      if (!Array.isArray(value) || !value.some(item => matchesWhen(item, now, contextTokens))) return false
    } else if (key === 'all') {
      if (!Array.isArray(value) || !value.every(item => matchesWhen(item, now, contextTokens))) return false
    } else if (key === 'utc_days') {
      if (!matchesDays(value, now)) return false
    } else if (key === 'utc_hours') {
      if (!matchesHours(value, now)) return false
    } else if (key === 'context') {
      if (!matchesNumeric(contextTokens, value)) return false
    } else {
      return false
    }
  }
  return true
}

function pricePart(value) {
  const part = record(value)
  if (part === undefined || typeof part.price !== 'number' || !Number.isFinite(part.price) || part.price < 0) return undefined
  return part
}

/**
 * Estimate the USD cost of one model call from the list price.
 * @param pricing - normalized `meta[id].pricing` from the model catalog.
 * @param usage - DSH `TokenUsage` (input is uncached input only).
 * @param at - request time used for peak multipliers.
 * @returns USD amount, or undefined when the model has no usable price.
 */
export function estimateUsageCost(pricing, usage, at = new Date()) {
  const price = record(pricing)
  if (price === undefined) return undefined
  const baseInput = pricePart(price.input)
  const baseOutput = pricePart(price.output)
  if (baseInput === undefined && baseOutput === undefined) return undefined
  const input = nonNegative(usage?.inputTokens)
  const output = nonNegative(usage?.outputTokens)
  const cacheRead = nonNegative(usage?.cacheReadTokens)
  const cacheWrite = nonNegative(usage?.cacheWriteTokens)
  const contextTokens = input + cacheRead + cacheWrite
  const pick = base => {
    if (base === undefined) return { price: 0 }
    let chosen = base
    if (Array.isArray(base.overrides)) {
      for (const override of base.overrides) {
        const candidate = record(override)
        if (candidate === undefined || typeof candidate.price !== 'number') continue
        if (matchesWhen(candidate.when, at, contextTokens)) chosen = { ...base, ...candidate }
      }
    }
    return chosen
  }
  const inputPrice = pick(baseInput)
  const outputPrice = pick(baseOutput)
  const readPrice = typeof inputPrice.cacheRead === 'number' ? inputPrice.cacheRead : inputPrice.price
  const writePrice = typeof inputPrice.cacheWrite === 'number' ? inputPrice.cacheWrite : inputPrice.price
  let cost = (input * inputPrice.price + cacheRead * readPrice + cacheWrite * writePrice + output * outputPrice.price) / 1_000_000
  if (Array.isArray(price.multipliers)) {
    for (const multiplier of price.multipliers) {
      const rule = record(multiplier)
      if (rule === undefined || typeof rule.factor !== 'number' || !(rule.factor > 0)) continue
      if (matchesWhen(rule.when, at, contextTokens)) cost *= rule.factor
    }
  }
  return cost
}

function emptyBucket() {
  return {
    requests: 0,
    cost: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    unpricedRequests: 0,
  }
}

/** Start a fresh billing-period ledger. */
export function emptyLedger(now = new Date()) {
  return {
    version: LEDGER_VERSION,
    periodStart: now.toISOString(),
    updatedAt: now.toISOString(),
    totals: emptyBucket(),
    models: {},
  }
}

function normalizeBucket(raw) {
  const value = record(raw)
  if (value === undefined) return emptyBucket()
  return {
    requests: Math.floor(nonNegative(value.requests)),
    cost: nonNegative(value.cost),
    inputTokens: Math.floor(nonNegative(value.inputTokens)),
    outputTokens: Math.floor(nonNegative(value.outputTokens)),
    cacheReadTokens: Math.floor(nonNegative(value.cacheReadTokens)),
    cacheWriteTokens: Math.floor(nonNegative(value.cacheWriteTokens)),
    unpricedRequests: Math.floor(nonNegative(value.unpricedRequests)),
    ...(typeof value.lastUsedAt === 'string' && Number.isFinite(Date.parse(value.lastUsedAt))
      ? { lastUsedAt: new Date(value.lastUsedAt).toISOString() }
      : {}),
  }
}

/**
 * Validate a ledger loaded from disk.
 * @param value - parsed JSON value.
 * @returns the normalized ledger, or undefined when the value is not a ledger.
 */
export function normalizeLedger(value) {
  const raw = record(value)
  if (raw === undefined) return undefined
  const models = {}
  const rawModels = record(raw.models)
  if (rawModels !== undefined) {
    for (const [id, bucket] of Object.entries(rawModels)) {
      if (typeof id !== 'string' || id.length === 0 || record(bucket) === undefined) continue
      models[id] = normalizeBucket(bucket)
    }
  }
  const now = new Date()
  return {
    version: LEDGER_VERSION,
    periodStart: typeof raw.periodStart === 'string' && Number.isFinite(Date.parse(raw.periodStart))
      ? new Date(raw.periodStart).toISOString()
      : now.toISOString(),
    ...(typeof raw.periodEnd === 'string' && Number.isFinite(Date.parse(raw.periodEnd))
      ? { periodEnd: new Date(raw.periodEnd).toISOString() }
      : {}),
    updatedAt: typeof raw.updatedAt === 'string' && Number.isFinite(Date.parse(raw.updatedAt))
      ? new Date(raw.updatedAt).toISOString()
      : now.toISOString(),
    totals: normalizeBucket(raw.totals),
    models,
  }
}

/**
 * Roll to a fresh ledger when the known period end has passed.
 * @param ledger - current ledger.
 * @param now - current instant.
 * @returns a new ledger when the period expired, otherwise the same object.
 */
export function rollLedgerIfExpired(ledger, now = new Date()) {
  if (ledger.periodEnd === undefined) return ledger
  const end = Date.parse(ledger.periodEnd)
  if (!Number.isFinite(end)) return ledger
  return end <= now.getTime() ? emptyLedger(now) : ledger
}

/**
 * Keep the ledger's period end aligned with the subscription's monthly reset.
 * A later reset date after the stored period end passed starts a fresh ledger;
 * the first sync only records the end date so already-collected usage stays.
 * @param ledger - current ledger.
 * @param resetsAt - `usage.monthly.resetsAt` from the OpenCode usage endpoint.
 * @param now - current instant.
 */
export function syncLedgerPeriod(ledger, resetsAt, now = new Date()) {
  if (typeof resetsAt !== 'string') return ledger
  const parsed = Date.parse(resetsAt)
  if (!Number.isFinite(parsed)) return ledger
  const nextEnd = new Date(parsed).toISOString()
  if (ledger.periodEnd === undefined) return { ...ledger, periodEnd: nextEnd }
  const currentEnd = Date.parse(ledger.periodEnd)
  if (!Number.isFinite(currentEnd)) return { ...ledger, periodEnd: nextEnd }
  if (nextEnd === ledger.periodEnd) return ledger
  if (parsed > currentEnd && currentEnd <= now.getTime()) {
    return { ...emptyLedger(now), periodEnd: nextEnd }
  }
  return { ...ledger, periodEnd: nextEnd }
}

/**
 * Add one model call to the ledger, rolling an expired period first.
 * @param ledger - current ledger.
 * @param entry - model id, DSH TokenUsage, optional estimated USD cost.
 * @param at - request completion instant.
 * @returns the updated ledger (a new object).
 */
export function recordModelUsage(ledger, entry, at = new Date()) {
  const model = typeof entry?.model === 'string' && entry.model.length > 0 ? entry.model : undefined
  if (model === undefined) return ledger
  const current = rollLedgerIfExpired(ledger, at)
  const usage = record(entry.usage)
  const tokens = {
    inputTokens: Math.floor(nonNegative(usage?.inputTokens)),
    outputTokens: Math.floor(nonNegative(usage?.outputTokens)),
    cacheReadTokens: Math.floor(nonNegative(usage?.cacheReadTokens)),
    cacheWriteTokens: Math.floor(nonNegative(usage?.cacheWriteTokens)),
  }
  const priced = typeof entry.cost === 'number' && Number.isFinite(entry.cost) && entry.cost >= 0
  const add = bucket => ({
    requests: bucket.requests + 1,
    cost: bucket.cost + (priced ? entry.cost : 0),
    inputTokens: bucket.inputTokens + tokens.inputTokens,
    outputTokens: bucket.outputTokens + tokens.outputTokens,
    cacheReadTokens: bucket.cacheReadTokens + tokens.cacheReadTokens,
    cacheWriteTokens: bucket.cacheWriteTokens + tokens.cacheWriteTokens,
    unpricedRequests: bucket.unpricedRequests + (priced ? 0 : 1),
  })
  const priorModel = current.models[model] ?? emptyBucket()
  return {
    ...current,
    updatedAt: at.toISOString(),
    totals: add(current.totals),
    models: {
      ...current.models,
      [model]: { ...add(priorModel), lastUsedAt: at.toISOString() },
    },
  }
}
