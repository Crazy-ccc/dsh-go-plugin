import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { emptyLedger, estimateUsageCost, recordModelUsage, rollLedgerIfExpired, syncLedgerPeriod } from './cost.js'
import {
  catalogFromPayload,
  DEFAULT_API_KEY_ENV,
  DEFAULT_BASE_URL,
  DEFAULT_MODEL_CONTEXT_WINDOW,
  DEFAULT_MODEL_MAX_TOKENS,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_MODELS_URL,
  DEFAULT_PROVIDER,
  DEFAULT_USAGE_URL,
  FALLBACK_MODELS_URL,
  FALLBACK_USAGE_URL,
  fetchJson,
  formatUsage,
  isOpenCodeUrl,
  modelDiff,
  OpenCodeHttpError,
  providerProfile,
  usageFromPayload,
} from './opencode.js'
import {
  modelCachePath,
  preferencesPath,
  readModelCache,
  readSidebarPreference,
  readUsageLedgerSync,
  usageLedgerPath,
  writeModelCache,
  writeSidebarPreference,
  writeUsageLedger,
} from './store.js'

export const name = 'opencode-go'
export const inject = ['piAiProviders']
// The Models page renders a provider row only when its settings namespace has a
// schema. Reusing the shipped pi-ai provider-row schema keeps this row visible
// and editable as an ordinary OpenCode Go provider. The import is optional so a
// standalone unit test (which has no DSH package tree) can still exercise apply.
function providerSchemaCandidates() {
  const candidates = []
  const installDir = process.env.DSH_INSTALL_DIR
  if (typeof installDir === 'string' && installDir.length > 0) {
    // The CLI installs as <root>/node_modules/@deepseek-ai/dsh; the adapter is
    // its sibling. Also accept a DSH home whose node_modules holds the adapter.
    candidates.push(join(installDir, '..', 'dsh-llm-pi-ai', 'lib', 'provider-row.js'))
    candidates.push(join(installDir, 'node_modules', '@deepseek-ai', 'dsh-llm-pi-ai', 'lib', 'provider-row.js'))
  }
  const resources = [process.resourcesPath, join(dirname(process.execPath), 'resources')]
  for (const base of resources) {
    if (typeof base === 'string' && base.length > 0) {
      candidates.push(join(base, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-llm-pi-ai', 'lib', 'provider-row.js'))
    }
  }
  return [...new Set(candidates)]
}

async function loadProviderConfig() {
  try {
    const module = await import('@deepseek-ai/dsh-llm-pi-ai/provider')
    if (module?.Config !== undefined) return module.Config
  } catch (firstError) {
    // Some module loaders do not apply DSH's linked-peer routing to a freshly
    // reloaded workspace plugin. Fall back to the host installation's copy.
    for (const candidate of providerSchemaCandidates()) {
      if (!existsSync(candidate)) continue
      try {
        const module = await import(pathToFileURL(candidate).href)
        if (module?.Config !== undefined) return module.Config
      } catch {
        // Try the next candidate.
      }
    }
    throw firstError
  }
  throw new Error('@deepseek-ai/dsh-llm-pi-ai/provider exported no Config schema')
}

let PiAiProviderConfig
let providerSchemaError
try {
  PiAiProviderConfig = await loadProviderConfig()
} catch (error) {
  PiAiProviderConfig = undefined
  providerSchemaError = error
}
export const Config = PiAiProviderConfig

// DSH's credentials package is the authority when it resolves (it reads the
// mounted credentials service, or the launch environment when none is mounted).
// The import stays optional so a profile launched through a module loader that
// cannot resolve host peers still boots with the same local rules.
let credentialsApi
try {
  credentialsApi = await import('@deepseek-ai/dsh-credentials')
} catch {
  credentialsApi = undefined
}

const CREDENTIAL_REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
const LEGAL_API_KEY_PATTERN = /^[\x21-\x7E]+$/

function credentialRefOf(value) {
  if (typeof credentialsApi?.credentialRef === 'function') return credentialsApi.credentialRef(value)
  if (!CREDENTIAL_REF_PATTERN.test(value)) throw new TypeError(`invalid credential ref "${value}"`)
  return value
}

function normalizeApiKeyOf(raw) {
  if (typeof credentialsApi?.normalizeApiKey === 'function') return credentialsApi.normalizeApiKey(raw)
  const value = String(raw).trim()
  if (value.length === 0) return { ok: false, reason: 'empty' }
  if (!LEGAL_API_KEY_PATTERN.test(value)) return { ok: false, reason: 'illegalCharacters' }
  return { ok: true, value }
}

async function resolveCredentialValue(context, ref) {
  if (typeof credentialsApi?.resolveCredentialRef === 'function') {
    return credentialsApi.resolveCredentialRef(context, ref)
  }
  const credentials = context.get('credentials')
  // A mounted service is authoritative, including when it reports no value.
  if (credentials !== undefined) return (await credentials.resolve(ref))?.value
  const ambient = process.env[ref]
  return ambient === undefined || ambient.length === 0 ? undefined : ambient
}

function unwrap(value) {
  return value !== null && typeof value === 'object' && typeof value.get === 'function' ? value.get() : value
}

function text(value, fallback) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback
}

function positiveInteger(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function defaultMaxTokensOf(raw) {
  const configured = positiveInteger(unwrap(raw.defaultMaxTokens)) ?? DEFAULT_MODEL_MAX_TOKENS
  return Math.min(configured, DEFAULT_MODEL_MAX_TOKENS)
}

function optionsOf(config, provider) {
  const raw = config !== null && typeof config === 'object' ? config : {}
  const baseURL = text(unwrap(raw.baseURL), DEFAULT_BASE_URL).replace(/\/+$/u, '')
  return {
    provider,
    displayName: text(unwrap(raw.displayName), DEFAULT_DISPLAY_NAME),
    apiKeyEnv: text(unwrap(raw.apiKeyEnv), DEFAULT_API_KEY_ENV),
    baseURL,
    modelsURL: DEFAULT_MODELS_URL,
    usageURL: DEFAULT_USAGE_URL,
    timeoutMs: 15_000,
    defaultMaxTokens: defaultMaxTokensOf(raw),
    defaultContextWindow: positiveInteger(unwrap(raw.defaultContextWindow)) ?? DEFAULT_MODEL_CONTEXT_WINDOW,
  }
}

function errorMessage(error) {
  if (error instanceof OpenCodeHttpError) {
    if (error.status === 401) return `${error.message}（API key 无效或已过期）`
    if (error.status === 403) return `${error.message}（该 key 没有 OpenCode Go 订阅权限）`
    if (error.status === 429) return `${error.message}（请求过于频繁，请稍后再试）`
    return error.message
  }
  return error instanceof Error ? error.message : String(error)
}

/**
 * Host half of the OpenCode Go bundle: one pi-ai provider route whose catalog
 * follows the live OpenCode list, a per-session OpenCode header, agent tools,
 * and the panel API for refreshing the list and reading plan usage.
 */
export function apply(ctx, config) {
  const route = text(unwrap(config?.provider), DEFAULT_PROVIDER)
  const options = () => optionsOf(config, route)
  // The Models page addresses a provider row by its Loader entry id; expose it
  // to the panel so settings writes survive a renamed row.
  const settingsNamespace = (() => {
    try {
      const id = ctx.fiber?.entry?.options?.id
      return typeof id === 'string' && id.length > 0 ? id : route
    } catch {
      return route
    }
  })()
  const cacheFile = modelCachePath()
  const preferencesFile = preferencesPath()
  const ledgerFile = usageLedgerPath()
  let ledger = readUsageLedgerSync(ledgerFile) ?? emptyLedger()
  let ledgerWrite = Promise.resolve()
  let ledgerTimer
  const LEDGER_WRITE_DELAY_MS = 5000
  // Without a settings schema the Models page cannot render a provider row,
  // so taking over the route would make it disappear from Settings. In that
  // case leave the existing route (if any) alone and still offer the header,
  // usage, and model-list reads.
  const ownsRoute = Config !== undefined
  const state = {
    models: [],
    meta: {},
    lastRefreshAt: undefined,
    lastError: undefined,
    registration: undefined,
    fromCache: false,
  }
  let disposed = false
  let refreshing

  ctx.effect(() => () => {
    disposed = true
    flushLedger()
  })

  const queueLedgerWrite = () => {
    const snapshot = ledger
    ledgerWrite = ledgerWrite.then(() => writeUsageLedger(ledgerFile, snapshot)).catch(() => {})
  }

  const flushLedger = () => {
    if (ledgerTimer !== undefined) {
      clearTimeout(ledgerTimer)
      ledgerTimer = undefined
    }
    queueLedgerWrite()
  }

  // Coalesce bursts of model calls into one atomic write five seconds after
  // the last ledger change.
  // In-memory state and the panel APIs already reflect every call immediately.
  const persistLedger = () => {
    if (ledgerTimer !== undefined) clearTimeout(ledgerTimer)
    ledgerTimer = setTimeout(() => {
      ledgerTimer = undefined
      queueLedgerWrite()
    }, LEDGER_WRITE_DELAY_MS)
    ledgerTimer.unref?.()
  }

  const recordUsage = (model, usage, at) => {
    const pricing = state.meta?.[model]?.pricing
    const cost = estimateUsageCost(pricing, usage, at)
    const next = recordModelUsage(ledger, { model, usage, cost }, at)
    if (next !== ledger) {
      ledger = next
      persistLedger()
    }
  }

  const resolveApiKey = async () => {
    const { apiKeyEnv } = options()
    let ref
    try {
      ref = credentialRefOf(apiKeyEnv)
    } catch {
      throw new Error(`凭据引用 "${apiKeyEnv}" 不是合法的环境变量名`)
    }
    const raw = await resolveCredentialValue(ctx, ref)
    if (raw === undefined) return undefined
    const checked = normalizeApiKeyOf(raw)
    if (!checked.ok) {
      throw new Error(checked.reason === 'empty'
        ? `凭据 ${apiKeyEnv} 的值为空`
        : `凭据 ${apiKeyEnv} 含有不能用于 HTTP 请求头的字符，请检查是否复制了多余内容`)
    }
    return checked.value
  }

  const resolveApiKeyForModels = async () => {
    try {
      const apiKey = await resolveApiKey()
      return { apiKey }
    } catch (error) {
      // A malformed key cannot authenticate the models request, but the public
      // catalog is still readable. Surface the problem as a refresh warning.
      return { apiKey: undefined, warning: errorMessage(error) }
    }
  }

  const readModels = async (apiKey, signal) => {
    const current = options()
    const read = async url => fetchJson(url, { apiKey, signal, timeoutMs: current.timeoutMs })
    try {
      return await read(current.modelsURL)
    } catch (error) {
      if (error instanceof OpenCodeHttpError && error.status === 404 && current.modelsURL !== FALLBACK_MODELS_URL) {
        return read(FALLBACK_MODELS_URL)
      }
      throw error
    }
  }

  const doRefresh = async reason => {
    const current = options()
    const resolved = await resolveApiKeyForModels()
    const apiKey = resolved.apiKey
    let warning = resolved.warning === undefined
      ? undefined
      : `API key 不可用（${resolved.warning}），已改为显示公开模型列表`
    let payload
    try {
      payload = await readModels(apiKey)
    } catch (error) {
      if (apiKey !== undefined && error instanceof OpenCodeHttpError
        && (error.status === 401 || error.status === 403)) {
        payload = await readModels(undefined)
        warning = 'API key 未能读取工作区模型，已改为显示公开模型列表'
      } else {
        throw error
      }
    }
    const { models, meta } = catalogFromPayload(payload)
    if (models.length === 0) throw new Error('OpenCode 模型列表为空，或没有可用的聊天模型')
    if (disposed) throw new Error('插件已卸载')
    if (!ownsRoute) {
      const reason = providerSchemaError instanceof Error ? `：${providerSchemaError.message}` : ''
      throw new Error(`pi-ai provider schema 未加载${reason}；未接管模型路由，模型设置页保持原有配置`)
    }
    const previous = state.models
    const diff = modelDiff(previous, models)
    const profile = providerProfile(models, current)
    if (state.registration === undefined) {
      state.registration = ctx.piAiProviders.register(route, profile)
    } else {
      state.registration.replace(profile)
    }
    state.models = models
    state.meta = meta
    state.lastRefreshAt = new Date().toISOString()
    state.lastError = undefined
    state.fromCache = false
    void writeModelCache(cacheFile, { provider: route, fetchedAt: state.lastRefreshAt, models, meta })
    ctx.emit('llm/models-updated', route)
    ctx.logger.debug(`opencode-go: refreshed ${models.length} models (${reason})`)
    return {
      ok: true,
      provider: route,
      modelCount: models.length,
      ...diff,
      fetchedAt: state.lastRefreshAt,
      ...(warning === undefined ? {} : { warning }),
    }
  }

  const refreshModels = reason => {
    if (refreshing !== undefined) return refreshing
    refreshing = doRefresh(reason)
      .catch(error => {
        state.lastError = errorMessage(error)
        throw error
      })
      .finally(() => { refreshing = undefined })
    return refreshing
  }

  const readUsage = async signal => {
    const current = options()
    const apiKey = await resolveApiKey()
    if (apiKey === undefined) {
      throw new Error(`未配置 ${current.apiKeyEnv}；请先在 设置 → 模型 中为 ${route} 保存 API key`)
    }
    const read = async url => fetchJson(url, { apiKey, signal, timeoutMs: current.timeoutMs })
    let payload
    try {
      payload = await read(current.usageURL)
    } catch (error) {
      if (error instanceof OpenCodeHttpError && error.status === 404 && current.usageURL !== FALLBACK_USAGE_URL) {
        payload = await read(FALLBACK_USAGE_URL)
      } else {
        throw error
      }
    }
    const usage = usageFromPayload(payload)
    const now = new Date()
    const synced = syncLedgerPeriod(rollLedgerIfExpired(ledger, now), usage.monthly?.resetsAt, now)
    if (synced !== ledger) {
      ledger = synced
      persistLedger()
    }
    return {
      ok: true,
      provider: route,
      fetchedAt: now.toISOString(),
      usage,
      ledger,
    }
  }

  const writeJson = (res, status, value) => {
    const body = JSON.stringify(value)
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(body)
  }

  const readRequestBody = async (req, limit = 4096) => {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      size += buffer.length
      if (size > limit) throw new Error('request body too large')
      chunks.push(buffer)
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim()
    return raw.length === 0 ? undefined : JSON.parse(raw)
  }

  const stateView = async () => {
    const current = options()
    let keyConfigured = false
    try {
      keyConfigured = (await resolveApiKey()) !== undefined
    } catch {
      keyConfigured = false
    }
    return {
      ok: true,
      provider: route,
      settingsNs: settingsNamespace,
      displayName: current.displayName,
      apiKeyEnv: current.apiKeyEnv,
      baseURL: current.baseURL,
      modelsURL: current.modelsURL,
      usageURL: current.usageURL,
      keyConfigured,
      modelCount: state.models.length,
      models: state.models.map(model => ({ ...model, ...(state.meta[model.id] ?? {}) })),
      lastRefreshAt: state.lastRefreshAt,
      lastError: state.lastError,
      modelsFromCache: state.fromCache === true,
      sidebarEntry: (await readSidebarPreference(preferencesFile)) ?? true,
      ledger,
    }
  }

  const apiRoutes = [
    {
      kind: 'exact',
      path: '/opencode-go/api/state',
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        try {
          writeJson(res, 200, await stateView())
        } catch (error) {
          writeJson(res, 500, { ok: false, error: errorMessage(error) })
        }
      },
    },
    {
      kind: 'exact',
      path: '/opencode-go/api/refresh',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        try {
          writeJson(res, 200, await refreshModels('page'))
        } catch (error) {
          writeJson(res, 200, { ok: false, error: errorMessage(error) })
        }
      },
    },
    {
      kind: 'exact',
      path: '/opencode-go/api/usage',
      handler: async (req, res, peer) => {
        if (req.method !== 'GET') {
          writeJson(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        try {
          writeJson(res, 200, await readUsage(peer?.signal))
        } catch (error) {
          writeJson(res, 200, { ok: false, error: errorMessage(error) })
        }
      },
    },
    {
      kind: 'exact',
      path: '/opencode-go/api/preferences',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          const stored = await readSidebarPreference(preferencesFile)
          writeJson(res, 200, { ok: true, ...(stored === undefined ? {} : { sidebarEntry: stored }) })
          return
        }
        if (req.method !== 'POST') {
          writeJson(res, 405, { ok: false, error: 'method not allowed' })
          return
        }
        let body
        try {
          body = await readRequestBody(req)
        } catch {
          writeJson(res, 400, { ok: false, error: 'invalid JSON body' })
          return
        }
        if (typeof body?.sidebarEntry !== 'boolean') {
          writeJson(res, 400, { ok: false, error: 'sidebarEntry must be a boolean' })
          return
        }
        const saved = await writeSidebarPreference(preferencesFile, body.sidebarEntry)
        if (!saved) {
          writeJson(res, 500, { ok: false, error: '无法保存偏好设置' })
          return
        }
        writeJson(res, 200, { ok: true, sidebarEntry: body.sidebarEntry })
      },
    },
  ]

  // A catalog route can register before the first live refresh; a route pi-ai
  // does not ship cannot, so it waits for the fetched model list instead.
  if (ownsRoute) {
    try {
      state.registration = ctx.piAiProviders.register(route, providerProfile([], options()))
    } catch (error) {
      ctx.logger.debug(`opencode-go: waiting for the live catalog before registering ${route}`)
      ctx.logger.debug(error)
    }
  }

  // Feed the session id OpenCode uses for routing and prompt caching. This is
  // scoped to our own route and only fills a header nobody else supplied.
  ctx.on('llm-pi-ai/request-headers', (request, headers, next) => {
    if (request.provider === route && isOpenCodeUrl(request.baseURL)
      && !headers.has('x-opencode-session')) {
      headers.set('x-opencode-session', request.sessionId === undefined ? 'dsh-opencode-go' : String(request.sessionId))
    }
    return next()
  })

  // Estimate per-model spending from the token usage of every call on our
  // route, including retries and auxiliary requests. Other providers' streams
  // pass through untouched.
  ctx.on('llm/stream', (options, next) => {
    if (options?.provider !== route) return next()
    return (async function* () {
      let lastUsage
      try {
        for await (const chunk of next()) {
          if (chunk?.type === 'usage' && chunk.usage !== undefined) lastUsage = chunk.usage
          yield chunk
        }
      } finally {
        if (lastUsage !== undefined) {
          try {
            recordUsage(options.model, lastUsage, new Date())
          } catch (error) {
            ctx.logger.warn(`opencode-go: could not record model usage: ${errorMessage(error)}`)
          }
        }
      }
    })()
  })

  ctx.on('credentials/reference-updated', () => {
    void refreshModels('credential').catch(error => {
      ctx.logger.warn(`opencode-go: refresh after a credential change failed: ${errorMessage(error)}`)
    })
  })

  // Provider-row fields are volatile. Reapply the profile when one changes so a
  // new credential reference or endpoint reaches the running route.
  ctx.on('loader/volatile-update', () => {
    if (!ownsRoute || state.registration === undefined || state.models.length === 0) return
    try {
      state.registration.replace(providerProfile(state.models, options()))
    } catch (error) {
      ctx.logger.warn(`opencode-go: could not apply a configuration change: ${errorMessage(error)}`)
    }
  })

  const refreshTool = {
    name: 'opencode_go_refresh_models',
    description: 'Refresh the OpenCode Go model catalog from opencode.ai and apply it to the opencode-go provider route immediately.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          provider: { type: 'string' },
          modelCount: { type: 'number' },
          added: { type: 'number' },
          removed: { type: 'number' },
          updated: { type: 'number' },
          fetchedAt: { type: 'string' },
          warning: { type: 'string' },
          error: { type: 'string' },
        },
        required: ['ok'],
      },
      render(_args, value) {
        if (value?.ok !== true) return [{ type: 'text', text: `OpenCode Go 模型刷新失败：${value?.error ?? '未知错误'}` }]
        const warning = value.warning === undefined ? '' : `\n注意：${value.warning}`
        return [{
          type: 'text',
          text: `OpenCode Go 模型已刷新：${value.modelCount} 个（新增 ${value.added}，更新 ${value.updated}，移除 ${value.removed}）${warning}`,
        }]
      },
    },
    async execute(_args, exec) {
      try {
        return await refreshModels('tool')
      } catch (error) {
        return { ok: false, error: errorMessage(error) }
      }
    },
  }

  const usageTool = {
    name: 'opencode_go_usage',
    description: 'Read OpenCode Go subscription usage for the 5-hour, weekly and monthly allowance windows. Requires the configured OpenCode Go API key.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          provider: { type: 'string' },
          fetchedAt: { type: 'string' },
          usage: { type: 'object', additionalProperties: true },
          error: { type: 'string' },
        },
        required: ['ok'],
      },
      render(_args, value) {
        if (value?.ok !== true) return [{ type: 'text', text: `OpenCode Go 额度查询失败：${value?.error ?? '未知错误'}` }]
        return [{ type: 'text', text: formatUsage(value.usage) }]
      },
    },
    async execute(_args, exec) {
      try {
        return await readUsage(exec.signal)
      } catch (error) {
        return { ok: false, error: errorMessage(error) }
      }
    },
  }

  ctx.inject(['tools'], child => {
    child.effect(() => {
      const disposers = []
      for (const tool of [refreshTool, usageTool]) {
        try {
          disposers.push(child.tools.register(tool))
        } catch (error) {
          ctx.logger.warn(`opencode-go: could not register the ${tool.name} tool: ${errorMessage(error)}`)
        }
      }
      return () => {
        for (const dispose of disposers.reverse()) dispose()
      }
    })
  })
  // The bundle page reads and drives the same Host operations the tools use.
  ctx.inject(['webServer'], child => {
    for (const route of apiRoutes) {
      child.effect(() => {
        try {
          return child.webServer.register(route)
        } catch (error) {
          ctx.logger.warn(`opencode-go: could not register ${route.path}: ${errorMessage(error)}`)
          return () => {}
        }
      })
    }
  })

  // Use the last good catalog immediately when it exists, then refresh in the
  // background. A failed refresh leaves the cached models serving.
  const startup = async () => {
    const cached = await readModelCache(cacheFile)
    if (!disposed && cached !== undefined && state.models.length === 0) {
      state.models = cached.models
      state.meta = cached.meta ?? {}
      state.lastRefreshAt = cached.fetchedAt
      state.fromCache = true
      if (ownsRoute && state.registration !== undefined) {
        try {
          state.registration.replace(providerProfile(cached.models, options()))
          ctx.emit('llm/models-updated', route)
        } catch (error) {
          ctx.logger.warn(`opencode-go: could not apply the cached model catalog: ${errorMessage(error)}`)
        }
      }
    }
    try {
      await refreshModels('startup')
    } catch (error) {
      ctx.logger.warn(`opencode-go: startup model refresh failed: ${errorMessage(error)}`)
    }
    // Best-effort billing-period sync so the cost ledger knows the monthly
    // reset date even when the page has not been opened in this process.
    try {
      await readUsage()
    } catch (error) {
      ctx.logger.debug(`opencode-go: startup usage sync skipped: ${errorMessage(error)}`)
    }
  }
  void startup()
}
