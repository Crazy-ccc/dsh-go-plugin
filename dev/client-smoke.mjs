/**
 * Load the browser half in Node with a tiny React stand-in and a fake slot
 * registry. This verifies the module-loader envelope, factory, injection list,
 * and both slot registrations without a browser.
 */
import assert from 'node:assert/strict'

let loaded
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      loaded = definition
    },
  },
}

await import('../client.js')
assert.equal(loaded.id, '@local/dsh-opencode-go')

class Component {
  constructor(props) {
    this.props = props
    this.state = {}
  }
  setState(patch) {
    this.state = { ...this.state, ...(typeof patch === 'function' ? patch(this.state) : patch) }
  }
}

const React = {
  Component,
  createElement(type, props, ...children) {
    const normalized = children.length === 1 ? children[0] : children.length === 0 ? undefined : children
    return { type, props: { ...(props ?? {}), children: normalized }, children }
  },
  useState(initial) {
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  },
  useEffect() {},
  useRef(value) {
    return { current: value }
  },
  useSyncExternalStore(_subscribe, getSnapshot) {
    return getSnapshot()
  },
}

const plugin = loaded.factory(name => {
  if (name === 'react') return React
  throw new Error(`unexpected module ${name}`)
})
assert.deepEqual(plugin.inject, ['slots', 'locale', 'remote'])

const registrations = []
const disposers = []
plugin.apply({
  locale: { getLocale: () => ({ id: 'zh' }) },
  remote: {},
  slots: {
    inject(_name, callback) { disposers.push(callback()) },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
  },
})

assert.deepEqual(registrations.map(entry => entry.options.name).sort(), [
  'main',
  'plugins.bundle.config',
  'plugins.row.config',
  'sidebar.panellist',
])
const sidebar = registrations.find(entry => entry.options.name === 'sidebar.panellist')
assert.equal(sidebar.options.id, 'opencode-go')
assert.equal(typeof sidebar.options.label, 'function')
assert.equal(sidebar.options.label(), 'OpenCode Go')
const icon = sidebar.component({ size: 18, active: true })
assert.equal(icon.type, 'svg')

const main = registrations.find(entry => entry.options.name === 'main')
assert.equal(main.options.key, 'opencode-go')
const standalone = main.component({})
const standaloneBoundary = new standalone.type(standalone.props)
const boundaryChild = standaloneBoundary.render()
const renderedStandalone = boundaryChild.type(boundaryChild.props)
assert.equal(renderedStandalone.props.className, 'ocg-page')
const standalonePage = renderedStandalone.children[0]
const standaloneLoading = standalonePage.type(standalonePage.props)
assert.equal(standaloneLoading.children[1].children[0], '正在读取…')
standaloneBoundary.state = { error: new Error('boom') }
const fallback = standaloneBoundary.render()
assert.equal(fallback.props.className, 'ocg-root ocg-crash')

const bundleConfig = registrations.find(entry => entry.options.name === 'plugins.bundle.config')
assert.equal(bundleConfig.options.key, '@local/dsh-opencode-go')
const summary = bundleConfig.component({ view: 'summary' })
const summaryBoundary = new summary.type(summary.props)
const summaryChild = summaryBoundary.render()
const renderedSummary = summaryChild.type(summaryChild.props)
assert.match(renderedSummary.children[1], /OpenCode Go/)

const page = bundleConfig.component({ view: 'page' })
const pageBoundary = new page.type(page.props)
const pageChild = pageBoundary.render()
const renderedPage = pageChild.type(pageChild.props)
assert.equal(renderedPage.type, 'div')
assert.equal(renderedPage.props.className, 'ocg-root')

console.log('client smoke test passed')
