import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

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
} from '../lib/store.js'
import { emptyLedger, recordModelUsage } from '../lib/cost.js'

const tempDir = await mkdtemp(join(tmpdir(), 'ocg-store-'))
test.after(() => rm(tempDir, { recursive: true, force: true }))

test('writes and reads the model cache under DSH_HOME', async () => {
  const file = modelCachePath(join(tempDir, 'cache-home'))
  assert.match(file, /cache[\\/]opencode-go[\\/]models\.json$/)
  const written = await writeModelCache(file, {
    provider: 'opencode-go',
    fetchedAt: '2026-12-18T00:00:00.000Z',
    models: [{ id: 'm1', name: 'M1', contextWindow: 1000, maxTokens: 999, input: ['text', 'image'] }],
    meta: {
      m1: {
        outputLimit: 500,
        nativeApi: 'responses',
        monthlyUsage: { go: 15, goPlus: 60, goTeams: 20 },
        training: false,
        zdr: true,
        limitedRegions: false,
        featured: true,
        unknown: 'drop me',
      },
      ghost: { outputLimit: 1 },
    },
  })
  assert.equal(written, true)
  const cached = await readModelCache(file)
  assert.equal(cached.fetchedAt, '2026-12-18T00:00:00.000Z')
  assert.equal(cached.provider, 'opencode-go')
  assert.deepEqual(cached.models, [{ id: 'm1', name: 'M1', contextWindow: 1000, input: ['text', 'image'] }])
  assert.deepEqual(cached.meta, {
    m1: {
      outputLimit: 500,
      nativeApi: 'responses',
      monthlyUsage: { go: 15, goPlus: 60, goTeams: 20 },
      training: false,
      zdr: true,
      limitedRegions: false,
      featured: true,
    },
  })
})

test('treats a missing, malformed, or empty cache as absent', async () => {
  assert.equal(await readModelCache(join(tempDir, 'missing.json')), undefined)
  const malformed = join(tempDir, 'malformed.json')
  await writeFile(malformed, '{not json', 'utf8')
  assert.equal(await readModelCache(malformed), undefined)
  const empty = join(tempDir, 'empty.json')
  await writeFile(empty, JSON.stringify({ models: [] }), 'utf8')
  assert.equal(await readModelCache(empty), undefined)
})

test('persists the sidebar preference without losing sibling settings', async () => {
  const file = preferencesPath(join(tempDir, 'prefs-home'))
  assert.equal(await readSidebarPreference(file), undefined)
  assert.equal(await writeSidebarPreference(file, false), true)
  assert.equal(await readSidebarPreference(file), false)
  const stored = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(stored.sidebarEntry, false)
  await writeFile(file, JSON.stringify({ sidebarEntry: false, other: 'keep' }), 'utf8')
  assert.equal(await writeSidebarPreference(file, true), true)
  const merged = JSON.parse(await readFile(file, 'utf8'))
  assert.deepEqual(merged, { sidebarEntry: true, other: 'keep' })
})

test('writes and reads the per-model cost ledger under plugin-data', async () => {
  const file = usageLedgerPath(join(tempDir, 'ledger-home'))
  assert.match(file, /plugin-data[\\/]opencode-go[\\/]usage-ledger\.json$/)
  const at = new Date('2026-12-14T02:00:00Z')
  const ledger = recordModelUsage({ ...emptyLedger(at), periodEnd: '2027-01-01T00:00:00.000Z' }, {
    model: 'm1',
    usage: { inputTokens: 1000, outputTokens: 500 },
    cost: 0.0123,
  }, at)
  assert.equal(await writeUsageLedger(file, ledger), true)
  const restored = readUsageLedgerSync(file)
  assert.equal(restored.periodEnd, '2027-01-01T00:00:00.000Z')
  assert.equal(restored.totals.requests, 1)
  assert.equal(restored.models.m1.cost, 0.0123)
  assert.equal(restored.models.m1.outputTokens, 500)
  assert.equal(readUsageLedgerSync(join(tempDir, 'missing-ledger.json')), undefined)
})
