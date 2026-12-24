import fs from 'node:fs';
import path from 'node:path';

export const name = 'dsh-snapshot';

export function apply(ctx) {
  const log = ctx.logger('dsh-snapshot');

  // --- 确定持久化目录（优先 profile 目录，回退到 cwd） ---
  let baseDir;
  try {
    const pc = ctx.get('profileContext', false);
    baseDir = pc && pc.profileDir ? pc.profileDir : undefined;
  } catch {}
  if (!baseDir) baseDir = process.env.DSH_PROFILE_DIR || process.cwd();
  const snapPath = path.join(baseDir, '.dsh-snapshot.json');

  // --- 快照状态 ---
  let state = { thoughts: [], reads: [], summary: '', savedAt: 0 };

  function load() {
    try {
      state = JSON.parse(fs.readFileSync(snapPath, 'utf-8'));
      if (!Array.isArray(state.thoughts)) state.thoughts = [];
      if (!Array.isArray(state.reads)) state.reads = [];
      if (typeof state.summary !== 'string') state.summary = '';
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

  // --- 捕获 ---
  function extractText(content) {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content.map(b =>
        typeof b === 'string' ? b : (b && (b.text || b.content || ''))
      ).join('\n');
    }
    return String(content || '');
  }

  function appendThought(content) {
    const text = extractText(content).trim();
    if (!text) return;
    state.thoughts.push({ t: Date.now(), c: text.slice(0, 1500) });
    if (state.thoughts.length > 60) state.thoughts = state.thoughts.slice(-60);
  }

  function appendRead(res) {
    if (!res) return;
    const file = res.file || res.path || (res.args && (res.args.file || res.args.path));
    if (!file) return;
    const content = res.output || res.content || res.text || res.value || '';
    state.reads.push({ f: String(file), p: extractText(content).slice(0, 1200), t: Date.now() });
    if (state.reads.length > 40) state.reads = state.reads.slice(-40);
  }

  // --- 渲染快照文本 ---
  function renderSnapshot() {
    const parts = [];
    if (state.summary) parts.push(`# 之前会话的思考总结\n${state.summary}`);
    if (state.thoughts.length) {
      parts.push(`# 最近思考片段\n${state.thoughts.slice(-8).map(x => `- ${x.c}`).join('\n')}`);
    }
    if (state.reads.length) {
      parts.push(`# 最近读取的文件\n${state.reads.slice(-8).map(x => `- ${x.f}\n  ${x.p}`).join('\n')}`);
    }
    return parts.length ? parts.join('\n\n') : null;
  }

  // --- 监听 agent 创建：注入旧快照，并为新 agent 注册捕获 ---
  ctx.on('agent/created', (payload) => {
    const agent = payload && payload.agent;
    if (!agent) return;

    // 注入之前的快照（下一次模型请求会看到）
    const content = renderSnapshot();
    if (content && typeof agent.inject === 'function') {
      try {
        agent.inject({ content, source: { kind: 'dsh-snapshot' } });
      } catch (e) {
        log.warn('inject snapshot failed', String(e && e.message || e));
      }
    }

    // 为该 agent 的事件总线注册捕获与持久化
    const bus = agent.ctx || agent;
    if (bus && typeof bus.on === 'function') {
      bus.on('assistant/message', (msg) => {
        appendThought(msg && msg.content);
      });
      bus.on('tool/result', (res) => {
        appendRead(res);
      });
      bus.on('turn/end', () => {
        persist();
      });
    }
  });
}
