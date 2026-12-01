# dsh-project-flow

给 DSH（DeepSeek Harness，CLI 命令 `dsh`）用的插件：把任意领域项目拆成「项目 → 阶段 → 工序」的开发流程思维导图，输出节点树和 Mermaid mindmap，可直接粘进画布或文档。

## 安装

三种方式任选其一，`--profile` 后面填你实际在用的 profile（网页版一般 `web`，桌面版一般 `desktop`）。

1）tarball（最稳，离线可装）

```sh
npx @deepseek-ai/dsh plugin --profile web add ./dsh-project-flow-1.0.0.tgz
```

2）GitHub 直装

```sh
npx @deepseek-ai/dsh plugin --profile web add github:Like6666666666/dsh-project-flow
```

3）本地目录（改代码即时生效）

```sh
npx @deepseek-ai/dsh plugin --profile web add /绝对路径/dsh-project-flow
```

安装完核对并启动：

```sh
npx @deepseek-ai/dsh plugin --profile web list
npx @deepseek-ai/dsh --profile web --dump-config
npx @deepseek-ai/dsh web
```

卸载：

```sh
npx @deepseek-ai/dsh plugin --profile web remove dsh-project-flow
```

## 配置 API Key

插件自带 `cordis.patch.yml`，默认读环境变量 `DEEPSEEK_API_KEY`。想换模型或写死 key，编辑 profile 自己的 `$DSH_HOME/cordis.patch.yml`（注意整块替换 config，不能只写一个键）：

```yaml
- id: dsh-project-flow
  config:
    baseUrl: https://api.deepseek.com
    model: deepseek-chat
    apiKey: sk-xxxx
    timeoutMs: 60000
```

不配 key 时 `mode=offline` 仍可用，只是不调模型、按你给的阶段和工序直接建图。

## 能力

- 工具 `project_flow`：模型可直接调用，参数 `name`（必填）、`domain`、`owner`、`start`、`due`、`note`、`phases[]`、`steps[]`、`mode`。
- 斜杠命令 `/flow 项目名`：宿主组合了 commands 服务时自动注册，秒出一张 mindmap 文本。
- 返回 `nodes`（`kind` 为 `root` / `phase` / `step` / `note`，带 `progress` 与 `note`）、`mermaid`、`problems`（重复 id、多根、断链、自引用、未知类型）。

## 输出示例

```mermaid
mindmap
  项目名
    阶段一
      工序A
```

## 兼容性

纯 JS，无任何第三方依赖，不 import dsh 内部包，Node 18+（需要全局 `fetch`）。卸载插件即自动注销工具与命令。
