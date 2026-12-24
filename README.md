# dsh-snapshot

DSH（DeepSeek Harness）插件：在会话被 token 截断前，把你的思考片段和代码读取记录持久化到本地；充值后新会话自动把之前的上下文带回，让你“续上次没说完的话”。

---

## 它是什么

dsh-snapshot 是一个跑在你自己机器上的 DSH 附加插件。DSH 默认把思考和工具结果存在会话日志里，token 超过阈值后会被压缩或截断，之前的推理过程和刚读过的代码文件就可能丢失。这个插件把这些痕迹另存到 profile 目录的本地文件，不进会话日志，不受截断影响；下一个 agent 回合创建时，通过 `agent.inject()` 把之前的思考摘要和最近读取的文件带回模型上下文。

目标：**复杂任务不再因为会话截断而丢失上下文，充值或重启后能直接续上。**

---

## 为什么要这么做

- **会话日志易丢**：DSH 会话日志在 token 压力大时会压缩/截断，早期思考和代码读取记录会被摘要替换或丢弃。
- **跨会话无记忆**：充值或重启后新会话拿不到上一轮的推理痕迹，复杂任务需要反复重读代码、重新梳理思路。
- **本地自持**：快照只存在你的 profile 目录，不上传任何服务器，数据完全掌控在你自己手里。

---

## 安装

### 方式一：DSH 官方 CLI（推荐）

适用于已经安装 `dsh` 命令的用户，在 macOS/Linux 终端或 Windows PowerShell 中运行。`<你的 profile>` 替换为实际启动的 profile 名称（桌面版通常是 `desktop`）。

```sh
dsh plugin --profile <你的 profile> add "https://github.com/1264362700/dsh-snapshot/releases/download/v1.0.0/dsh-snapshot-1.0.0.tgz"
```

将 `v1.0.0` 替换为你实际使用的发行版本。命令使用 GitHub Release 的固定版本 URL，不是 `npm install -g`，也不是安装裸 npm 包名。

安装完成后，**手动完全退出并重开 DSH 客户端**，插件才会加载。

### 方式二：从源码目录安装

如果你已经把仓库 clone 到本地，可以直接指向源码目录：

1. 将插件仓库 clone 到你选择的目录，例如 `~/dsh-snapshot`。
2. 在你的 profile `package.json` dependencies 里加入：

   ```json
   "dsh-snapshot": "file:~/dsh-snapshot"
   ```

3. 在同一 profile 的 `cordis.patch.yml` 里插入：

   ```yaml
   - id: dsh-snapshot
     name: "dsh-snapshot"
     config:
       enabled: true
   ```

4. 执行 `pnpm install`（或 `dsh plugin --profile <你的 profile> install`）链接依赖，然后重启 DSH 客户端。

---

## 安装会改什么，怎么确认

- `dsh plugin add` 会把插件包链接进你的 profile `node_modules`，并把 `cordis.patch.yml` 中的 `dsh-snapshot` 条目应用到插件层。
- 重启 DSH 后，插件自动开始捕获每个 agent 回合的思考和代码读取，并在回合结束时写入 profile 目录下的 `.dsh-snapshot.json`。
- 确认方式：新开一个会话，读一段代码，结束回合后检查 profile 目录是否出现 `.dsh-snapshot.json`；下一个会话开头模型应能看到之前的思考摘要。

---

## 使用

安装并重启后无需额外操作：

- 正常对话、读代码，插件自动在后台捕获并持久化。
- 每个回合结束后，`.dsh-snapshot.json` 会更新。
- 下一次新会话时，之前的思考摘要和最近读取的文件会自动注入，模型会在开头看到。

---

## 行为与限制

| 项目 | 说明 |
|------|------|
| 快照位置 | `<DSH_PROFILE_DIR>/.dsh-snapshot.json` |
| 思考片段 | 最近 60 条，每条 ≤1500 字，超出自动滚动覆盖 |
| 读取文件 | 最近 40 条，每条 ≤1200 字，超出自动滚动覆盖 |
| 会话日志 | 不写入，不受会话压缩/token 截断影响 |
| 生效时机 | 安装或修改后需完全退出并重开 DSH 客户端 |

---

## 怎么自定义

编辑仓库中的 `index.js`：

- 修改 `snapPath` 改变快照存储位置。
- 修改 `appendThought` / `appendRead` 的截断长度或保留条数。
- 修改 `renderSnapshot()` 改变注入给模型的摘要格式。

改完后重新打包发布或重新指向源码目录，再重启 DSH 客户端生效。

---

## 项目结构

```
dsh-snapshot/
├── package.json          # 插件包声明，dsh.bundle.patch 指向 cordis.patch.yml
├── cordis.patch.yml      # DSH bundle patch，向 profile 注入 dsh-snapshot 插件条目
├── index.js              # 插件主体：捕获、持久化、注入
├── locale/en.json        # 英文元数据
├── locale/zh.json        # 中文元数据
└── README.md             # 本说明文档
```

---

## 仓库

`https://github.com/1264362700/dsh-snapshot.git`
