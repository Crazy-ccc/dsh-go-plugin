import assert from 'node:assert/strict'
import test from 'node:test'

import {
  catalogFromPayload,
  DEFAULT_MODEL_MAX_TOKENS,
  formatUsage,
  isOpenCodeUrl,
  modelDiff,
  modelsFromPayload,
  providerProfile,
  reasoningEffortsOf,
  sanitizeModelMetadata,
  sanitizeModelProfiles,
  usageFromPayload,
} from '../lib/opencode.js'

const options = {
  provider: 'opencode-go',
  displayName: 'OpenCode Go',
  apiKeyEnv: 'OPENCODE_GO_API_KEY',
  baseURL: 'https://opencode.ai/inference/go/openai/v1',
}

test('keeps chat models and drops decision, embedding, and tool-less entries', () => {
  const models = modelsFromPayload({
    object: 'list',
    data: [
      {
        id: 'chat-one',
        type: 'chat',
        name: 'Chat One',
        modalities: { input: ['text', 'image/png', 'video/mp4'], output: ['text'] },
        capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['none', 'low', 'high'] } },
        limit: { context: 1_000_000, output: 384_000 },
      },
      { id: 'decision-one', type: 'decision' },
      { id: 'embedding-one', type: 'embedding' },
      { id: 'no-tools', type: 'chat', capabilities: { tools: { supported: false } } },
      { id: 'chat-one', type: 'chat', name: 'Duplicate' },
    ],
  })
  assert.equal(models.length, 1)
  assert.deepEqual(models[0], {
    id: 'chat-one',
    name: 'Chat One',
    contextWindow: 1_000_000,
    input: ['text', 'image'],
    reasoningEfforts: { off: 'none', low: 'low', high: 'high' },
  })
  // The list's output limit is a capability, never a forced request default.
  assert.equal(Object.hasOwn(models[0], 'maxTokens'), false)
})

test('maps advertised effort tokens and ignores unknown ones', () => {
  assert.deepEqual(
    reasoningEffortsOf({ supported: true, effort: ['none', 'low', 'medium', 'max', 'ultra'] }),
    { off: 'none', low: 'low', medium: 'medium', max: 'max' },
  )
  assert.deepEqual(
    reasoningEffortsOf({ supported: true, toggle: true }),
    undefined,
  )
  assert.equal(reasoningEffortsOf({ supported: false, effort: ['high'] }), undefined)
})

test('extracts plan metadata beside the pi-ai profiles', () => {
  const { models, meta } = catalogFromPayload({
    data: [
      {
        id: 'paid-one',
        type: 'chat',
        name: 'Paid One',
        modalities: { input: ['text'] },
        capabilities: { tools: { supported: true } },
        limit: { context: 1000, output: 65_536 },
        recommended_api: 'responses',
        go: {
          monthly_usage: { go: 15, 'go-plus': 60, 'go-teams': 20 },
          training: false,
          zdr: true,
          limited_regions: true,
          featured: true,
        },
      },
      {
        id: 'free-one',
        type: 'chat',
        name: 'Free One',
        capabilities: { tools: { supported: true } },
        limit: { context: 1000, output: 4096 },
        go: { monthly_usage: null, training: true, zdr: false, limited_regions: false, featured: false },
      },
      { id: 'decision', type: 'decision', go: { monthly_usage: { go: 10 } } },
    ],
  })
  assert.equal(models.length, 2)
  assert.equal(Object.hasOwn(models[0], 'monthlyUsage'), false)
  assert.equal(Object.hasOwn(models[0], 'outputLimit'), false)
  assert.deepEqual(meta['paid-one'], {
    outputLimit: 65_536,
    nativeApi: 'responses',
    monthlyUsage: { go: 15, goPlus: 60, goTeams: 20 },
    training: false,
    zdr: true,
    limitedRegions: true,
    featured: true,
  })
  assert.deepEqual(meta['free-one'], {
    outputLimit: 4096,
    monthlyUsage: null,
    training: true,
    zdr: false,
    limitedRegions: false,
    featured: false,
  })
  assert.equal(meta.decision, undefined)
})

test('cached metadata accepts its own camelCase allowance keys and rejects junk', () => {
  const models = [{ id: 'm1' }]
  const meta = sanitizeModelMetadata({
    m1: {
      monthlyUsage: { go: 15, goPlus: 60, goTeams: 20, bogus: 1 },
      outputLimit: -1,
      nativeApi: '',
      zdr: 'yes',
      training: true,
    },
    unknown: { outputLimit: 5 },
  }, models)
  assert.deepEqual(meta, {
    m1: { monthlyUsage: { go: 15, goPlus: 60, goTeams: 20 }, training: true },
  })
  assert.deepEqual(sanitizeModelMetadata(undefined, models), {})
})

test('extracts normalized pricing with cache prices, overrides, and peak multipliers', () => {
  const { meta } = catalogFromPayload({
    data: [
      {
        id: 'paid',
        type: 'chat',
        capabilities: { tools: { supported: true } },
        limit: { context: 1_000_000, output: 128_000 },
        cost: {
          text: {
            input: {
              price: 2,
              cache: { read: 0.5, write: { '30m': 0.25, '12h': 0.5 } },
              overrides: [{ when: { context: { gt: 200_000 } }, price: 4, cache: { read: 1 } }],
            },
            output: { price: 6, overrides: [{ when: { context: { gt: 200_000 } }, price: 12 }] },
          },
          multipliers: [
            { when: { utc_days: { in: ['mon'] }, utc_hours: { gte: '01:00', lt: '04:00' } }, factor: 2 },
            { when: {}, factor: 3 },
            { when: { utc_days: { in: ['tue'] } }, factor: -1 },
          ],
        },
      },
      { id: 'free', type: 'chat', capabilities: { tools: { supported: true } }, cost: { text: { input: { price: 0 }, output: { price: 0 } } } },
    ],
  })
  assert.deepEqual(meta.paid.pricing, {
    input: {
      price: 2,
      cacheRead: 0.5,
      // A TTL-keyed cache write uses its lowest published price as a conservative estimate.
      cacheWrite: 0.25,
      overrides: [{ when: { context: { gt: 200_000 } }, price: 4, cacheRead: 1 }],
    },
    output: { price: 6, overrides: [{ when: { context: { gt: 200_000 } }, price: 12 }] },
    multipliers: [{ when: { utc_days: { in: ['mon'] }, utc_hours: { gte: '01:00', lt: '04:00' } }, factor: 2 }],
  })
  assert.deepEqual(meta.free.pricing, { input: { price: 0 }, output: { price: 0 } })
})

test('sanitizes cached pricing and drops rule objects with non-finite prices', () => {
  const meta = sanitizeModelMetadata({
    m1: {
      pricing: {
        input: { price: 1, cacheRead: 0.1, overrides: [{ when: { context: { gt: 1000 } }, price: 2 }, { when: {}, price: 'bad' }] },
        output: { price: -5 },
        multipliers: [{ when: { utc_days: { in: ['mon'] } }, factor: 2 }, { factor: 3 }],
        extra: 'drop',
      },
    },
  }, [{ id: 'm1' }])
  assert.deepEqual(meta.m1.pricing, {
    input: { price: 1, cacheRead: 0.1, overrides: [{ when: { context: { gt: 1000 } }, price: 2 }] },
    output: { price: 0 },
    multipliers: [{ when: { utc_days: { in: ['mon'] } }, factor: 2 }],
  })
})

test('normalizes the three usage windows and formats a report', () => {
  const usage = usageFromPayload({
    usage: {
      rolling: { status: 'ok', percent: 30, resetsAt: '2026-11-21T15:00:00.000Z' },
      weekly: { status: 'rate-limited', percent: 100, resetsAt: '2026-11-23T00:00:00.000Z' },
      monthly: { status: 'ok', percent: 50.4, resetsAt: '2026-12-01T00:00:00.000Z' },
    },
  })
  assert.equal(usage.rolling.percent, 30)
  assert.equal(usage.monthly.percent, 50)
  const report = formatUsage(usage)
  assert.match(report, /5 小时：已用 30%/)
  assert.match(report, /本周：已用 100%（已达上限）/)
  assert.match(report, /本月：已用 50%/)
})

test('rejects a usage response without a known window', () => {
  assert.throws(() => usageFromPayload({ usage: { somethingElse: {} } }), /no recognizable allowance window/)
})

test('builds a chat-completions profile with the OpenCode endpoint and compatibility switches', () => {
  const profile = providerProfile([{ id: 'm', name: 'M', input: ['text'] }], options)
  assert.equal(profile.api, 'openai-completions')
  assert.equal(profile.baseURL, 'https://opencode.ai/inference/go/openai/v1')
  assert.equal(profile.apiKeyEnv, 'OPENCODE_GO_API_KEY')
  assert.equal(profile.compat.thinkingFormat, 'openai')
  assert.equal(profile.compat.supportsReasoningEffort, true)
  assert.equal(profile.models.length, 1)
  assert.equal(profile.models[0].maxTokens, 32_768)
  assert.equal(profile.defaultMaxTokens, DEFAULT_MODEL_MAX_TOKENS)
  assert.equal(profile.defaultMaxTokens, 32_768)
  assert.equal(profile.defaultContextWindow, 200_000)
})

test('caps defaultMaxTokens at the safe ceiling and honors a lower configured value', () => {
  const huge = providerProfile([], { ...options, defaultMaxTokens: 384_000, defaultContextWindow: 1_000_000 })
  assert.equal(huge.defaultMaxTokens, 32_768)
  assert.equal(huge.defaultContextWindow, 1_000_000)
  const lower = providerProfile([], { ...options, defaultMaxTokens: 16_384 })
  assert.equal(lower.defaultMaxTokens, 16_384)
  const lowerWithModel = providerProfile([{ id: 'm', name: 'M', input: ['text'] }], { ...options, defaultMaxTokens: 16_384 })
  assert.equal(lowerWithModel.models[0].maxTokens, 16_384)
})

test('sanitizes cached profiles and drops unknown fields such as an old maxTokens', () => {
  const models = sanitizeModelProfiles([
    {
      id: 'cached-one',
      name: 'Cached One',
      contextWindow: 500_000,
      maxTokens: 384_000,
      input: ['text', 'image', 'video'],
      reasoningEfforts: { off: null, low: 'low', bogus: 'bogus' },
      unknown: true,
    },
    { id: 'cached-one', name: 'Duplicate' },
    { id: '' },
    null,
    { id: 'plain' },
  ])
  assert.deepEqual(models, [
    {
      id: 'cached-one',
      name: 'Cached One',
      contextWindow: 500_000,
      input: ['text', 'image'],
      reasoningEfforts: { off: null, low: 'low' },
    },
    { id: 'plain', name: 'plain', input: ['text'] },
  ])
  assert.deepEqual(sanitizeModelProfiles('not an array'), [])
})

test('serves the installed catalog when no live models are known yet', () => {
  const profile = providerProfile([], options)
  assert.equal(Object.hasOwn(profile, 'models'), false)
})

test('diffs catalogs by id and metadata', () => {
  assert.deepEqual(
    modelDiff(
      [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
      [{ id: 'a', name: 'A' }, { id: 'b', name: 'B2' }, { id: 'd', name: 'D' }],
    ),
    { added: 1, removed: 1, updated: 1 },
  )
})

test('scopes the session header to OpenCode hosts', () => {
  assert.equal(isOpenCodeUrl('https://opencode.ai/inference/go/openai/v1'), true)
  assert.equal(isOpenCodeUrl('https://api.opencode.ai/v1'), true)
  assert.equal(isOpenCodeUrl('https://not-opencode.ai/v1'), false)
  assert.equal(isOpenCodeUrl('not a url'), false)
})
