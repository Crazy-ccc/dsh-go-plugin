/**
 * Host smoke test: run apply() against a fake Cordis context and a fake
 * OpenCode endpoint. A Node module hook supplies the provider schema so the
 * main route-ownership path runs even without a DSH installation.
 */
import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { join } from 'node:path'

const fixture = new URL('./fixtures/provider-schema.js', import.meta.url)
const credentialsFixture = new URL('./fixtures/credentials.js', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@deepseek-ai/dsh-llm-pi-ai/provider') {
      return { url: fixture.href, shortCircuit: true }
    }
    if (specifier === '@deepseek-ai/dsh-credentials') {
      return { url: credentialsFixture.href, shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
})

const home = await mkdtemp(join(process.cwd(), '.smoke-home-'))
process.env.DSH_HOME = home
let exitCode = 0

function makeContext(credentialValue = 'test-key') {
  const resources = {
    registeredProfiles: [],
    tools: new Map(),
    commands: new Map(),
    listeners: new Map(),
    emitted: [],
    routes: new Map(),
    warnings: [],
  }
  const credentials = {
    async resolve(ref) {
      return ref === 'OPENCODE_GO_API_KEY' && credentialValue != null
        ? { value: credentialValue }
        : undefined
    },
  }
  const ctx = {
    fiber: { entry: { options: { id: 'opencode-test-row' } } },
    effect(callback) {
      const disposer = callback()
      return typeof disposer === 'function' ? disposer : () => {}
    },
    get(service) {
      return service === 'credentials' ? credentials : undefined
    },
    inject(_dependencies, callback) {
      callback(ctx)
    },
    on(event, listener) {
      const list = resources.listeners.get(event) ?? []
      list.push(listener)
      resources.listeners.set(event, list)
      return () => {}
    },
    emit(event, ...args) {
      resources.emitted.push([event, ...args])
    },
    logger: {
      debug() {},
      info() {},
      warn(...args) { resources.warnings.push(args.join(' ')) },
      error() {},
    },
    piAiProviders: {
      register(provider, profile) {
        const record = { provider, profile }
        resources.registeredProfiles.push(record)
        const handle = () => {}
        handle.replace = next => { record.profile = next }
        return handle
      },
    },
    tools: {
      register(tool) {
        resources.tools.set(tool.name, tool)
        return () => resources.tools.delete(tool.name)
      },
    },
    commands: {
      register(command) {
        resources.commands.set(command.name, command)
        return () => resources.commands.delete(command.name)
      },
    },
    webServer: {
      register(route) {
        resources.routes.set(route.path, route)
        return () => resources.routes.delete(route.path)
      },
    },
  }
  return { ctx, resources }
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    async text() { return JSON.stringify(body) },
  }
}

const modelPayload = {
  object: 'list',
  data: [
    {
      id: 'deepseek-v4.1-flash',
      type: 'chat',
      name: 'DeepSeek V4.1 Flash',
      modalities: { input: ['text', 'image/png'] },
      capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['low', 'high', 'max'] } },
      limit: { context: 1_000_000, output: 384_000 },
      recommended_api: 'chat-completions',
      go: {
        monthly_usage: { go: 100, 'go-plus': 200, 'go-teams': 105 },
        training: false,
        zdr: true,
        limited_regions: false,
        featured: true,
      },
      cost: {
        text: {
          input: { price: 0.15, cache: { read: 0.003 } },
          output: { price: 0.6 },
        },
        multipliers: [{
          when: {
            utc_days: { in: ['mon', 'tue', 'wed', 'thu', 'fri'] },
            any: [
              { all: [{ utc_hours: { gte: '01:00' } }, { utc_hours: { lt: '04:00' } }] },
              { all: [{ utc_hours: { gte: '06:00' } }, { utc_hours: { lt: '10:00' } }] },
            ],
          },
          factor: 2,
        }],
      },
    },
    {
      id: 'free-contributor',
      type: 'chat',
      name: 'Free Contributor',
      modalities: { input: ['text'] },
      capabilities: { tools: { supported: true }, reasoning: { supported: false } },
      limit: { context: 262_144, output: 65_536 },
      recommended_api: 'responses',
      go: {
        monthly_usage: null,
        training: true,
        zdr: false,
        limited_regions: true,
        featured: false,
      },
      cost: {
        text: {
          input: { price: 0, cache: { read: 0 } },
          output: { price: 0 },
        },
      },
    },
    { id: 'decision', type: 'decision' },
  ],
}
const usagePayload = {
  usage: {
    rolling: { status: 'ok', percent: 30, resetsAt: '2027-01-01T15:00:00.000Z' },
    weekly: { status: 'rate-limited', percent: 100, resetsAt: '2027-01-04T00:00:00.000Z' },
    monthly: { status: 'ok', percent: 50, resetsAt: '2027-01-01T00:00:00.000Z' },
  },
}
const onlineFetch = async (url, init) => {
  if (String(url).includes('/usage')) {
    assert.match(init.headers.authorization, /^Bearer test-key$/)
    return jsonResponse(200, usagePayload)
  }
  return jsonResponse(200, modelPayload)
}

async function waitFor(predicate, label, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await predicate()) return
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  throw new Error(`timed out waiting for ${label}`)
}

async function callRoute(resources, path, method = 'GET', rawBody) {
  const route = resources.routes.get(path)
  assert.notEqual(route, undefined, `route ${path} is registered`)
  let body = ''
  const res = {
    statusCode: 0,
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(chunk) { body += chunk ?? '' },
  }
  const req = {
    method,
    async *[Symbol.asyncIterator]() {
      if (rawBody !== undefined) yield Buffer.from(rawBody)
    },
  }
  await route.handler(req, res)
  return { status: res.statusCode, headers: res.headers, body: JSON.parse(body) }
}

async function main() {
  const { apply, inject, name, Config } = await import('../index.js')
  assert.equal(name, 'opencode-go')
  assert.deepEqual(inject, ['piAiProviders'])
  // The package entrypoint is what DSH imports; Config must be exported there
  // or Settings → Models cannot project the provider row.
  assert.equal(typeof Config, 'function')
  assert.equal(Config?.['~standard']?.vendor, 'schemastery')

  globalThis.fetch = onlineFetch
  const first = makeContext()
  apply(first.ctx, {})
  await waitFor(
    () => first.resources.emitted.some(([event, provider]) => event === 'llm/models-updated' && provider === 'opencode-go'),
    'initial live refresh',
  )
  await waitFor(async () => {
    try {
      await access(join(home, 'cache', 'opencode-go', 'models.json'))
      return true
    } catch {
      return false
    }
  }, 'model cache file')

  // Main path: the provider schema loaded, so the route was registered and
  // replaced with the live catalog.
  assert.equal(first.resources.registeredProfiles.length, 1)
  const live = first.resources.registeredProfiles[0]
  assert.equal(live.provider, 'opencode-go')
  assert.equal(live.profile.models.length, 2)
  assert.equal(live.profile.models[0].reasoningEfforts.high, 'high')
  assert.equal(Object.hasOwn(live.profile.models[0], 'maxTokens'), false)
  assert.equal(Object.hasOwn(live.profile.models[0], 'monthlyUsage'), false)
  assert.equal(Object.hasOwn(live.profile.models[0], 'outputLimit'), false)
  assert.equal(live.profile.defaultMaxTokens, 32_768)
  assert.equal(live.profile.baseURL, 'https://opencode.ai/inference/go/openai/v1')
  assert.equal(first.resources.commands.size, 0)

  // Session header: scoped to our route and OpenCode hosts, never overwriting
  // an existing value.
  const headerListener = first.resources.listeners.get('llm-pi-ai/request-headers')[0]
  const withSession = new Headers()
  headerListener({ provider: 'opencode-go', baseURL: 'https://opencode.ai/inference/go/openai/v1', sessionId: 'session-123' }, withSession, () => withSession)
  assert.equal(withSession.get('x-opencode-session'), 'session-123')
  const preset = new Headers({ 'x-opencode-session': 'preset' })
  headerListener({ provider: 'opencode-go', baseURL: 'https://opencode.ai/inference/go/openai/v1', sessionId: 'session-123' }, preset, () => preset)
  assert.equal(preset.get('x-opencode-session'), 'preset')
  const otherProvider = new Headers()
  headerListener({ provider: 'deepseek-official', baseURL: 'https://opencode.ai/inference/go/openai/v1', sessionId: 'session-123' }, otherProvider, () => otherProvider)
  assert.equal(otherProvider.has('x-opencode-session'), false)
  const foreignHost = new Headers()
  headerListener({ provider: 'opencode-go', baseURL: 'https://example.test/v1', sessionId: 'session-123' }, foreignHost, () => foreignHost)
  assert.equal(foreignHost.has('x-opencode-session'), false)
  const withoutSession = new Headers()
  headerListener({ provider: 'opencode-go', baseURL: 'https://opencode.ai/inference/go/openai/v1' }, withoutSession, () => withoutSession)
  assert.equal(withoutSession.get('x-opencode-session'), 'dsh-opencode-go')

  const usageTool = await first.resources.tools.get('opencode_go_usage').execute({}, { signal: undefined })
  assert.equal(usageTool.ok, true)
  assert.equal(usageTool.usage.monthly.percent, 50)
  const rendered = first.resources.tools.get('opencode_go_usage').output.render({}, usageTool)
  assert.match(rendered[0].text, /本月：已用 50%/)

  // A wrong key falls back to the public model list with a warning.
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/usage')) return jsonResponse(200, usagePayload)
    if (init.headers.authorization !== undefined) return jsonResponse(401, { error: { message: 'invalid key' } })
    return jsonResponse(200, modelPayload)
  }
  const refreshTool = await first.resources.tools.get('opencode_go_refresh_models').execute({}, { signal: undefined })
  assert.equal(refreshTool.ok, true)
  assert.match(refreshTool.warning, /改为显示公开模型/)
  globalThis.fetch = onlineFetch

  const stateRoute = await callRoute(first.resources, '/opencode-go/api/state')
  assert.equal(stateRoute.status, 200)
  assert.equal(stateRoute.body.ok, true)
  assert.equal(stateRoute.body.apiKeyEnv, 'OPENCODE_GO_API_KEY')
  assert.equal(stateRoute.body.keyConfigured, true)
  assert.equal(stateRoute.body.settingsNs, 'opencode-test-row')
  assert.equal(stateRoute.body.modelCount, 2)
  assert.equal(stateRoute.body.modelsFromCache, false)
  assert.equal(stateRoute.body.sidebarEntry, true)
  const liveModels = stateRoute.body.models
  assert.deepEqual(liveModels[0].monthlyUsage, { go: 100, goPlus: 200, goTeams: 105 })
  assert.equal(liveModels[0].outputLimit, 384_000)
  assert.equal(liveModels[0].nativeApi, 'chat-completions')
  assert.equal(liveModels[0].zdr, true)
  assert.equal(liveModels[0].training, false)
  assert.equal(liveModels[0].limitedRegions, false)
  assert.equal(liveModels[0].featured, true)
  assert.equal(liveModels[1].monthlyUsage, null)
  assert.equal(liveModels[1].training, true)
  assert.equal(liveModels[1].limitedRegions, true)
  assert.equal(liveModels[1].nativeApi, 'responses')
  assert.equal(liveModels[0].pricing.input.price, 0.15)
  assert.equal(liveModels[0].pricing.input.cacheRead, 0.003)
  assert.equal(liveModels[0].pricing.output.price, 0.6)
  assert.equal(liveModels[0].pricing.multipliers.length, 1)
  assert.deepEqual(liveModels[1].pricing, { input: { price: 0, cacheRead: 0 }, output: { price: 0 } })

  // Every stream on our route is observed for token usage; foreign providers
  // and chunks pass through untouched.
  const streamListener = first.resources.listeners.get('llm/stream')[0]
  assert.equal(typeof streamListener, 'function')
  const usageChunks = [
    { type: 'text-delta', index: 0, text: 'hi' },
    { type: 'usage', usage: { inputTokens: 1000, outputTokens: 2000, cacheReadTokens: 5000, cacheWriteTokens: 1000 } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const observed = []
  for await (const chunk of streamListener(
    { provider: 'opencode-go', model: 'deepseek-v4.1-flash' },
    () => (async function* () { yield* usageChunks })(),
  )) observed.push(chunk)
  assert.deepEqual(observed, usageChunks)
  let foreignNextCalled = false
  for await (const chunk of streamListener(
    { provider: 'deepseek-official', model: 'other' },
    () => (async function* () {
      foreignNextCalled = true
      yield { type: 'finish', reason: { kind: 'stop' } }
    })(),
  )) assert.equal(chunk.type, 'finish')
  assert.equal(foreignNextCalled, true)
  const unpricedObserved = []
  for await (const chunk of streamListener(
    { provider: 'opencode-go', model: 'unknown-model' },
    () => (async function* () {
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })(),
  )) unpricedObserved.push(chunk)
  assert.equal(unpricedObserved.length, 2)

  const ledgerState = await callRoute(first.resources, '/opencode-go/api/state')
  const ledger = ledgerState.body.ledger
  assert.equal(ledger.version, 1)
  assert.equal(ledger.totals.requests, 2)
  assert.equal(ledger.totals.unpricedRequests, 1)
  assert.equal(ledger.models['deepseek-v4.1-flash'].requests, 1)
  assert.equal(ledger.models['deepseek-v4.1-flash'].inputTokens, 1000)
  assert.equal(ledger.models['deepseek-v4.1-flash'].outputTokens, 2000)
  assert.equal(ledger.models['deepseek-v4.1-flash'].cacheReadTokens, 5000)
  assert.equal(ledger.models['deepseek-v4.1-flash'].cacheWriteTokens, 1000)
  const baseCost = (1000 * 0.15 + 5000 * 0.003 + 1000 * 0.15 + 2000 * 0.6) / 1_000_000
  assert.ok(ledger.models['deepseek-v4.1-flash'].cost >= baseCost - 1e-12, 'estimated cost covers at least the base price')
  assert.equal(ledger.models['unknown-model'].unpricedRequests, 1)
  assert.equal(ledger.models['unknown-model'].cost, 0)
  assert.equal(ledger.periodEnd, '2027-01-01T00:00:00.000Z')
  await waitFor(async () => {
    try {
      await access(join(home, 'plugin-data', 'opencode-go', 'usage-ledger.json'))
      return true
    } catch {
      return false
    }
  }, 'ledger file', 9000)

  const usageRoute = await callRoute(first.resources, '/opencode-go/api/usage')
  assert.equal(usageRoute.status, 200)
  assert.equal(usageRoute.body.ok, true)
  assert.equal(usageRoute.body.usage.rolling.percent, 30)
  // The first usage refresh records the monthly reset date without losing the
  // usage already collected in this cycle.
  assert.equal(usageRoute.body.ledger.periodEnd, '2027-01-01T00:00:00.000Z')
  assert.equal(usageRoute.body.ledger.totals.requests, 2)
  await waitFor(async () => {
    try {
      const data = JSON.parse(await readFile(join(home, 'plugin-data', 'opencode-go', 'usage-ledger.json'), 'utf8'))
      return data.periodEnd === '2027-01-01T00:00:00.000Z' && data.totals.requests === 2
    } catch {
      return false
    }
  }, 'ledger period persisted', 9000)

  const refreshRoute = await callRoute(first.resources, '/opencode-go/api/refresh', 'POST')
  assert.equal(refreshRoute.status, 200)
  assert.equal(refreshRoute.body.ok, true)

  // Sidebar preference is persisted on the Host.
  const initialPreference = await callRoute(first.resources, '/opencode-go/api/preferences')
  assert.equal(initialPreference.status, 200)
  assert.equal('sidebarEntry' in initialPreference.body, false)
  const savedPreference = await callRoute(first.resources, '/opencode-go/api/preferences', 'POST', JSON.stringify({ sidebarEntry: false }))
  assert.equal(savedPreference.status, 200)
  assert.deepEqual(savedPreference.body, { ok: true, sidebarEntry: false })
  const storedPreference = JSON.parse(await readFile(join(home, 'plugin-data', 'opencode-go', 'settings.json'), 'utf8'))
  assert.equal(storedPreference.sidebarEntry, false)
  const readPreference = await callRoute(first.resources, '/opencode-go/api/preferences')
  assert.deepEqual(readPreference.body, { ok: true, sidebarEntry: false })
  const afterSaveState = await callRoute(first.resources, '/opencode-go/api/state')
  assert.equal(afterSaveState.body.sidebarEntry, false)
  const invalidPreference = await callRoute(first.resources, '/opencode-go/api/preferences', 'POST', JSON.stringify({ sidebarEntry: 'no' }))
  assert.equal(invalidPreference.status, 400)
  const malformedPreference = await callRoute(first.resources, '/opencode-go/api/preferences', 'POST', '{not json')
  assert.equal(malformedPreference.status, 400)

  // Offline startup: the route is rebuilt from the cached catalog and the
  // failed network refresh does not clear it.
  globalThis.fetch = async () => { throw new Error('offline') }
  const offline = makeContext()
  apply(offline.ctx, {})
  await waitFor(
    () => offline.resources.emitted.some(([event, provider]) => event === 'llm/models-updated' && provider === 'opencode-go'),
    'cached catalog applied',
  )
  await waitFor(() => offline.resources.warnings.some(line => line.includes('startup model refresh failed')), 'offline refresh failure')
  assert.equal(offline.resources.registeredProfiles.length, 1)
  assert.equal(offline.resources.registeredProfiles[0].profile.models.length, 2)
  assert.equal(offline.resources.registeredProfiles[0].profile.defaultMaxTokens, 32_768)
  const offlineState = await callRoute(offline.resources, '/opencode-go/api/state')
  assert.equal(offlineState.body.modelsFromCache, true)
  assert.equal(offlineState.body.modelCount, 2)
  assert.match(offlineState.body.lastError, /offline/)
  assert.deepEqual(offlineState.body.models[0].monthlyUsage, { go: 100, goPlus: 200, goTeams: 105 })
  assert.equal(offlineState.body.models[1].monthlyUsage, null)
  assert.equal(offlineState.body.models[0].zdr, true)
  assert.equal(offlineState.body.models[0].pricing.input.price, 0.15)
  assert.equal(offlineState.body.ledger.periodEnd, '2027-01-01T00:00:00.000Z')
  assert.equal(offlineState.body.ledger.totals.requests, 2)

  // A key that cannot be sent in an HTTP header: model refresh falls back to
  // the public list with a warning; usage reports a clear error instead.
  globalThis.fetch = onlineFetch
  const malformedKey = makeContext('bad\nkey')
  apply(malformedKey.ctx, {})
  await waitFor(
    () => malformedKey.resources.emitted.some(([event, provider]) => event === 'llm/models-updated' && provider === 'opencode-go'),
    'malformed-key public refresh',
  )
  const malformedUsage = await malformedKey.resources.tools.get('opencode_go_usage').execute({}, { signal: undefined })
  assert.equal(malformedUsage.ok, false)
  assert.match(malformedUsage.error, /不能用于 HTTP 请求头/)
  const malformedRefresh = await malformedKey.resources.tools.get('opencode_go_refresh_models').execute({}, { signal: undefined })
  assert.equal(malformedRefresh.ok, true)
  assert.match(malformedRefresh.warning, /不能用于 HTTP 请求头/)
  const malformedState = await callRoute(malformedKey.resources, '/opencode-go/api/state')
  assert.equal(malformedState.body.keyConfigured, false)

  // A mounted credentials service is authoritative: DSH's seam does not fall
  // back to the process environment when the store says the reference is unset.
  process.env.OPENCODE_GO_API_KEY = 'env-key-must-not-be-read'
  const ambient = makeContext(null)
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/usage')) {
      assert.equal(init.headers.authorization, undefined, 'process env must not supply the key')
      return jsonResponse(401, { error: { message: 'no key' } })
    }
    return jsonResponse(200, modelPayload)
  }
  apply(ambient.ctx, {})
  await waitFor(
    () => ambient.resources.emitted.some(([event, provider]) => event === 'llm/models-updated' && provider === 'opencode-go'),
    'public refresh without a stored key',
  )
  const ambientUsage = await ambient.resources.tools.get('opencode_go_usage').execute({}, { signal: undefined })
  assert.equal(ambientUsage.ok, false)
  assert.match(ambientUsage.error, /未配置/)
  delete process.env.OPENCODE_GO_API_KEY

  // Padded keys are trimmed silently by normalizeApiKey; a 429 gets a friendly
  // rate-limit explanation from the usage tool.
  globalThis.fetch = onlineFetch
  const paddedKey = makeContext('  test-key  ')
  apply(paddedKey.ctx, {})
  const paddedUsage = await paddedKey.resources.tools.get('opencode_go_usage').execute({}, { signal: undefined })
  assert.equal(paddedUsage.ok, true)
  globalThis.fetch = async url => {
    if (String(url).includes('/usage')) return jsonResponse(429, { error: { message: 'slow down' } })
    return jsonResponse(200, modelPayload)
  }
  const limitedUsage = await paddedKey.resources.tools.get('opencode_go_usage').execute({}, { signal: undefined })
  assert.equal(limitedUsage.ok, false)
  assert.match(limitedUsage.error, /429/)
  assert.match(limitedUsage.error, /请求过于频繁/)
  globalThis.fetch = onlineFetch

  console.log('host smoke test passed')
}

try {
  await main()
} catch (error) {
  exitCode = 1
  throw error
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 })
  process.exitCode = exitCode
}
