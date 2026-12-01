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

## 在 DSH 里边用边改（推荐）

这个包本身就是「源码即产物」：没有编译步骤，`index.js` 就是最终代码。所以想让它在 DSH 里可编辑、改完立刻能用，按下面走：

1. 把整个目录放到本机固定位置，例如 `~/dsh-plugins/dsh-project-flow`。
2. 插件页 → 添加插件 → 填本机绝对路径（走 `link:` 软链，不复制）：
   ```sh
   dsh plugin --profile desktop add ~/dsh-plugins/dsh-project-flow
   ```
3. 之后直接编辑 `~/dsh-plugins/dsh-project-flow/index.js`，保存即可 —— 插件目录是软链，profile 里拿到的就是你这份文件。
4. 改了 `index.js` 后在插件页点重载，或重启 DSH；改的是 `cordis.patch.yml` 则通常无需重启（该层被监视热重载）。

工具定义在 `index.js` 里 `ctx.tools.register({...})` 那一段：`name` 改了就换工具名，`parameters` 加一个键就多一个入参，`execute` 里就是全部逻辑，`prompt()` 里改提示词即可调整拆解粒度。想加第二个工具，复制整段 `ctx.tools.register(...)` 再起个名字就行。

也可以在 DSH 会话里直接让 Agent 改这份文件（文件就在你的工作目录下），例如「把 dsh-plugins/dsh-project-flow/index.js 的节点上限从 24 改成 40，然后重载插件」。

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
