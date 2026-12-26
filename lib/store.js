/**
 * Durable Host-side state for the OpenCode Go plugin: the last good model
 * catalog and the sidebar pin preference. Both live under DSH_HOME, never in
 * the profile's cordis.patch.yml. Failures are reported to the caller as
 * `undefined`/`false` so a missing or read-only home never breaks model calls.
 */
import { readFileSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

import { normalizeLedger } from './cost.js'
import { sanitizeModelMetadata, sanitizeModelProfiles } from './opencode.js'

/** Resolve the active DSH home, honoring DSH_HOME when it is set. */
export function dshHome() {
  const configured = process.env.DSH_HOME
  return typeof configured === 'string' && configured.trim().length > 0
    ? configured.trim()
    : join(homedir(), '.dsh')
}

/** Path of the cached model catalog. */
export function modelCachePath(home = dshHome()) {
  return join(home, 'cache', 'opencode-go', 'models.json')
}

/** Path of the UI preferences persisted by the Host. */
export function preferencesPath(home = dshHome()) {
  return join(home, 'plugin-data', 'opencode-go', 'settings.json')
}

/** Path of the per-model cost ledger for the current billing period. */
export function usageLedgerPath(home = dshHome()) {
  return join(home, 'plugin-data', 'opencode-go', 'usage-ledger.json')
}

async function readJson(file) {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : undefined
  } catch {
    return undefined
  }
}

async function writeJsonAtomic(file, value) {
  try {
    await mkdir(dirname(file), { recursive: true })
    const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
    await writeFile(temporary, `${JSON.stringify(value)}\n`, 'utf8')
    await rename(temporary, file)
    return true
  } catch {
    return false
  }
}

/**
 * Read the cached model catalog.
 * @param file - cache file path.
 * @returns normalized models with their fetch time, or undefined when unusable.
 */
export async function readModelCache(file) {
  const data = await readJson(file)
  if (data === undefined) return undefined
  const models = sanitizeModelProfiles(data.models)
  if (models.length === 0) return undefined
  return {
    models,
    meta: sanitizeModelMetadata(data.meta, models),
    ...(typeof data.fetchedAt === 'string' ? { fetchedAt: data.fetchedAt } : {}),
    ...(typeof data.provider === 'string' ? { provider: data.provider } : {}),
  }
}

/**
 * Persist the last successfully fetched model catalog.
 * @param file - cache file path.
 * @param snapshot - models and fetch metadata from the live refresh.
 * @returns whether the file was written.
 */
export async function writeModelCache(file, snapshot) {
  const models = sanitizeModelProfiles(snapshot.models)
  return writeJsonAtomic(file, {
    version: 2,
    provider: snapshot.provider,
    fetchedAt: snapshot.fetchedAt,
    models,
    meta: sanitizeModelMetadata(snapshot.meta, models),
  })
}

/**
 * Read the persisted sidebar pin preference.
 * @param file - preferences file path.
 * @returns the stored boolean, or undefined when nothing valid is stored.
 */
export async function readSidebarPreference(file) {
  const data = await readJson(file)
  return typeof data?.sidebarEntry === 'boolean' ? data.sidebarEntry : undefined
}

/**
 * Persist the sidebar pin preference beside any other UI preferences.
 * @param file - preferences file path.
 * @param sidebarEntry - whether the left sidebar entry should be shown.
 * @returns whether the file was written.
 */
export async function writeSidebarPreference(file, sidebarEntry) {
  const existing = (await readJson(file)) ?? {}
  return writeJsonAtomic(file, { ...existing, sidebarEntry: sidebarEntry === true })
}

/**
 * Read the cost ledger synchronously so the stream observer can record a call
 * that arrives while the plugin is still starting.
 * @param file - ledger file path.
 * @returns the normalized ledger, or undefined when absent or malformed.
 */
export function readUsageLedgerSync(file) {
  try {
    return normalizeLedger(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    return undefined
  }
}

/**
 * Persist the per-model cost ledger atomically.
 * @param file - ledger file path.
 * @param ledger - current ledger snapshot.
 * @returns whether the file was written.
 */
export async function writeUsageLedger(file, ledger) {
  const normalized = normalizeLedger(ledger)
  if (normalized === undefined) return false
  return writeJsonAtomic(file, normalized)
}
