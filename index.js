import fs from 'node:fs';
import path from 'node:path';

export const name = 'dsh-session-snapshot';

export function apply(ctx) {
  const log = ctx.logger('dsh-session-snapshot');

  // --- 确定持久化目录（优先 profile 目录，回退到 cwd / env） ---
  let baseDir;
  try {
    const pc = ctx.get('profileContext', false);
    baseDir = pc && pc.profileDir ? pc.profileDir : undefined;
  } catch {}
  if (!baseDir) baseDir = process.env.DSH_PROFILE_DIR || process.cwd();
  const snapPath = path.join(baseDir, '.dsh-session-snapshot.json');

  // --- 快照状态 ---
  let state = {
    thoughts: [],
    reads: [],
    summary: '',
    savedAt: 0,
    breakpoint: null, // 上次会话被 token 截断时的断点快照
  };

  function load() {
    try {
      const raw = JSON.parse(fs.readFileSync(snapPath, 'utf-8'));
      state.thoughts = Array.isArray(raw.thoughts) ? raw.thoughts : [];
      state.reads = Array.isArray(raw.reads) ? raw.reads : [];
      state.summary = typeof raw.summary === 'string' ? raw.summary : '';
      state.breakpoint = raw.breakpoint || null;
      state.savedAt = typeof raw.savedAt === 'number' ? raw.savedAt : 0;
    } catch {}
  }
  function persist() {
    try {
      state.savedAt = Date.now();
      fs.writeFileSync(snapPath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (e) {
      log.warn('persist snapshot failed', String(e && e.message || e));
    }
  }
  load();

  // --- 内容提取 ---
  function extractText(content) {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content.map(b =>
        typeof b === 'string' ? b : (b && (b.text || b.content || ''))
      ).join('\n');
    }
    return String(content || '');
  }

  // --- 捕获 ---
  function appendThought(content) {
    const text = extractText(content).trim();
    if (!text) return;
    state.thoughts.push({ t: Date.now(), c: text.slice(0, 1500) });
    if (state.thoughts.length > 60) state.thoughts = state.thoughts.slice(-60);
  }

  function appendRead(res) {
    if (!res || !res.message) return;
    const content = res.message.content;
    if (!content) return;
    const file = res.message.callId ? `tool-result:${String(res.message.callId)}` : 'tool-result';
    state.reads.push({ f: String(file), p: extractText(content).slice(0, 1200), t: Date.now() });
    if (state.reads.length > 40) state.reads = state.reads.slice(-40);
  }

  // --- 截断断点：每个回合结束时冻结当前上下文，下次直接续从这里，避免重复思考和重复检索 ---
  function captureBreakpoint() {
    state.breakpoint = {
      truncatedAt: Date.now(),
      lastThoughts: state.thoughts.slice(-5).map(x => x.c),
      lastReads: state.reads.slice(-5).map(x => x.f),
      hint: '上次对话在 token 截断前中断。以上是截断时的思考片段和刚读取的文件，请直接从这里续写，避免重复思考和重复检索已读内容。',
    };
  }

  // --- 渲染注入给模型的快照文本 ---
  function renderSnapshot() {
    const parts = [];
    if (state.summary) parts.push(`# 之前会话的思考总结\n${state.summary}`);
    if (state.breakpoint) {
      const b = state.breakpoint;
      const lines = [
        `- 中断时间：${new Date(b.truncatedAt).toLocaleString()}`,
        `- 提示：${b.hint}`,
      ];
      if (b.lastThoughts.length) {
        lines.push(`- 截断前最近思考：\n${b.lastThoughts.map(t => `  - ${t}`).join('\n')}`);
      }
      if (b.lastReads.length) {
        lines.push(`- 截断前最近读取文件：\n${b.lastReads.map(f => `  - ${f}`).join('\n')}`);
      }
      parts.push(`# 上次对话截断断点（续从这里）\n${lines.join('\n')}`);
    }
    if (state.thoughts.length) {
      parts.push(`# 最近思考片段\n${state.thoughts.slice(-8).map(x => `- ${x.c}`).join('\n')}`);
    }
    if (state.reads.length) {
      parts.push(`# 最近读取的文件\n${state.reads.slice(-8).map(x => `- ${x.f}\n  ${x.p}`).join('\n')}`);
    }
    return parts.length ? parts.join('\n\n') : null;
  }

  // --- 监听 agent 创建：注入旧快照，并为新 agent 注册会话事件捕获 ---
  // 注意：dsh-agent 的 assistant/message、tool/result、turn/end 只是 session 的
  // 持久化 append 事件，不走 agent 总线；必须监听 agent.ctx 的 session/event，
  // 并把 event.subject === agent.session 的事件取过来。
  ctx.on('agent/created', (carrier, _name, payload) => {
    const agent = payload && payload.agent;
    if (!agent) return;

    // 注入之前的断点与思考摘要（下一次模型请求会看到）
    const content = renderSnapshot();
    if (content && typeof agent.inject === 'function') {
      try {
        agent.inject({ content, source: { kind: 'dsh-session-snapshot' } });
      } catch (e) {
        log.warn('inject snapshot failed', String(e && e.message || e));
      }
    }

    // 为该 agent 的会话事件总线注册捕获与持久化
    const bus = agent.ctx;
    if (bus && typeof bus.on === 'function') {
      bus.on('session/event', (subject, event) => {
        if (subject !== agent.session) return;
        switch (event.type) {
          case 'assistant/message':
            appendThought(event.data && event.data.message && event.data.message.content);
            break;
          case 'tool/result':
            appendRead(event.data);
            break;
          case 'turn/end':
            captureBreakpoint();
            persist();
            break;
          default:
            break;
        }
      });
    }
  });
}
