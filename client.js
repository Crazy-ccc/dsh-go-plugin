window.__ModuleLoader__.load({
  id: '@local/dsh-opencode-go',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'opencode-go'
    const API = '/opencode-go/api'

    const ZH = {
      title: 'OpenCode Go',
      subtitle: '订阅配置、套餐额度与模型目录',
      summary: 'OpenCode Go：配置订阅、查看额度、刷新模型',
      loading: '正在读取…',
      retry: '重试',
      config: '订阅配置',
      configHint: 'API key 保存在 DSH 凭据服务中，不会回传到页面。',
      apiKey: 'API 密钥',
      apiKeyPlaceholder: '粘贴 OpenCode Go 的 API key',
      apiKeySaved: '已配置',
      apiKeyMissing: '未配置',
      saveKey: '保存 key',
      clearKey: '清除 key',
      keyRef: '凭据引用',
      route: '模型路由',
      baseURL: '接口地址',
      saveBaseURL: '保存地址',
      resetBaseURL: '恢复默认',
      quota: '套餐额度',
      quotaHint: '5 小时、本周、本月三个窗口；只读，不消耗额度。',
      queryUsage: '查询额度',
      refreshUsage: '刷新额度',
      quotaUnavailable: '尚未查询额度。',
      models: '模型目录',
      modelsHint: '从 OpenCode 官方模型接口实时读取，刷新后立即生效。',
      refreshModels: '刷新模型',
      modelCount: n => `共 ${n} 个模型`,
      lastRefresh: '上次刷新',
      showModels: '展开模型列表',
      hideModels: '收起模型列表',
      context: n => `${Math.round(n / 1000)}k 上下文`,
      reasoning: levels => `思考 ${levels.join(' / ')}`,
      noModels: '还没有加载模型。',
      savedKey: 'API key 已保存。',
      clearedKey: 'API key 已清除。',
      savedBaseURL: 'Base URL 已保存。',
      resetBaseURLNotice: 'Base URL 已恢复默认值。',
      refreshed: result => `模型已刷新：${result.modelCount} 个（新增 ${result.added}，更新 ${result.updated}，移除 ${result.removed}）。`,
      usageUpdated: '额度已更新。',
      fail: (label, message) => `${label}失败：${message}`,
      remoteUnavailable: '当前页面没有连接 DSH 的 remote 服务。',
      credentialUnavailable: '当前页面没有连接凭据服务。',
      settingsUnavailable: '当前页面没有连接设置服务。',
      reset: '重置',
      used: '已用',
      limited: '已达上限',
      resets: value => `重置于 ${new Date(value).toLocaleString()}`,
      windowNames: { rolling: '5 小时', weekly: '本周', monthly: '本月' },
      sidebarPin: '固定在左侧栏',
      sidebarPinHint: '开启后左侧栏显示 OpenCode Go 入口，点击即可打开本页面。',
      sidebarPinnedOn: '已固定在左侧栏',
      sidebarPinnedOff: '未固定到左侧栏',
      cachedHint: '当前显示本地缓存的模型列表，联网刷新后会自动更新。',
      saving: '保存中…',
      remaining: '剩余',
      lastUpdated: '上次更新',
      autoRefresh: '自动刷新额度',
      autoRefreshHint: '每 60 秒静默刷新一次额度，仅页面打开时生效。',
      cooldownHint: seconds => `请求受到限流，${seconds} 秒后可重试。`,
      errorTitle: '页面渲染出现异常',
      errorRetry: '重新加载',
      badgeFree: '免费',
      badgeRecommended: '推荐',
      badgeZdr: 'ZDR',
      badgeZdrHint: '零数据保留（Zero Data Retention）',
      badgeTraining: '可能用于训练',
      badgeTrainingHint: '该模型可能使用请求数据训练，请留意隐私设置',
      badgeRegions: '区域限制',
      badgeRegionsHint: '该模型仅在部分区域可用',
      monthlyLabel: '月额度',
      monthlyHint: '月额度表示仅使用该模型时，各套餐每月可用的美元额度，来自 OpenCode 模型列表。',
      monthlyFree: '免费（不计入月额度）',
      monthlyUnavailable: '未提供',
      factContext: '上下文',
      factOutput: '最大输出',
      factReasoning: '思考',
      factApi: '原生接口',
      searchModels: '搜索模型名称或 ID',
      filterAll: '全部',
      filterFree: '免费',
      filterZdr: 'ZDR',
      filterReasoning: '支持思考',
      showingModels: (shown, total) => `显示 ${shown} / ${total} 个模型`,
      noMatchingModels: '没有匹配的模型。',
      cost: '本周期模型花费',
      costHint: '根据模型列表中的 token 价格和 DSH 上报的 token 用量估算；与月度额度一起在重置日期清零。',
      costTotal: '本周期估算总花费',
      costResets: value => `额度重置于 ${new Date(value).toLocaleString()}`,
      costNoReset: '尚未取得重置日期，刷新额度后会自动同步',
      costEmpty: '本周期还没有记录到模型请求。',
      costRequests: n => `${n} 次请求`,
      costUnpriced: n => `${n} 次未计价`,
      costInput: '输入',
      costOutput: '输出',
      costCacheRead: '缓存读',
      costCacheWrite: '缓存写',
      costEstimatedNote: '金额为估算值，实际额度以 OpenCode 控制台为准。缓存写入按最低公开价估算，长上下文档位按请求输入 token 近似判断。',
      spentThisPeriod: amount => `本期已用 ${amount}`,
      currentModelSpend: '本周期花费',
      resetSameAsQuota: '与月度额度同周期重置',
      notUsedThisPeriod: '本期暂无调用',
      modelSpendReset: value => `模型目录中的本周期花费重置于 ${new Date(value).toLocaleString()}（与月度额度一致）`,
      monthlyAllowance: usage => {
        const parts = []
        if (usage.go !== undefined) parts.push(`Go $${usage.go}`)
        if (usage.goPlus !== undefined) parts.push(`Go Plus $${usage.goPlus}`)
        if (usage.goTeams !== undefined) parts.push(`Go Teams $${usage.goTeams}`)
        return `月额度：${parts.join(' · ')}`
      },
      outputLimit: n => `最大输出 ${Math.round(n / 1000)}k`,
      nativeApi: api => `原生接口 ${api}`,
    }

    const EN = {
      title: 'OpenCode Go',
      subtitle: 'Subscription setup, plan usage, and live models',
      summary: 'OpenCode Go: setup, usage, and model refresh',
      loading: 'Loading…',
      retry: 'Retry',
      config: 'Subscription setup',
      configHint: 'The API key is stored by DSH credentials and never sent back to this page.',
      apiKey: 'API key',
      apiKeyPlaceholder: 'Paste the OpenCode Go API key',
      apiKeySaved: 'Configured',
      apiKeyMissing: 'Not configured',
      saveKey: 'Save key',
      clearKey: 'Clear key',
      keyRef: 'Credential reference',
      route: 'Model route',
      baseURL: 'Base URL',
      saveBaseURL: 'Save URL',
      resetBaseURL: 'Restore default',
      quota: 'Plan usage',
      quotaHint: 'Five-hour, weekly, and monthly windows; read-only and does not spend allowance.',
      queryUsage: 'Check usage',
      refreshUsage: 'Refresh usage',
      quotaUnavailable: 'Usage has not been read yet.',
      models: 'Model catalog',
      modelsHint: 'Read from the official OpenCode model endpoint; a refresh applies immediately.',
      refreshModels: 'Refresh models',
      modelCount: n => `${n} models`,
      lastRefresh: 'Last refresh',
      showModels: 'Show model list',
      hideModels: 'Hide model list',
      context: n => `${Math.round(n / 1000)}k context`,
      reasoning: levels => `Reasoning ${levels.join(' / ')}`,
      noModels: 'No models loaded yet.',
      savedKey: 'API key saved.',
      clearedKey: 'API key cleared.',
      savedBaseURL: 'Base URL saved.',
      resetBaseURLNotice: 'Base URL restored to its default.',
      refreshed: result => `Models refreshed: ${result.modelCount} (added ${result.added}, updated ${result.updated}, removed ${result.removed}).`,
      usageUpdated: 'Usage updated.',
      fail: (label, message) => `${label} failed: ${message}`,
      remoteUnavailable: 'This page is not connected to the DSH remote service.',
      credentialUnavailable: 'The credentials remote is not available on this page.',
      settingsUnavailable: 'The settings remote is not available on this page.',
      reset: 'Reset',
      used: 'used',
      limited: 'limit reached',
      resets: value => `Resets ${new Date(value).toLocaleString()}`,
      windowNames: { rolling: '5 hours', weekly: 'This week', monthly: 'This month' },
      sidebarPin: 'Pin to left sidebar',
      sidebarPinHint: 'When on, an OpenCode Go entry appears in the left sidebar and opens this page.',
      sidebarPinnedOn: 'Pinned to the left sidebar',
      sidebarPinnedOff: 'Not pinned to the left sidebar',
      cachedHint: 'Showing the cached model list; it will update after a successful refresh.',
      saving: 'Saving…',
      remaining: 'remaining',
      lastUpdated: 'Last updated',
      autoRefresh: 'Auto-refresh usage',
      autoRefreshHint: 'Silently refreshes usage every 60 seconds while this page is open.',
      cooldownHint: seconds => `Rate limited; try again in ${seconds}s.`,
      errorTitle: 'This page hit a rendering error',
      errorRetry: 'Reload',
      badgeFree: 'Free',
      badgeRecommended: 'Featured',
      badgeZdr: 'ZDR',
      badgeZdrHint: 'Zero Data Retention',
      badgeTraining: 'May train on data',
      badgeTrainingHint: 'This model may train on request data; check your privacy settings.',
      badgeRegions: 'Region-limited',
      badgeRegionsHint: 'This model is available only in some regions.',
      monthlyLabel: 'Monthly allowance',
      monthlyHint: 'Monthly allowance is the dollar amount available for that model alone on each plan, as published by the OpenCode model list.',
      monthlyFree: 'Free (not counted toward monthly allowance)',
      monthlyUnavailable: 'Not provided',
      factContext: 'Context',
      factOutput: 'Max output',
      factReasoning: 'Reasoning',
      factApi: 'Native API',
      searchModels: 'Search model name or ID',
      filterAll: 'All',
      filterFree: 'Free',
      filterZdr: 'ZDR',
      filterReasoning: 'Reasoning',
      showingModels: (shown, total) => `Showing ${shown} / ${total} models`,
      noMatchingModels: 'No matching models.',
      cost: 'Model spending this period',
      costHint: 'Estimated from the model-list token prices and the token usage DSH reports; cleared at the monthly allowance reset date.',
      costTotal: 'Estimated total this period',
      costResets: value => `Allowance resets at ${new Date(value).toLocaleString()}`,
      costNoReset: 'Reset date not known yet; refresh usage to sync it',
      costEmpty: 'No model requests recorded in this period.',
      costRequests: n => `${n} requests`,
      costUnpriced: n => `${n} unpriced`,
      costInput: 'Input',
      costOutput: 'Output',
      costCacheRead: 'Cache read',
      costCacheWrite: 'Cache write',
      costEstimatedNote: 'Estimated amount; the OpenCode console is authoritative. Cache writes use the lowest published price and long-context tiers approximate from prompt tokens.',
      spentThisPeriod: amount => `Spent ${amount}`,
      currentModelSpend: 'Spending this period',
      resetSameAsQuota: 'Resets with the monthly allowance',
      notUsedThisPeriod: 'No calls this period',
      modelSpendReset: value => `Per-model spending in the catalog resets at ${new Date(value).toLocaleString()} (same as the monthly allowance)`,
      monthlyAllowance: usage => {
        const parts = []
        if (usage.go !== undefined) parts.push(`Go $${usage.go}`)
        if (usage.goPlus !== undefined) parts.push(`Go Plus $${usage.goPlus}`)
        if (usage.goTeams !== undefined) parts.push(`Go Teams $${usage.goTeams}`)
        return `Monthly: ${parts.join(' · ')}`
      },
      outputLimit: n => `Max output ${Math.round(n / 1000)}k`,
      nativeApi: api => `Native API ${api}`,
    }

    function texts(ctx, forceZh = false) {
      if (forceZh) return ZH
      const snapshot = ctx.locale?.getSnapshot?.() ?? ctx.locale?.getLocale?.()
      const id = snapshot?.active ?? snapshot?.id ?? snapshot?.locale ?? 'zh'
      return String(id).toLowerCase().startsWith('zh') ? ZH : EN
    }

    async function requestJson(url, init) {
      const response = await fetch(url, {
        cache: 'no-store',
        ...init,
        headers: { accept: 'application/json', ...(init?.headers ?? {}) },
      })
      let body
      try {
        body = await response.json()
      } catch {
        throw new Error(`HTTP ${response.status}`)
      }
      if (!response.ok || body?.ok === false) throw new Error(body?.error ?? `HTTP ${response.status}`)
      return body
    }

    async function remoteValue(call, unavailable) {
      if (call === undefined) throw new Error(unavailable)
      const result = await call
      if (!result?.ok) throw new Error(result?.error?.message ?? 'Remote call failed')
      return result.value
    }

    const SIDEBAR_KEY = 'dsh-opencode-go.sidebar-entry'
    const sidebarPref = {
      value: true,
      listeners: new Set(),
      read() {
        try {
          return window.localStorage.getItem(SIDEBAR_KEY) !== '0'
        } catch {
          return true
        }
      },
      get value() {
        return this._value
      },
      set value(next) {
        this._value = next !== false
      },
      get() {
        return this._value
      },
      set(next, options = {}) {
        const value = next !== false
        const changed = value !== this._value
        this._value = value
        try {
          window.localStorage.setItem(SIDEBAR_KEY, value ? '1' : '0')
        } catch {
          // A browser that refuses localStorage still keeps the choice for this page.
        }
        if (changed) for (const listener of this.listeners) listener()
        if (options.remote !== false) {
          try {
            void fetch(`${API}/preferences`, {
              method: 'POST',
              headers: { accept: 'application/json', 'content-type': 'application/json' },
              body: JSON.stringify({ sidebarEntry: value }),
            }).catch(() => {})
          } catch {
            // An unreachable Host keeps the browser-local choice only.
          }
        }
      },
      hydrate(next) {
        if (typeof next !== 'boolean' || next === this._value) return
        this._value = next
        try {
          window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0')
        } catch {
          // The in-memory value still follows the Host preference.
        }
        for (const listener of this.listeners) listener()
      },
      subscribe(listener) {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
      },
    }
    sidebarPref.value = sidebarPref.read()

    const AUTO_USAGE_KEY = 'dsh-opencode-go.auto-usage'
    function readAutoUsage() {
      try {
        return window.localStorage.getItem(AUTO_USAGE_KEY) === '1'
      } catch {
        return false
      }
    }
    function writeAutoUsage(value) {
      try {
        window.localStorage.setItem(AUTO_USAGE_KEY, value ? '1' : '0')
      } catch {
        // The choice still applies while this page stays open.
      }
    }

    function OpenCodeGoIcon({ size = 18, active = false } = {}) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
        style: { opacity: active ? 1 : 0.82 },
      },
      h('path', { d: 'M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9Z', stroke: 'currentColor', strokeWidth: 1.7 }),
      h('path', { d: 'M8 9.5h8M8 12.5h8M8 15.5h4.5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }))
    }

    function Dot({ tone = 'idle' }) {
      const color = tone === 'ok'
        ? 'var(--dsw-alias-state-success-primary)'
        : tone === 'warn'
          ? 'var(--dsw-alias-state-warn-primary)'
          : tone === 'error'
            ? 'var(--dsw-alias-state-error-primary)'
            : 'var(--dsw-alias-state-idle-primary)'
      return h('span', { className: 'ocg-dot', style: { background: color } })
    }

    function Button({ children, onClick, disabled, kind = 'normal', title }) {
      return h('button', {
        type: 'button',
        className: `ocg-button ocg-button-${kind}`,
        onClick,
        disabled,
        title,
      }, children)
    }

    function Field({ label, children, hint }) {
      return h('label', { className: 'ocg-field' },
        h('span', { className: 'ocg-label' }, label),
        children,
        hint === undefined ? null : h('span', { className: 'ocg-hint' }, hint))
    }

    function Section({ title, hint, children, actions }) {
      return h('section', { className: 'ocg-card' },
        h('div', { className: 'ocg-card-head' },
          h('div', null,
            h('h3', { className: 'ocg-card-title' }, title),
            hint === undefined ? null : h('p', { className: 'ocg-card-hint' }, hint)),
          actions === undefined ? null : h('div', { className: 'ocg-actions' }, actions)),
        children)
    }

    function Badge({ tone = 'neutral', children, title }) {
      return h('span', { className: `ocg-badge ocg-badge-${tone}`, title }, children)
    }

    function Meter({ label, window, t }) {
      if (window === undefined) {
        return h('div', { className: 'ocg-meter' },
          h('div', { className: 'ocg-meter-head' }, h('span', null, label), h('span', { className: 'ocg-muted' }, '—')),
          h('div', { className: 'ocg-track' }),
          h('div', { className: 'ocg-hint' }, t.quotaUnavailable))
      }
      const percent = Math.max(0, Math.min(100, Number(window.percent) || 0))
      const tone = window.status === 'rate-limited'
        ? 'var(--dsw-alias-state-error-primary)'
        : percent >= 85
          ? 'var(--dsw-alias-state-warn-primary)'
          : 'var(--dsw-alias-state-success-primary)'
      return h('div', { className: 'ocg-meter' },
        h('div', { className: 'ocg-meter-head' },
          h('span', null, label),
          h('span', { className: 'ocg-meter-value' },
            `${percent}% `,
            h('span', { className: 'ocg-muted' }, t.used),
            h('span', { className: 'ocg-muted' }, ` · ${t.remaining} ${100 - percent}%`),
            window.status === 'rate-limited' ? h('span', { className: 'ocg-limited' }, ` · ${t.limited}`) : null)),
        h('div', { className: 'ocg-track' },
          h('div', { className: 'ocg-fill', style: { width: `${percent}%`, background: tone } })),
        window.resetsAt === undefined
          ? null
          : h('div', { className: 'ocg-hint' }, t.resets(window.resetsAt)))
    }

    function compactTokens(value) {
      if (!Number.isFinite(value) || value <= 0) return ''
      if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`
      if (value >= 1000) return `${(value / 1000).toFixed(value >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`
      return String(Math.round(value))
    }

    function formatUsd(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '$0.00'
      if (value < 0.0001) return '<$0.0001'
      if (value < 1) return `$${value.toFixed(4)}`
      return `$${value.toFixed(2)}`
    }

    const PLAN_TIERS = [['go', 'Go'], ['goPlus', 'Go Plus'], ['goTeams', 'Go Teams']]

    function ModelRow({ model, t, spent, periodEnd }) {
      const levels = Object.keys(model.reasoningEfforts ?? {}).filter(level => level !== 'off')
      const facts = [
        model.contextWindow === undefined ? undefined : [t.factContext, compactTokens(model.contextWindow)],
        model.outputLimit === undefined ? undefined : [t.factOutput, compactTokens(model.outputLimit)],
        levels.length === 0 ? undefined : [t.factReasoning, levels.join(' / ')],
        model.nativeApi === undefined ? undefined : [t.factApi, model.nativeApi],
      ].filter(Boolean)
      const badges = []
      if (model.featured === true) badges.push(h(Badge, { key: 'featured', tone: 'brand' }, t.badgeRecommended))
      if (model.zdr === true) badges.push(h(Badge, { key: 'zdr', tone: 'ok', title: t.badgeZdrHint }, t.badgeZdr))
      if (model.training === true) badges.push(h(Badge, { key: 'training', tone: 'warn', title: t.badgeTrainingHint }, t.badgeTraining))
      if (model.limitedRegions === true) badges.push(h(Badge, { key: 'regions', tone: 'warn', title: t.badgeRegionsHint }, t.badgeRegions))
      const usage = model.monthlyUsage
      const allowance = usage === null
        ? h('span', { className: 'ocg-allowance-free' }, t.monthlyFree)
        : usage === undefined
          ? h('span', { className: 'ocg-muted' }, t.monthlyUnavailable)
          : PLAN_TIERS
            .filter(([key]) => usage[key] !== undefined)
            .map(([key, label]) => h('span', { key, className: 'ocg-allowance-chip' },
              h('span', { className: 'ocg-allowance-tier' }, label),
              h('span', { className: 'ocg-allowance-amount' }, `$${usage[key]}`)))
      const used = spent?.requests > 0
      const spendFacts = [
        used ? t.costRequests(spent.requests) : t.notUsedThisPeriod,
        used && spent.unpricedRequests > 0 ? t.costUnpriced(spent.unpricedRequests) : undefined,
      ].filter(Boolean)
      return h('div', { className: 'ocg-model' },
        h('div', { className: 'ocg-model-main' },
          h('span', { className: 'ocg-model-name' }, model.name ?? model.id),
          h('code', { className: 'ocg-code' }, model.id),
          badges.length === 0 ? null : h('span', { className: 'ocg-badges' }, badges)),
        facts.length === 0 ? null : h('div', { className: 'ocg-facts' },
          facts.map(([label, value]) => h('span', { key: label, className: 'ocg-fact' },
            h('span', { className: 'ocg-fact-label' }, label),
            h('span', { className: 'ocg-fact-value' }, value)))),
        h('div', { className: 'ocg-allowance' },
          h('span', { className: 'ocg-allowance-label' }, t.monthlyLabel),
          allowance),
        h('div', {
          className: 'ocg-model-tail',
          title: periodEnd === undefined ? t.resetSameAsQuota : t.costResets(periodEnd),
        },
        h('div', { className: 'ocg-model-spend-info' },
          h('span', { className: 'ocg-model-spend-label' }, t.currentModelSpend),
          h('span', { className: 'ocg-hint' }, t.resetSameAsQuota)),
        h('div', { className: 'ocg-model-spend-figures' },
          h('span', { className: `ocg-model-spend-value${used ? '' : ' is-zero'}` }, formatUsd(used ? spent.cost : 0)),
          h('span', { className: 'ocg-hint' }, spendFacts.join(' · ')))))
    }

    function CostSummary({ ledger, t }) {
      const totals = ledger?.totals
      return h('div', { className: 'ocg-cost' },
        h('div', { className: 'ocg-cost-summary' },
          h('div', { className: 'ocg-cost-total' },
            h('span', { className: 'ocg-cost-total-label' }, t.costTotal),
            h('span', { className: 'ocg-cost-total-value' }, formatUsd(totals?.cost ?? 0))),
          h('div', { className: 'ocg-cost-meta' },
            h('div', { className: 'ocg-hint' },
              `${t.costRequests(totals?.requests ?? 0)}${(totals?.unpricedRequests ?? 0) > 0 ? ` · ${t.costUnpriced(totals.unpricedRequests)}` : ''}`),
            h('div', { className: 'ocg-hint' },
              ledger?.periodEnd === undefined ? t.costNoReset : t.costResets(ledger.periodEnd)))),
        (totals?.requests ?? 0) === 0 ? h('div', { className: 'ocg-empty' }, t.costEmpty) : null,
        h('div', { className: 'ocg-hint' }, t.costEstimatedNote))
    }

    function Page({ ctx, zh = false }) {
      const t = texts(ctx, zh)
      const sidebarPinned = React.useSyncExternalStore(
        listener => sidebarPref.subscribe(listener),
        () => sidebarPref.get(),
      )
      const [snapshot, setSnapshot] = React.useState({ status: 'loading' })
      const [usage, setUsage] = React.useState({ status: 'idle' })
      const [notice, setNotice] = React.useState(null)
      const [busy, setBusy] = React.useState(null)
      const [keyDraft, setKeyDraft] = React.useState('')
      const [baseDraft, setBaseDraft] = React.useState('')
      const [modelsOpen, setModelsOpen] = React.useState(true)
      const [modelQuery, setModelQuery] = React.useState('')
      const [modelFilter, setModelFilter] = React.useState('all')
      const [autoUsage, setAutoUsage] = React.useState(readAutoUsage)
      const [cooldown, setCooldown] = React.useState(0)
      const alive = React.useRef(true)
      const snapshotRef = React.useRef(snapshot)
      snapshotRef.current = snapshot
      const cooldownRef = React.useRef(cooldown)
      cooldownRef.current = cooldown

      React.useEffect(() => {
        alive.current = true
        void loadState()
        return () => { alive.current = false }
      }, [])

      React.useEffect(() => {
        if (!autoUsage) return undefined
        const timer = setInterval(() => {
          const current = snapshotRef.current
          if (current.status !== 'ready' || current.data?.keyConfigured !== true) return
          if (cooldownRef.current > 0) return
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          void loadUsage()
        }, 60_000)
        return () => clearInterval(timer)
      }, [autoUsage])

      React.useEffect(() => {
        if (cooldown <= 0) return undefined
        const timer = setInterval(() => setCooldown(seconds => Math.max(0, seconds - 1)), 1000)
        return () => clearInterval(timer)
      }, [cooldown])

      function report(tone, text) {
        if (alive.current) setNotice({ tone, text })
      }

      async function act(label, operation) {
        setBusy(label)
        setNotice(null)
        try {
          await operation()
        } catch (error) {
          report('error', t.fail(label, error instanceof Error ? error.message : String(error)))
        } finally {
          if (alive.current) setBusy(null)
        }
      }

      async function loadState(includeUsage = true) {
        try {
          const data = await requestJson(`${API}/state`)
          if (!alive.current) return
          setSnapshot({ status: 'ready', data })
          setBaseDraft(data.baseURL ?? '')
          if (includeUsage && data.keyConfigured) void loadUsage()
        } catch (error) {
          if (alive.current) setSnapshot({ status: 'error', error: error instanceof Error ? error.message : String(error) })
        }
      }

      async function loadUsage() {
        setUsage({ status: 'loading' })
        try {
          const data = await requestJson(`${API}/usage`)
          if (!alive.current) return false
          setUsage({ status: 'ready', data })
          if (data.ledger !== undefined) {
            setSnapshot(current => current.status === 'ready'
              ? { ...current, data: { ...current.data, ledger: data.ledger } }
              : current)
          }
          setCooldown(0)
          return true
        } catch (error) {
          if (!alive.current) return false
          const message = error instanceof Error ? error.message : String(error)
          setUsage({ status: 'error', error: message })
          if (/\b429\b/.test(message)) setCooldown(30)
          return false
        }
      }

      function saveKey() {
        const value = keyDraft.trim()
        if (value.length === 0) return
        void act(t.saveKey, async () => {
          if (typeof ctx.remote?.credentials?.set !== 'function') throw new Error(t.credentialUnavailable)
          await remoteValue(ctx.remote.credentials.set(snapshot.data?.apiKeyEnv ?? 'OPENCODE_GO_API_KEY', value), t.credentialUnavailable)
          setKeyDraft('')
          report('ok', t.savedKey)
          await loadState()
        })
      }

      function clearKey() {
        void act(t.clearKey, async () => {
          if (typeof ctx.remote?.credentials?.unset !== 'function') throw new Error(t.credentialUnavailable)
          await remoteValue(ctx.remote.credentials.unset(snapshot.data?.apiKeyEnv ?? 'OPENCODE_GO_API_KEY'), t.credentialUnavailable)
          report('ok', t.clearedKey)
          setUsage({ status: 'idle' })
          await loadState()
        })
      }

      function saveBaseURL() {
        void act(t.saveBaseURL, async () => {
          if (typeof ctx.remote?.settings?.mutate !== 'function') throw new Error(t.settingsUnavailable)
          const value = baseDraft.trim()
          await remoteValue(ctx.remote.settings.mutate(snapshot.data?.settingsNs ?? NS, [
            value.length === 0
              ? { op: 'unset', path: ['baseURL'] }
              : { op: 'set', path: ['baseURL'], value },
          ], undefined), t.settingsUnavailable)
          report('ok', t.savedBaseURL)
          await loadState(false)
        })
      }

      function resetBaseURL() {
        setBaseDraft('https://opencode.ai/inference/go/openai/v1')
        void act(t.resetBaseURL, async () => {
          if (typeof ctx.remote?.settings?.mutate !== 'function') throw new Error(t.settingsUnavailable)
          await remoteValue(ctx.remote.settings.mutate(snapshot.data?.settingsNs ?? NS, [{ op: 'unset', path: ['baseURL'] }], undefined), t.settingsUnavailable)
          report('ok', t.resetBaseURLNotice)
          await loadState(false)
        })
      }

      function refreshModels() {
        void act(t.refreshModels, async () => {
          const result = await requestJson(`${API}/refresh`, { method: 'POST' })
          report('ok', t.refreshed(result))
          await loadState(false)
        })
      }

      function refreshUsage() {
        void act(t.refreshUsage, async () => {
          if (await loadUsage()) report('ok', t.usageUpdated)
        })
      }

      if (snapshot.status === 'loading') {
        return h('div', { className: 'ocg-root' }, h('style', null, CSS), h('div', { className: 'ocg-empty' }, t.loading))
      }
      if (snapshot.status === 'error') {
        return h('div', { className: 'ocg-root' },
          h('style', null, CSS),
          h('div', { className: 'ocg-error' }, snapshot.error),
          h(Button, { onClick: () => { void loadState() } }, t.retry))
      }

      const data = snapshot.data
      const models = data.models ?? []
      const periodEnd = data.ledger?.periodEnd ?? usage.data?.usage?.monthly?.resetsAt
      const query = modelQuery.trim().toLowerCase()
      const visibleModels = models.filter(model => {
        if (modelFilter === 'free' && model.monthlyUsage !== null) return false
        if (modelFilter === 'zdr' && model.zdr !== true) return false
        if (modelFilter === 'reasoning' && !Object.keys(model.reasoningEfforts ?? {}).some(level => level !== 'off')) return false
        if (query.length === 0) return true
        return `${model.name ?? ''} ${model.id}`.toLowerCase().includes(query)
      })
      const keyTone = data.keyConfigured ? 'ok' : 'warn'
      return h('div', { className: 'ocg-root' },
        h('style', null, CSS),
        h('header', { className: 'ocg-head' },
          h('div', null,
            h('h2', { className: 'ocg-title' }, t.title),
            h('p', { className: 'ocg-subtitle' }, t.subtitle)),
          h('div', { className: 'ocg-head-meta' },
            h('span', { className: `ocg-pill ocg-pill-${keyTone}` },
              h(Dot, { tone: keyTone }),
              data.keyConfigured ? t.apiKeySaved : t.apiKeyMissing),
            h('button', {
              type: 'button',
              role: 'switch',
              className: `ocg-switch${sidebarPinned ? ' is-on' : ''}`,
              'aria-checked': sidebarPinned,
              title: t.sidebarPinHint,
              onClick: () => sidebarPref.set(!sidebarPinned),
            },
            h('span', { className: 'ocg-switch-track' }, h('span', { className: 'ocg-switch-knob' })),
            h('span', { className: 'ocg-switch-label' }, t.sidebarPin)))),
        notice === null ? null : h('div', { className: `ocg-notice ocg-notice-${notice.tone}`, role: 'status' }, notice.text),
        h(Section, {
          title: t.config,
          hint: t.configHint,
          actions: h('span', { className: 'ocg-mono' }, `${t.route}: ${data.provider}`),
        },
        h('div', { className: 'ocg-grid' },
          h(Field, { label: t.apiKey },
            h('div', { className: 'ocg-inline' },
              h('input', {
                className: 'ocg-input',
                type: 'password',
                autoComplete: 'off',
                value: keyDraft,
                placeholder: data.keyConfigured ? '••••••••' : t.apiKeyPlaceholder,
                onChange: event => setKeyDraft(event.target.value),
              }),
              h(Button, { onClick: saveKey, disabled: busy !== null || keyDraft.trim().length === 0, kind: 'primary' }, busy === t.saveKey ? t.saving : t.saveKey),
              h(Button, { onClick: clearKey, disabled: busy !== null || !data.keyConfigured, kind: 'danger' }, busy === t.clearKey ? t.saving : t.clearKey))),
          h(Field, { label: t.keyRef, hint: data.apiKeyEnv },
            h('code', { className: 'ocg-code' }, data.apiKeyEnv)),
          h(Field, { label: t.baseURL },
            h('div', { className: 'ocg-inline' },
              h('input', {
                className: 'ocg-input',
                type: 'url',
                value: baseDraft,
                onChange: event => setBaseDraft(event.target.value),
              }),
              h(Button, { onClick: saveBaseURL, disabled: busy !== null }, busy === t.saveBaseURL ? t.saving : t.saveBaseURL),
              h(Button, { onClick: resetBaseURL, disabled: busy !== null }, busy === t.resetBaseURL ? t.saving : t.resetBaseURL))))),
        h(Section, {
          title: t.quota,
          hint: t.quotaHint,
          actions: h('div', { className: 'ocg-actions' },
            h('button', {
              type: 'button',
              role: 'switch',
              className: `ocg-switch${autoUsage ? ' is-on' : ''}`,
              'aria-checked': autoUsage,
              title: t.autoRefreshHint,
              onClick: () => {
                const next = !autoUsage
                setAutoUsage(next)
                writeAutoUsage(next)
              },
            },
            h('span', { className: 'ocg-switch-track' }, h('span', { className: 'ocg-switch-knob' })),
            h('span', { className: 'ocg-switch-label' }, t.autoRefresh)),
            h(Button, {
              onClick: refreshUsage,
              disabled: busy !== null || usage.status === 'loading' || !data.keyConfigured || cooldown > 0,
            }, busy === t.refreshUsage ? t.loading : usage.status === 'idle' || usage.status === 'error' ? t.queryUsage : t.refreshUsage)),
        },
        usage.status === 'idle'
          ? h('div', { className: 'ocg-empty' }, data.keyConfigured ? t.quotaUnavailable : t.apiKeyMissing)
          : usage.status === 'loading'
            ? h('div', { className: 'ocg-empty' }, t.loading)
            : usage.status === 'error'
              ? h('div', { className: 'ocg-error' }, usage.error)
              : h('div', null,
                h('div', { className: 'ocg-meters' },
                  ['rolling', 'weekly', 'monthly'].map(key => h(Meter, {
                    key,
                    label: t.windowNames[key],
                    window: usage.data?.usage?.[key],
                    t,
                  }))),
                h('div', { className: 'ocg-hint' },
                  usage.data?.fetchedAt === undefined ? '' : `${t.lastUpdated}: ${new Date(usage.data.fetchedAt).toLocaleString()}`))),
        cooldown > 0 ? h('div', { className: 'ocg-warn-text', role: 'status' }, t.cooldownHint(cooldown)) : null,
        h(Section, {
          title: t.cost,
          hint: t.costHint,
        }, h(CostSummary, { ledger: data.ledger, t })),
        h(Section, {
          title: t.models,
          hint: t.modelsHint,
          actions: h('div', { className: 'ocg-actions' },
            h('span', { className: 'ocg-muted' }, t.modelCount(models.length)),
            h(Button, { onClick: refreshModels, disabled: busy !== null, kind: 'primary' }, busy === t.refreshModels ? t.loading : t.refreshModels)),
        },
        h('div', { className: 'ocg-models' },
          h('div', { className: 'ocg-hint' },
            data.lastRefreshAt === undefined ? '' : `${t.lastRefresh}: ${new Date(data.lastRefreshAt).toLocaleString()}`),
          data.modelsFromCache === true ? h('div', { className: 'ocg-hint' }, t.cachedHint) : null,
          data.lastError === undefined ? null : h('div', { className: 'ocg-error' }, data.lastError),
          models.length === 0
            ? h('div', { className: 'ocg-empty' }, t.noModels)
            : h('div', { className: 'ocg-catalog' },
              h('div', { className: 'ocg-catalog-tools' },
                h('button', {
                  type: 'button',
                  className: 'ocg-disclosure',
                  onClick: () => setModelsOpen(open => !open),
                  'aria-expanded': modelsOpen,
                }, modelsOpen ? t.hideModels : t.showModels),
                modelsOpen ? h('div', { className: 'ocg-catalog-controls' },
                  h('input', {
                    className: 'ocg-input ocg-search',
                    type: 'search',
                    value: modelQuery,
                    placeholder: t.searchModels,
                    'aria-label': t.searchModels,
                    onChange: event => setModelQuery(event.target.value),
                  }),
                  h('div', { className: 'ocg-filter-chips' },
                    [['all', t.filterAll], ['free', t.filterFree], ['zdr', t.filterZdr], ['reasoning', t.filterReasoning]].map(([value, label]) => h('button', {
                      key: value,
                      type: 'button',
                      className: `ocg-filter-chip${modelFilter === value ? ' is-active' : ''}`,
                      'aria-pressed': modelFilter === value,
                      onClick: () => setModelFilter(value),
                    }, label))),
                  h('span', { className: 'ocg-hint' }, t.showingModels(visibleModels.length, models.length))) : null),
              modelsOpen ? h('div', { className: 'ocg-catalog-body' },
                h('div', { className: 'ocg-hint' }, t.monthlyHint),
                h('div', { className: 'ocg-hint' }, periodEnd === undefined ? t.costNoReset : t.modelSpendReset(periodEnd)),
                visibleModels.length === 0
                  ? h('div', { className: 'ocg-empty' }, t.noMatchingModels)
                  : h('div', { className: 'ocg-model-list' }, visibleModels.map(model => h(ModelRow, {
                    key: model.id,
                    model,
                    t,
                    spent: data.ledger?.models?.[model.id],
                    periodEnd,
                  })))) : null))))
    }

    function Summary({ ctx }) {
      const t = texts(ctx)
      return h('div', { className: 'ocg-summary' },
        h('span', { className: 'ocg-dot', style: { background: 'var(--dsw-alias-brand-primary)' } }),
        t.summary)
    }

    class ErrorBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      render() {
        if (this.state.error === null) return this.props.children
        return h('div', { className: 'ocg-root ocg-crash', role: 'alert' },
          h('style', null, CSS),
          h('h2', { className: 'ocg-title' }, this.props.title),
          h('div', { className: 'ocg-error' }, this.state.error instanceof Error ? this.state.error.message : String(this.state.error)),
          h(Button, { onClick: () => this.setState({ error: null }) }, this.props.retry))
      }
    }

    function StandalonePage(props) {
      const ctx = props?.ctx
      // The standalone panel is always presented in Simplified Chinese.
      return h('div', { className: 'ocg-page' }, h(Page, { ctx, zh: true }))
    }

    const CSS = `
      .ocg-root { display: flex; flex-direction: column; gap: 14px; color: var(--dsw-alias-label-primary); font: inherit; }
      .ocg-page { height: 100%; min-height: 0; overflow-y: auto; box-sizing: border-box; padding: 20px 24px 32px; background: var(--dsw-alias-bg-base); }
      .ocg-page > .ocg-root { max-width: 920px; margin: 0 auto; }
      .ocg-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      .ocg-head-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .ocg-switch { display: inline-flex; align-items: center; gap: 7px; height: 24px; padding: 0 4px; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer; }
      .ocg-switch-track { width: 28px; height: 16px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); position: relative; display: inline-flex; align-items: center; padding: 2px; box-sizing: border-box; transition: background .15s ease; }
      .ocg-switch.is-on .ocg-switch-track { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
      .ocg-switch-knob { width: 10px; height: 10px; border-radius: 50%; background: var(--dsw-alias-label-secondary); display: block; transition: transform .15s ease, background .15s ease; }
      .ocg-switch.is-on .ocg-switch-knob { transform: translateX(12px); background: var(--dsw-alias-bg-base); }
      .ocg-title { margin: 0; font-size: 18px; line-height: 1.3; font-weight: 650; }
      .ocg-subtitle { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
      .ocg-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); padding: 14px; display: flex; flex-direction: column; gap: 12px; }
      .ocg-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      .ocg-card-title { margin: 0; font-size: 14px; line-height: 1.35; font-weight: 650; }
      .ocg-card-hint { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; }
      .ocg-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ocg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
      .ocg-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .ocg-label { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
      .ocg-hint { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
      .ocg-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ocg-input { flex: 1 1 180px; min-width: 0; height: 32px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
      .ocg-input:focus { border-color: var(--dsw-alias-brand-primary); }
      .ocg-button { height: 30px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
      .ocg-button:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); }
      .ocg-button:disabled { opacity: .45; cursor: default; }
      .ocg-button-primary { border-color: var(--dsw-alias-brand-primary); }
      .ocg-button-danger { color: var(--dsw-alias-state-error-primary); }
      .ocg-code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; padding: 2px 6px; border-radius: 5px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
      .ocg-mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .ocg-pill { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
      .ocg-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex: none; }
      .ocg-meters { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
      .ocg-meter { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .ocg-meter-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
      .ocg-meter-value { font-variant-numeric: tabular-nums; }
      .ocg-muted { color: var(--dsw-alias-label-secondary); }
      .ocg-limited { color: var(--dsw-alias-state-error-primary); }
      .ocg-track { height: 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); }
      .ocg-fill { height: 100%; border-radius: inherit; transition: width .25s ease; }
      .ocg-empty { color: var(--dsw-alias-label-secondary); font-size: 12px; padding: 8px 0; }
      .ocg-error { color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; padding: 8px 0; }
      .ocg-notice { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; padding: 8px 10px; font-size: 12px; line-height: 1.5; background: var(--dsw-alias-bg-layer-2); }
      .ocg-notice-ok { border-color: var(--dsw-alias-state-success-primary); }
      .ocg-notice-error { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
      .ocg-disclosure { align-self: flex-start; padding: 0; border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12px; cursor: pointer; }
      .ocg-catalog { display: flex; flex-direction: column; gap: 8px; }
      .ocg-catalog-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .ocg-catalog-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 1 1 auto; }
      .ocg-search { flex: 1 1 200px; height: 28px; }
      .ocg-filter-chips { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .ocg-filter-chip { height: 24px; padding: 0 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer; white-space: nowrap; }
      .ocg-filter-chip:hover { border-color: var(--dsw-alias-border-l2); }
      .ocg-filter-chip.is-active { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
      .ocg-catalog-body { display: flex; flex-direction: column; gap: 6px; }
      .ocg-model-list { display: flex; flex-direction: column; max-height: 480px; overflow: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); }
      .ocg-model { padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .ocg-model:last-child { border-bottom: 0; }
      .ocg-model-main { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; min-width: 0; }
      .ocg-model-name { font-size: 12px; font-weight: 600; }
      .ocg-facts { display: flex; align-items: center; gap: 4px 14px; flex-wrap: wrap; }
      .ocg-fact { display: inline-flex; align-items: baseline; gap: 5px; font-size: 11px; line-height: 1.4; }
      .ocg-fact-label { color: var(--dsw-alias-label-secondary); }
      .ocg-fact-value { color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
      .ocg-allowance { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-top: 2px; }
      .ocg-allowance-label { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-right: 2px; }
      .ocg-allowance-chip { display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-size: 11px; line-height: 1; white-space: nowrap; }
      .ocg-allowance-tier { color: var(--dsw-alias-label-secondary); }
      .ocg-allowance-amount { font-weight: 650; font-variant-numeric: tabular-nums; color: var(--dsw-alias-brand-primary); }
      .ocg-allowance-free { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); font-size: 11px; line-height: 1; }
      .ocg-model-tail { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 2px; padding-top: 6px; border-top: 1px dashed var(--dsw-alias-border-l1); }
      .ocg-model-spend-info { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
      .ocg-model-spend-label { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
      .ocg-model-spend-figures { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-left: auto; }
      .ocg-model-spend-value { font-size: 13px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--dsw-alias-brand-primary); }
      .ocg-model-spend-value.is-zero { color: var(--dsw-alias-label-secondary); font-weight: 500; }
      .ocg-cost { display: flex; flex-direction: column; gap: 10px; }
      .ocg-cost-summary { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
      .ocg-cost-total { display: flex; flex-direction: column; gap: 2px; }
      .ocg-cost-total-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .ocg-cost-total-value { font-size: 20px; line-height: 1.2; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--dsw-alias-brand-primary); }
      .ocg-cost-meta { display: flex; flex-direction: column; gap: 2px; align-items: flex-end; text-align: right; }
      .ocg-summary { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
      .ocg-badges { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .ocg-badge { display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1; white-space: nowrap; }
      .ocg-badge-brand { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
      .ocg-badge-ok { color: var(--dsw-alias-state-success-primary); }
      .ocg-badge-warn { color: var(--dsw-alias-state-warn-primary); }
      .ocg-warn-text { color: var(--dsw-alias-state-warn-primary); font-size: 12px; line-height: 1.5; }
      .ocg-crash { padding: 20px 24px; }
      @media (max-width: 720px) {
        .ocg-page { padding: 14px 12px 24px; }
        .ocg-card { padding: 12px; }
        .ocg-title { font-size: 16px; }
        .ocg-input { flex-basis: 100%; }
        .ocg-inline .ocg-button { flex: 1 1 auto; }
        .ocg-model-list { max-height: 340px; }
        .ocg-facts { gap: 4px 10px; }
        .ocg-cost-meta { align-items: flex-start; text-align: left; }
        .ocg-model-spend-figures { margin-left: 0; }
      }
    `

    return {
      inject: ['slots', 'locale', 'remote'],
      apply(ctx) {
        const render = props => {
          const t = texts(ctx)
          const child = props?.view === 'summary' ? h(Summary, { ctx }) : h(Page, { ctx })
          return h(ErrorBoundary, { title: t.errorTitle, retry: t.errorRetry }, child)
        }
        // The Host owns the durable sidebar preference; localStorage only
        // avoids a flash before this first read returns.
        void fetch(`${API}/preferences`, { cache: 'no-store', headers: { accept: 'application/json' } })
          .then(response => response.ok ? response.json() : undefined)
          .then(body => {
            if (body?.ok === true && typeof body.sidebarEntry === 'boolean') sidebarPref.hydrate(body.sidebarEntry)
          })
          .catch(() => {})
        let sidebarDispose = null
        ctx.slots.inject('sidebar.panellist', () => {
          const sync = () => {
            if (sidebarPref.get() && sidebarDispose === null) {
              sidebarDispose = ctx.slots.register({
                name: 'sidebar.panellist',
                id: 'opencode-go',
                order: 25,
                label: () => 'OpenCode Go',
              }, OpenCodeGoIcon)
            } else if (!sidebarPref.get() && sidebarDispose !== null) {
              sidebarDispose()
              sidebarDispose = null
            }
          }
          const unsubscribe = sidebarPref.subscribe(sync)
          sync()
          return () => {
            unsubscribe()
            if (sidebarDispose !== null) {
              sidebarDispose()
              sidebarDispose = null
            }
          }
        })
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'opencode-go',
        }, props => {
          const t = texts(ctx, true)
          return h(ErrorBoundary, { title: t.errorTitle, retry: t.errorRetry }, h(StandalonePage, { ...props, ctx }))
        }))
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: '@local/dsh-opencode-go',
        }, render))
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: '@local/dsh-opencode-go#opencode-go',
        }, render))
      },
    }
  },
})
