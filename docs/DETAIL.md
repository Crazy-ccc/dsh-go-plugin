# OpenCode Go

把 OpenCode Go 订阅接入 DeepSeek Harness，并在模型列表变化时随时刷新。

## 它做什么

- 注册 `opencode-go` 模型路由，使用 `https://opencode.ai/inference/go/openai/v1` 的 OpenAI Chat Completions 兼容入口。
- 从 OpenCode 官方模型列表读取模型 id、显示名、上下文长度、图像输入和思考档位。列表里的输出上限只代表模型能力，不会成为每次请求的默认上限；为适配 DSH 0.4（只有模型条目的显式 `maxTokens` 会成为请求默认上限），插件给每个模型条目写入保守的 `defaultMaxTokens`（默认且最多 32768，可调低）。
- 模型目录展示 OpenCode 返回的套餐元数据：上下文、最大输出、思考档位、原生接口、各档月额度（Go / Go Plus / Go Teams），以及免费、推荐、ZDR、训练数据和区域限制徽标。
- 模型目录默认展开，支持按名称/ID 搜索，以及「全部 / 免费 / ZDR / 支持思考」筛选；`go.monthly_usage` 以套餐档位额度芯片展示（如 `Go $100`），免费模型单独标注。
- 在配置页点击「刷新模型」或由 Agent 调用 `opencode_go_refresh_models` 工具时立即更新路由，不需要重启。
- 在 `llm-pi-ai/request-headers` 上为每个会话写入真实的 `x-opencode-session`，且只在 `opencode.ai` 主机、只对本插件路由生效。
- 通过配置页或 `opencode_go_usage` 工具读取 5 小时、每周、每月三个额度窗口。
- 复用 DSH 自带的 pi-ai provider-row schema，使 `opencode-go` 在 **Settings → Models** 中保持可见、可编辑；如果该 schema 不可用，则不会接管已有路由，避免 provider 从设置页消失。
- 左侧栏默认显示 OpenCode Go 入口，点击打开独立配置页：保存/清除 API key、修改 Base URL、查看三窗口额度、刷新并浏览模型列表。
- 独立配置页固定使用简体中文界面。
- 页面右上角的「固定在左侧栏」开关控制左侧栏入口的显示或隐藏，选择保存在 Host 的 `$DSH_HOME/plugin-data/opencode-go/settings.json`，浏览器本地只是首屏缓存。
- 额度卡片显示已用与剩余百分比、上次更新时间；可开启每 60 秒一次的自动刷新；HTTP 429 会进入 30 秒冷却并显示倒计时。
- 保存、刷新等操作在按钮上显示加载文案；页面有错误边界与重试；窄屏下自动收紧布局。
- 每次成功刷新都会把模型目录缓存到 `$DSH_HOME/cache/opencode-go/models.json`；启动时先使用缓存，再后台刷新，网络失败不会清空已有模型。
- 页面写入 Base URL 时使用 Host 返回的实际 Loader 行 id（`settingsNs`），兼容重命名后的插件行。
- 监听 `llm/stream` 的 `usage` 分片，按模型列表中的 token 价格估算每次请求花费并按模型累计；账本保存在 `$DSH_HOME/plugin-data/opencode-go/usage-ledger.json`（5 秒防抖合并写盘，停用时立即 flush），随 `/usage` 的 `monthly.resetsAt` 重置日期清零。「本周期模型花费」卡片展示本周期总花费、请求次数与重置日期，每个模型自己的花费显示在模型目录对应行的尾部，并注明与月度额度同周期重置。
- **Plugins → OpenCode Go** 的 bundle 页面复用同一个配置页，作为隐藏左侧栏入口后的备用入口。

## 凭据

默认引用 `OPENCODE_GO_API_KEY`。在 **Settings → Models → OpenCode Go** 中保存，或通过同名环境变量提供。Host 使用 DSH 凭据 seam 的 `resolveCredentialRef` 与 `normalizeApiKey`：挂载凭据服务时以它为准，否则才回退到 launch environment；非法字符会被拒绝。key 不会出现在命令结果、工具结果、模型列表或日志中。

## Agent 工具

插件不再注册 `/opencode-go` 聊天命令入口。Agent 可使用 `opencode_go_refresh_models` 和 `opencode_go_usage` 两个工具。

## 限制

额度接口只提供百分比和重置时间，不提供美元余额。没有有效 Go key 时，只能验证公开模型列表，无法验证真实推理与额度读取。

花费金额是根据 `cost.text` 价格表与 DSH 上报的 token 用量计算的估算值；DSH 流式接口不透传 OpenCode 响应中的 `opencode.allowance`，因此实际计入额度以 OpenCode 控制台为准。只统计本插件启用后经由 DSH 发起的调用，不回溯历史用量或其他客户端的调用。

模型选择器读取实时目录；设置页的模型编辑区是静态配置层，完整实时列表可在配置页展开模型目录查看。
