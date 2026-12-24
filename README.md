# @local/dsh-snapshot

DSH 插件：在 token 截断前捕获你的思考和代码读取痕迹，充值后新会话自动带回。

## 做什么

- 监听每个 agent 回合的 `assistant/message`（你的思考/推理内容）和 `tool/result`（你读取的代码文件路径和片段）。
- 回合结束时把快照持久化到 profile 目录的 `.dsh-snapshot.json`，不写入会话日志，不受会话压缩/token 截断影响。
- 下一个 agent 创建时，通过 `agent.inject()` 把之前的思考摘要和最近读取的文件带入模型上下文，让你“续上次没说完的话”。

## 文件

| 文件 | 说明 |
|------|------|
| `package.json` | 插件包声明，`dsh.bundle.patch` 指向 `cordis.patch.yml` |
| `cordis.patch.yml` | DSH bundle patch，向 profile 注入 `dsh-snapshot` 插件条目 |
| `index.js` | 插件主体：捕获、持久化、注入 |
| `locale/en.json` | 英文元数据 |
| `locale/zh.json` | 中文元数据 |
| `README.md` | 说明文档 |

## 安装

插件已安装在你的 desktop profile：

```
C:\Users\12643\.dsh\profiles\desktop\package.json
  "@local/dsh-snapshot": "file:D:/personal/dsh-snapshot"
```

重启 DSH 客户端后自动加载，无需额外操作。

## 行为

- 最近 60 条思考片段（每条 ≤1500 字），自动滚动覆盖。
- 最近 40 条读取文件（每条 ≤1200 字），自动滚动覆盖。
- 快照文件：`<DSH_PROFILE_DIR>/.dsh-snapshot.json`（desktop profile 默认 `C:\Users\12643\.dsh\profiles\desktop\.dsh-snapshot.json`）。
- 像调整存储位置、捕获事件、片段长度？直接编辑 `D:\personal\dsh-snapshot/index.js`，改完后重启 DSH 生效。

## 源码

本仓库：`https://github.com/1264362700/dsh-snapshot.git`
