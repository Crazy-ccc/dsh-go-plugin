import { DEFAULT_MODELS_URL, DEFAULT_USAGE_URL, fetchJson, modelsFromPayload, OpenCodeHttpError } from '../lib/opencode.js'

const payload = await fetchJson(DEFAULT_MODELS_URL)
const models = modelsFromPayload(payload)
console.log(JSON.stringify({ ok: true, count: models.length, first: models.slice(0, 3) }, null, 2))

try {
  await fetchJson(DEFAULT_USAGE_URL)
  console.log('usage endpoint answered without a key; check the response shape')
} catch (error) {
  if (error instanceof OpenCodeHttpError) {
    console.log(`usage endpoint without a key: HTTP ${error.status} (expected 401/403)`)
  } else {
    throw error
  }
}
