import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manifests = {}
for (const file of ['package.json', 'locale/en.json', 'locale/zh.json']) {
  manifests[file] = JSON.parse(readFileSync(file, 'utf8'))
  console.log('json ok', file)
}
// DSH routes a linked bundle's bare imports to the host installation only for
// packages named in its peerDependencies; without this the provider schema
// import fails and the plugin cannot take over the route.
assert.match(manifests['package.json'].engines.dsh, /^\^0\.4\.0-rc\.1$/)
assert.match(manifests['package.json'].peerDependencies['@deepseek-ai/dsh-llm-pi-ai'], /\^0\.4\.0-rc\.1/)
assert.match(manifests['package.json'].peerDependencies['@deepseek-ai/dsh-credentials'], /\^0\.4\.0-rc\.1/)
const icon = readFileSync('icon.svg')
console.log('icon', icon.length, icon.subarray(0, 4).toString())
