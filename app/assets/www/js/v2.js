/* 苏子记账 v2 · 本地增强：周期自动入账 / 回收站 / 完整备份恢复
 * 全部离线保存在本机；不依赖云服务或外部账号。 */
'use strict';

/* ---------------- shared ---------------- */
function v2Esc(s) { return (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? '')); }
function v2DateKey(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function v2ParseDate(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12, 0, 0); }
function v2AddDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0); x.setDate(x.getDate() + n); return x; }
function v2FmtDate(d) { return v2DateKey(d); }
function v2Toast(msg) { if (typeof toast === 'function') toast(msg); }

/* ---------------- M1: account balances derived from opening balance + real bills ---------------- */
function v2TxFlow(t) {
  const fee = Math.max(0, Number(t.fee) || 0);
  return t.type === 'income' ? (Number(t.amount) || 0) - fee : -((Number(t.amount) || 0) + fee);
}
function v2AccountNetFlow(name, txList = state.tx) { return round2(txList.filter(t => t.account === name).reduce((a, t) => a + v2TxFlow(t), 0)); }
/** One-time migration: current manually-entered balances become the opening anchor,
 *  so existing history is never double-counted; future edits automatically recompute. */
function v2MigrateAccountBalances(s) {
  if (!s || !Array.isArray(s.accounts)) return;
  for (const acc of s.accounts) if (typeof acc.openingBalance !== 'number' || !Number.isFinite(acc.openingBalance)) acc.openingBalance = round2((Number(acc.balance) || 0) - v2AccountNetFlow(acc.name, s.tx || []));
}
function v2RecomputeBalances() {
  if (!state || !Array.isArray(state.accounts)) return;
  for (const acc of state.accounts) { const open = Number(acc.openingBalance); acc.balance = round2((Number.isFinite(open) ? open : (Number(acc.balance) || 0)) + v2AccountNetFlow(acc.name)); }
}
/** Voice transcript -> the same deterministic multi-entry parser as typed quick entry (zero cloud AI). */
function submitVoiceEntry(text) {
  let clean = String(text || '').trim().replace(/[。；;]\s*/g, '，').replace(/\s+(?=(?:午饭|早餐|早饭|晚饭|晚餐|打车|地铁|公交|工资|奶茶|咖啡|买菜|外卖|收入|支出))/g, '，');
  const input = document.getElementById('quickEntryInput'); if (input) input.value = clean;
  if (typeof ui !== 'undefined' && ui.tab !== 'home') { ui.tab = 'home'; ui.overlay = null; if (typeof render === 'function') render(); }
  const ok = submitQuickEntry(clean);
  if (ok) v2Toast('语音已识别并记入账本');
}

function v2MenuHtml() {
  const tr = (state.trash || []).length, rc = (state.recurring || []).filter(r => r.active !== false).length;
  return `<button class="menu-row" type="button" data-action="v5-installments-open"><span class="menu-ico" style="background:#fff0e8">💳</span><span class="menu-label">分期计划</span><span class="menu-note">${(state.installments || []).length ? (state.installments || []).length + ' 个计划' : '每期自动入账'}</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v7-cloud-open"><span class="menu-ico" style="background:#e8f4ff">☁️</span><span class="menu-label">云端备份 · 坚果云</span><span class="menu-note">${typeof v7CloudAutoHint === 'function' ? v7CloudAutoHint() : '加密备份'}</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v4-snapshots-open"><span class="menu-ico" style="background:#e7f7f1">🛟</span><span class="menu-label">自动本地备份 · 快照</span><span class="menu-note">${typeof v4Snapshots === 'function' ? v4Snapshots().length : 0} 份</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v2-category-manage"><span class="menu-ico" style="background:#f0edff">🏷️</span><span class="menu-label">自定义分类</span><span class="menu-note">已添加 ${(state.customCategories?.expense?.length || 0) + (state.customCategories?.income?.length || 0)} 个</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v2-report-open"><span class="menu-ico" style="background:#fff1df">📊</span><span class="menu-label">专业财务报告</span><span class="menu-note">六维体检 · 导出HTML</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v2-period-open"><span class="menu-ico" style="background:#eaf3ff">🗓️</span><span class="menu-label">月统计起始日</span><span class="menu-note">当前每月 ${monthStartDay()} 日</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v2-recurring-list"><span class="menu-ico" style="background:#e8f2ff">🔁</span><span class="menu-label">周期账单 · 自动入账</span><span class="menu-note">${rc ? rc + ' 条启用' : '房租 / 工资 / 会员'}</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v2-trash-list"><span class="menu-ico" style="background:#fdeef0">🗑️</span><span class="menu-label">回收站</span><span class="menu-note">${tr ? tr + ' 笔可恢复' : '保留30天'}</span><span class="menu-arrow">›</span></button>
  <button class="menu-row" type="button" data-action="v2-backup-open"><span class="menu-ico" style="background:#eaf7f0">🛡️</span><span class="menu-label">完整备份 / 恢复</span><span class="menu-note">JSON · 含预算/规则</span><span class="menu-arrow">›</span></button>`;
}

/* ---------------- legacy 苏子-style exported workbook adapter ----------------
 * Recognises the original two-sheet format: 收支账单 + 内部转账.
 * It maps the historical taxonomy to 苏子记账's current primary/secondary categories,
 * preserves the original names on each transaction, and honors 计入预算=否. */
function v2LegacyCategory(parent, sub, type) {
  const p = String(parent || '').trim(), s = String(sub || '').trim();
  if (p === '烟酒' && type === 'expense') return /酒/.test(s) && !/烟/.test(s) ? { category: '酒', subcategory: v3AlcoholSub(s) } : { category: '香烟', subcategory: v3CigaretteSub(s) };
  if (p === '饮品' && type === 'expense' && /烟/.test(s)) return { category: '香烟', subcategory: v3CigaretteSub(s) };
  if (p === '饮品' && type === 'expense' && /酒/.test(s)) return { category: '酒', subcategory: v3AlcoholSub(s) };
  if (type === 'expense' && (p === '香烟' || p === '酒')) return { category: p, subcategory: p === '香烟' ? v3CigaretteSub(s) : v3AlcoholSub(s) };
  const map = {
    '餐饮': ['餐饮', { '早餐': '早餐', '午餐': '午餐', '晚餐': '晚餐', '夜宵': '夜宵', '外卖': '外卖', '其他': '其他' }],
    '饮品': ['饮品', { '咖啡': '咖啡', '奶茶': '奶茶', '饮料': '饮料', '饮用水': '饮料', '奶制品': '饮料', '其他': '其他' }],
    '日用品': ['购物', { '日用百货': '日用百货', '日用': '日用百货', '洗漱用品': '洗漱用品' }],
    '人情支出': ['人情往来', { '礼物支出': '礼物', '礼金支出': '份子钱', '红包': '红包', '请客': '请客', '其他': '其他' }],
    '爱车养车': ['爱车养车', { '加油': '加油', '充电费': '充电费', '停车': '停车', '停车费': '停车', '维修': '维修', '洗车': '洗车保养', '保养': '洗车保养', '其他': '其他' }],
    '做饭食材': ['餐饮', { '买菜': '买菜', '食材': '买菜', '其他': '买菜' }],
    '通讯': ['居家生活', { '话费': '通讯网络', '通讯': '通讯网络', '网费': '通讯网络', '宽带': '通讯网络', '其他': '通讯网络' }],
    '零食': ['餐饮', { '零食': '零食', '其他': '零食' }],
    '购物': ['购物', { '网络购物': '网络购物', '日用百货': '日用百货', '洗漱用品': '洗漱用品', '服饰鞋包': '服饰鞋包', '美妆护肤': '美妆护肤', '数码电器': '数码电器', '其他': '其他' }],
    '交通': ['交通出行', { '打车': '打车', '高铁': '火车', '火车': '火车', '地铁': '地铁', '公交': '公交', '加油': '加油', '停车': '停车', '单车': '共享单车', '其他': '其他' }],
    '补贴': ['其他收入', { '加班补贴': '其他' }],
    '会员订阅': ['休闲娱乐', { '会员订阅': '会员订阅', '工具软件': '会员订阅', '其他': '其他' }],
    '工资': ['工资', { '基本工资': '月薪', '月薪': '月薪', '加班费': '加班费', '绩效提成': '绩效提成', '其他': '其他' }],
    '休闲娱乐': ['休闲娱乐', { 'K歌': 'K歌', '电影': '电影', '游戏': '游戏', '旅游': '旅游', '酒店住宿': '酒店住宿', '其他': '其他' }],
    '住房租房': ['居家生活', { '水电费': '水电燃气', '房屋清洁用品': '家居用品', '房屋维修': '维修家政', '房租': '房租', '其他': '其他' }],
    '水果': ['餐饮', { '整果': '水果', '水果': '水果', '其他': '水果' }],
    '医疗': ['医疗健康', { '药品': '药品', '挂号': '挂号问诊', '体检': '体检', '其他': '其他' }]
  };
  const hit = map[p];
  let category = hit ? hit[0] : '';
  if (!category || !(catsFor(type)).some(c => c.name === category)) category = inferCategoryJS(`${p} ${s}`, type);
  let subcategory = hit && hit[1][s] ? hit[1][s] : '';
  if (!categorySubs(category, type).includes(subcategory)) subcategory = '';
  if (!subcategory && type === 'expense' && p === '日用品') subcategory = '日用百货';
  if (!subcategory && type === 'expense' && p === '零食') subcategory = '零食';
  return { category, subcategory };
}
function v2ImportOriginalWorkbook(wb) {
  const ws = wb.Sheets['收支账单']; if (!ws) return { handled: false };
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
  if (!rows.length) return { handled: false };
  const h = rows[0].map(x => String(x || '').trim());
  const col = name => h.indexOf(name);
  const need = ['日期', '时间', '类型', '金额', '一级分类', '二级分类', '账户', '计入预算', '备注'];
  if (!need.every(n => col(n) >= 0)) return { handled: false };
  let added = 0, skipped = 0; const accounts = state.accounts.map(a => a.name);
  const existing = new Set(state.tx.map(t => `${t.date.slice(0, 10)}|${t.type}|${Number(t.amount).toFixed(2)}|${t.note}|${t.account}`));
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]; if (!row || row.every(v => String(v || '').trim() === '')) continue;
    const rawDate = String(row[col('日期')] || '').trim(); const rawTime = String(row[col('时间')] || '00:00').trim();
    const rawType = String(row[col('类型')] || '').trim(); const amount = Math.abs(parseFloat(String(row[col('金额')] || '').replace(/[¥￥,，\s]/g, '')));
    const date = normalizeImportDate(`${rawDate} ${rawTime}`); if (!date || !Number.isFinite(amount) || amount <= 0) { skipped++; continue; }
    if (/不计|中性|转账|内部|ignore|neutral|transfer/i.test(rawType)) { skipped++; continue; }
    const type = /收入/.test(rawType) ? 'income' : 'expense';
    const parent = String(row[col('一级分类')] || '').trim(), sub = String(row[col('二级分类')] || '').trim();
    const mapped = v2LegacyCategory(parent, sub, type);
    const rawAcc = String(row[col('账户')] || '').trim();
    const account = accounts.includes(rawAcc) ? rawAcc : (type === 'income' ? '银行卡' : '微信');
    const note = String(row[col('备注')] || '').trim().slice(0, 48) || sub || parent || mapped.category;
    const key = `${date.slice(0, 10)}|${type}|${amount.toFixed(2)}|${note}|${account}`;
    if (existing.has(key)) { skipped++; continue; }
    existing.add(key);
    const excludeFromBudget = String(row[col('计入预算')] || '').trim() === '否';
    const tx = { id: uid('imp'), type, amount: round2(amount), category: mapped.category, subcategory: mapped.subcategory, note, account, ledger: state.currentLedgerId, date, createdBy: 'import', excludeFromBudget, fee: 0, originalCategory: parent, originalSubcategory: sub, originalAccount: rawAcc, tags: String(row[col('标签')] || '').split(/[,，;；\s]+/).filter(Boolean) };
    state.tx.unshift(tx); added++;
  }
  if (added) saveState();
  return { handled: true, added, skipped, error: null, format: '原版收支账单 Excel（一级/二级分类、计入预算、标签自动映射）' };
}

/* ---------------- local smart budget proposal (statistics, zero cloud/LLM tokens) ---------------- */
function v2BudgetMonths() { const now = new Date(); const arr = []; for (let i = 0; i < 3; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); arr.push(monthKey(d)); } return arr; }
function v2BuildBudgetPlan() {
  const months = v2BudgetMonths(); const sums = months.map(ym => summarize(ym));
  const expMonths = sums.filter(s => s.expense > 0);
  const exp = {};
  for (const s of expMonths) for (const [k, v] of Object.entries(s.byCat)) exp[k] = round2((exp[k] || 0) + v / expMonths.length);
  const avgExp = expMonths.length ? round2(expMonths.reduce((a, s) => a + s.expense, 0) / expMonths.length) : 0;
  const avgInc = sums.some(s => s.income > 0) ? round2(sums.reduce((a, s) => a + s.income, 0) / sums.filter(s => s.income > 0).length) : 0;
  let total = avgExp > 0 ? Math.ceil(avgExp / 10) * 10 : (avgInc > 0 ? Math.ceil(avgInc * 0.8 / 10) * 10 : 0);
  const cats = {};
  if (avgExp > 0) { for (const [k, v] of Object.entries(exp)) { const val = Math.max(10, Math.round(v / 10) * 10); if (val > 0) cats[k] = val; } }
  else if (total > 0) { for (const [k, p] of [['居家生活',.3],['餐饮',.25],['交通出行',.12],['购物',.13],['休闲娱乐',.1]]) cats[k] = Math.round(total * p / 10) * 10; }
  let alloc = Object.values(cats).reduce((a, b) => a + b, 0); if (alloc > total) total = Math.ceil(alloc / 10) * 10;
  return { months, expMonths: expMonths.length, avgExp, avgInc, total, cats, alloc };
}
function v2BudgetPlanHtml() {
  const p = v2BuildBudgetPlan();
  if (!p.expMonths && p.total <= 0) return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">✨ 智能预算方案</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="empty" style="padding:28px 10px"><img src="img/suzi-icon.png" alt="">先记几笔支出或收入，本机智能预算方案会根据你的真实消费自动生成。不上传账本、不消耗云端 Token。</div><button class="btn-soft" type="button" data-action="close-sheet">知道了</button>`;
  const rows = Object.entries(p.cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="v2-plan-row"><span>${catMeta(k).emoji} ${v2Esc(k)}</span><div class="v2-plan-bar"><i style="width:${p.alloc ? Math.round(v / p.alloc * 100) : 0}%"></i></div><b>¥${fmtNum(v)}</b></div>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">✨ 智能预算方案</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">本机统计近3个月真实账本生成，${p.expMonths}个有支出月份；纯本地规则计算，不用云端AI、不消耗Token。可一键采用后继续手工微调。</div><div class="v2-plan-hero"><small>建议月总预算</small><b>¥${fmtNum(p.total)}</b><span>${p.avgExp > 0 ? `月均支出 ¥${fmtNum(p.avgExp)} · 建议按实际均值留足` : `参考月均收入 ¥${fmtNum(p.avgInc)} 的80%`}</span></div><div class="v2-plan-list">${rows}</div><div class="v2-hint">采用后会替换当前总预算与分类预算；不会改动任何账单。</div><button class="btn-primary" type="button" data-action="v2-budget-apply">采用这套预算</button><button class="btn-soft" type="button" data-action="close-sheet">先看看，不采用</button>`;
}
function v2ApplyBudgetPlan() {
  const p = v2BuildBudgetPlan(); if (!p.total) return;
  state.budget.total = round2(p.total); state.budget.categories = { ...p.cats }; state.budget.month = monthKey();
  saveState(); closeSheet(); render({ keepScroll: true }); v2Toast('已采用智能预算方案，可随时手动调整');
}

/* ---------------- recycle bin ---------------- */
function v2PurgeTrash(days = 30) {
  state.trash ||= [];
  const cutoff = Date.now() - days * 86400000;
  const before = state.trash.length;
  state.trash = state.trash.filter(x => Number(x.deletedAt || 0) >= cutoff);
  return before - state.trash.length;
}
function v2RestoreTrash(id) {
  const i = state.trash.findIndex(x => x.id === id);
  if (i < 0) return;
  const [item] = state.trash.splice(i, 1);
  const { deletedAt, origin, ...tx } = item;
  if (!state.tx.some(t => t.id === tx.id)) state.tx.unshift(tx);
  saveState(); renderSheet(); render({ keepScroll: true }); v2Toast('已恢复账单');
}
function v2DeleteTrash(id) { state.trash = state.trash.filter(x => x.id !== id); saveState(); renderSheet(); render({ keepScroll: true }); }
function v2EmptyTrash() { if (!state.trash.length) return; state.trash = []; saveState(); renderSheet(); render({ keepScroll: true }); v2Toast('回收站已清空'); }

/* ---------------- recurring bills ---------------- */
function v2AdvanceDate(dateStr, frequency, interval = 1) {
  const d = v2ParseDate(dateStr), n = Math.max(1, Number(interval) || 1);
  if (frequency === 'daily') return v2FmtDate(v2AddDays(d, n));
  if (frequency === 'weekly') return v2FmtDate(v2AddDays(d, 7 * n));
  if (frequency === 'yearly') { const x = new Date(d.getFullYear() + n, d.getMonth(), d.getDate(), 12); return v2FmtDate(x); }
  const day = d.getDate(); const y = d.getFullYear(); const m = d.getMonth() + n;
  const last = new Date(y, m + 1, 0).getDate();
  return v2FmtDate(new Date(y, m, Math.min(day, last), 12));
}
/** Post every due occurrence up to asOf. Runs on app start/save. Pure local. */
function v2ProcessRecurring(asOf = v2DateKey()) {
  if (!state.settings || state.settings.autoRecurring === false) return 0;
  state.recurring ||= [];
  let posted = 0;
  for (const r of state.recurring) {
    if (r.active === false || !r.nextDate) continue;
    let guard = 0;
    while (r.nextDate <= asOf && (!r.endDate || r.nextDate <= r.endDate) && guard++ < 800) {
      const id = uid('rtx');
      state.tx.unshift({ id, type: r.type === 'income' ? 'income' : 'expense', amount: round2(Number(r.amount) || 0), category: r.category || (r.type === 'income' ? '其他收入' : '其他支出'), subcategory: r.subcategory || '', note: r.note || r.title || '周期账单', account: state.accounts.some(a => a.name === r.account) ? r.account : (state.accounts[0]?.name || '现金'), ledger: state.ledgers.some(l => l.id === r.ledger) ? r.ledger : state.currentLedgerId, date: `${r.nextDate} ${r.time || '09:00'}`, createdBy: 'recurring', recurringId: r.id, fee: 0, excludeFromBudget: !!r.excludeFromBudget });
      posted++;
      r.lastPosted = r.nextDate;
      r.nextDate = v2AdvanceDate(r.nextDate, r.frequency || 'monthly', r.interval || 1);
    }
  }
  if (posted) { saveState(); if (typeof render === 'function' && state && typeof ui !== 'undefined') render({ keepScroll: true }); }
  return posted;
}
function v2FrequencyLabel(r) { return ({ daily: '每天', weekly: '每周', monthly: '每月', yearly: '每年' })[r.frequency || 'monthly'] || '每月'; }

function v2RecurringListHtml() {
  state.recurring ||= [];
  const list = state.recurring.slice().sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)));
  const rows = list.map(r => `<div class="v2-card"><div class="v2-row-main"><span class="v2-r-ico">${r.type === 'income' ? '💰' : '🔁'}</span><div class="v2-grow"><b>${v2Esc(r.title || r.note || '周期账单')}</b><small>${v2Esc(r.category)}${r.subcategory ? '-' + v2Esc(r.subcategory) : ''} · ${v2Esc(v2FrequencyLabel(r))} · ${v2Esc(r.account)}</small><small>${r.active === false ? '已暂停' : (r.nextDate ? '下次入账 ' + r.nextDate + ' ' + (r.time || '09:00') : '未排期')}${r.lastPosted ? ' · 上次 ' + r.lastPosted : ''}</small></div><span class="v2-amount ${r.type === 'income' ? 'inc' : ''}">${r.type === 'income' ? '+' : '-'}¥${fmtNum(r.amount)}</span></div><div class="v2-actions"><button type="button" data-action="v2-recurring-toggle" data-id="${r.id}">${r.active === false ? '恢复启用' : '暂停'}</button><button type="button" data-action="v2-recurring-edit" data-id="${r.id}">编辑</button><button type="button" class="danger" data-action="v2-recurring-delete" data-id="${r.id}">删除规则</button></div></div>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">🔁 周期账单 · 自动入账</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">设置一次，到期自动生成账单：工资、房租、水电、会员订阅等。应用启动或回到前台时自动补记已到期项目；暂停规则不会删除已入账账单。</div>${list ? `<div class="v2-list">${rows}</div>` : `<div class="empty" style="padding:25px 8px"><img src="img/suzi-icon.png" alt="">还没有周期规则，添加一条每月固定收支吧</div>`}<button class="btn-primary" type="button" data-action="v2-recurring-new">＋ 新建周期规则</button><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
function v2RecurringFormHtml() {
  const r = ui.sheet.ruleId ? (state.recurring || []).find(x => x.id === ui.sheet.ruleId) : null;
  const type = r?.type || 'expense';
  const cats = catsFor(type);
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${r ? '编辑周期规则' : '新建周期规则'}</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">到期自动写一笔真实账单，金额、分类、账户、备注均可沿用。日期早于今天时会自动补发所有已到期期次。</div><form id="v2RecurringForm" autocomplete="off">
  <label class="form-label">名称</label><input class="field" name="title" maxlength="24" required placeholder="例如：房租 / 每月工资 / 视频会员" value="${v2Esc(r?.title || '')}">
  <div class="field-row" style="margin-top:10px"><div style="flex:1"><label class="form-label">类型</label><select class="field" name="type" id="v2RecType"><option value="expense" ${type !== 'income' ? 'selected' : ''}>支出</option><option value="income" ${type === 'income' ? 'selected' : ''}>收入</option></select></div><div style="flex:1"><label class="form-label">金额</label><input class="field" name="amount" inputmode="decimal" required placeholder="0.00" value="${r ? r.amount : ''}"></div></div>
  <label class="form-label">分类</label><select class="field" name="category">${cats.map(c => `<option value="${v2Esc(c.name)}" ${((r?.category) || (type === 'income' ? '工资' : '居家生活')) === c.name ? 'selected' : ''}>${c.emoji} ${v2Esc(c.name)}</option>`).join('')}</select>
  <div class="field-row" style="margin-top:10px"><div style="flex:1"><label class="form-label">频率</label><select class="field" name="frequency"><option value="monthly" ${(!r || r.frequency === 'monthly') ? 'selected' : ''}>每月</option><option value="weekly" ${r?.frequency === 'weekly' ? 'selected' : ''}>每周</option><option value="yearly" ${r?.frequency === 'yearly' ? 'selected' : ''}>每年</option><option value="daily" ${r?.frequency === 'daily' ? 'selected' : ''}>每天</option></select></div><div style="flex:1"><label class="form-label">每次间隔</label><input class="field" name="interval" type="number" min="1" max="99" value="${r?.interval || 1}"></div></div>
  <div class="field-row" style="margin-top:10px"><div style="flex:1.2"><label class="form-label">首次日期</label><input class="field" type="date" name="startDate" required value="${r ? r.nextDate : v2DateKey()}"></div><div style="flex:1"><label class="form-label">入账时间</label><input class="field" type="time" name="time" value="${r?.time || '09:00'}"></div></div>
  <label class="form-label">备注（也是账单备注）</label><input class="field" name="note" maxlength="40" placeholder="例如：每月房租" value="${v2Esc(r?.note || '')}">
  <label class="form-label">账户</label><select class="field" name="account">${state.accounts.map(a => `<option value="${v2Esc(a.name)}" ${((r?.account) || '银行卡') === a.name ? 'selected' : ''}>${a.icon || ''} ${v2Esc(a.name)}</option>`).join('')}</select>
  <button class="btn-primary" type="submit">${r ? '保存规则' : '保存并启用自动入账'}</button></form><button class="btn-soft" type="button" data-action="close-sheet">取消</button>`;
}
function v2SubmitRecurring(form) {
  const f = new FormData(form); const id = ui.sheet.ruleId; const old = id ? state.recurring.find(r => r.id === id) : null;
  const title = String(f.get('title') || '').trim().slice(0, 24); const amount = parseAmount(f.get('amount')); const type = f.get('type') === 'income' ? 'income' : 'expense';
  const startDate = String(f.get('startDate') || ''); if (!title || !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) { v2Toast('请填写名称、正确金额和日期'); return; }
  const nextDate = old ? startDate : startDate;
  const rule = { id: old?.id || uid('rule'), title, type, amount: round2(amount), category: String(f.get('category') || ''), subcategory: '', note: String(f.get('note') || '').trim().slice(0, 40) || title, account: String(f.get('account') || '现金'), ledger: state.currentLedgerId, frequency: String(f.get('frequency') || 'monthly'), interval: Math.max(1, Math.min(99, parseInt(f.get('interval'), 10) || 1)), startDate: old?.startDate || startDate, nextDate, endDate: old?.endDate || '', time: /^\d{2}:\d{2}$/.test(String(f.get('time') || '')) ? String(f.get('time')) : '09:00', active: true, createdAt: old?.createdAt || Date.now() };
  if (old) Object.assign(old, rule); else state.recurring.push(rule);
  const posted = v2ProcessRecurring();
  saveState(); closeSheet(); render({ keepScroll: true }); v2Toast(posted ? `规则已保存，自动入账 ${posted} 笔` : '周期规则已保存 · 下次 ' + rule.nextDate);
}

/* ---------------- full backup / restore ---------------- */
function v2BuildBackup() {
  return { app: 'suzi-ledger', schema: 2, exportedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(state)) };
}
async function v2ExportBackup() {
  const data = v2BuildBackup(); const content = JSON.stringify(data, null, 2); const filename = `苏子记账_完整备份_${v2DateKey()}.json`;
  try {
    if (window.SuziNative && typeof window.SuziNative.exportCsv === 'function') { await nativeExportCsv(filename, content); }
    else { const blob = new Blob([content], { type: 'application/json;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
    v2Toast('完整备份已导出：' + filename);
  } catch (e) { v2Toast('备份导出失败：' + (e.message || e)); }
}
function v2ValidateBackup(obj) {
  if (!obj || obj.app !== 'suzi-ledger' || obj.schema !== 2 || !obj.state || typeof obj.state !== 'object') return '不是苏子记账完整备份文件';
  const s = obj.state; if (!Array.isArray(s.tx) || !Array.isArray(s.accounts) || !Array.isArray(s.ledgers) || !Array.isArray(s.goals) || !s.budget || typeof s.budget !== 'object') return '备份数据结构不完整';
  if (s.tx.some(t => !t || typeof t !== 'object' || typeof t.amount !== 'number' || typeof t.date !== 'string' || !['expense', 'income'].includes(t.type))) return '备份中有无效账单';
  if (s.accounts.some(a => !a || typeof a.name !== 'string')) return '备份中有无效账户';
  return '';
}
function v2ApplyBackup(obj) {
  const err = v2ValidateBackup(obj); if (err) throw new Error(err);
  const backup = JSON.parse(JSON.stringify(obj.state));
  backup.version = 1; backup.dataEpoch = DATA_EPOCH; backup.trash ||= []; backup.recurring ||= []; backup.goals ||= []; backup.chat ||= []; backup.settings ||= {};
  backup.settings.monthStartDay = Math.max(1, Math.min(28, Number(backup.settings.monthStartDay) || 1)); backup.settings.autoRecurring ??= true; backup.settings.aiMode ||= 'manual';
  backup.customCategories ||= { expense: [], income: [] }; backup.customCategories.expense ||= []; backup.customCategories.income ||= []; backup.installments ||= []; backup.categoryMemory ||= [];
  v2MigrateAccountBalances(backup);
  if (typeof v3MigrateTobaccoAlcohol === 'function') v3MigrateTobaccoAlcohol(backup);
  if (typeof normalizeUserProfile === 'function') normalizeUserProfile(backup);
  state = backup; saveState(); ui.overlay = null; ui.sheet = null; ui.tab = 'home'; ui.billMonth = monthKey(); ui.billDate = null; ui.search = ''; ui.searchOpen = false; if (typeof localAi !== 'undefined') { localAi.messages = []; localAi.busy = false; }
  render({ keepScroll: false }); v2Toast('备份已恢复：' + state.tx.length + ' 笔账单');
}
function v2HandleBackupFile(file) {
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) { v2Toast('备份文件过大（上限15MB）'); return; }
  const fr = new FileReader(); fr.onerror = () => v2Toast('读取备份失败');
  fr.onload = () => { try { const obj = JSON.parse(String(fr.result || '')); const err = v2ValidateBackup(obj); if (err) { v2Toast(err); return; } const s = obj.state; const msg = `确定用备份覆盖当前账本？\n备份时间：${obj.exportedAt || '未知'}\n账单 ${s.tx.length} 笔 · 账户 ${s.accounts.length} 个 · 周期规则 ${(s.recurring || []).length} 条 · 回收站 ${(s.trash || []).length} 笔\n当前账本会被替换，建议先导出当前备份。`; if (window.confirm(msg)) v2ApplyBackup(obj); } catch (e) { v2Toast('备份文件无法解析：' + e.message); } };
  fr.readAsText(file, 'utf-8');
}
function v2BackupHtml() {
  const rc = (state.recurring || []).length, tr = (state.trash || []).length;
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">🛡️ 完整备份与恢复</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">一个 JSON 文件打包全部本机数据，不经过服务器。恢复前会二次确认。</div><div class="v2-backup-box"><b>当前将备份</b><span>${state.tx.length} 笔账单 · ${state.ledgers.length} 个账本 · ${state.accounts.length} 个账户 · ${state.goals.length} 个目标 · ${rc} 条周期规则 · ${tr} 笔回收站 · 预算/分类/设置/本地AI偏好</span></div><button class="btn-primary" type="button" data-action="v2-backup-export">导出完整备份（.json）</button><button class="btn-soft" type="button" data-action="v2-backup-import">从备份文件恢复</button><div class="v2-hint">建议每次大量改账前、换手机前导出一次。恢复会覆盖当前全部数据，但不会修改手机上的本地 AI 模型文件。</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}

/* ---------------- period settings + professional local report ---------------- */
function v2PeriodSettingsHtml() {
  const d = monthStartDay();
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">🗓️ 月统计起始日 / 自定义周期</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">默认每月1日到月底。若你每月5日发工资，可设为5日：统计周期就是「本月5日 → 下月4日」。预算的已用/剩余、统计页、财务报告会按这个周期计算；账单月历仍按自然月展示，周期账规则仍按各自日期执行。</div><form id="v2PeriodForm"><label class="form-label">每月统计起始日（1–28）</label><input class="field" type="number" min="1" max="28" name="monthStartDay" required value="${d}"><div class="v2-hint">当前周期：${v2Esc(periodRange(statsPeriodKey()).label)}。只影响本机设置，不改动账单日期。</div><button class="btn-primary" type="submit">保存统计周期</button></form><button class="btn-soft" type="button" data-action="close-sheet">取消</button>`;
}
function v2ReportData() {
  const ym = statsPeriodKey(); const range = periodRange(ym); const s = summarize(ym); const b = budgetMetrics();
  const days = Math.max(1, Math.round((v2ParseDate(range.end) - v2ParseDate(range.start)) / 86400000) + 1);
  const today = v2DateKey(); const elapsedEnd = range.end < today ? range.end : (range.start > today ? range.start : today);
  const elapsed = Math.max(1, Math.min(days, Math.round((v2ParseDate(elapsedEnd) - v2ParseDate(range.start)) / 86400000) + 1));
  const recordedDays = new Set(s.txs.map(t => t.date.slice(0, 10))).size;
  const clamp = n => Math.max(0, Math.min(100, Math.round(n)));
  const budgetScore = b.total > 0 ? (b.pct <= 100 ? clamp(100 - b.pct * 0.15) : clamp(100 - (b.pct - 100) * 2)) : 0;
  const savings = s.income > 0 ? clamp(s.balance / s.income * 100) : 0;
  const assets = totalAssets(); const debt = state.accounts.filter(a => a.balance < 0).reduce((a, x) => a + Math.abs(x.balance), 0);
  const liquidity = assets > 0 ? clamp(50 + Math.min(50, assets / Math.max(1, s.expense || 1) * 8) - debt / Math.max(1, assets) * 40) : 0;
  const recordScore = clamp(recordedDays / elapsed * 100);
  const cats = Object.entries(s.byCat).sort((a, b) => b[1] - a[1]); const topShare = s.expense > 0 && cats.length ? cats[0][1] / s.expense : 0;
  const diversity = s.expense > 0 ? clamp(100 - topShare * 100) : 0;
  const dims = [
    ['记账坚持', recordScore, `${recordedDays}/${elapsed} 天有记录`],
    ['预算控制', budgetScore, b.total > 0 ? `已用 ${Math.round(b.pct)}% · 预算 ¥${fmtNum(b.total)}` : '尚未设置预算'],
    ['储蓄能力', savings, s.income > 0 ? `结余 ${s.balance < 0 ? '-' : '+'}¥${fmtNum(s.balance)} / 收入 ¥${fmtNum(s.income)}` : '本期暂无收入'],
    ['应急流动性', liquidity, `净资产 ¥${fmtNum(assets)} · 负债 ¥${fmtNum(debt)}`],
    ['消费分散度', diversity, cats.length ? `${cats.length} 个分类 · 第一大类占 ${Math.round(topShare * 100)}%` : '暂无支出数据'],
    ['记账完整度', s.txs.length ? clamp(40 + recordedDays / elapsed * 60) : 0, `${s.txs.length} 笔明细 · 含二级分类`]
  ];
  const overall = clamp(dims.reduce((a, x) => a + x[1], 0) / dims.length);
  const largest = s.txs.filter(t => t.type === 'expense').sort((a, b) => b.amount - a.amount)[0];
  return { ym, range, s, b, days, elapsed, recordedDays, dims, overall, cats, largest };
}
function v2ReportHtmlSheet() {
  const d = v2ReportData(); const rows = d.dims.map(([name, score, desc], i) => `<div class="v2-dim"><div class="v2-dim-top"><span>${['📝','🎯','💰','🛟','🧩','📚'][i]} ${name}</span><b>${score}<small>/100</small></b></div><div class="v2-dim-bar"><i style="width:${score}%"></i></div><small>${v2Esc(desc)}</small></div>`).join('');
  const cats = d.cats.slice(0, 8).map(([k, v]) => `<div class="v2-plan-row"><span>${catMeta(k).emoji} ${v2Esc(k)}</span><div class="v2-plan-bar"><i style="width:${d.s.expense ? Math.round(v / d.s.expense * 100) : 0}%"></i></div><b>¥${fmtNum(v)}</b></div>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">📊 专业财务报告</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">${v2Esc(d.range.label)} · 由本机账本实时计算，不联网、不调用云模型。</div><div class="v2-report-hero"><small>综合财务健康分</small><b>${d.overall}</b><span>${d.overall >= 80 ? '状态稳健，继续保持' : d.overall >= 50 ? '基础不错，还有提升空间' : '数据还少，先坚持记账与设置预算'}</span><div class="v2-report-nums"><div><small>支出</small><b>¥${fmtNum(d.s.expense)}</b></div><div><small>收入</small><b>¥${fmtNum(d.s.income)}</b></div><div><small>结余</small><b>${d.s.balance < 0 ? '-' : d.s.balance > 0 ? '+' : ''}¥${fmtNum(d.s.balance)}</b></div></div></div><div class="v2-dims">${rows}</div><div class="v2-report-section"><h4>支出构成</h4>${cats || '<div class="v2-hint">本周期还没有支出记录。</div>'}</div><div class="v2-report-section"><h4>本期要点</h4><div class="v2-facts"><span>共支出 <b>${d.s.expCount}</b> 笔，日均 <b>¥${fmtNum(d.s.expense / d.elapsed)}</b></span><span>最大一笔：${d.largest ? `<b>¥${fmtNum(d.largest.amount)}</b> · ${v2Esc(d.largest.note || d.largest.category)}` : '暂无支出'}</span><span>当前预算剩余 <b>¥${fmtNum(d.b.total - d.s.expense)}</b>${d.b.total <= 0 ? '（未设置预算）' : ''}</span></div></div><button class="btn-primary" type="button" data-action="v2-report-export">导出完整 HTML 财务报告</button><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
async function v2ExportReport() {
  const d = v2ReportData(); const filename = `苏子记账_财务报告_${d.range.start}_${d.range.end}.html`;
  const dimHtml = d.dims.map(([name, score, desc]) => `<tr><td>${name}</td><td><b>${score}</b>/100</td><td>${v2Esc(desc)}</td></tr>`).join('');
  const catHtml = d.cats.map(([k, v]) => `<tr><td>${catMeta(k).emoji} ${v2Esc(k)}</td><td>¥${fmtNum(v)}</td><td>${d.s.expense ? Math.round(v / d.s.expense * 100) : 0}%</td></tr>`).join('');
  const txHtml = d.s.txs.slice().sort((a, b) => b.date.localeCompare(a.date)).map(t => `<tr><td>${v2Esc(t.date)}</td><td>${t.type === 'income' ? '收入' : '支出'}</td><td>${v2Esc(categoryPath(t))}</td><td>${v2Esc(t.note || '')}</td><td>¥${fmtNum(t.amount)}</td><td>${v2Esc(t.account || '')}</td></tr>`).join('');
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>苏子记账 · 财务报告</title><style>body{font-family:"Microsoft YaHei",system-ui,sans-serif;background:#f8f6ff;color:#29304a;margin:0;padding:24px}.page{max-width:820px;margin:auto;background:#fff;border-radius:22px;padding:30px;box-shadow:0 10px 35px rgba(70,70,130,.12)}h1{margin:0 0 4px;color:#3944aa}h2{font-size:17px;margin:26px 0 10px;border-left:4px solid #6c83ff;padding-left:9px}.meta{color:#7c83a4;font-size:13px}.score{font-size:52px;color:#405bd5;font-weight:800}.hero{background:linear-gradient(135deg,#edf3ff,#f4edff);border-radius:18px;padding:18px 20px;margin:16px 0}.hero small{color:#727da8}.nums{display:flex;gap:24px;margin-top:12px;flex-wrap:wrap}.nums b{display:block;font-size:19px}table{width:100%;border-collapse:collapse;margin:8px 0 16px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #edf0f7;font-size:13px}th{color:#707895;background:#f8f9fe}.tip{font-size:12px;color:#8b91ab;line-height:1.8;border-top:1px dashed #dfe3f0;margin-top:24px;padding-top:14px}.good{color:#24986f}.bad{color:#d86a65}</style></head><body><div class="page"><h1>苏子记账 · 专业财务报告</h1><div class="meta">统计周期：${v2Esc(d.range.label)} · 导出时间：${v2Esc(new Date().toLocaleString('zh-CN',{hour12:false}))} · 本机离线生成</div><div class="hero"><small>综合财务健康分</small><div class="score">${d.overall}<small>/100</small></div><div class="nums"><span><small>本期支出</small><b>¥${fmtNum(d.s.expense)}</b></span><span><small>本期收入</small><b>¥${fmtNum(d.s.income)}</b></span><span><small>本期结余</small><b>${d.s.balance < 0 ? '-' : d.s.balance > 0 ? '+' : ''}¥${fmtNum(d.s.balance)}</b></span><span><small>共支出笔数</small><b>${d.s.expCount} 笔</b></span></div></div><h2>六维体检</h2><table><thead><tr><th>维度</th><th>得分</th><th>本地统计依据</th></tr></thead><tbody>${dimHtml}</tbody></table><h2>支出构成</h2><table><thead><tr><th>分类</th><th>金额</th><th>占比</th></tr></thead><tbody>${catHtml || '<tr><td colspan="3">本期暂无支出</td></tr>'}</tbody></table><h2>本期账单明细（${d.s.txs.length}笔）</h2><table><thead><tr><th>日期</th><th>类型</th><th>分类</th><th>备注</th><th>金额</th><th>账户</th></tr></thead><tbody>${txHtml || '<tr><td colspan="6">本期暂无账单</td></tr>'}</tbody></table><div class="tip">评分仅根据本机记账数据做启发式统计，用于自我复盘，不构成投资或财务专业意见。报告由苏子记账离线版在本机生成，无云端请求。</div></div></body></html>`;
  try { if (window.SuziNative && typeof window.SuziNative.exportCsv === 'function') await nativeExportCsv(filename, html); else { const blob = new Blob([html], { type: 'text/html;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); } v2Toast('财务报告已导出：' + filename); } catch (e) { v2Toast('报告导出失败：' + (e.message || e)); }
}
async function v2ExportXlsx(ym) {
  if (typeof XLSX === 'undefined') { v2Toast('Excel 组件未加载'); return; }
  ym = /^\d{4}-\d{2}$/.test(String(ym || '')) ? ym : monthKey();
  const rows = state.tx.filter(t => t.date.startsWith(ym)).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) { v2Toast('这个月份还没有账单可导出'); return; }
  const wb = XLSX.utils.book_new();
  const header = ['日期时间','类型','金额','分类','子分类','备注','支付方式','账本','记录来源'];
  const data = rows.map(t => [t.date, t.type === 'income' ? '收入' : '支出', round2(t.amount), t.category || '', t.subcategory || '', t.note || '', t.account || '', ledgerName(t.ledger), txSourceLabel(t)]);
  const ws = XLSX.utils.aoa_to_sheet([header, ...data]); ws['!cols'] = [18,8,12,12,12,26,12,14,12].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, '账单明细');
  const cats = {}; let exp = 0, inc = 0;
  for (const t of rows) { if (t.type === 'income') inc += t.amount; else { exp += t.amount; cats[t.category] = round2((cats[t.category] || 0) + t.amount); } }
  const summary = [['月份', ym], ['导出时间', new Date().toLocaleString('zh-CN', { hour12: false })], ['账单笔数', rows.length], ['支出合计', round2(exp)], ['收入合计', round2(inc)], ['结余', round2(inc - exp)], [], ['支出分类', '金额', '占支出比例']];
  for (const [k, v] of Object.entries(cats).sort((a, b) => b[1] - a[1])) summary.push([k, v, exp ? (v / exp) : 0]);
  const ws2 = XLSX.utils.aoa_to_sheet(summary); ws2['!cols'] = [{ wch: 16 }, { wch: 16 }, { wch: 14 }];
  if (summary.some(r => r[2] === 0 || (typeof r[2] === 'number' && r[0] !== '结余' && r[2] > 0 && r[2] <= 1))) {
    for (let r = 10; r < summary.length; r++) { const cell = ws2['C' + r]; if (cell && cell.t === 'n') cell.z = '0.0%'; }
  }
  XLSX.utils.book_append_sheet(wb, ws2, '月度汇总');
  const budget = [['项目','预算','实际支出','剩余','使用率','状态']]; const total = Number(state.budget.total) || 0;
  budget.push(['总预算', total, round2(exp), round2(total - exp), total > 0 ? exp / total : 0, total <= 0 ? '未设置' : exp > total ? '超支' : '正常']);
  for (const c of monthlyCategoryBudgets()) budget.push([c.name, c.budget, c.used, round2(c.budget - c.used), c.pct / 100, c.over > 100 ? '超支' : '正常'].map((v, i) => i === 5 && v === '正常' ? (c.pct > 100 ? '超支' : '正常') : v));
  const ws3 = XLSX.utils.aoa_to_sheet(budget); for (let r = 1; r < budget.length; r++) { const cell = ws3['E' + (r + 1)]; if (cell && cell.t === 'n') cell.z = '0.0%'; } ws3['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, ws3, '预算对比');
  const rules = [['状态','名称','类型','金额','分类','频率','下次日期','时间','账户','备注']];
  for (const r of state.recurring || []) rules.push([r.active === false ? '暂停' : '启用', r.title || '', r.type === 'income' ? '收入' : '支出', r.amount, r.category || '', v2FrequencyLabel(r), r.nextDate || '', r.time || '', r.account || '', r.note || '']);
  if (rules.length > 1) { const ws4 = XLSX.utils.aoa_to_sheet(rules); ws4['!cols'] = [8,18,8,12,14,10,14,8,12,24].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws4, '周期规则'); }
  const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64', compression: true });
  const filename = `苏子记账_${ym}.xlsx`;
  try {
    if (window.SuziNative && typeof window.SuziNative.exportBinary === 'function') await nativeExportBinary(filename, base64);
    else { const bin = atob(base64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
    v2Toast('Excel 工作簿已导出：' + filename);
  } catch (e) { v2Toast('Excel 导出失败：' + (e.message || e)); }
}

/* ---------------- custom categories (M5) ---------------- */
function v2CategoryManageHtml() {
  state.customCategories ||= { expense: [], income: [] };
  const row = (type, c, builtin) => `<div class="v2-card"><div class="v2-row-main"><span class="v2-r-ico">${v2Esc(c.emoji || '🏷️')}</span><div class="v2-grow"><b>${v2Esc(c.name)} <small style="font-weight:500;color:#999fb5">${type === 'income' ? '收入' : '支出'}${builtin ? ' · 预设' : ' · 自定义'}</small></b><small>${v2Esc((c.subs || []).join('、') || '无二级分类')}</small></div>${builtin ? '' : `<div class="v2-actions" style="border:0;margin:0;padding:0"><button type="button" data-action="v2-category-delete" data-type="${type}" data-name="${v2Esc(c.name)}">删除</button></div>`}</div></div>`;
  const custom = [...(state.customCategories.expense || []).map(c => row('expense', c, false)), ...(state.customCategories.income || []).map(c => row('income', c, false))].join('');
  const builtins = [...EXPENSE_CATS.map(c => row('expense', c, true)), ...INCOME_CATS.map(c => row('income', c, true))].join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">🏷️ 自定义分类管理</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">新增的一级分类会立即出现在「详细手动记账」「周期账单」「预算编辑」的分类选择里；二级分类用中文逗号分隔。预设分类保持稳定，可新增自己的分类但不能删除预设。</div><div class="section-title-row"><span class="section-title">我的自定义分类</span><span class="section-sub">${(state.customCategories.expense || []).length + (state.customCategories.income || []).length} 个</span></div>${custom ? `<div class="v2-list">${custom}</div>` : `<div class="v2-hint">还没有自定义分类。</div>`}<form id="v2CategoryForm" autocomplete="off"><label class="form-label">分类归属</label><select class="field" name="type"><option value="expense">支出分类</option><option value="income">收入分类</option></select><div class="field-row" style="margin-top:10px"><div style="flex:0 0 82px"><label class="form-label">图标</label><input class="field" name="emoji" maxlength="4" placeholder="🧋" value="🏷️"></div><div style="flex:1"><label class="form-label">一级分类名称</label><input class="field" name="name" maxlength="10" required placeholder="例如：咖啡续命"></div></div><label class="form-label">二级分类（选填，逗号分隔）</label><input class="field" name="subs" maxlength="80" placeholder="例如：美式,拿铁,其他"><button class="btn-primary" type="submit">＋ 添加自定义分类</button></form><div class="v2-hint">已有账单使用该自定义分类后，删除前需要先修改那些账单；也可直接保留。</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
function v2AddCustomCategory(form) {
  const f = new FormData(form); const type = f.get('type') === 'income' ? 'income' : 'expense'; const name = String(f.get('name') || '').trim().slice(0, 10); const emoji = String(f.get('emoji') || '🏷️').trim().slice(0, 4) || '🏷️';
  if (!name) { v2Toast('请输入分类名称'); return; }
  if ([...EXPENSE_CATS, ...INCOME_CATS].some(c => c.name === name) || [...(state.customCategories.expense || []), ...(state.customCategories.income || [])].some(c => c.name === name)) { v2Toast('已经有同名分类了'); return; }
  const subs = [...new Set(String(f.get('subs') || '').split(/[,，、;；\s]+/).map(x => x.trim().slice(0, 10)).filter(Boolean))];
  state.customCategories ||= { expense: [], income: [] }; state.customCategories[type] ||= [];
  state.customCategories[type].push({ name, emoji, subs: subs.length ? subs : ['其他'], bg: type === 'income' ? '#eef8f1' : '#eef3ff', custom: true });
  saveState(); renderSheet(); render({ keepScroll: true }); v2Toast(`已添加${type === 'income' ? '收入' : '支出'}分类「${name}」`);
}
function v2DeleteCustomCategory(type, name) {
  const list = state.customCategories[type] || []; if (!list.some(c => c.name === name)) return;
  const used = state.tx.filter(t => t.type === type && t.category === name).length;
  if (used) { v2Toast(`还有 ${used} 笔账单使用「${name}」，请先批量改到其他分类`); return; }
  if (!window.confirm(`删除自定义分类「${name}」？`)) return;
  state.customCategories[type] = list.filter(c => c.name !== name);
  if (state.budget.categories && Object.prototype.hasOwnProperty.call(state.budget.categories, name)) delete state.budget.categories[name];
  saveState(); renderSheet(); render({ keepScroll: true }); v2Toast('自定义分类已删除');
}

/* ---------------- monthly spending explorer: top expenses → category → daily detail ---------------- */
function v2SpendAmount(t, netMap, direction = 'expense') { const fee = Math.max(0, Number(t.fee) || 0); return direction === 'income' ? round2(Math.max(0, (Number(t.amount) || 0) - fee)) : round2(Math.max(0, (Number(t.amount) || 0) + fee - (netMap && netMap[t.id] ? netMap[t.id] : 0))); }
function v2IsRefundLinkedIncome(t) { return t && t.type === 'income' && !!t.refundOf && state.tx.some(x => x.id === t.refundOf && x.type === 'expense'); }
function v2SpendData(scope = ui.sheet?.scope || null) {
  const direction = ui.sheet?.direction === 'income' ? 'income' : 'expense';
  const ym = statsPeriodKey(); let range, s;
  if (scope && scope.start && scope.end) { range = { start: scope.start, end: scope.end, label: scope.label || `${scope.start} 至 ${scope.end}` }; s = v3SumByDates(scope.start, scope.end); }
  else { const r = periodRange(ym); range = r; s = summarize(ym); }
  const items = s.txs.filter(t => t.type === direction && !(direction === 'income' && v2IsRefundLinkedIncome(t))).map(t => ({ ...t, spendAmount: v2SpendAmount(t, s.refundNetByOrigin, direction) }));
  const top = items.slice().sort((a, b) => b.spendAmount - a.spendAmount || b.date.localeCompare(a.date)).slice(0, 10);
  const cats = {}; for (const t of items) { cats[t.category] ||= { name: t.category, total: 0, count: 0, days: new Set() }; cats[t.category].total = round2(cats[t.category].total + t.spendAmount); cats[t.category].count++; cats[t.category].days.add(t.date.slice(0, 10)); }
  const catList = Object.values(cats).map(c => ({ ...c, days: c.days.size })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return { ym, range, s, items, top, cats: catList, scope, direction };
}
function v2SpendOverviewHtml() {
  const d = v2SpendData(); const income = d.direction === 'income'; const word = income ? '收入' : '消费'; const total = income ? d.s.income : d.s.expense;
  const topRows = d.top.map((t, i) => { const m = catMeta(t.category, t.type); const day = t.date.slice(5, 10).replace('-', '/'); return `<button class="v2-rank-row" type="button" data-action="edit-tx" data-id="${t.id}"><span class="v2-rank-no rank-${i + 1}">${i + 1}</span><span class="v2-rank-ico" style="background:${m.bg}">${m.emoji}</span><span class="v2-rank-main"><b>${v2Esc(t.note || t.category)}</b><small>${v2Esc(categoryPath(t))} · ${day} ${v2Esc(String(t.date).slice(11, 16))} · ${v2Esc(t.account)}</small></span><strong class="v2-rank-amt ${income ? 'income' : ''}">${income ? '+' : '-'}¥${fmtNum(t.spendAmount)}</strong></button>`; }).join('');
  const max = d.cats[0]?.total || 1;
  const catRows = d.cats.map((c, i) => { const m = catMeta(c.name, d.direction === 'income' ? 'income' : 'expense'); return `<button class="v2-cat-row" type="button" data-action="v2-spend-category" data-category="${v2Esc(c.name)}"><span class="v2-rank-ico" style="background:${m.bg}">${m.emoji}</span><span class="v2-cat-main"><span class="v2-cat-line"><b>${v2Esc(c.name)}</b><small>${c.count}笔 · ${c.days}天</small><strong>¥${fmtNum(c.total)}</strong><i>›</i></span><span class="v2-cat-progress"><em style="width:${Math.round(c.total / max * 100)}%;background:${CHART_COLORS[i % CHART_COLORS.length]}"></em></span></span></button>`; }).join('');
  const heading = d.scope ? `${d.scope.title || ''}${income ? '收入' : '消费'}排行` : `本月${income ? '收入' : '消费'}排行`;
  const icon = income ? '💰' : '📊';
  if (!d.items.length) return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${icon} ${v2Esc(heading)}</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="empty" style="padding:32px 10px"><div class="la-orb small" style="margin-bottom:10px">${icon}</div>这个周期还没有${income ? '收入' : '支出'}记录。<br>${income ? '有工资、奖金、红包等收入后，就能看到收入排行和分类每日明细。' : '记几笔之后，就能看到单笔消费排行和分类每日明细。'}</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${icon} ${v2Esc(heading)}</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">${v2Esc(d.range.label)} · 单笔${income ? '收入（扣除手续费后的净额，不含退款冲减）' : '支出'}由高到低，最多10笔；点任意一笔可查看/编辑。</div>
  <div class="v2-rank-summary"><div><small>本期${income ? '收入' : '支出'}</small><b>${income ? '+' : ''}¥${fmtNum(total)}</b></div><div><small>${income ? '收入笔数' : '支出笔数'}</small><b>${d.items.length}<i>笔</i></b></div><div><small>单笔最高</small><b>¥${fmtNum(d.top[0].spendAmount)}</b></div></div>
  <div class="v2-section-title"><b>单笔${income ? '收入' : '消费'} TOP ${d.top.length}</b><span>由高到低</span></div><div class="v2-rank-list">${topRows}</div>
  <div class="v2-section-title" style="margin-top:16px"><b>分类${income ? '收入' : '消费'}</b><span>点分类看每天${income ? '收到' : '花'}多少 ›</span></div><div class="v2-cat-list">${catRows}</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
function v2SpendCategoryDailyHtml() {
  const direction = ui.sheet?.direction === 'income' ? 'income' : 'expense'; const income = direction === 'income'; const name = ui.sheet.category; const scope = ui.sheet.scope || null; const ym = statsPeriodKey(); const range = scope || periodRange(ym); const scopeSum = scope ? v3SumByDates(scope.start, scope.end) : summarize(ym); const baseTxs = scopeSum.txs; const netMap = scopeSum.refundNetByOrigin;
  const all = baseTxs.filter(t => t.type === direction && t.category === name && !(income && v2IsRefundLinkedIncome(t))).map(t => ({ ...t, spendAmount: v2SpendAmount(t, netMap, direction) }));
  const meta = catMeta(name, direction); const total = round2(all.reduce((a, t) => a + t.spendAmount, 0));
  const byDay = new Map(); for (const t of all) { const day = t.date.slice(0, 10); if (!byDay.has(day)) byDay.set(day, []); byDay.get(day).push(t); }
  const days = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])); const avg = days.length ? total / days.length : 0;
  const rows = days.map(([day, txs]) => { const dayTotal = round2(txs.reduce((a, t) => a + t.spendAmount, 0)); const dt = new Date(day + 'T12:00:00'); const items = txs.slice().sort((a, b) => b.spendAmount - a.spendAmount).map(t => `<span class="v2-day-item"><span>${v2Esc(t.note || t.category)}</span><b>¥${fmtNum(t.spendAmount)}</b></span>`).join(''); return `<div class="v2-day-card"><div class="v2-day-head"><span class="v2-day-date"><b>${dt.getMonth() + 1}月${dt.getDate()}日</b><small>${weekdayCn(day)} · ${txs.length}笔</small></span><strong class="${income ? 'income' : ''}">${income ? '+' : '-'}¥${fmtNum(dayTotal)}</strong></div><div class="v2-day-items">${items}</div></div>`; }).join('');
  const maxDay = days.length ? Math.max(...days.map(([d, txs]) => txs.reduce((a, t) => a + t.spendAmount, 0))) : 0;
  return `<div class="sheet-grip"></div><div class="sheet-head"><button class="v2-back-inline" type="button" data-action="v2-spend-back" aria-label="返回排行">‹</button><div class="sheet-title" style="flex:1">${meta.emoji} ${v2Esc(name)} · 每日${income ? '收入' : '消费'}</div><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">×</button></div><div class="sheet-sub">${v2Esc(range.label)} · 二级子菜单：按天查看「${v2Esc(name)}」总共${income ? '收入' : '花费'}多少、每一笔是什么。</div>
  <div class="v2-cat-hero" style="background:linear-gradient(135deg,${meta.bg},#f3f0ff)"><span class="v2-rank-ico" style="background:rgba(255,255,255,.75);width:44px;height:44px;font-size:24px">${meta.emoji}</span><div><small>${v2Esc(name)} · 本周期合计</small><b>${income ? '+' : ''}¥${fmtNum(total)}</b></div><div class="v2-cat-hero-side"><span><b>${all.length}</b> 笔</span><span><b>${days.length}</b> 个${income ? '收入' : '消费'}日</span></div></div>
  <div class="v2-cat-stats"><span>日均（按有${income ? '收入' : '消费'}的天）<b>¥${fmtNum(avg)}</b></span><span>平均每笔<b>¥${fmtNum(all.length ? total / all.length : 0)}</b></span><span>最高一天<b>¥${fmtNum(maxDay)}</b></span></div>
  <div class="v2-section-title"><b>每天${income ? '收入' : '消费'}明细</b><span>最近日期在前</span></div><div class="v2-day-list">${rows || `<div class="v2-hint">该分类本周期暂无${income ? '收入' : '支出'}。</div>`}</div><button class="btn-soft" type="button" data-action="v2-spend-back">‹ 返回${income ? '收入' : '消费'}排行</button>`;
}
/* ---------------- default deduction account for quick entry (replaces voice button) ---------------- */
function v2QuickAccountHtml() {
  const cur = state.settings?.quickAccount || '微信';
  const rows = state.accounts.map(a => `<button class="v2-account-option ${a.name === cur ? 'active' : ''}" type="button" data-action="v2-quick-account-set" data-name="${v2Esc(a.name)}"><span class="v2-r-ico">${v2Esc(a.icon || accountStyle(a.name).emoji)}</span><span class="v2-grow"><b>${v2Esc(a.name)}</b><small>当前余额 ${a.balance < 0 ? '-' : ''}¥${fmtNum(a.balance)}</small></span>${a.name === cur ? '<span class="v2-account-check">✓ 默认扣款</span>' : '<span class="v2-account-pick">选择</span>'}</button>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">💳 选择默认扣款账户</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">速记记账没写明账户时，支出默认从这里的账户扣款；例如选花呗，输入「午饭13」就记花呗。文字里明确写了「支付宝/微信/现金」等仍以你写的为准，收入默认进银行卡。详细手动记账也会默认选中这个扣款账户。</div><div class="v2-account-list">${rows}</div><div class="v2-hint">账户余额由期初余额 + 所有真实账单自动计算。想校准某账户实际余额，请到「资产账户」点对应账户修改。</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
function v2SetQuickAccount(name) {
  if (!state.accounts.some(a => a.name === name)) return;
  state.settings.quickAccount = name; saveState(); closeSheet(); render({ keepScroll: true }); v2Toast(`默认扣款账户已设为「${name}」`);
}
function v2SheetHtml(type) {
  if (type === 'v2-quick-account') return v2QuickAccountHtml();
  if (type === 'v2-spend-overview') return v2SpendOverviewHtml();
  if (type === 'v2-spend-category') return v2SpendCategoryDailyHtml();
  if (type === 'v2-categories') return v2CategoryManageHtml();
  if (type === 'v3-filter' && typeof v3FilterSheetHtml === 'function') return v3FilterSheetHtml();
  if (type === 'v4-batch' && typeof v4BatchSheetHtml === 'function') return v4BatchSheetHtml();
  if (type === 'v4-snapshots' && typeof v4SnapshotsHtml === 'function') return v4SnapshotsHtml();
  if (type === 'v5-installments' && typeof v5InstallmentsSheetHtml === 'function') return v5InstallmentsSheetHtml();
  if (type === 'v5-installment-form' && typeof v5InstFormHtml === 'function') return v5InstFormHtml();
  if (type === 'v5-profile' && typeof v5ProfileSheetHtml === 'function') return v5ProfileSheetHtml();
  if (type === 'v6-date-quick' && typeof v6DateQuickSheetHtml === 'function') return v6DateQuickSheetHtml();
  if (type === 'v7-cloud' && typeof v7CloudSheetHtml === 'function') return v7CloudSheetHtml();
  if (type === 'v2-budget-plan') return v2BudgetPlanHtml();
  if (type === 'v2-report') return v2ReportHtmlSheet();
  if (type === 'v2-period') return v2PeriodSettingsHtml();
  if (type === 'v2-recurring-list') return v2RecurringListHtml();
  if (type === 'v2-recurring-form') return v2RecurringFormHtml();
  if (type === 'v2-trash') {
    const list = (state.trash || []).map(t => `<div class="v2-card"><div class="v2-row-main"><span class="v2-r-ico">${catMeta(t.category, t.type).emoji}</span><div class="v2-grow"><b>${v2Esc(t.note || t.category)}</b><small>${v2Esc(categoryPath(t))} · ${v2Esc(t.account)} · ${v2Esc(t.date)}</small><small>删除于 ${new Date(t.deletedAt).toLocaleString('zh-CN', { hour12: false })}</small></div><span class="v2-amount ${t.type === 'income' ? 'inc' : ''}">${t.type === 'income' ? '+' : '-'}¥${fmtNum(t.amount)}</span></div><div class="v2-actions"><button type="button" data-action="v2-trash-restore" data-id="${t.id}">↩ 恢复</button><button type="button" class="danger" data-action="v2-trash-delete" data-id="${t.id}">彻底删除</button></div></div>`).join('');
    return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">🗑️ 回收站</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">删除的账单先放这里，保留30天，可随时恢复；超过30天或彻底删除后无法找回。</div>${list ? `<div class="v2-list">${list}</div><button class="btn-danger" type="button" data-action="v2-trash-empty">清空回收站</button>` : `<div class="empty" style="padding:26px 8px"><img src="img/suzi-icon.png" alt="">回收站是空的</div>`}<button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
  }
  if (type === 'v2-backup') return v2BackupHtml();
  return '';
}

/* ---------------- delegated events (self-contained module) ---------------- */
document.addEventListener('click', async (e) => {
  if (typeof state === 'undefined' || !state) return;
  const el = e.target && e.target.closest ? e.target.closest('[data-action]') : null; if (!el) return;
  const a = el.dataset.action;
  if (a === 'v2-recurring-list') { closeSheet(); ui.sheet = { type: 'v2-recurring-list' }; renderSheet(); }
  else if (a === 'v2-category-manage') { closeSheet(); ui.sheet = { type: 'v2-categories' }; renderSheet(); }
  else if (a === 'v2-quick-account-pick') { closeSheet(); ui.sheet = { type: 'v2-quick-account' }; renderSheet(); }
  else if (a === 'v2-quick-account-set') { v2SetQuickAccount(el.dataset.name); }
  else if (a === 'v2-spend-insights') { closeSheet(); ui.sheet = { type: 'v2-spend-overview' }; renderSheet(); }
  else if (a === 'v2-spend-category') { const scope = ui.sheet.scope || null, direction = ui.sheet.direction || 'expense'; ui.sheet = { type: 'v2-spend-category', category: el.dataset.category, scope, direction }; renderSheet(); }
  else if (a === 'v2-spend-back') { const scope = ui.sheet.scope || null, direction = ui.sheet.direction || 'expense'; ui.sheet = { type: 'v2-spend-overview', scope, direction }; renderSheet(); }
  else if (a === 'v2-category-delete') { v2DeleteCustomCategory(el.dataset.type, el.dataset.name); }
  else if (a === 'v2-report-open') { closeSheet(); ui.sheet = { type: 'v2-report' }; renderSheet(); }
  else if (a === 'v2-report-export') { await v2ExportReport(); }
  else if (a === 'v2-export-xlsx') { await v2ExportXlsx(el.dataset.month); }
  else if (a === 'v2-period-open') { closeSheet(); ui.sheet = { type: 'v2-period' }; renderSheet(); }
  else if (a === 'v2-budget-plan') { closeSheet(); ui.sheet = { type: 'v2-budget-plan' }; renderSheet(); }
  else if (a === 'v2-budget-apply') { v2ApplyBudgetPlan(); }
  else if (a === 'v2-recurring-new') { closeSheet(); ui.sheet = { type: 'v2-recurring-form' }; renderSheet(); }
  else if (a === 'v2-recurring-edit') { const id = el.dataset.id; closeSheet(); ui.sheet = { type: 'v2-recurring-form', ruleId: id }; renderSheet(); }
  else if (a === 'v2-recurring-toggle') { const r = state.recurring.find(x => x.id === el.dataset.id); if (r) { r.active = r.active === false; if (r.active && r.nextDate <= v2DateKey()) { const n = v2ProcessRecurring(); v2Toast(n ? `已恢复并补发 ${n} 笔` : '规则已恢复'); } else v2Toast(r.active ? '规则已恢复' : '规则已暂停'); saveState(); renderSheet(); render({ keepScroll: true }); } }
  else if (a === 'v2-recurring-delete') { if (window.confirm('删除这条周期规则？以后不再自动入账，已经生成的账单会保留。')) { state.recurring = state.recurring.filter(x => x.id !== el.dataset.id); saveState(); renderSheet(); render({ keepScroll: true }); } }
  else if (a === 'v2-trash-list') { closeSheet(); ui.sheet = { type: 'v2-trash' }; renderSheet(); }
  else if (a === 'v2-trash-restore') { v2RestoreTrash(el.dataset.id); }
  else if (a === 'v2-trash-delete') { if (window.confirm('彻底删除这笔账单？删除后无法恢复。')) v2DeleteTrash(el.dataset.id); }
  else if (a === 'v2-trash-empty') { if (window.confirm('清空回收站里的全部账单？此操作无法撤销。')) v2EmptyTrash(); }
  else if (a === 'v2-backup-open') { closeSheet(); ui.sheet = { type: 'v2-backup' }; renderSheet(); }
  else if (a === 'v2-backup-export') { await v2ExportBackup(); }
  else if (a === 'v2-backup-import') { const inp = document.getElementById('v2BackupFile'); if (inp) { inp.value = ''; inp.click(); } }
});
document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'v2RecurringForm') { e.preventDefault(); v2SubmitRecurring(e.target); } else if (e.target && e.target.id === 'v2CategoryForm') { e.preventDefault(); v2AddCustomCategory(e.target); } else if (e.target && e.target.id === 'v2PeriodForm') { e.preventDefault(); const v = Math.max(1, Math.min(28, parseInt(e.target.querySelector('[name="monthStartDay"]').value, 10) || 1)); state.settings.monthStartDay = v; state.budget.month = statsPeriodKey(); saveState(); closeSheet(); render({ keepScroll: true }); v2Toast('月统计起始日已设为每月 ' + v + ' 日'); } });
document.addEventListener('change', (e) => {
  if (!e.target) return;
  if (e.target.id === 'v2BackupFile') { v2HandleBackupFile(e.target.files && e.target.files[0]); e.target.value = ''; }
  if (e.target.id === 'v2RecType' && typeof ui !== 'undefined' && ui.sheet && ui.sheet.type === 'v2-recurring-form') { const form = e.target.closest('form'); const val = e.target.value === 'income' ? 'income' : 'expense'; const sel = form && form.querySelector('select[name="category"]'); if (sel) { const cats = catsFor(val); const keep = sel.value; sel.innerHTML = cats.map(c => `<option value="${v2Esc(c.name)}">${c.emoji} ${v2Esc(c.name)}</option>`).join(''); sel.value = cats.some(c => c.name === keep) ? keep : cats[0].name; } }
});
