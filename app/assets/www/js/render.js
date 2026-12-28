/* 苏子记账 · 本地原创本地版 — views & charts */
'use strict';

const ICON = {
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"></path><circle cx="12" cy="12" r="2.7"></circle></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 6.1c.46-.08.93-.1 1.4-.1 6 0 9.5 6 9.5 6a17 17 0 0 1-3.1 3.8M6.3 6.6C3.8 8.3 2.5 12 2.5 12s3.5 6.2 9.5 6.2c1.4 0 2.7-.3 3.9-.8M9.9 9.9a3 3 0 0 0 4.2 4.2"></path></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"></path></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"></path></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3zM14 7l3 3"></path></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"></path></svg>',
  spark: '✦'
};

/* ---------- formatting ---------- */
function richText(text) {
  let s = escapeHtml(text || '');
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return s.split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}
function modelDisplayName() {
  const models = bridge.models && bridge.models.length ? bridge.models : FALLBACK_MODELS;
  const m = models.find(x => x.id === state.settings.model) || models.find(x => x.id === bridge.defaultModel);
  if (m && m.name) return m.name;
  if (state.settings.model === 'deepseek-v4.1-flash') return 'DeepSeek-V4.1-Flash';
  return state.settings.model || 'LegacyAI';
}
function directModeActive() { return direct.available && state.settings.aiMode !== 'bridge'; }
function statusInfo() {
  if (directModeActive()) {
    if (!direct.configured) return { cls: 'error', text: 'LegacyAI 直连未配置 · 点击配置' };
    if (!direct.valid) return { cls: 'error', text: 'LegacyAI 直连登录态过期 · 点击配置' };
    return { cls: 'online', text: `手机直连 · ${modelDisplayName()}` };
  }
  switch (bridge.status) {
    case 'online': return { cls: 'online', text: `LegacyAI · ${modelDisplayName()}` };
    case 'checking': return { cls: '', text: '正在连接 AI 引擎…' };
    case 'unauthorized': return { cls: 'error', text: 'AI 引擎 Token 无效 · 点击配置' };
    case 'signed-out': return { cls: 'error', text: 'LegacyAI 未登录 · 点击配置' };
    case 'error': return { cls: 'error', text: 'AI 引擎连接异常 · 点击配置' };
    default: return { cls: '', text: state.settings.bridgeToken ? '本地模式 · 点击检查连接' : '本地记账模式 · 点击连接 LegacyAI' };
  }
}
function updateBridgeUI() {
  const info = statusInfo();
  document.querySelectorAll('.js-bridge-status').forEach(el => {
    el.classList.remove('online', 'error', 'checking');
    if (info.cls) el.classList.add(info.cls);
    const label = el.querySelector('.status-label');
    if (label) label.textContent = info.text;
  });
  const meNote = document.getElementById('meAiNote');
  if (meNote) {
    if (directModeActive()) meNote.innerHTML = direct.valid ? `<span class="green-dot"></span>手机直连 · ${modelDisplayName()}` : '直连登录态过期';
    else meNote.innerHTML = bridge.status === 'online' ? `<span class="green-dot"></span>${modelDisplayName()}` : (bridge.status === 'checking' ? '检查中…' : '点击配置');
  }
}

/* ---------- Home ---------- */
function greetingWord(h) { return h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好'; }

function renderHero() {
  const now = new Date();
  const b = budgetMetrics();
  const remain = b.remaining;
  const p = moneyParts(remain);
  const pct = Math.max(0, Math.min(100, b.pct));
  const pctLabel = b.pct > 999 ? '999+' : Math.round(b.pct);
  const hidden = ui.hideHeroAmount;
  return `<section class="hero-budget" role="button" tabindex="0" data-action="overlay" data-overlay="budget" aria-label="本月预算，点击进入预算管理">
    <div class="hero-head">
      <span class="hero-label">本月预算剩余 · ${monthLabel(state.budget.month || monthKey())}</span>
      <span class="hero-go">预算管理 ›</span>
    </div>
    <div class="hero-amount">
      ${hidden ? `<span class="whole">¥ ••••••</span>` : `<span class="cur">${p.neg ? '-' : ''}¥</span><span class="whole ${p.neg ? 'neg' : ''}">${p.whole}</span><span class="dec ${p.neg ? 'neg' : ''}">.${p.dec}</span>`}
      <button class="hero-eye" type="button" data-action="toggle-hero-eye" aria-label="${hidden ? '显示金额' : '隐藏金额'}">${hidden ? ICON.eyeOff : ICON.eye}</button>
    </div>
    <div class="hero-bar"><i style="width:${pct}%"></i></div>
    <div class="hero-foot">
      <span style="white-space:nowrap">已用 <b>${pctLabel}%</b> · 支出 <b>¥${fmtNum(b.spent)}</b></span>
      <span class="hero-pills"><span class="hero-pill">预算 ¥${fmtNum(b.total)}</span></span>
    </div>
  </section>`;
}

function renderRecordCard(t) {
  const meta = catMeta(t.category, t.type);
  const isInc = t.type === 'income';
  return `<div class="record-card">
    <div class="record-ico" style="background:${meta.bg}">${meta.emoji}</div>
    <div class="record-body">
      <div class="record-top"><span class="record-cat">${escapeHtml(t.category)}</span><span class="record-amt ${isInc ? 'income' : 'expense'}">${isInc ? '+' : '-'}¥${fmtNum(t.amount)}</span></div>
      <div class="record-meta"><span>${escapeHtml(t.date.slice(0, 10).replace(/-/g, '.'))} ${escapeHtml(t.date.slice(11))}</span><span>|</span><span class="note">${escapeHtml(t.note || t.category)}</span></div>
      <div class="record-chips"><span class="mini-chip">${escapeHtml(ledgerName(t.ledger))}</span><span class="mini-chip">${escapeHtml(t.account)}</span></div>
    </div>
  </div>`;
}

function renderMessage(m) {
  if (m.role === 'user') {
    return `<div class="msg user"><div class="bubble">${escapeHtml(m.content)}</div></div>`;
  }
  const recs = (m.recordIds || []).map(id => state.tx.find(t => t.id === id)).filter(Boolean);
  let label = '苏子AI思考完成';
  let tag = '';
  if (m.greeting) { label = '苏子 · 你的私人财务管家'; }
  else if (m.engine === 'local') { label = '苏子 · 本地记账'; tag = '离线规则'; }
  else if (m.engine === 'legacyai') { tag = 'LegacyAI'; }
  return `<div class="msg"><div class="msg-ai-card">
    <div class="ai-label"><span class="spark">${ICON.spark}</span>${label}${tag ? `<span class="engine-tag">${tag}</span>` : ''}</div>
    <div class="ai-text">${richText(m.content)}</div>
    ${recs.length ? `<div class="created-title"><span class="tick">✓</span>已为你创建账单：</div>${recs.map(renderRecordCard).join('')}` : ''}
    ${m.budgetChanged ? `<div class="created-title"><span class="tick">✓</span>预算已同步更新，可点击上方预算卡片查看。</div>` : ''}
    ${m.goalChanged ? `<div class="created-title"><span class="tick">✓</span>新的攒钱目标已加入「目标」。</div>` : ''}
  </div></div>`;
}

function renderTyping() {
  return `<div class="msg"><div class="thinking"><img src="img/suzi-icon.png" alt=""><div><div class="thinking-title">苏子AI思考中<span class="dots3"></span></div><div class="thinking-sub">${escapeHtml(ui.busyText)}</div></div></div></div>`;
}

function renderHome() {
  const now = new Date();
  const ledger = currentLedger();
  const info = statusInfo();
  const ms = monthKey();
  const sum = summarize(ms);
  const suggestions = state.chat.length <= 1
    ? ['早餐 15 元，微信付的', '这个月花了多少？', '帮我分析一下消费']
    : ['本月预算还剩多少？', '昨天有哪些支出？', '给我两条省钱建议'];
  return `
  <div class="home-top">
    <div><div class="eyebrow">${now.getMonth() + 1}月${now.getDate()}日 · ${weekdayCn(now)}</div><h1>${greetingWord(now.getHours())}，${escapeHtml(state.user.name)} <span class="wave">👋</span></h1></div>
    <div class="top-actions">
      <button class="ledger-pill" type="button" data-action="ledgers"><span class="ledger-emoji">${ledger.emoji || '📒'}</span>${escapeHtml(ledger.name)} <span style="opacity:.5">⌄</span></button>
      <button class="avatar-btn" type="button" data-action="tab" data-tab="me" aria-label="我的"><img src="img/suzi-icon.png" alt=""></button>
    </div>
  </div>
  ${renderHero()}
  <div class="quick-row">
    <button class="quick-item" data-action="overlay" data-overlay="budget"><span class="quick-ico q-orange">🎯</span>预算管理</button>
    <button class="quick-item" data-action="overlay" data-overlay="goals"><span class="quick-ico q-pink">🐷</span>攒钱目标</button>
    <button class="quick-item" data-action="overlay" data-overlay="assets"><span class="quick-ico q-blue">💳</span>资产账户</button>
    <button class="quick-item" data-action="import-csv"><span class="quick-ico q-green">📥</span>账单导入</button>
  </div>
  <section class="ai-panel">
    <div class="ai-head">
      <div class="ai-head-avatar"><img src="img/suzi-icon.png" alt="苏子"></div>
      <div class="ai-head-text">
        <div class="ai-head-title">有什么要问我的？<span class="ai-name-tag">AI 助手</span></div>
        <button class="ai-status js-bridge-status ${info.cls}" type="button" data-action="settings" style="background:none;padding:0;text-align:left"><span class="dot"></span><span class="status-label">${info.text}</span></button>
      </div>
      <button class="manual-pill" type="button" data-action="manual">${ICON.swap}手动记账</button>
    </div>
    <div class="chat-feed" id="chatFeed">
      ${state.chat.map(renderMessage).join('')}
      ${ui.busy ? renderTyping() : ''}
    </div>
    ${!ui.busy ? `<div class="suggest-row">${suggestions.map(s => `<button class="suggest-chip" type="button" data-action="suggest" data-text="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}</div>` : ''}
    <div class="ai-disclaimer">内容由 AI 生成，请仔细核实 · 本原创本地版账本仅保存在本机</div>
  </section>`;
}

/* ---------- Manual offline home (v1.2) ---------- */
function renderManualHome() {
  const now = new Date();
  const quickAcc = state.accounts.find(a => a.name === (state.settings?.quickAccount || '微信')) || state.accounts.find(a => a.name === '微信') || state.accounts[0] || { name: '微信', icon: '💬' };
  const ledger = currentLedger();
  const sum = summarize(monthKey());
    let quickFeedbackHtml = '';
  if (ui.quickFeedback) {
    if (ui.quickFeedback.ok) {
      const created = (ui.quickFeedback.ids || []).map(id => state.tx.find(t => t.id === id)).filter(Boolean);
      if (created.length) {
        const pieces = created.map(t => `${catMeta(t.category, t.type).emoji} ${escapeHtml(categoryPath(t))} · ${escapeHtml(t.note)} <b>${t.type === 'income' ? '+' : '-'}¥${fmtNum(t.amount)}</b> <small>${escapeHtml(t.account)}</small>`).join('<i>；</i>');
        quickFeedbackHtml = `<div class="quick-feedback ok"><span class="qf-tick">✓</span><span class="qf-text">已自动记好：${pieces}</span></div>`;
      }
    } else {
      quickFeedbackHtml = `<div class="quick-feedback err"><span class="qf-tick">!</span><span class="qf-text">${escapeHtml(ui.quickFeedback.message || '没有识别到金额')}</span></div>`;
    }
  }
  const recent = state.tx.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 10);
  const recentHtml = recent.map(t => { const meta = catMeta(t.category, t.type); const inc = t.type === 'income'; return `<button class="tx-row" type="button" data-action="edit-tx" data-id="${t.id}"><span class="tx-ico" style="background:${meta.bg}">${meta.emoji}</span><span class="tx-main"><span class="tx-title">${escapeHtml(t.note || t.category)}</span><span class="tx-sub">${escapeHtml(categoryPath(t))} · ${escapeHtml(t.account)} · ${escapeHtml(t.date.slice(5, 10).replace('-', '月'))}日</span></span><span class="tx-right"><span class="tx-amt ${inc ? 'income' : 'expense'}">${inc ? '+' : '-'}¥${fmtNum(t.amount)}</span><span class="tx-time" style="display:block">${escapeHtml(t.date.slice(11))}</span></span></button>`; }).join('');
  return `
  <div class="home-top">
    <div><div class="eyebrow">${now.getMonth() + 1}月${now.getDate()}日 · ${weekdayCn(now)} · 离线手动记账</div><h1>${greetingWord(now.getHours())}，${escapeHtml(state.user.name)} <span class="wave">👋</span></h1></div>
    <div class="top-actions">
      <button class="ledger-pill" type="button" data-action="ledgers"><span class="ledger-emoji">${ledger.emoji || '📒'}</span>${escapeHtml(ledger.name)} <span style="opacity:.5">⌄</span></button>
      <button class="avatar-btn" type="button" data-action="tab" data-tab="me" aria-label="我的"><img src="img/suzi-icon.png" alt=""></button>
    </div>
  </div>
  ${renderHero()}
  <div class="quick-row">
    <button class="quick-item" data-action="overlay" data-overlay="budget"><span class="quick-ico q-orange">🎯</span>预算管理</button>
    <button class="quick-item" data-action="overlay" data-overlay="goals"><span class="quick-ico q-pink">🐷</span>攒钱目标</button>
    <button class="quick-item" data-action="overlay" data-overlay="assets"><span class="quick-ico q-blue">💳</span>资产账户</button>
    <button class="quick-item" data-action="v2-spend-insights"><span class="quick-ico q-green">📊</span>消费排行</button>
  </div>
  <section class="quick-entry-card">
    <div class="quick-entry-head">
      <div><span class="quick-entry-title">✍️ 一句话速记</span><span class="quick-entry-local">本机识别 · 不联网</span></div>
      <span class="quick-entry-auto">自动分分类</span>
    </div>
    <form id="quickEntryForm" class="quick-entry-form" autocomplete="off">
      <button type="button" class="quick-account-btn" data-action="v2-quick-account-pick" aria-label="选择默认扣款账户"><span class="qa-ico">${quickAcc.icon || accountStyle(quickAcc.name).emoji}</span><span class="qa-name">${escapeHtml(quickAcc.name)}</span><i>▾</i></button>
      <input id="quickEntryInput" name="quickText" type="text" enterkeyhint="done" placeholder="打一句：午饭13" aria-label="一句话速记，例如午饭13" value="">
      <button type="submit">记一笔</button>
    </form>
    <div class="quick-entry-examples"><span>点一下试试</span><button type="button" data-action="quick-example" data-text="午饭13">午饭13</button><button type="button" data-action="quick-example" data-text="打车26.5">打车26.5</button><button type="button" data-action="quick-example" data-text="工资8000">工资8000</button><button type="button" data-action="quick-example" data-text="昨天早餐8.5">昨天早餐8.5</button></div>
    ${quickFeedbackHtml}
  </section>
  <button class="manual-cta" type="button" data-action="manual" aria-label="记一笔">
    <span class="manual-cta-plus">＋</span>
    <span class="manual-cta-text"><span class="manual-cta-title">详细手动记账</span><span class="manual-cta-sub">自己选分类、账户、日期和账本</span></span>
    <span class="manual-cta-go">${ICON.arrow}</span>
  </button>
  <div class="home-summary-row">
    <div class="home-summary-chip"><span class="k">本月已记</span><b>${sum.expCount + sum.incCount}<small> 笔</small></b></div>
    <div class="home-summary-chip"><span class="k">本月支出</span><b>¥${fmtNum(sum.expense)}</b></div>
    <div class="home-summary-chip"><span class="k">本月收入</span><b class="orange">¥${fmtNum(sum.income)}</b></div>
  </div>
  ${recent.length ? `<div class="section-title-row home-recent-title"><span class="section-title">最近账单 <small style="font-size:10px;font-weight:500;color:#9aa1b8">最近 ${recent.length} 笔</small></span><button class="home-see-all" type="button" data-action="tab" data-tab="bills">全部账单 ›</button></div>
  <div class="home-recent-card">${recentHtml}</div>` : ''}
  <div class="home-offline-note"><span class="offline-dot"></span>所有账本只保存在本机 · 不联网 · 不上传</div>`;
}

/* ---------- Bills ---------- */
function txMatchesBillView(t) {
  if (ui.billFilter !== 'all' && t.type !== ui.billFilter) return false;
  if (typeof v3TxMatchesAdv === 'function' && !v3TxMatchesAdv(t)) return false;
  if (ui.search.trim()) {
    const q = ui.search.trim().toLowerCase();
    const hay = `${t.note || ''} ${categoryPath(t)} ${t.category || ''} ${t.subcategory || ''} ${t.account || ''} ${ledgerName(t.ledger)} ${t.amount} ${t.date} ${txSourceLabel(t)}`.toLowerCase();
    // Every whitespace-separated keyword must match (e.g. "午饭 现金").
    if (!q.split(/\s+/).every(k => hay.includes(k))) return false;
  }
  return true;
}
function getFilteredTx(ym) {
  // With a query, search scope is ALL history across every month and ledger.
  if (ui.search.trim() || (typeof v3FilterActive === 'function' && v3FilterActive())) return state.tx.filter(t => txMatchesBillView(t)).slice().sort((a, b) => b.date.localeCompare(a.date));
  // Without a query, the list and calendar share the selected-month predicates.
  let list = state.tx.filter(t => t.date.startsWith(ym) && txMatchesBillView(t));
  if (ui.billDate) list = list.filter(t => t.date.startsWith(ui.billDate));
  return list.slice().sort((a, b) => b.date.localeCompare(a.date));
}

function fmtCalendarAmount(n) {
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function renderBillCalendarCells(ym) {
  const [y, m] = ym.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const dim = daysInMonth(ym);
  const todayKey = dateKey(new Date());
  const dayExp = {}, dayInc = {};
  // Aggregation follows the active 支出/收入/全部 filter and search box. Selecting one
  // calendar day only filters the detail list below; other day totals stay visible.
  for (const t of state.tx) {
    if (!t.date.startsWith(ym) || !txMatchesBillView(t)) continue;
    const d = Number(t.date.slice(8, 10));
    if (t.type === 'income') dayInc[d] = round2((dayInc[d] || 0) + t.amount);
    else dayExp[d] = round2((dayExp[d] || 0) + t.amount);
  }
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<div class="cal-cell blank"></div>';
  for (let d = 1; d <= dim; d++) {
    const key = `${y}-${pad2(m)}-${pad2(d)}`;
    const has = dayExp[d] || dayInc[d];
    const parts = [];
    if (dayExp[d]) parts.push(`<span class="amt exp">-${fmtCalendarAmount(dayExp[d])}</span>`);
    if (dayInc[d]) parts.push(`<span class="amt inc">+${fmtCalendarAmount(dayInc[d])}</span>`);
    const sub = parts.length ? `<span class="cal-amts">${parts.join('')}</span>` : '';
    const cls = ['cal-cell', has ? 'has-exp' : '', key === todayKey ? 'today' : '', ui.billDate === key ? 'selected' : ''].filter(Boolean).join(' ');
    cells += `<button class="${cls}" type="button" data-action="select-date" data-date="${key}" aria-label="${m}月${d}日${dayExp[d] ? ` 支出${fmtNum(dayExp[d])}元` : ''}${dayInc[d] ? ` 收入${fmtNum(dayInc[d])}元` : ''}"><span class="d">${d}</span>${sub}</button>`;
  }
  return cells;
}

function renderBillGroups(ym) {
  const list = getFilteredTx(ym);
  if (!list.length) return `<div class="empty"><img src="img/suzi-icon.png" alt="">${ui.search.trim() ? '没有找到匹配的账单' : ui.billDate ? '这一天还没有账单，安安静静也挺好～' : '这个月还没有账单，去记一笔吧～'}</div>`;
  const groups = new Map();
  for (const t of list) {
    const d = t.date.slice(0, 10);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(t);
  }
  let html = '';
  for (const [d, txs] of groups) {
    const exp = txs.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
    const inc = txs.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
    const dd = new Date(d + 'T12:00:00');
    const todayK = dateKey(new Date()); const yk = (() => { const x = new Date(); x.setDate(x.getDate() - 1); return dateKey(x); })();
    const rel = d === todayK ? '今天 · ' : d === yk ? '昨天 · ' : '';
    const yearPrefix = dd.getFullYear() !== new Date().getFullYear() ? `${dd.getFullYear()}年` : '';
    html += `<div class="bill-group"><div class="bill-group-head"><span>${rel}${yearPrefix}${dd.getMonth() + 1}月${dd.getDate()}日 ${weekdayCn(d)}</span><span class="sum">${exp ? `支 <b>¥${fmtNum(exp)}</b>` : ''}${exp && inc ? ' · ' : ''}${inc ? `收 <b style="color:#e99654">¥${fmtNum(inc)}</b>` : ''}</span></div><div class="bill-group-card">`;
    for (const t of txs) {
      const meta = catMeta(t.category, t.type);
      const inc2 = t.type === 'income';
      html += `<button class="tx-row ${t.createdBy === 'ai' ? 'ai-created' : ''}" type="button" data-action="edit-tx" data-id="${t.id}">
        <span class="tx-ico" style="background:${meta.bg}">${meta.emoji}</span>
        <span class="tx-main"><span class="tx-title">${escapeHtml(t.note || t.category)}</span><span class="tx-sub">${escapeHtml(categoryPath(t))} · ${escapeHtml(t.account)}${t.ledger !== state.currentLedgerId ? ` · ${escapeHtml(ledgerName(t.ledger))}` : ''}</span></span>
        <span class="tx-right"><span class="tx-amt ${inc2 ? 'income' : 'expense'}">${inc2 ? '+' : '-'}¥${fmtNum(t.amount)}</span><span class="tx-time" style="display:block">${escapeHtml(t.date.slice(11))}</span></span>
      </button>`;
    }
    html += `</div></div>`;
  }
  return html;
}

function renderBills() {
  const ym = ui.billMonth;
  const [y, m] = ym.split('-').map(Number);
  const sum = summarize(ym);
  const nowMonth = monthKey();
  const head = `<div class="page-head"><div><div class="eyebrow">每一笔，都有迹可循</div><h2>账单</h2></div><div class="head-actions"><button class="head-action" type="button" data-action="export">导出</button><button class="head-action primary" type="button" data-action="manual">＋ 记一笔</button></div></div>`;
  const searchBox = ui.searchOpen ? `<div class="search-box history-search-box">${ICON.search}<input id="billSearch" type="search" placeholder="搜全部历史：午饭、奶茶、微信、金额…" value="${escapeHtml(ui.search)}" autocomplete="off"><button type="button" data-action="clear-search" aria-label="清空搜索" style="color:#a3a5b5;font-size:18px">×</button></div>` : '';
  const q = ui.search.trim();
  if (q) {
    const list = getFilteredTx(ym);
    const expTx = list.filter(t => t.type === 'expense'), incTx = list.filter(t => t.type === 'income');
    const expTotal = round2(expTx.reduce((a, t) => a + t.amount, 0)), incTotal = round2(incTx.reduce((a, t) => a + t.amount, 0));
    const dates = list.map(t => t.date.slice(0, 10)).sort();
    return `${head}
    ${searchBox}
    <section class="search-summary-card">
      <div class="search-summary-title"><span>搜索到 <b>${list.length}</b> 条结果</span><span class="search-scope">全部历史 · 所有账本</span></div>
      <div class="search-summary-split">
        <div class="search-sum-item"><div class="k">支出 <span>共${expTx.length}笔</span></div><div class="v exp">¥${fmtNum(expTotal)}</div></div>
        <div class="search-sum-item"><div class="k">收入 <span>共${incTx.length}笔</span></div><div class="v inc">¥${fmtNum(incTotal)}</div></div>
      </div>
      <div class="search-summary-foot"><img src="img/suzi-icon.png" alt=""><span>${list.length ? `${list.length} 笔「${escapeHtml(q)}」合计支出 ¥${fmtNum(expTotal)}、收入 ¥${fmtNum(incTotal)}${dates.length > 1 ? ` · 最早到 ${dates[0].replace(/-/g, '.')}` : ''}` : '没有找到匹配的账单，换个关键词试试。支持备注、分类、账户、账本、金额或日期。'}</span></div>
    </section>
    <div class="bill-tools search-tools">
      <button class="filter-tab ${ui.billFilter === 'all' ? 'active' : ''}" data-action="bill-filter" data-filter="all">全部</button>
      <button class="filter-tab ${ui.billFilter === 'expense' ? 'active' : ''}" data-action="bill-filter" data-filter="expense">支出</button>
      <button class="filter-tab ${ui.billFilter === 'income' ? 'active' : ''}" data-action="bill-filter" data-filter="income">收入</button>
    </div>
    <div class="bill-groups" id="billGroups">${renderBillGroups(ym)}</div>`;
  }
  return `
  ${head}
  <section class="overview-card">
    <div class="month-nav"><button type="button" data-action="month-prev" aria-label="上个月">‹</button><span>${y}年${m}月</span><button type="button" data-action="month-next" ${ym >= nowMonth ? 'disabled' : ''} aria-label="下个月">›</button></div>
    <div class="overview-main"><div><div class="ov-label">本月支出</div><div class="ov-expense"><span class="cur">¥</span>${fmtNum(sum.expense)}</div></div><span class="ov-count">共 ${sum.expCount} 笔支出</span></div>
    <div class="ov-split">
      <div class="ov-split-item"><div class="k">本月收入 <span class="tag-pill inc">收</span></div><div class="v income">+¥${fmtNum(sum.income)}</div></div>
      <div class="ov-split-item"><div class="k">本月结余 <span class="tag-pill exp">余</span></div><div class="v balance">${sum.balance < 0 ? '-' : '+'}¥${fmtNum(sum.balance)}</div></div>
    </div>
  </section>
  <div class="cal-wrap">
    <div class="cal-week-head"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
    <div class="cal-grid" id="billCalGrid">${renderBillCalendarCells(ym)}</div>
    <div class="legend-row"><span><i class="legend-dot"></i>当日支出</span><span><i class="legend-dot inc"></i>当日收入</span>${ui.billDate ? `<button type="button" data-action="select-date" data-date="${ui.billDate}" style="color:#4b7dff;font-size:10px">查看全月</button>` : ''}</div>
  </div>
  ${ui.billDate ? `<div class="v6-date-add-bar"><div class="v6-date-add-info"><b>${Number(ui.billDate.slice(5, 7))}月${Number(ui.billDate.slice(8, 10))}日 ${weekdayCn(ui.billDate)}</b><small>正在看这一天的记录 · 可直接补记</small></div><button class="v6-date-add-btn" type="button" data-action="v6-add-on-date">＋ 在这一天记一笔</button></div>` : ''}
  <div class="bill-tools">
    <button class="filter-tab ${ui.billFilter === 'all' ? 'active' : ''}" data-action="bill-filter" data-filter="all">全部</button>
    <button class="filter-tab ${ui.billFilter === 'expense' ? 'active' : ''}" data-action="bill-filter" data-filter="expense">支出</button>
    <button class="filter-tab ${ui.billFilter === 'income' ? 'active' : ''}" data-action="bill-filter" data-filter="income">收入</button>
    <button class="search-toggle" type="button" data-action="toggle-search" aria-label="搜索账单">${ICON.search}</button>
  </div>
  ${searchBox}
  <div class="bill-groups" id="billGroups">${renderBillGroups(ym)}</div>`;
}

/* ---------- Stats ---------- */
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x},${p2.y.toFixed(1)}`;
  }
  return d;
}
function renderStats() {
  const now = new Date();
  const ym = statsPeriodKey();
  const reportRange = periodRange(ym);
  const sum = summarize(ym);
  const b = budgetMetrics();
  const pctUsed = Math.max(0, b.pct);
  let alert, filled, tone;
  if (b.total <= 0) { alert = '先设置本月预算吧'; filled = 0; tone = 'normal'; }
  else if (pctUsed >= 100) { alert = '本月预算已超支'; filled = 5; tone = 'risk'; }
  else if (pctUsed >= 80) { alert = '哎呀！接近警戒线'; filled = Math.max(1, Math.min(5, Math.ceil(pctUsed / 20))); tone = 'risk'; }
  else if (pctUsed >= 50) { alert = '预算过半，节奏不错'; filled = Math.max(1, Math.min(4, Math.ceil(pctUsed / 20))); tone = 'mid'; }
  else { alert = '预算很健康，继续加油'; filled = Math.max(1, Math.min(4, Math.ceil(pctUsed / 20))); tone = 'low'; }
  let segs = '';
  for (let i = 0; i < 5; i++) {
    let cls = 'seg';
    if (i < filled) {
      if (tone === 'risk' && i === filled - 1) cls += ' risk';
      else if (tone === 'low') cls += ' on1';
      else if (tone === 'mid') cls += (i < 2 ? ' on1' : ' on2');
      else cls += ' on3';
    }
    segs += `<span class="${cls}"></span>`;
  }

  // This week's daily spending, Monday first
  const dayIdx = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayIdx);
  const weekNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const week = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const k = dateKey(d);
    const val = round2(state.tx.filter(t => t.type === 'expense' && t.date.startsWith(k)).reduce((a, t) => a + t.amount, 0));
    week.push({ k, val, isToday: k === dateKey(now), name: weekNames[i] });
  }
  const maxWeek = Math.max(...week.map(d => d.val), 1);
  const bars = week.map(d => `<div class="bar-col ${d.isToday ? 'today' : ''}"><div class="bar-val">¥${fmtNum(d.val)}</div><div class="bar-track"><div class="bar-fill" style="height:${d.val > 0 ? Math.max(5, Math.round(d.val / maxWeek * 100)) : 3}%"></div></div><div class="bar-day">${d.name}</div></div>`).join('');

  // Last four weeks trend
  const weeks = [];
  for (let i = 3; i >= 0; i--) {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7);
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
    const sk = dateKey(start), ek = dateKey(end);
    let val = 0;
    for (const t of state.tx) { if (t.type !== 'expense') continue; const dk = t.date.slice(0, 10); if (dk >= sk && dk <= ek) val += t.amount; }
    weeks.push({ start, end, val: round2(val), label: `${start.getMonth() + 1}.${start.getDate()}–${end.getMonth() + 1}.${end.getDate()}` });
  }
  const maxW = Math.max(...weeks.map(w => w.val), 1);
  const xs = [34, 124, 214, 304];
  const pts = weeks.map((w, i) => ({ x: xs[i], y: 106 - (w.val / maxW) * 72, val: w.val }));
  const line = smoothPath(pts);
  const area = `${line} L${pts[pts.length - 1].x},122 L${pts[0].x},122 Z`;
  const svg = `<svg class="line-chart" viewBox="0 0 340 148" role="img" aria-label="近四周消费趋势">
    <defs>
      <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b8cff" stop-opacity=".23"/><stop offset="1" stop-color="#7b8cff" stop-opacity=".01"/></linearGradient>
      <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#477dff"/><stop offset=".62" stop-color="#6378ff"/><stop offset="1" stop-color="#7660fb"/></linearGradient>
    </defs>
    <path d="${area}" fill="url(#areaGrad)"></path>
    <path d="${line}" fill="none" stroke="url(#lineGrad)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
    <line x1="${pts[3].x}" y1="${pts[3].y + 6}" x2="${pts[3].x}" y2="122" stroke="#7f7dfb" stroke-width="1.4" stroke-dasharray="3 3" opacity=".65"></line>
    ${pts.map((p, i) => `<circle cx="${p.x}" cy="${p.y.toFixed(1)}" r="${i === 3 ? 5 : 3.6}" fill="${i === 3 ? '#7164f8' : '#4d7eff'}" stroke="#fff" stroke-width="2.2"></circle><text x="${p.x}" y="${Math.max(13, p.y - 11).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="650" fill="${i === 3 ? '#5c54dd' : '#4e5d87'}" style="font-family:var(--font-num)">¥${fmtNum(p.val)}</text>`).join('')}
  </svg>
  <div class="trend-labels">${weeks.map(w => `<span>${w.label}</span>`).join('')}</div>`;

  // Category donut
  const cats = Object.entries(sum.byCat).sort((a, b) => b[1] - a[1]);
  const top = cats.slice(0, 6);
  const totalTop = top.reduce((a, c) => a + c[1], 0) || 1;
  let acc = 0;
  const stops = [];
  top.forEach(([name, val], i) => {
    const a = acc / sum.expense * 100; acc += val;
    const b2 = acc / sum.expense * 100;
    stops.push(`${CHART_COLORS[i]} ${a.toFixed(2)}% ${b2.toFixed(2)}%`);
  });
  if (acc < sum.expense) stops.push(`#eceef6 ${(acc / sum.expense * 100).toFixed(2)}% 100%`);
  const donutBg = sum.expense > 0 ? `conic-gradient(${stops.join(',')})` : 'conic-gradient(#eceef6 0 100%)';
  const legend = top.map(([name, val], i) => `<div class="legend-item"><span class="sw" style="background:${CHART_COLORS[i]}"></span><span class="nm">${catMeta(name).emoji} ${escapeHtml(name)}</span><span class="pc">${sum.expense > 0 ? Math.round(val / sum.expense * 100) : 0}%</span><span class="vl">¥${fmtNum(val)}</span></div>`).join('');

  const remainParts = moneyParts(b.dailyAvailable);
  return `
  <div class="page-head"><div><div class="eyebrow">钱去哪了，一目了然</div><h2>统计</h2></div><span class="stat-head-month" style="font-size:10px">${reportRange.label} ${ICON.chevron}</span></div>
  <section class="card stats-budget-card">
    <div class="stats-budget-left"><div class="k">今日预算剩余</div><div class="v" style="${b.dailyAvailable < 0 ? 'color:#f05b66' : ''}">${remainParts.neg ? '-' : ''}¥${remainParts.whole}.${remainParts.dec}</div></div>
    <div class="stats-budget-right"><div class="alert-row"><span class="alert-spark">${ICON.spark}</span><span>${alert}</span><span class="alert-pct">${Math.round(pctUsed)}%</span></div><div class="seg-bars">${segs}<span class="seg-knob"></span></div></div>
  </section>
  <section class="chart-card"><div class="chart-card-head"><span class="chart-card-title">本周每日消费</span><span class="chart-card-note">${now.getMonth() + 1}.${monday.getDate()} – ${new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6).getMonth() + 1}.${new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6).getDate()}</span></div><div class="bars">${bars}</div></section>
  <section class="chart-card"><div class="chart-card-head"><span class="chart-card-title">近4周消费趋势</span><span class="chart-card-note">每周合计 · 越平稳越从容</span></div>${svg}</section>
  <section class="chart-card"><div class="chart-card-head"><span class="chart-card-title">本月支出分布</span><button class="chart-card-note v2-count-link" type="button" data-action="v2-spend-insights">共 ${sum.expCount} 笔 · 查看排行 ›</button></div>
    ${sum.expense > 0 ? `<div class="donut-wrap"><div class="donut" style="background:${donutBg}"><div class="donut-center"><span class="k">本月支出</span><span class="v">¥${fmtNum(sum.expense)}</span></div></div><div class="donut-legend">${legend}</div></div>` : `<div class="empty" style="padding:24px 8px"><img src="img/suzi-icon.png" alt="">记几笔之后，这里就会画出你的消费图谱</div>`}
  </section>
  ${MANUAL_ONLY ? '' : `<section class="ai-insight-card">
    <img src="img/suzi-icon.png" alt="苏子">
    <div class="insight-text"><div class="insight-title">让苏子帮你解读这份账单</div><div class="insight-sub">${sum.expCount ? `本月已花 ¥${fmtNum(sum.expense)}，花得值不值？让 AI 结合明细给点建议。` : '先记几笔，再来找苏子聊聊你的消费习惯。'}</div></div>
    <button class="insight-go" type="button" data-action="ask-insight" aria-label="生成 AI 洞察">${ICON.arrow}</button>
  </section>`}`;
}

/* ---------- Me ---------- */
function renderMe() {
  const now = new Date();
  const sum = summarize(monthKey());
  const ledgerDays = new Set(state.tx.map(t => t.date.slice(0, 10))).size;
  const a = moneyParts(totalAssets());
  const noteHtml = directModeActive()
    ? (direct.valid ? `<span class="green-dot"></span>手机直连 · ${modelDisplayName()}` : '直连登录态过期')
    : (bridge.status === 'online' ? `<span class="green-dot"></span>${modelDisplayName()}` : (bridge.status === 'checking' ? '检查中…' : '点击配置'));
  const footer = MANUAL_ONLY
    ? `<b>苏子记账 · 本地 AI 版 v${VERSION}</b><br>手动记账 · 端侧 AI · 预算与图表全部本机完成<br>无需账号 · 账本只保存在本机`
    : `<b>苏子记账 · 本地原创本地版 v${VERSION}</b><br>原 App com.suzinote.ai 1.36.00 的功能与原创实现<br>账本保存在本机 · AI 由你的 LegacyAI 账号提供`;
  const secondaryMenu = MANUAL_ONLY
    ? `${v2MenuHtml()}<button class="menu-row" type="button" data-action="export"><span class="menu-ico" style="background:#e8f8f1">📤</span><span class="menu-label">导出账单</span><span class="menu-note">按月份导出 CSV</span><span class="menu-arrow">›</span></button>
       <button class="menu-row" type="button" data-action="reset-demo"><span class="menu-ico" style="background:#f3f1f7">🧹</span><span class="menu-label">清空全部数据</span><span class="menu-note">账单、预算、目标归零</span><span class="menu-arrow">›</span></button>`
    : `<button class="menu-row" type="button" data-action="settings"><span class="menu-ico" style="background:#f0edff">🤖</span><span class="menu-label">AI 引擎 · LegacyAI</span><span class="menu-note" id="meAiNote">${noteHtml}</span><span class="menu-arrow">›</span></button>
       <button class="menu-row" type="button" data-action="voice-test"><span class="menu-ico" style="background:#ffeff3">🎙️</span><span class="menu-label">语音记账</span><span class="menu-note">说一句话就记好</span><span class="menu-arrow">›</span></button>
       <button class="menu-row" type="button" data-action="reset-demo"><span class="menu-ico" style="background:#f3f1f7">♻️</span><span class="menu-label">重置演示数据</span><span class="menu-note">恢复初始账本</span><span class="menu-arrow">›</span></button>`;
  return `
  <div class="page-head"><div><div class="eyebrow">懂钱，懂账，更懂你</div><h2>我的</h2></div>${MANUAL_ONLY ? `<button class="head-action" type="button" data-action="export">导出账单</button>` : `<button class="head-action" type="button" data-action="settings">AI 引擎</button>`}</div>
  <section class="me-hero">
    <div class="me-top">
      <button class="me-avatar-btn" type="button" data-action="v5-profile-open" aria-label="修改头像和昵称">${typeof userAvatarHtml === 'function' ? userAvatarHtml('me-avatar') : '<img class="me-avatar" src="img/suzi-icon.png" alt="苏子">'}</button>
      <div class="me-hello"><h2>${escapeHtml(state.user.name)}的财务空间</h2><p><span class="vip-pill">本地版</span> 已在 ${ledgerDays} 天里留下账单足迹</p><button class="profile-edit-link" type="button" data-action="v5-profile-open">✎ 修改昵称与头像</button></div>
    </div>
    <div class="me-assets">
      <div><div class="k">净资产</div><div class="v"><span class="cur">¥</span>${fmtNum(Math.abs(totalAssets()))}</div></div>
      <div class="me-income-expense"><div class="me-ie"><div class="kk">本月收入</div><div class="vv">+¥${fmtNum(sum.income)}</div></div><div class="me-ie"><div class="kk">本月支出</div><div class="vv">-¥${fmtNum(sum.expense)}</div></div></div>
    </div>
  </section>
  <div class="menu-card">
    <button class="menu-row" type="button" data-action="overlay" data-overlay="budget"><span class="menu-ico q-orange">🎯</span><span class="menu-label">预算管理</span><span class="menu-note">已用 ${Math.round(budgetMetrics().pct)}%</span><span class="menu-arrow">›</span></button>
    <button class="menu-row" type="button" data-action="overlay" data-overlay="goals"><span class="menu-ico q-pink">🐷</span><span class="menu-label">攒钱目标</span><span class="menu-note">${state.goals.length} 个进行中</span><span class="menu-arrow">›</span></button>
    <button class="menu-row" type="button" data-action="overlay" data-overlay="assets"><span class="menu-ico q-blue">💳</span><span class="menu-label">资产账户</span><span class="menu-note">${state.accounts.length} 个账户</span><span class="menu-arrow">›</span></button>
    <button class="menu-row" type="button" data-action="import-csv"><span class="menu-ico q-green">📥</span><span class="menu-label">导入账单</span><span class="menu-note">CSV · 自动去重</span><span class="menu-arrow">›</span></button>
  </div>
  <div class="menu-card">
    ${secondaryMenu}
  </div>
  <div class="about-foot">${footer}</div>`;
}

/* ---------- Budget overlay ---------- */
function renderBudgetOverlay() {
  const ym = state.budget.month || monthKey();
  const b = budgetMetrics();
  const p = moneyParts(b.remaining);
  const pct = Math.max(0, Math.min(100, b.pct));
  const marker = Math.max(8, Math.min(92, b.pct));
  const clsSeq = ['c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c8'];
  const segs = clsSeq.map((c, i) => `<span class="${i / clsSeq.length * 100 < pct ? c : 'dim'}"></span>`).join('');
  const cats = monthlyCategoryBudgets();
  const catSum = cats.reduce((a, c) => a + c.budget, 0);
  const catHTML = cats.map(c => {
    const m = catMeta(c.name); const over = c.pct > 100;
    return `<button class="cat-budget-item" type="button" data-action="category-detail" data-category="${escapeHtml(c.name)}" aria-label="查看${escapeHtml(c.name)}支出明细"><span class="cat-budget-icon" style="background:${m.bg}">${m.emoji}</span><span class="cat-budget-body"><span class="cat-budget-top"><span class="cat-budget-name">${escapeHtml(c.name)}</span><span class="cat-budget-nums"><span class="used">已用</span> <span class="${over ? 'over' : ''}">${fmtNum(c.used)}</span> | ${fmtNum(c.budget)}</span></span><span class="cat-budget-bar"><i class="${over ? 'over' : ''}" style="width:${Math.min(100, c.pct)}%"></i></span><span class="cat-budget-tiny"><span>${over ? `超出预算 ¥${fmtNum(c.used - c.budget)}，下周稍微收一收～` : `还剩 ¥${fmtNum(c.budget - c.used)} · 已用 ${Math.round(c.pct)}%`}</span><span class="cat-edit-link">明细 ›</span></span></span></button>`;
  }).join('');
  const days = daysInMonth(ym);
  const now = new Date();
  const isCur = ym === monthKey(new Date());
  const dailyBase = b.total > 0 ? b.total / days : 0;
  const dailySpend = {};
  for (const t of summarize(ym).txs) if (t.type === 'expense') { const d = Number(t.date.slice(8, 10)); dailySpend[d] = (dailySpend[d] || 0) + t.amount; }
  const gridOffset = (new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).getDay() + 6) % 7;
  let dailyCells = '';
  for (let i = 0; i < gridOffset; i++) dailyCells += '<div></div>';
  for (let d = 1; d <= days; d++) {
    const spent = dailySpend[d] || 0;
    const delta = spent - dailyBase;
    const isToday = isCur && d === now.getDate();
    const isFuture = isCur && d > now.getDate();
    dailyCells += `<button class="daily-cell ${delta > 0.005 ? 'over' : ''} ${isToday ? 'today' : ''} ${isFuture ? 'future' : ''}" type="button" data-action="daily-detail" data-date="${ym}-${pad2(d)}" aria-label="${Number(ym.slice(5))}月${d}日 动态日预算详情"><span class="dd">${isToday ? '今' : d}</span><span class="delta">${delta >= 0 ? '+' : ''}${delta.toFixed(1)}</span><span class="base">${fmtNum(dailyBase)}</span></button>`;
  }
  return `<div class="overlay-page">
    <div class="ov-head"><button class="back-btn" type="button" data-action="back" aria-label="返回">${ICON.back}</button><div class="ov-head-title" style="margin:0 auto;transform:translateX(-18px)">预算管理</div><button class="select-pill" type="button" data-action="ledgers" style="margin-left:auto">${escapeHtml(currentLedger().name)} ${ICON.chevron}</button></div>
    <section class="budget-hero" role="button" tabindex="0" data-action="edit-budget" aria-label="调整本月预算">
      <div class="bh-top"><button class="bh-month" type="button" style="pointer-events:none">${ym.slice(0, 4)}年${Number(ym.slice(5))}月 ${ICON.chevron}</button><span style="font-size:11px;color:#878bb0">预算 ${fmtNum(b.total)} 元</span></div>
      <div class="bh-kicker">月预算剩余</div>
      <div class="bh-amount-row"><span class="bh-amount" style="${p.neg ? 'color:#f05b66' : ''}">${p.neg ? '-' : ''}¥${p.whole}.${p.dec}</span><span class="bh-eye">${ICON.eye}</span></div>
      <div class="bh-progress-wrap"><div class="bh-marker" style="left:${marker}%"><div class="bubble">${Math.round(b.pct)}%</div><div class="pin"></div></div><div class="bh-progress">${segs}</div></div>
      <div class="bh-foot"><span>已用 <b>¥${fmtNum(b.spent)}</b> / ¥${fmtNum(b.total)}</span><button class="bh-edit-total" type="button" data-action="edit-budget">${ICON.edit} 调整预算</button></div>
    </section>
    <button class="v2-ai-plan-btn" type="button" data-action="v2-budget-plan"><span>✨</span><span><b>智能预算方案</b><small>按本机近3个月真实账本生成 · 不耗 Token</small></span><i>›</i></button>
    <div class="budget-cat-head" role="button" tabindex="0" data-action="edit-budget"><span>已分类预算 <b>¥${fmtNum(catSum)}</b></span><button class="add-cat-btn" type="button" data-action="edit-budget">＋ 分类预算</button></div>
    <div class="cat-budget-list">${catHTML || `<div class="empty" style="padding:18px">还没有分类预算，点击右上角「分类预算」添加吧</div>`}</div>
    <section class="daily-budget-card">
      <div class="daily-head"><span class="t">动态日预算</span><span class="s">每日 0:00 智能刷新剩余每日预算</span></div>
      <div class="daily-grid">${['一', '二', '三', '四', '五', '六', '日'].map(w => `<div class="daily-weekday">${w}</div>`).join('')}${dailyCells}</div>
    </section>
    <div class="budget-footnote">动态日预算按当月总预算平均分配 · 实际支出超出基准时以暖色提示</div>
  </div>`;
}

/* ---------- Goals overlay ---------- */
function renderGoalsOverlay() {
  const cards = state.goals.map(g => {
    const eff = typeof goalEffective === 'function' ? goalEffective(g) : { saved: g.saved, note: '' }; const saved = eff.saved;
    const pct = g.target > 0 ? Math.min(100, saved / g.target * 100) : 0;
    const isLimit = g.kind === 'limit';
    const leftLabel = isLimit ? '已花' : '已攒';
    const rightLabel = isLimit ? '预算' : '目标';
    const remain = round2(g.target - saved);
    const small = isLimit ? (saved <= g.target ? `已用 ${Math.round(pct)}%，还剩 ¥${fmtNum(remain)} 可以用` : `已超出 ¥${fmtNum(-remain)}，下个月对它温柔一点`) : (pct >= 100 ? '目标已达成，给自己鼓个掌吧 🎉' : `已完成 ${Math.round(pct)}%，还差 ¥${fmtNum(remain)}${eff.note ? ' · ' + escapeHtml(eff.note) : ''}`);;
    return `<article class="goal-card">
      <div class="goal-head"><span class="goal-emoji">${escapeHtml(g.emoji || '🎯')}</span><span class="goal-title">${escapeHtml(g.title)}</span><button class="goal-del-btn" type="button" data-action="v5-goal-delete" data-id="${escapeHtml(g.id)}" aria-label="删除目标「${escapeHtml(g.title)}」">删除</button></div>
      <div class="goal-body"><div class="goal-line"><span class="left">${leftLabel} <b>¥${fmtNum(saved)}</b></span><span class="right">${rightLabel} ¥${fmtNum(g.target)}</span></div><div class="goal-bar"><i style="width:${pct.toFixed(1)}%"></i></div><div class="goal-small">${small}</div></div>
      <div class="goal-tip"><span class="sp">${ICON.spark}</span><span>${escapeHtml(g.tip || '每周存一点，目标会越来越近。')}</span></div>
    </article>`;
  }).join('');
  return `<div class="overlay-page">
    <div class="ov-head"><button class="back-btn" type="button" data-action="back" aria-label="返回">${ICON.back}</button><div class="ov-head-title">目标</div></div>
    <div class="goals-counts"><span class="t">正在跟进</span><span class="n">${state.goals.length} 项</span></div>
    ${cards || `<div class="empty"><img src="img/suzi-icon.png" alt="">还没有正在跟进的目标，攒钱或控制开销都可以从这里开始～</div>`}
    <button class="goal-add-btn" type="button" data-action="add-goal">＋ 新建攒钱目标</button>
    <div class="goal-ideas"><div class="goals-counts" style="padding-top:6px"><span class="t" style="font-size:13px">可以开启</span><span class="n">官方提供 · 示例</span></div>
      <div class="goal-idea"><span class="em">🏦</span><span class="tx"><b>先存一笔应急金</b>目标 ¥3,000，慢慢攒出安全感</span><button type="button" data-action="add-goal" data-preset="emergency">开启</button></div>
      <div class="goal-idea"><span class="em">☕</span><span class="tx"><b>这个月咖啡奶茶少一点</b>给自己设个 ¥200 的小预算</span><button type="button" data-action="add-goal" data-preset="coffee">开启</button></div>
    </div>
  </div>`;
}

/* ---------- Assets overlay ---------- */
function renderAssetsOverlay() {
  const a = moneyParts(totalAssets());
  const rows = state.accounts.map(acc => {
    const st = accountStyle(acc.name);
    const neg = acc.balance < 0;
    return `<button class="asset-item" type="button" data-action="edit-account" data-id="${acc.id}"><span class="asset-icon" style="background:${st.bg}">${escapeHtml(acc.icon || st.emoji)}</span><span><div class="asset-name">${escapeHtml(acc.name)}</div><div class="asset-sub">${neg ? '待还款 · 点击调整' : '可用余额 · 点击调整'}</div></span><span class="asset-balance ${neg ? 'negative' : ''}">${neg ? '-' : ''}¥${fmtNum(acc.balance)}</span></button>`;
  }).join('');
  return `<div class="overlay-page">
    <div class="ov-head"><button class="back-btn" type="button" data-action="back" aria-label="返回">${ICON.back}</button><div class="ov-head-title">资产账户</div></div>
    <section class="assets-hero"><div class="k">净资产 · 全部账户</div><div class="v"><span class="cur">${a.neg ? '-' : ''}¥</span>${a.whole}<span style="font-size:19px;opacity:.82">.${a.dec}</span></div><div class="asset-tip-row"><span>${state.accounts.length} 个账户</span><span>有借有还，账目才清</span></div></section>
    <div class="assets-list">${rows}</div>
    <div class="assets-note">花呗等负债账户以负数计入净资产 · 余额由你手动维护</div>
  </div>`;
}

/* ---------- dispatcher ---------- */
function renderMainHtml() {
  if (ui.overlay === 'budget') return renderBudgetOverlay();
  if (ui.overlay === 'goals') return renderGoalsOverlay();
  if (ui.overlay === 'assets') return renderAssetsOverlay();
  if (ui.tab === 'bills') return renderBills();
  if (ui.tab === 'stats') return renderStats();
  if (ui.tab === 'ai') return renderLocalAi();
  if (ui.tab === 'me') return renderMe();
  return MANUAL_ONLY ? renderManualHome() : renderHome();
}

function render(opts = {}) {
  const main = document.getElementById('main');
  const keepScroll = opts.keepScroll ? main.scrollTop : 0;
  const home = ui.tab === 'home' && !ui.overlay;
  main.className = 'main ' + (ui.overlay ? 'plain ' + (ui.overlay === 'budget' ? 'theme-home' : ui.overlay === 'goals' ? 'theme-stats' : 'theme-bills') : `theme-${ui.tab} ${ui.tab === 'home' && !MANUAL_ONLY ? 'with-composer' : 'with-tabs'}`);
  main.innerHTML = renderMainHtml();
  if (opts.keepScroll) main.scrollTop = keepScroll;
  if (opts.toBottom) requestAnimationFrame(() => { main.scrollTop = main.scrollHeight; });
  document.getElementById('composer').classList.toggle('hide', !home || MANUAL_ONLY);
  // Modal overlays, active Bills search and typing in home quick-entry take the bottom navigation out of the way.
  const searchFocusMode = MANUAL_ONLY && ui.tab === 'bills' && !!ui.searchOpen && !ui.overlay;
  const quickTypingMode = MANUAL_ONLY && ui.tab === 'home' && (!!ui.quickTyping || !!window.v6QuickKeyboardVisible) && !ui.overlay;
  document.getElementById('tabbar').classList.toggle('hide', !!ui.overlay || searchFocusMode || quickTypingMode);
  document.querySelectorAll('.tab-item').forEach(el => el.classList.toggle('active', !ui.overlay && el.dataset.tab === ui.tab));
  updateBridgeUI();
  updateComposerState();
  if (ui.sheet) renderSheet();
  if (ui.overlay) { const s = ui.overlay; const prev = ui.scrollTops['ov_' + s] || 0; if (opts.keepOverlayScroll) main.scrollTop = prev; else ui.scrollTops['ov_' + s] = 0; }
}
