# @local/dsh-snapshot

DSH（DeepSeek Harness）插件：在会话被 token 截断前，把你的思考片段和代码读取记录持久化到本地；充值后新会话自动把之前的上下文带回，让你“续上次没说完的话”。

---

## 一、做了什么

DSH 的会话日志会在 token 压力大时被压缩或截断，之前的思考过程和刚读过的代码文件可能就此丢失。这个插件解决这个问题：

1. **捕获**：监听每个 agent 回合的 `assistant/message`（你的思考/推理内容）和 `tool/result`（你读取的代码文件路径与片段）。
2. **持久化**：每个回合结束时，把最近的思考片段和读取文件写入 profile 目录下的 `.dsh-snapshot.json`。它不写进会话日志，所以不会被会话压缩或 token 截断覆盖。
3. **恢复**：下一个 agent 创建时（比如充值后新开会话），通过 `agent.inject()` 把之前的思考摘要和最近读取的文件注入模型上下文，模型在下一回合就能看到“上次在想什么、读了哪些代码”。

---

## 二、为什么要这么做

- **会话日志易丢**：DSH 默认把思考和工具结果存在会话日志里，token 超过阈值后会压缩/截断，早期内容会被摘要替换或丢弃。
- **跨会话无记忆**：充值或重启后新会话拿不到上一轮的推理痕迹，复杂任务需要反复重读代码、重新梳理思路。
- **本地自持**：快照只存在你的 profile 目录，不上传任何服务器，你完全掌控数据。

---

## 三、安装与使用

### 前提

你已经在运行 DSH（DeepSeek Harness），并使用 `desktop` profile。

### 安装

插件已经接入你的 profile，配置在：

```
C:\Users\12643\.dsh\profiles\desktop\package.json
  "@local/dsh-snapshot": "file:D:/personal/dsh-snapshot"
```

如果你要在其他机器或 profile 使用，把插件仓库克隆到本地，然后在 profile 的 `package.json` dependencies 里加入：

```json
"@local/dsh-snapshot": "file:/path/to/dsh-snapshot"
```

并在同一 profile 的 `cordis.patch.yml` 里插入：

```yaml
- id: dsh-snapshot
  name: "@local/dsh-snapshot"
  config:
    enabled: true
```

执行 `pnpm install`（或 `dsh plugin --profile <你的profile> install`）链接依赖，然后**重启 DSH 客户端**即可自动加载。

### 使用

安装并重启后无需额外操作：

- 正常对话、读代码，插件自动在后台捕获并持久化。
- 每个回合结束后，`.dsh-snapshot.json` 会更新。
- 下一次新会话时，之前的思考摘要和最近读取的文件会自动注入，模型会在开头看到。

---

## 四、行为与限制

| 项目 | 说明 |
|------|------|
| 快照位置 | `<DSH_PROFILE_DIR>/.dsh-snapshot.json`（desktop 默认 `C:\Users\12643\.dsh\profiles\desktop\.dsh-snapshot.json`） |
| 思考片段 | 最近 60 条，每条 ≤1500 字，超出自动滚动覆盖 |
| 读取文件 | 最近 40 条，每条 ≤1200 字，超出自动滚动覆盖 |
| 会话日志 | 不写入，不受会话压缩/token 截断影响 |
| 生效时机 | 安装或修改后需重启 DSH 客户端 |

---

## 五、怎么自定义

直接编辑 `D:\personal\dsh-snapshot/index.js`：

- 修改 `snapPath` 改变快照存储位置。
- 修改 `appendThought` / `appendRead` 的截断长度或保留条数。
- 修改 `renderSnapshot()` 改变注入给模型的摘要格式。

改完后重启 DSH 客户端生效。

---

## 六、项目结构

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
