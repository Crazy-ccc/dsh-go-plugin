import assert from 'node:assert/strict'
import test from 'node:test'

import {
  emptyLedger,
  estimateUsageCost,
  matchesWhen,
  normalizeLedger,
  recordModelUsage,
  rollLedgerIfExpired,
  syncLedgerPeriod,
} from '../lib/cost.js'

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)

test('estimates uncached input, cache read/write, and output using per-million prices', () => {
  const pricing = { input: { price: 0.15, cacheRead: 0.003 }, output: { price: 0.6 } }
  const usage = { inputTokens: 1000, outputTokens: 2000, cacheReadTokens: 5000, cacheWriteTokens: 1000 }
  const expected = (1000 * 0.15 + 5000 * 0.003 + 1000 * 0.15 + 2000 * 0.6) / 1_000_000
  near(estimateUsageCost(pricing, usage, new Date('2026-12-15T12:00:00Z')), expected)
  assert.equal(estimateUsageCost(undefined, usage, new Date()), undefined)
  assert.equal(estimateUsageCost({ input: { price: 0 }, output: { price: 0 } }, usage, new Date()), 0)
})

test('uses cache-write price when published and falls back to the input price otherwise', () => {
  const withWrite = { input: { price: 2, cacheRead: 0.5, cacheWrite: 2.5 }, output: { price: 6 } }
  near(estimateUsageCost(withWrite, { cacheWriteTokens: 1_000_000 }, new Date()), 2.5)
  const withoutWrite = { input: { price: 2, cacheRead: 0.5 }, output: { price: 6 } }
  near(estimateUsageCost(withoutWrite, { cacheReadTokens: 1_000_000 }, new Date()), 0.5)
  near(estimateUsageCost(withoutWrite, { cacheWriteTokens: 1_000_000 }, new Date()), 2)
})

test('applies context-window price overrides when prompt tokens exceed the threshold', () => {
  const pricing = {
    input: {
      price: 2,
      cacheRead: 0.5,
      overrides: [{ when: { context: { gt: 200_000 } }, price: 4, cacheRead: 1 }],
    },
    output: { price: 6, overrides: [{ when: { context: { gt: 200_000 } }, price: 12 }] },
  }
  const at = new Date('2026-12-15T12:00:00Z')
  // 150k uncached + 60k cache read = 210k prompt tokens > 200k.
  const usage = { inputTokens: 150_000, cacheReadTokens: 60_000, outputTokens: 1000 }
  near(estimateUsageCost(pricing, usage, at), (150_000 * 4 + 60_000 * 1 + 1000 * 12) / 1_000_000)
  // Exactly at the threshold does not satisfy `gt`; only input/output base prices apply.
  const atThreshold = { inputTokens: 200_000, outputTokens: 1000 }
  near(estimateUsageCost(pricing, atThreshold, at), (200_000 * 2 + 1000 * 6) / 1_000_000)
})

test('applies peak time multipliers only inside the named UTC weekday/hour windows', () => {
  const pricing = {
    input: { price: 1 },
    output: { price: 2 },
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
  }
  const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000 }
  near(estimateUsageCost(pricing, usage, new Date('2026-12-14T02:00:00Z')), 6) // Monday, first window
  near(estimateUsageCost(pricing, usage, new Date('2026-12-14T04:00:00Z')), 3) // end is exclusive
  near(estimateUsageCost(pricing, usage, new Date('2026-12-14T06:00:00Z')), 6)
  near(estimateUsageCost(pricing, usage, new Date('2026-12-14T09:59:00Z')), 6)
  near(estimateUsageCost(pricing, usage, new Date('2026-12-14T10:00:00Z')), 3)
  near(estimateUsageCost(pricing, usage, new Date('2026-12-19T02:00:00Z')), 3) // Saturday
})

test('condition evaluation fails closed for unknown operators', () => {
  assert.equal(matchesWhen({ utc_days: { in: ['mon'] } }, new Date('2026-12-14T02:00:00Z'), 0), true)
  assert.equal(matchesWhen({ utc_days: { in: ['tue'] } }, new Date('2026-12-14T02:00:00Z'), 0), false)
  assert.equal(matchesWhen({ context: { gte: 100 } }, new Date(), 100), true)
  assert.equal(matchesWhen({ future_dimension: { in: ['x'] } }, new Date(), 0), false)
  assert.equal(matchesWhen({}, new Date(), 0), false)
})

test('accumulates per-model and total usage in the ledger', () => {
  const at = new Date('2026-12-14T02:00:00Z')
  const first = recordModelUsage(emptyLedger(at), {
    model: 'm1',
    usage: { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 200, cacheWriteTokens: 100 },
    cost: 0.0123,
  }, at)
  assert.equal(first.totals.requests, 1)
  near(first.totals.cost, 0.0123)
  assert.equal(first.models.m1.inputTokens, 1000)
  assert.equal(first.models.m1.outputTokens, 500)
  assert.equal(first.models.m1.cacheReadTokens, 200)
  assert.equal(first.models.m1.cacheWriteTokens, 100)
  assert.equal(first.models.m1.lastUsedAt, at.toISOString())

  const second = recordModelUsage(first, {
    model: 'm1',
    usage: { inputTokens: 100, outputTokens: 50 },
    cost: 0.001,
  }, new Date('2026-12-14T03:00:00Z'))
  assert.equal(second.totals.requests, 2)
  near(second.totals.cost, 0.0133)
  assert.equal(second.models.m1.requests, 2)
  assert.equal(second.models.m1.inputTokens, 1100)
  assert.equal(second.models.m1.outputTokens, 550)

  const unpriced = recordModelUsage(second, {
    model: 'm2',
    usage: { inputTokens: 10, outputTokens: 5 },
    cost: undefined,
  }, at)
  assert.equal(unpriced.totals.requests, 3)
  assert.equal(unpriced.totals.unpricedRequests, 1)
  near(unpriced.totals.cost, 0.0133)
  assert.equal(unpriced.models.m2.unpricedRequests, 1)
  assert.equal(unpriced.models.m2.cost, 0)
})

test('rolls to a fresh ledger once the period end has passed', () => {
  const periodEnd = '2027-01-01T00:00:00.000Z'
  let ledger = { ...emptyLedger(new Date('2026-12-01T00:00:00Z')), periodEnd }
  ledger = recordModelUsage(ledger, { model: 'm1', usage: { inputTokens: 10, outputTokens: 5 }, cost: 0.5 }, new Date('2026-12-31T23:59:59Z'))
  assert.equal(ledger.totals.requests, 1)
  assert.equal(rollLedgerIfExpired(ledger, new Date('2026-12-31T23:59:59Z')), ledger)
  const rolled = recordModelUsage(ledger, { model: 'm1', usage: { inputTokens: 2, outputTokens: 1 }, cost: 0.1 }, new Date('2027-01-01T00:00:00.000Z'))
  assert.equal(rolled.totals.requests, 1)
  near(rolled.totals.cost, 0.1)
  assert.equal(rolled.models.m1.inputTokens, 2)
  assert.equal(rolled.periodEnd, undefined)
  assert.equal(rolled.periodStart, '2027-01-01T00:00:00.000Z')
})

test('syncs the ledger period with the monthly allowance reset date', () => {
  const at = new Date('2026-12-14T02:00:00Z')
  const initial = { ...emptyLedger(at), totals: { ...emptyLedger(at).totals, requests: 2, cost: 1.5 } }
  const synced = syncLedgerPeriod(initial, '2027-01-01T00:00:00.000Z', at)
  assert.equal(synced.periodEnd, '2027-01-01T00:00:00.000Z')
  assert.equal(synced.totals.requests, 2)
  assert.equal(syncLedgerPeriod(synced, '2027-01-01T00:00:00.000Z', at), synced)
  // A later end while the current one is still ahead only updates the date.
  const extended = syncLedgerPeriod(synced, '2027-02-01T00:00:00.000Z', new Date('2026-12-20T00:00:00Z'))
  assert.equal(extended.totals.requests, 2)
  assert.equal(extended.periodEnd, '2027-02-01T00:00:00.000Z')
  // The old end passed and upstream reports a later reset: a new billing period.
  const reset = syncLedgerPeriod(synced, '2027-02-01T00:00:00.000Z', new Date('2027-01-02T00:00:00Z'))
  assert.equal(reset.totals.requests, 0)
  assert.equal(reset.totals.cost, 0)
  assert.deepEqual(reset.models, {})
  assert.equal(reset.periodEnd, '2027-02-01T00:00:00.000Z')
  assert.equal(syncLedgerPeriod(initial, 'not-a-date', at), initial)
})

test('normalizes persisted ledgers and rejects non-ledger values', () => {
  assert.equal(normalizeLedger(null), undefined)
  assert.equal(normalizeLedger('nope'), undefined)
  const ledger = normalizeLedger({
    periodStart: 'bad',
    periodEnd: '2027-01-01T00:00:00Z',
    updatedAt: 'bad',
    totals: { requests: 'x', cost: -1, inputTokens: 5, outputTokens: 2.9 },
    models: {
      m1: { requests: 2, cost: 0.5, lastUsedAt: 'bad' },
      bad: null,
    },
  })
  assert.equal(ledger.periodEnd, '2027-01-01T00:00:00.000Z')
  assert.equal(ledger.totals.requests, 0)
  assert.equal(ledger.totals.cost, 0)
  assert.equal(ledger.totals.inputTokens, 5)
  assert.equal(ledger.totals.outputTokens, 2)
  assert.equal(ledger.models.m1.requests, 2)
  assert.equal(ledger.models.m1.cost, 0.5)
  assert.equal('lastUsedAt' in ledger.models.m1, false)
  assert.equal('bad' in ledger.models, false)
})
