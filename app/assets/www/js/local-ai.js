/* 苏子记账 · 可选端侧大模型（llama.cpp / GGUF）
 * 模型推理只在手机本机；不调用任何云端模型、不需要 API Key、没有按 Token 计费。
 * 未导入模型时，这里只显示准备步骤；手动记账、速记、预算和导出完全不依赖本页。 */
'use strict';

const localAi = { status: null, timer: null, busy: false, messages: [], feedback: '', pendingId: '', contextSig: '' };
const LOCAL_MODEL_PAGE = 'https://modelscope.cn/models/Qwen/Qwen3-4B-GGUF/files';
function localAiNativeAvailable() { return typeof window.SuziNative !== 'undefined' && typeof window.SuziNative.localAiStatus === 'function'; }
function localAiRefresh(silent = true) {
  if (!localAiNativeAvailable()) {
    localAi.status = { nativeAvailable: false, modelReady: false, importing: false, running: false, starting: false, ready: false, error: '端侧模型只在 Android arm64 手机上运行；当前是浏览器预览。' };
    return localAi.status;
  }
  const prev = localAi.status;
  try { localAi.status = JSON.parse(window.SuziNative.localAiStatus()); }
  catch (e) { localAi.status = { nativeAvailable: true, error: '读取本地引擎状态失败：' + e.message, false: true }; }
  const key = s => s ? [s.ready, s.starting, s.importing, s.modelReady, s.running, s.error, Math.round((s.copiedBytes || 0) / 1048576), s.totalBytes, s.modelBytes].join('|') : '';
  if (!silent || key(prev) !== key(localAi.status)) { if (ui.tab === 'ai' && !localAi.busy) render({ keepScroll: true }); }
  return localAi.status;
}
function localAiEnsurePoll() {
  if (localAi.timer) return;
  localAi.timer = setInterval(() => {
    // Poll silently: only a real status transition may re-render. Rebuilding the page every
    // 800ms used to blur the input and dismiss the soft keyboard while the user was typing.
    if (ui.tab === 'ai') localAiRefresh(true);
    else { clearInterval(localAi.timer); localAi.timer = null; }
  }, 800);
}
function fmtBytes(n) { n = Number(n) || 0; if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB'; return (n / 1048576).toFixed(n >= 104857600 ? 0 : 1) + ' MB'; }
window.SuziLocalAi = {
  onImportProgress(copied, total) { if (localAi.status) { localAi.status.importing = true; localAi.status.copiedBytes = Number(copied) || 0; localAi.status.totalBytes = Number(total) || 0; } if (ui.tab === 'ai') render({ keepScroll: true }); },
  onImportDone(ok, msg) { localAi.feedback = msg || ''; localAiRefresh(); toast(msg || (ok ? '模型已导入' : '模型导入失败')); if (ok) { if (localAi.status) localAi.status.starting = true; localAiEnsurePoll(); } if (ui.tab === 'ai') render({ keepScroll: true }); },
  onResult(id, ok, content, msg) {
    if (id !== localAi.pendingId) return;
    localAi.busy = false; localAi.pendingId = '';
    localAi.messages.push(ok ? { role: 'assistant', content: String(content || '').trim() } : { role: 'error', content: String(msg || '本地推理失败') });
    if (ui.tab === 'ai') render({ keepScroll: true, toBottom: true });
  }
};

/** Build a compact ledger snapshot from THIS device only. Nothing here leaves the phone. */
function localAiLedgerSnapshot() {
  const ym = monthKey(); const s = summarize(ym);
  const prev = new Date(); prev.setMonth(prev.getMonth() - 1); const pS = summarize(monthKey(prev));
  const lines = [];
  lines.push(`今天是 ${dateKey(new Date())}，当前月份 ${ym}。`);
  if (!state.tx.length) lines.push('账本目前没有任何账单，是全新的空账本。');
  else {
    lines.push(`本月：支出 ¥${fmtNum(s.expense)}（${s.expCount}笔），收入 ¥${fmtNum(s.income)}（${s.incCount}笔），结余 ¥${fmtNum(s.balance)}。`);
    lines.push(`上月：支出 ¥${fmtNum(pS.expense)}，收入 ¥${fmtNum(pS.income)}。`);
    const cats = Object.entries(s.byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ¥${fmtNum(v)}`).join('；') || '无支出';
    lines.push(`本月支出大类：${cats}。`);
    const subs = {}; for (const t of s.txs) if (t.type === 'expense' && t.subcategory) subs[t.category + '-' + t.subcategory] = round2((subs[t.category + '-' + t.subcategory] || 0) + t.amount);
    if (Object.keys(subs).length) lines.push(`二级分类支出：${Object.entries(subs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ¥${fmtNum(v)}`).join('；')}。`);
    const incs = {}; for (const t of s.txs) if (t.type === 'income') incs[t.category] = round2((incs[t.category] || 0) + t.amount);
    if (Object.keys(incs).length) lines.push(`本月收入构成：${Object.entries(incs).map(([k, v]) => `${k} ¥${fmtNum(v)}`).join('；')}。`);
    lines.push(state.budget.total > 0 ? `本月总预算 ¥${fmtNum(state.budget.total)}，剩余 ¥${fmtNum(round2(state.budget.total - s.expense))}。` : '本月尚未设置总预算。');
    lines.push('最近账单（日期 类型 大类-子类 备注 金额 账户）：');
    for (const t of s.txs.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 24)) lines.push(`${t.date} ${t.type === 'income' ? '收入' : '支出'} ${categoryPath(t)} ${t.note || ''} ¥${fmtNum(t.amount)} ${t.account || ''}`);
  }
  if (state.goals.length) lines.push('攒钱目标：' + state.goals.map(g => `${g.title}(目标¥${fmtNum(g.target)})`).join('；') + '。');
  return lines.join('\n');
}
function localAiSystemPrompt() {
  return '你是「苏子记账」的本机离线财务助手，运行在用户手机本地，没有联网，也不需要任何云端账号。请用简体中文回答。只根据用户最后一条消息里提供的【最新账本摘要】算账和给建议，不编造摘要里没有的交易；金额要准确。历史对话里的旧数字可能已经过期，必须以最后一条消息的最新摘要为准。如果最新摘要显示账本为空或数据不足，就直说并鼓励用户记下第一笔。回答简洁、友好、可执行，一般不超过220字，不用Markdown表格。\n/no_think';
}
function localAiLedgerSignature() {
  return state.tx.map(t => [t.id, t.type, t.amount, t.category, t.subcategory || '', t.fee || 0, t.date].join(':')).join('|') + '#' + state.tx.length + '#' + (state.budget.total || 0);
}
function sendLocalAiMessage(rawText) {
  const text = String(rawText || '').trim();
  if (!text) { toast('先输入想问的问题'); return; }
  if (localAi.busy) { toast('本地模型正在思考，稍等一下'); return; }
  const s = localAi.status || {};
  if (!s.ready) { toast('本地模型还没准备好，请先导入并加载模型'); return; }
  // A small on-device model strongly copies earlier answers. When bills changed, invalidate the
  // old dialogue so "本月没有交易" can never override fresh ledger numbers.
  const sig = localAiLedgerSignature();
  if (localAi.contextSig && localAi.contextSig !== sig) { localAi.messages = []; }
  localAi.contextSig = sig;
  localAi.busy = true; localAi.pendingId = 'local_' + Date.now();
  localAi.messages.push({ role: 'user', content: text.slice(0, 500) });
  // Keep earlier turns for follow-up questions, but put FRESH ledger data next to the latest question.
  const history = localAi.messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(0, -1).slice(-6).map(m => ({ role: m.role, content: m.content }));
  const latestQuestion = `【最新账本摘要｜${new Date().toLocaleString('zh-CN', { hour12: false })}】\n${localAiLedgerSnapshot()}\n\n【用户问题】${text.slice(0, 500)}`;
  const payload = { id: localAi.pendingId, messages: [{ role: 'system', content: localAiSystemPrompt() }, ...history, { role: 'user', content: latestQuestion }], maxTokens: 360, temperature: 0.25 };
  render({ keepScroll: false, toBottom: true });
  try { window.SuziNative.localAiChat(JSON.stringify(payload)); }
  catch (e) { localAi.busy = false; localAi.pendingId = ''; localAi.messages.push({ role: 'error', content: '调用本地引擎失败：' + e.message }); render({ toBottom: true }); }
}

function renderLocalAi() {
  localAiEnsurePoll();
  if (localAiNativeAvailable()) { try { localAi.status = JSON.parse(window.SuziNative.localAiStatus()); } catch (e) { /* keep previous status */ } }
  const s = localAi.status || (localAi.status = { nativeAvailable: false });
  const native = localAiNativeAvailable();
  let body = '';
  if (!native) {
    body = `<section class="local-ai-setup"><div class="la-orb">🧠</div><h3>本机离线大模型</h3><p>这个页面在 Android arm64 安装包里启用。当前是浏览器预览，没有手机本地推理引擎。</p><p>模型完全在本机运行：不需要 API Key，不按 Token 收费，账本不会发到云端。</p></section>`;
  } else if (!s.nativeAvailable) {
    body = `<section class="local-ai-setup"><div class="la-orb">🧠</div><h3>本机没有可用的 arm64 推理库</h3><p>你的设备 ABI：${escapeHtml(s.abi || '未知')}。当前 APK 的端侧引擎只打包了 arm64-v8a；普通手机若显示这里，请把状态页日志发我。</p><p class="la-err">${escapeHtml(s.error || '')}</p></section>`;
  } else if (s.importing) {
    const copied = Number(s.copiedBytes) || 0, total = Number(s.totalBytes) || 0; const pct = total > 0 ? Math.min(100, copied / total * 100) : 0;
    body = `<section class="local-ai-setup"><div class="la-orb pulse">📦</div><h3>正在把模型复制到 App 私有目录</h3><p>模型只留在本机。文件约 2.5GB，复制期间请保持屏幕亮着、不要退出。</p><div class="la-progress"><i style="width:${pct}%"></i></div><div class="la-progress-text">${fmtBytes(copied)} / ${total > 0 ? fmtBytes(total) : '计算中'} ${total > 0 ? `· ${pct.toFixed(0)}%` : ''}</div></section>`;
  } else if (!s.modelReady) {
    body = `<section class="local-ai-setup"><div class="la-orb">🧠</div><h3>把免费大模型装进你的手机</h3><p>不消耗云端 Token：模型文件下载一次，之后每次回答都由手机自己算。推荐 <b>Qwen3-4B (Q4_K_M)</b>，约 <b>2.50 GB</b>，适合 8GB 以上内存。</p>
      <div class="la-steps"><div><b>1</b><span>用手机浏览器打开魔搭，下载 <code>Qwen3-4B-Q4_K_M.gguf</code>（约2.5GB，建议 Wi-Fi）。</span></div><div><b>2</b><span>回到这里点「导入已下载的模型」，选中那个 <code>.gguf</code> 文件。</span></div><div><b>3</b><span>等待复制和加载完成，就能离线查账、复盘。全程无账号、无 API Key。</span></div></div>
      <button class="btn-primary la-btn" type="button" data-action="local-download">① 去浏览器下载 Qwen3-4B GGUF（约2.5GB）</button>
      <button class="btn-soft la-btn" type="button" data-action="local-import">② 已下载，导入 GGUF 模型</button>
      ${s.error ? `<div class="la-err">${escapeHtml(s.error)}</div>` : ''}
      <p class="la-tip">模型文件不打包进 APK。App 只使用上方官方魔搭页面供你手动下载；推理时连接本机 127.0.0.1，不把账单或问题发给云端。</p></section>`;
  } else if (s.starting || (s.modelReady && !s.running && !s.ready)) {
    body = `<section class="local-ai-setup"><div class="la-orb pulse">✨</div><h3>正在把模型载入手机内存</h3><p>模型 ${fmtBytes(s.modelBytes)} 正在本机加载，首次可能需要十几秒到一两分钟。加载只做一次，本页可保持打开。</p><div class="la-loader"><i></i><i></i><i></i></div><button class="btn-soft la-btn" type="button" data-action="local-start">重新加载 / 查看状态</button>${s.error ? `<div class="la-err">${escapeHtml(s.error)}</div>` : ''}</section>`;
  } else {
    body = `<div class="la-chat">
      <div class="la-model-strip"><span class="la-dot"></span><b>本地离线模型已就绪</b><span>${fmtBytes(s.modelBytes)} · 0 云端 Token</span></div>
      ${native && !localAi.messages.length ? `<div class="la-welcome"><div class="la-orb small">🧠</div><h3>问本机 AI，账本不出手机</h3><p>统计数字由本地账本精确计算，模型只负责用自然语言点评。当前账本共 ${state.tx.length} 笔。</p><div class="la-suggest">${['这个月花了多少？','帮我复盘一下本月消费','我该怎么省一点？'].map(x => `<button type="button" data-action="local-suggest" data-text="${escapeHtml(x)}">${escapeHtml(x)}</button>`).join('')}</div></div>` : ''}
      <div class="la-messages">${localAi.messages.map(m => m.role === 'error' ? `<div class="la-msg error"><b>本地引擎提示</b><br>${escapeHtml(m.content)}</div>` : `<div class="la-msg ${m.role}">${escapeHtml(m.content).replace(/\n/g, '<br>')}</div>`).join('')}${localAi.busy ? `<div class="la-msg assistant thinking">本地模型思考中<span class="la-dots"><i></i><i></i><i></i></span></div>` : ''}</div>
      <form id="localAiForm" class="la-compose" autocomplete="off"><input id="localAiInput" name="message" type="text" maxlength="500" placeholder="问本月花了多少、哪里可以省…" ${localAi.busy ? 'disabled' : ''}><button type="submit" ${localAi.busy ? 'disabled' : ''}>问本地 AI</button></form>
      <div class="la-chat-foot"><span>推理在手机 CPU 上运行，比云模型慢，回答可能出错，金额以账单页为准。</span><button type="button" data-action="local-clear">清空对话</button></div>
    </div>`;
  }
  return `<div class="page-head"><div><div class="eyebrow">端侧大模型 · 无 API Key · 无按次费用</div><h2>本地 AI</h2></div>${native && s.modelReady && !s.importing ? `<button class="head-action" type="button" data-action="local-import">更换模型</button>` : ''}</div>${body}`;
}
