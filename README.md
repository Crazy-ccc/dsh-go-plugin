# dsh-opencode-go

在 DeepSeek Harness（DSH）中使用 OpenCode Go 订阅的本地 bundle。它把 OpenCode Go 注册成 DSH 的 `opencode-go` 模型路由，启动时和手动刷新时从 OpenCode 官方模型接口读取最新模型列表，并为每个会话补上 OpenCode 需要的 `x-opencode-session` 请求头。它还提供额度查询：5 小时、每周、每月三个窗口。

当前适配 DSH **0.4.0-rc.1**，`engines.dsh` 为 `^0.4.0-rc.1`。

## 能力

- **模型接入**：通过 DSH 的 `piAiProviders` 注册 OpenAI Chat Completions 兼容路由，地址为 `https://opencode.ai/inference/go/openai/v1`。
- **随时刷新**：在配置页点击「刷新模型」，或由 Agent 调用 `opencode_go_refresh_models` 工具，重新抓取 `https://opencode.ai/inference/go/v1/models`，立即替换路由的模型列表，不需要重启 DSH。
- **正确路由**：在 `llm-pi-ai/request-headers` 扩展点上，仅对本插件自己的路由写入 `x-opencode-session`（值为 DSH 的真实会话 id）；已有同名头时不覆盖。
- **额度查询**：配置页或 `opencode_go_usage` 工具读取 `https://opencode.ai/inference/go/v1/usage`，显示三个窗口的已用百分比、是否达上限和重置时间。
- **独立页面**：作为左侧栏的独立面板（`main` 面板 id `opencode-go`）打开，页面内提供订阅配置、额度进度条、模型刷新与模型列表。
- **模型元数据**：模型目录同时展示上下文长度、最大输出、思考档位、原生接口类型，以及 OpenCode 返回的套餐元数据：各档月额度（Go / Go Plus / Go Teams）、是否免费、是否推荐、ZDR、训练数据和区域限制标记。
- **可固定在左侧栏**：页面右上角的「固定在左侧栏」开关控制是否在左侧栏显示 OpenCode Go 图标；选择持久化在 Host 的 `$DSH_HOME/plugin-data/opencode-go/settings.json`，浏览器 `localStorage` 作为首屏缓存。
- **离线保底**：每次成功刷新都会把模型目录写入 `$DSH_HOME/cache/opencode-go/models.json`；启动时先加载缓存，再在后台联网刷新，刷新失败不会清空已有模型。
- **本周期花费统计**：监听 `llm/stream` 的 `usage` 分片，按模型列表里的 `cost.text` 价格（输入、输出、缓存读/写、高峰倍率、长上下文覆盖价）估算每次请求的花费并按模型累计，随月度额度重置日期清零。

## 安装

在 DSH Web UI 的 **Plugins → Add plugin** 中选择本目录安装。Desktop 的 `desktop` profile 由 Electron 应用独占管理，不能用 CLI 添加；非 Desktop profile 可以在有 `dsh` CLI 的终端中执行：

```powershell
dsh plugin --profile web add "file:E:\workspace\dsh-go-plugin"
```

安装后启用 `opencode-go` 这一行，并刷新 Web UI。插件行需要同一个 profile 中已有 `@deepseek-ai/dsh-llm-pi-ai`（DSH 默认组合通常已经包含）。

## 配置 API key

1. 打开 **Settings → Models**，找到 **OpenCode Go**。
2. 在凭据输入框中保存 key。默认凭据引用是 `OPENCODE_GO_API_KEY`。
3. key 也可以在启动 DSH 的环境中通过同名环境变量提供，或通过 DSH 凭据服务保存。

Host 通过 DSH 凭据 seam 的 `resolveCredentialRef` 与 `normalizeApiKey` 读取和校验 key：挂载了凭据服务时以它为准（不会绕过服务直接读进程环境变量），只有在没有凭据服务的组合中才回退到 launch environment。首尾空白会被静默去除；空值或包含非法 HTTP 头字符的 key 会得到明确报错，模型刷新则会降级为公开目录并给出警告。

key 只由 Host 读取；命令和工具的返回值、模型列表与日志都不会包含 key。

## 使用

默认情况下，左侧栏会显示一个 **OpenCode Go** 图标，点击即可打开独立的配置页面：

- 独立页面固定使用简体中文界面，不随宿主语言切换。
- **订阅配置**：保存/清除 API key、查看凭据引用、修改 Base URL。
- **套餐额度**：5 小时、本周、本月三个进度条，以及重置时间。
- 额度卡片显示已用与剩余百分比、上次更新时间；「自动刷新额度」开启后每 60 秒静默刷新一次（仅页面打开时生效）；遇到 HTTP 429 会进入 30 秒冷却并显示倒计时。
- **模型目录**：模型列表默认展开，可搜索名称/ID，并按「全部 / 免费 / ZDR / 支持思考」筛选。每个模型分成三层展示：名称与徽标（推荐、ZDR、可能用于训练、区域限制）；结构化指标（上下文、最大输出、思考档位、原生接口）；月额度芯片（`Go $100` / `Go Plus $200` / `Go Teams $105`，直接来自 OpenCode 的 `go.monthly_usage`）。免费模型显示「免费（不计入月额度）」。
- **固定在左侧栏**：页面右上角的开关可随时隐藏或恢复左侧栏入口。

保存 key、地址、刷新额度或模型时，当前操作按钮会显示加载文案；页面渲染异常会被错误边界捕获并展示重试按钮，而不是让整个 slot 白屏；窄屏下自动收紧内边距并让输入框换行。

## 花费统计与重置

- **记录范围**：所有走 `opencode-go` 路由的模型调用，包括主对话、子代理和标题生成等辅助请求；每次从流中读取最后一个 `usage` 分片。其他 provider 的请求不会计入。
- **持久化位置**：`$DSH_HOME/plugin-data/opencode-go/usage-ledger.json`，按模型保存请求次数、输入/输出/缓存读/缓存写 token、估算金额与最后使用时间，以及本周期合计。写入采用 5 秒防抖：最后一次账本变化后静默 5 秒才原子写盘，连续调用会合并为一次写入；插件停用/卸载时立即 flush。内存中的账本和 `/state`、`/usage` 返回值始终是最新的。
- **页面展示**：「本周期模型花费」卡片只汇总估算总花费、请求次数和重置日期；各模型自己的花费显示在模型目录每一行的尾部（「本周期花费 $x」），并注明与月度额度同周期重置，模型目录顶部也会标出相同的重置日期。
- **重置规则**：重置日期取 OpenCode `/usage` 的 `monthly.resetsAt`，与订阅月度额度同步。插件启动时和每次刷新额度时都会同步该日期；到达重置时间后，下一条计入的请求会先把账本清空再开始新周期，随后额度刷新会写入新的重置日期。
- **估算说明**：DSH 的流式接口只暴露 token 用量，不包含 OpenCode 响应里的 `opencode.allowance` 或 `list_cost`，所以金额是按模型列表公开价格计算的估算值。对于含多个 TTL 的缓存写入价格取最低公开价；长上下文覆盖价用请求输入 token（未缓存 + 缓存读 + 缓存写）与阈值近似判断；`cost.multipliers` 按 UTC 星期和小时窗口生效。实际计入订阅额度的金额以 OpenCode 控制台为准。

如果隐藏了左侧栏入口，仍可在 **Plugins → OpenCode Go** 的 bundle 详情页打开同一个配置页（也出现在 `opencode-go` 插件行的配置入口）。页面通过同源的 `/opencode-go/api/*` 路由读取 Host 状态；API key 的读写走 DSH 自带的凭据 Remote，不会经过这个 HTTP 路由。

插件不再注册原有的 `/opencode-go` 聊天命令入口。Agent 仍可使用以下工具：

- `opencode_go_refresh_models`
- `opencode_go_usage`

模型选择器中的分组名是 **OpenCode Go**，路由 id 是 `opencode-go`。

## 配置项

在 profile 的 `cordis.patch.yml` 中覆盖 `opencode-go` 行的 config：

```yaml
- id: opencode-go
  config:
    provider: opencode-go
    displayName: OpenCode Go
    apiKeyEnv: OPENCODE_GO_API_KEY
    baseURL: https://opencode.ai/inference/go/openai/v1
```

该行的配置 schema 复用 DSH 自带的 `@deepseek-ai/dsh-llm-pi-ai/provider`，所以设置页能像普通 pi-ai provider 一样显示和编辑它。一般只需要改 `apiKeyEnv`。如果同一个 profile 中已经有别的插件占用 `opencode-go` 路由，可以把 `provider` 改成唯一名字，例如 `opencode-go-subq`。

配置页保存 Base URL 时使用的是 Host 返回的当前 Loader 行 id（`state.settingsNs`），所以重命名插件行后仍然能正确写入。

**输出上限**：OpenCode 模型列表里的 `limit.output` 是模型能力（有的高达 1M），不会被直接当作请求上限。DSH 0.4 中，路由的 `defaultMaxTokens` 只作为能力回退，真正成为每次请求默认上限的是模型条目的显式 `maxTokens`；因此插件会为每个提供的模型写入保守值（默认且最多 **32768**），可在行配置里用更小的值覆盖：

```yaml
- id: opencode-go
  config:
    defaultMaxTokens: 16384
```

模型选择器读取运行中的实时目录；设置页里的模型编辑区显示的是静态配置层。刷新后的完整列表可在配置页展开模型目录查看。

## 数据来源

| 数据 | 地址 | 时机 |
| --- | --- | --- |
| 模型列表 | `https://opencode.ai/inference/go/v1/models` | 启动（先读本地缓存再后台刷新）、凭据变化、手动刷新 |
| 套餐额度 | `https://opencode.ai/inference/go/v1/usage` | 仅在查询时 |
| 推理请求 | `https://opencode.ai/inference/go/openai/v1` | 由 DSH 按需发送 |

模型接口无需 key 也能返回公开目录；有 key 时返回该工作区可用的模型。额度接口需要一把有 Go 订阅的 key。

## 已知限制

- 额度接口只返回百分比与重置时间，不返回美元余额或剩余金额。
- 所有模型统一走 OpenAI Chat Completions 兼容入口；OpenCode 会为其它原生协议做转换。少数模型的原生特性（例如 Responses 的特定工具能力）可能因此不可用。
- 模型元数据来自 OpenCode 的模型列表；列表没有提供的字段使用 DSH 的保守默认值。
- 如果 DSH 没有提供 pi-ai provider 的 settings schema，插件不会接管 `opencode-go` 路由，以免该 provider 从设置页消失；此时只能使用额度查询和会话头能力。
- 插件以 `link:` 方式安装时，DSH 只会把 `peerDependencies` 中声明的包解析到宿主安装目录。因此 `package.json` 仍保留 `"@deepseek-ai/dsh-llm-pi-ai"` 和 `"@deepseek-ai/dsh-credentials"` 这两个 peer；运行时两者都是可选导入：凭据模块解析不到时使用与 DSH 相同的本地规则（挂载的凭据服务优先），provider schema 的裸导入失败时会回退到从 `DSH_INSTALL_DIR` 或宿主 `resources/app.asar` 解析安装目录里的 `provider-row.js`。只有两条路径都失败时才会报「pi-ai provider schema 未加载」。
- 修改链接目录里的 Host 代码后，需要重新启用插件或完整重启 DSH 才会加载新模块；仅刷新 Web 页面不会重载 Host 端。
- 包的入口 [index.js](index.js) 必须同时导出 `Config`（不只是 `lib/plugin.js`）：DSH 从包入口读取插件，缺少 `Config` 导出时 Models 设置页会因找不到 settings schema 而隐藏 OpenCode Go 行；`dev/host-smoke.mjs` 直接从包入口导入以覆盖这一点。
- 本插件不验证真实推理调用和额度读取，除非当前 profile 中配置了有效的 Go key。没有 key 时只能验证公开模型列表。
- 花费账本只统计启用本插件之后经由 DSH 发起的调用，不回溯历史用量，也不包含通过其他客户端使用同一把 key 的调用；从 DSH 之外或删除文件后不会自动恢复旧记录。
- 本插件与 OpenCode / Anomaly 无隶属关系；接口可能随上游调整。
- Web 配置页的真实浏览器渲染尚未在当前运行实例中验证；已通过模块加载、slot 注册和 Host 路由的本地 smoke test。

## 开发

无构建步骤，使用 Node.js 22.19+：

```powershell
node --check .\index.js
node --check .\client.js
node .\test\opencode.test.js
node .\test\store.test.js
node .\dev\host-smoke.mjs
node .\dev\client-smoke.mjs
node .\dev\live-models.mjs
```

也可以运行 `npm test`（依次执行上述本地测试和校验脚本，不访问网络）。`dev/host-smoke.mjs` 用 Node 模块 hook 提供 provider schema，覆盖路由注册、凭据 401 回退、额度与刷新工具、请求头边界、偏好持久化和离线缓存启动；`dev/client-smoke.mjs` 用迷你 React 替身验证浏览器半边的模块封装与 slot 注册；`dev/live-models.mjs` 会访问公开模型接口。

## License

MIT
