/* 苏子记账 v3 · 周期统计切换 / 结构化筛选 */
const V3_PRESETS = [
  ['current', '本期'], ['prev', '上月'], ['7d', '近7天'], ['30d', '近30天'], ['year', '年份'], ['month', '指定月']
];
function v3Pad(n) { return String(n).padStart(2, '0'); }
function v3DayKey(d) { return `${d.getFullYear()}-${v3Pad(d.getMonth() + 1)}-${v3Pad(d.getDate())}`; }
function v3Escape(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* Tobacco and alcohol are their own primary categories. Earlier imports routed the legacy
 * 「烟酒」 bucket into 饮品, so migrate those records (and matching rules) without touching real drinks. */
function v3CigaretteSub(text) { const n = String(text || ''); if (/电子烟|烟弹|雾化弹|电子雾化/.test(n)) return '电子烟'; if (/雪茄/.test(n)) return '雪茄'; if (/烟丝|烟叶|手卷烟/.test(n)) return '烟丝'; return '香烟'; }
function v3AlcoholSub(text) { const n = String(text || ''); if (/啤酒/.test(n)) return '啤酒'; if (/白酒|茅台|五粮液|二锅头|汾酒|剑南春/.test(n)) return '白酒'; if (/红酒|葡萄酒|干红|香槟/.test(n)) return '红酒'; if (/洋酒|威士忌|白兰地|伏特加|朗姆|龙舌兰|金酒|干邑/.test(n)) return '洋酒'; if (/清酒|烧酒/.test(n)) return '清酒'; if (/鸡尾酒/.test(n)) return '鸡尾酒'; return '其他'; }
const V3_SMOKE_RE = /香烟|买烟|抽烟|烟钱|烟酒|一包烟|一条烟|电子烟|雪茄|烟丝|烟弹|雾化弹|烟草|烟叶|戒烟|(?:^|买|抽|来|要|拿|整)烟/;
const V3_ALCOHOL_RE = /啤酒|白酒|红酒|洋酒|酒水|黄酒|清酒|威士忌|白兰地|伏特加|龙舌兰|朗姆|金酒|鸡尾酒|烧酒|梅酒|果酒|米酒|香槟|干红|干邑|茅台|五粮液|二锅头|汾酒/;
function v3ReclassTobaccoAlcohol(tx) {
  if (!tx || tx.type === 'income') return false;
  const old = tx.category; const orig = tx.originalCategory || ''; const origSub = tx.originalSubcategory || ''; const note = `${tx.note || ''} ${tx.title || ''} ${tx.subcategory || ''} ${origSub}`;
  let target = null, sub = null;
  if (orig === '烟酒') { if (/酒/.test(origSub) && !/烟/.test(origSub)) { target = '酒'; sub = v3AlcoholSub(note); } else { target = '香烟'; sub = v3CigaretteSub(note); } }
  else if (old === '饮品') {
    if (tx.subcategory === '酒水' || /酒/.test(origSub) || V3_ALCOHOL_RE.test(`${tx.note || ''} ${tx.title || ''} ${tx.subcategory || ''} ${origSub}`)) { target = '酒'; sub = v3AlcoholSub(`${tx.note || ''} ${tx.title || ''} ${tx.subcategory || ''} ${origSub}`); }
    else if (tx.subcategory === '其他' || !tx.subcategory || /烟/.test(origSub)) { if (V3_SMOKE_RE.test(`${tx.note || ''} ${tx.title || ''} ${origSub}`)) { target = '香烟'; sub = v3CigaretteSub(`${tx.note || ''} ${tx.title || ''}`); } else if (V3_ALCOHOL_RE.test(`${tx.note || ''} ${tx.title || ''} ${origSub}`)) { target = '酒'; sub = v3AlcoholSub(`${tx.note || ''} ${tx.title || ''}`); } }
  } else if ((old === '其他支出' || !old) && (V3_SMOKE_RE.test(tx.note || '') || V3_ALCOHOL_RE.test(tx.note || ''))) { if (V3_SMOKE_RE.test(tx.note || '')) { target = '香烟'; sub = v3CigaretteSub(tx.note || ''); } else { target = '酒'; sub = v3AlcoholSub(tx.note || ''); } }
  else if (old === '香烟') { const s = (categorySubs('香烟', 'expense').includes(tx.subcategory) ? tx.subcategory : v3CigaretteSub(note)); if (s !== tx.subcategory) { tx.subcategory = s; return true; } return false; }
  else if (old === '酒') { const s = (categorySubs('酒', 'expense').includes(tx.subcategory) ? tx.subcategory : v3AlcoholSub(note)); if (s !== tx.subcategory) { tx.subcategory = s; return true; } return false; }
  if (!target || target === old) return false;
  tx.reclassifiedFrom = old; tx.category = target; tx.subcategory = sub || '其他'; return true;
}
function v3MigrateTobaccoAlcohol(s) {
  if (!s || !Array.isArray(s.tx)) return 0; let changed = 0;
  for (const t of s.tx) if (v3ReclassTobaccoAlcohol(t)) changed++;
  for (const r of (s.recurring || [])) if (v3ReclassTobaccoAlcohol(r)) changed++;
  return changed;
}
function v3ShiftYm(ym, delta) { let [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); return `${d.getFullYear()}-${v3Pad(d.getMonth() + 1)}`; }
function v3AdvFilter() { return ui.advFilter || null; }
function v3FilterActive() { const f = ui.advFilter; return !!(f && (f.dateFrom || f.dateTo || f.amountMin || f.amountMax || f.account || f.category || f.source || f.feeOnly || f.excludedOnly)); }
function v3TxSourceCode(t) { if (t.refundOf) return 'refund'; if (t.installmentPlanId) return 'installment'; return t.createdBy || 'manual'; }
function v3TxMatchesAdv(t) {
  const f = ui.advFilter; if (!f) return true;
  const day = String(t.date || '').slice(0, 10);
  if (f.dateFrom && day < f.dateFrom) return false;
  if (f.dateTo && day > f.dateTo) return false;
  if (Number(f.amountMin) > 0 && Number(t.amount) < Number(f.amountMin)) return false;
  if (Number(f.amountMax) > 0 && Number(t.amount) > Number(f.amountMax)) return false;
  if (f.account && t.account !== f.account) return false;
  if (f.category && t.category !== f.category) return false;
  if (f.source && v3TxSourceCode(t) !== f.source) return false;
  if (f.feeOnly && !(Number(t.fee) > 0)) return false;
  if (f.excludedOnly && !t.excludeFromBudget) return false;
  return true;
}
/* Statistics range selection */
function v3StatsView() { return ui.v3Stats || (ui.v3Stats = { preset: 'current', month: monthKey(), year: new Date().getFullYear() }); }
function v3StatsRange(view) {
  const now = new Date(); const preset = view.preset || 'current';
  if (preset === 'current') { const ym = statsPeriodKey(); const r = periodRange(ym); return { start: r.start, end: r.end, label: r.label, bucket: 'day' }; }
  if (preset === 'prev') { const ym = v3ShiftYm(statsPeriodKey(), -1); const r = periodRange(ym); return { start: r.start, end: r.end, label: `上月 · ${r.label}`, bucket: 'day' }; }
  if (preset === '7d' || preset === '30d') { const n = preset === '7d' ? 7 : 30; const e = new Date(now.getFullYear(), now.getMonth(), now.getDate()); const s = new Date(e.getFullYear(), e.getMonth(), e.getDate() - n + 1); return { start: v3DayKey(s), end: v3DayKey(e), label: `${preset === '7d' ? '近7天' : '近30天'} · ${s.getMonth() + 1}月${s.getDate()}日–${e.getMonth() + 1}月${e.getDate()}日`, bucket: 'day' }; }
  if (preset === 'year') { const y = Number(view.year) || now.getFullYear(); return { start: `${y}-01-01`, end: `${y}-12-31`, label: `${y}年全年 · 1月1日–12月31日`, bucket: 'month' }; }
  const ym = /^\d{4}-\d{2}$/.test(view.month || '') ? view.month : monthKey(); const r = periodRange(ym); return { start: r.start, end: r.end, label: `指定月 · ${r.label}`, bucket: 'day' };
}
function v3SumByDates(start, end) {
  const txs = state.tx.filter(t => { const d = String(t.date || '').slice(0, 10); return d >= start && d <= end; });
  const expenseIds = new Set(state.tx.filter(t => t.type === 'expense').map(t => t.id)); const refundNetByOrigin = {};
  for (const t of state.tx) if (t.type === 'income' && t.refundOf && expenseIds.has(t.refundOf)) refundNetByOrigin[t.refundOf] = round2((refundNetByOrigin[t.refundOf] || 0) + Math.max(0, t.amount - (Math.max(0, Number(t.fee)) || 0)));
  let expense = 0, income = 0, expCount = 0, incCount = 0; const byCat = {}, incomeByCat = {};
  for (const t of txs) { const fee = Math.max(0, Number(t.fee) || 0); if (t.type === 'income') { if (t.refundOf && expenseIds.has(t.refundOf)) continue; const netIn = round2(Math.max(0, t.amount - fee)); income += netIn; incCount++; (incomeByCat[t.category] ||= { amount: 0, count: 0 }); incomeByCat[t.category].amount = round2(incomeByCat[t.category].amount + netIn); incomeByCat[t.category].count++; } else { const net = round2(Math.max(0, t.amount + fee - (refundNetByOrigin[t.id] || 0))); expense += net; expCount++; (byCat[t.category] ||= { amount: 0, count: 0 }); byCat[t.category].amount = round2(byCat[t.category].amount + net); byCat[t.category].count++; } }
  return { txs, expense: round2(expense), income: round2(income), balance: round2(income - expense), expCount, incCount, byCat, incomeByCat, refundNetByOrigin };
}
function v3StatsTabsHtml() {
  const view = v3StatsView();
  const chips = V3_PRESETS.map(([k, label]) => `<button type="button" class="v3-period-chip ${view.preset === k ? 'active' : ''}" data-action="v3-stats-preset" data-preset="${k}">${label}</button>`).join('');
  const dataYears = state.tx.map(t => Number(String(t.date || '').slice(0, 4))).filter(y => Number.isInteger(y) && y > 1900);
  const thisYear = new Date().getFullYear(); const minY = Math.min(2000, thisYear, ...dataYears); const maxY = Math.max(thisYear + 20, ...dataYears); const selY = Number(view.year) || thisYear;
  const yearOptions = Array.from({ length: maxY - minY + 1 }, (_, i) => minY + i).map(y => `<option value="${y}" ${y === selY ? 'selected' : ''}>${y} 年${y === thisYear ? '（今年）' : ''}</option>`).join('');
  return `<div class="v3-period-bar"><div class="v3-period-scroll">${chips}</div>${view.preset === 'month' ? `<input type="month" class="v3-month-input" id="v3StatsMonth" value="${v3Escape(view.month || monthKey())}" aria-label="选择统计月份">` : ''}${view.preset === 'year' ? `<select class="v3-month-input v3-year-select" id="v3StatsYear" aria-label="选择统计年份">${yearOptions}</select>` : ''}</div>`;
}
function v3IncomeSectionHtml(s) {
  const incColors = ['#f0a14a','#4bb69c','#5b8bf0','#e9798d','#9b7deb','#e4bf57','#57b7d9','#8fc96a'];
  const incCats = Object.entries(s.incomeByCat || {}).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.amount - a.amount);
  const incRows = incCats.map((c, i) => `<button type="button" class="v3-cat-line v3-cat-click" data-action="v3-income-category" data-category="${v3Escape(c.name)}"><span class="v3-cat-dot" style="background:${incColors[i % incColors.length]}"></span><span class="v3-cat-name">${catMeta(c.name, 'income').emoji} ${v3Escape(c.name)}<small>${c.count}笔</small></span><div class="v3-cat-track"><i style="width:${s.income ? Math.round(c.amount / s.income * 100) : 0}%;background:${incColors[i % incColors.length]}"></i></div><b>¥${fmtNum(c.amount)}</b><em>${s.income ? Math.round(c.amount / s.income * 100) : 0}%</em><i class="v3-cat-arrow">›</i></button>`).join('');
  return `<section class="chart-card v3-income-card"><div class="chart-card-head"><span class="chart-card-title">周期收入构成</span><button type="button" class="chart-card-note v2-count-link" data-action="v3-income-overview">共 ${s.incCount} 笔 · 查看收入排行 ›</button></div>${incRows ? `<div class="v3-cat-list">${incRows}</div>` : `<div class="v3-empty-chart">这个周期还没有收入记录</div>`}</section>`;
}
function v3PeriodStatsHtml(view) {
  const range = v3StatsRange(view); const s = v3SumByDates(range.start, range.end); const cats = Object.entries(s.byCat).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.amount - a.amount);
  const incCats = Object.entries(s.incomeByCat || {}).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.amount - a.amount);
  const startD = new Date(range.start + 'T12:00:00'), endD = new Date(range.end + 'T12:00:00');
  const today = new Date(); const todayK = v3DayKey(today);
  // buckets: one per day (<=62 days) or one per month for a year
  let buckets = [];
  if (range.bucket === 'month') { for (let m = 1; m <= 12; m++) { const key = `${startD.getFullYear()}-${v3Pad(m)}`; buckets.push({ label: m + '月', short: m + '月', amount: state.tx.filter(t => t.type === 'expense' && t.date.startsWith(key)).reduce((a, t) => a + Math.max(0,t.amount + (Number(t.fee) || 0) - (s.refundNetByOrigin[t.id] || 0)), 0) }); } } else { const cur = new Date(startD); while (cur <= endD) { const key = v3DayKey(cur); buckets.push({ label: `${cur.getMonth() + 1}/${cur.getDate()}`, short: `${cur.getDate()}`, amount: round2(s.txs.filter(t => t.type === 'expense' && t.date.startsWith(key)).reduce((a, t) => a + Math.max(0,t.amount + (Number(t.fee) || 0) - (s.refundNetByOrigin[t.id] || 0)), 0)) }); cur.setDate(cur.getDate() + 1); } }
  const max = Math.max(1, ...buckets.map(b => b.amount)); const maxDay = buckets.reduce((a, b) => b.amount > a.amount ? b : a, { amount: 0, label: '' });
  const bars = buckets.map((b, i) => `<div class="v3-bar-col" title="${v3Escape(b.label)} 支出 ¥${fmtNum(b.amount)}"><span class="v3-bar-val">${b.amount > 0 && (buckets.length <= 10 || b.amount === max) ? fmtNum(b.amount) : ''}</span><div class="v3-bar-track"><i style="height:${b.amount > 0 ? Math.max(4, Math.round(b.amount / max * 100)) : 0}%"></i></div><label>${v3Escape(range.bucket === 'month' ? b.short : (buckets.length <= 10 ? b.label : (i % Math.ceil(buckets.length / 8) === 0 || i === buckets.length - 1 ? b.short : '')))}</label></div>`).join('');
  const colors = ['#4f78f2', '#9277ee', '#f5a35c', '#49b9a2', '#ef7d8a', '#5ba6d9', '#e8c35c', '#9acb6b'];
  const catRows = cats.map((c, i) => `<button type="button" class="v3-cat-line v3-cat-click" data-action="v3-spend-category" data-category="${v3Escape(c.name)}"><span class="v3-cat-dot" style="background:${colors[i % colors.length]}"></span><span class="v3-cat-name">${catMeta(c.name).emoji} ${v3Escape(c.name)}<small>${c.count}笔</small></span><div class="v3-cat-track"><i style="width:${s.expense ? Math.round(c.amount / s.expense * 100) : 0}%;background:${colors[i % colors.length]}"></i></div><b>¥${fmtNum(c.amount)}</b><em>${s.expense ? Math.round(c.amount / s.expense * 100) : 0}%</em><i class="v3-cat-arrow">›</i></button>`).join('');
  const days = Math.max(1, Math.round((endD - startD) / 86400000) + 1); const avg = s.expense / days;
  const incomeCard = v3IncomeSectionHtml(s);
  return `<div class="page-head"><div><div class="eyebrow">换个周期，看清钱的去向</div><h2>统计</h2></div><span class="stat-head-month">${v3Escape(range.label)}</span></div>${v3StatsTabsHtml()}
  <section class="v3-period-hero"><small>${v3Escape(range.label)}</small><div class="v3-period-total"><span>¥</span>${fmtNum(s.expense)}</div><div class="v3-period-sub">周期总支出 · ${s.expCount} 笔 · 日均 ¥${fmtNum(avg)}</div><div class="v3-period-grid"><div><small>收入</small><b class="orange">+¥${fmtNum(s.income)}</b></div><div><small>结余</small><b class="${s.balance < 0 ? 'negative' : ''}">${s.balance > 0 ? '+' : s.balance < 0 ? '−' : ''}¥${fmtNum(s.balance)}</b></div><div><small>收入笔数</small><b>${s.incCount} 笔</b></div></div></section>
  <section class="chart-card v3-trend-card"><div class="chart-card-head"><span class="chart-card-title">${range.bucket === 'month' ? '全年每月支出' : '每日支出趋势'}</span><span class="chart-card-note">最高${range.bucket === 'month' ? '月份' : '单日'} ${v3Escape(maxDay.label)} · ¥${fmtNum(maxDay.amount)}</span></div><div class="v3-bars ${buckets.length > 12 ? 'dense' : ''}">${bars}</div></section>
  <section class="chart-card"><div class="chart-card-head"><span class="chart-card-title">周期支出构成</span><button type="button" class="chart-card-note v2-count-link" data-action="v3-spend-overview">共 ${s.expCount} 笔 · 查看排行 ›</button></div>${catRows ? `<div class="v3-cat-list">${catRows}</div>` : `<div class="v3-empty-chart">这个周期还没有支出记录</div>`}</section>
  ${incomeCard}
  <div class="v3-stats-foot">统计范围 ${v3Escape(range.start)} 至 ${v3Escape(range.end)} · 数据只来自本机账本</div>`;
}
const v3LegacyStats = renderStats;
renderStats = function () {
  const view = v3StatsView(); if (view.preset && view.preset !== 'current') return v3PeriodStatsHtml(view);
  const html = v3LegacyStats(); const tabs = v3StatsTabsHtml();
  // Insert selector immediately below the existing stats title row.
  const r = v3StatsRange({ preset: 'current' }); const currentIncome = v3IncomeSectionHtml(v3SumByDates(r.start, r.end));
  const marker = '</span></div>\n  <section class="card stats-budget-card">';
  const idx = html.indexOf(marker); if (idx > 0) { const withTabs = html.slice(0, idx + '</span></div>'.length) + tabs + html.slice(idx + '</span></div>'.length); return withTabs + currentIncome; }
  const m2 = '统计</h2></div><span class="stat-head-month"'; const p = html.indexOf(m2); if (p > 0) { const end = html.indexOf('</span></div>', p) + '</span></div>'.length; return html.slice(0, end) + tabs + html.slice(end) + currentIncome; }
  return html + currentIncome;
};
/* Structured bill filters */
function v3FilterChip(k, v) { return `<span class="v3-active-chip">${v3Escape(k)}：${v3Escape(v)}</span>`; }
function v3FilterSheetHtml() {
  const f = ui.advFilter || {}; const accounts = [...new Set([...state.accounts.map(a => a.name), ...state.tx.map(t => t.account).filter(Boolean)])];
  const cats = [...new Set([...catsFor('expense').map(c => c.name), ...catsFor('income').map(c => c.name), ...state.tx.map(t => t.category).filter(Boolean)])];
  const types = [['all', '全部'], ['expense', '支出'], ['income', '收入']]; const sources = [['', '全部来源'], ['manual', '详细手动'], ['quick', '一句话速记'], ['recurring', '周期自动'], ['import', '导入'], ['refund', '退款关联'], ['installment', '分期']];
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">⚙ 结构化筛选账单</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">条件之间是「同时满足」，日期、金额、账户、分类、来源可任意组合；筛选范围是全历史账单。底部的关键词搜索仍然可以和这里叠加。</div><form id="v3FilterForm" autocomplete="off">
    <label class="form-label">收支类型</label><div class="v3-seg">${types.map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${((ui.billFilter || 'all') === v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div class="field-row" style="margin-top:10px"><div style="flex:1"><label class="form-label">开始日期</label><input class="field" type="date" name="dateFrom" value="${v3Escape(f.dateFrom || '')}"></div><div style="flex:1"><label class="form-label">结束日期</label><input class="field" type="date" name="dateTo" value="${v3Escape(f.dateTo || '')}"></div></div>
    <div class="field-row" style="margin-top:8px"><div style="flex:1"><label class="form-label">最小金额</label><input class="field" type="number" inputmode="decimal" min="0" step="0.01" name="amountMin" value="${v3Escape(f.amountMin || '')}" placeholder="不限"></div><div style="flex:1"><label class="form-label">最大金额</label><input class="field" type="number" inputmode="decimal" min="0" step="0.01" name="amountMax" value="${v3Escape(f.amountMax || '')}" placeholder="不限"></div></div>
    <label class="form-label">账户</label><select class="field" name="account"><option value="">全部账户</option>${accounts.map(a => `<option value="${v3Escape(a)}" ${f.account === a ? 'selected' : ''}>${v3Escape(a)}</option>`).join('')}</select>
    <label class="form-label">分类（一级）</label><select class="field" name="category"><option value="">全部分类</option>${cats.map(c => `<option value="${v3Escape(c)}" ${f.category === c ? 'selected' : ''}>${v3Escape(c)}</option>`).join('')}</select>
    <label class="form-label">记录来源</label><select class="field" name="source">${sources.map(([v, l]) => `<option value="${v}" ${(f.source || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <div class="v3-filter-checks"><label><input type="checkbox" name="feeOnly" ${f.feeOnly ? 'checked' : ''}> 仅含手续费的账单</label><label><input type="checkbox" name="excludedOnly" ${f.excludedOnly ? 'checked' : ''}> 仅不计入预算的账单</label></div>
    <button class="btn-primary" type="submit">应用筛选</button><button class="btn-soft" type="button" data-action="v3-filter-reset">清空全部条件</button></form>`;
}
function v3FilterSummaryLabels(f) {
  const out = []; if (ui.billFilter && ui.billFilter !== 'all') out.push(ui.billFilter === 'expense' ? '仅支出' : '仅收入'); if (f.dateFrom || f.dateTo) out.push(`日期 ${f.dateFrom || '最早'} → ${f.dateTo || '最新'}`); if (Number(f.amountMin) > 0 || Number(f.amountMax) > 0) out.push(`金额 ¥${Number(f.amountMin) || 0}–${Number(f.amountMax) > 0 ? '¥' + Number(f.amountMax) : '不限'}`); if (f.account) out.push(`账户 ${f.account}`); if (f.category) out.push(`分类 ${f.category}`); if (f.source) { const map = { manual: '详细手动', quick: '一句话速记', recurring: '周期自动', import: '导入', refund: '退款关联', installment: '分期' }; out.push(`来源 ${map[f.source] || f.source}`); } if (f.feeOnly) out.push('仅含手续费'); if (f.excludedOnly) out.push('仅不计入预算'); return out;
}
function v3RenderFilteredBills() {
  const f = ui.advFilter || {}; const list = state.tx.filter(t => txMatchesBillView(t)).slice().sort((a, b) => b.date.localeCompare(a.date)); const exp = list.filter(t => t.type === 'expense'), inc = list.filter(t => t.type === 'income'); const expTotal = round2(exp.reduce((a, t) => a + t.amount + (Number(t.fee) || 0), 0)), incTotal = round2(inc.reduce((a, t) => a + t.amount - (Number(t.fee) || 0), 0)); const dates = list.map(t => t.date.slice(0, 10)).sort(); const labels = v3FilterSummaryLabels(f);
  return `<div class="page-head"><div><div class="eyebrow">按你的条件，找出每一笔</div><h2>筛选结果</h2></div><div class="head-actions"><button class="head-action" type="button" data-action="v3-filter-open">修改筛选</button><button class="head-action primary" type="button" data-action="v3-filter-clear">清空</button></div></div><section class="search-summary-card v3-filter-summary"><div class="search-summary-title"><span>筛选到 <b>${list.length}</b> 条结果</span><span class="search-scope">全历史 · 多条件组合</span></div><div class="search-summary-split"><div class="search-sum-item"><div class="k">支出 <span>共${exp.length}笔</span></div><div class="v exp">¥${fmtNum(expTotal)}</div></div><div class="search-sum-item"><div class="k">收入 <span>共${inc.length}笔</span></div><div class="v inc">¥${fmtNum(incTotal)}</div></div></div><div class="search-summary-foot"><span>${dates.length ? `${v3Escape(dates[0])} 至 ${v3Escape(dates[dates.length - 1])}` : '暂无匹配记录'}</span><span>${list.length ? '点任意账单查看或编辑' : '试试放宽条件'}</span></div><div class="v3-active-chips">${labels.map(x => `<span class="v3-active-chip">${v3Escape(x)}</span>`).join('')}</div></section>${renderBillGroups(ui.billMonth)}`;
}
const v3LegacyRenderBills = renderBills;
renderBills = function () { if (v3FilterActive()) return v3RenderFilteredBills(); let html = v3LegacyRenderBills(); const marker = 'aria-label="搜索账单">'; const idx = html.indexOf(marker); if (idx >= 0) { const end = html.indexOf('</button>', idx) + '</button>'.length; html = html.slice(0, end) + `<button class="search-toggle v3-filter-toggle" type="button" data-action="v3-filter-open" aria-label="结构化筛选"><span>⚙</span>${v3FilterActive() ? '<i></i>' : ''}</button>` + html.slice(end); } return html; };
function v3OpenFilter() { ui.sheet = { type: 'v3-filter' }; renderSheet(); }
function v3ApplyFilter(form) {
  const fd = new FormData(form); const val = k => String(fd.get(k) || '').trim(); const f = { dateFrom: val('dateFrom'), dateTo: val('dateTo'), amountMin: val('amountMin') ? Number(val('amountMin')) : 0, amountMax: val('amountMax') ? Number(val('amountMax')) : 0, account: val('account'), category: val('category'), source: val('source'), feeOnly: fd.get('feeOnly') === 'on', excludedOnly: fd.get('excludedOnly') === 'on' };
  if (f.dateFrom && f.dateTo && f.dateFrom > f.dateTo) { toast('开始日期不能晚于结束日期'); return; }
  if (f.amountMin > 0 && f.amountMax > 0 && f.amountMin > f.amountMax) { toast('最小金额不能大于最大金额'); return; }
  ui.billFilter = val('type') === 'income' ? 'income' : val('type') === 'expense' ? 'expense' : 'all'; ui.advFilter = f; ui.billDate = ''; closeSheet(); ui.tab = 'bills'; render({ keepScroll: false }); toast(v3FilterActive() ? '已按条件筛选全历史账单' : '未设置条件，已恢复普通账单视图');
}
function v3ResetFilter(close = true) { ui.advFilter = null; if (close) closeSheet(); if (ui.tab === 'bills') render({ keepScroll: false }); }
function v3StatsScope() {
  const view = v3StatsView(); const r = v3StatsRange(view);
  const titles = { current: '本月', prev: '上月', '7d': '近7天', '30d': '近30天', year: `${view.year || new Date().getFullYear()}年`, month: '指定月' };
  return { start: r.start, end: r.end, label: r.label, preset: view.preset || 'current', month: view.month || '', title: titles[view.preset || 'current'] ?? '' };
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]'); if (!el) return; const a = el.dataset.action;
  if (a === 'v3-stats-preset') { const v = v3StatsView(); v.preset = el.dataset.preset; if (el.dataset.preset === 'month' && !v.month) v.month = monthKey(); if (el.dataset.preset === 'year' && !v.year) v.year = new Date().getFullYear(); render({ keepScroll: false }); }
  else if (a === 'v3-spend-overview') { closeSheet(); ui.sheet = { type: 'v2-spend-overview', scope: v3StatsScope() }; renderSheet(); }
  else if (a === 'v3-spend-category') { closeSheet(); ui.sheet = { type: 'v2-spend-category', category: el.dataset.category, scope: v3StatsScope() }; renderSheet(); }
  else if (a === 'v3-income-overview') { closeSheet(); ui.sheet = { type: 'v2-spend-overview', scope: v3StatsScope(), direction: 'income' }; renderSheet(); }
  else if (a === 'v3-income-category') { closeSheet(); ui.sheet = { type: 'v2-spend-category', category: el.dataset.category, scope: v3StatsScope(), direction: 'income' }; renderSheet(); }
  else if (a === 'v3-filter-open') { v3OpenFilter(); }
  else if (a === 'v3-filter-clear') { v3ResetFilter(false); toast('已清空全部筛选'); }
  else if (a === 'v3-filter-reset') { ui.advFilter = {}; ui.billFilter = 'all'; closeSheet(); if (ui.tab === 'bills') render({ keepScroll: false }); toast('已清空全部筛选条件'); }
});
document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'v3FilterForm') { e.preventDefault(); v3ApplyFilter(e.target); } });
document.addEventListener('change', (e) => { if (e.target && e.target.id === 'v3StatsMonth') { const v = v3StatsView(); v.preset = 'month'; v.month = e.target.value || monthKey(); render({ keepScroll: false }); } else if (e.target && e.target.id === 'v3StatsYear') { const v = v3StatsView(); v.preset = 'year'; v.year = Number(e.target.value) || new Date().getFullYear(); render({ keepScroll: false }); } });
