/* 苏子记账 · 本地原创本地版 — data model, seed ledger and shared utilities */
'use strict';

const STORE_KEY = 'suzi-ledger-v1';
const DATA_EPOCH = 'v2-clean-2.0.0';
const ACCEPTED_EPOCHS = ['clean-1.3.1', DATA_EPOCH];
const VERSION = '2.23.2';
const MANUAL_ONLY = !!(window.SUZI_BRIDGE_CONFIG && window.SUZI_BRIDGE_CONFIG.manualOnly);

const EXPENSE_CATS = [
  { name: '餐饮', emoji: '🍜', bg: '#fff1e3', subs: ['早餐', '午餐', '晚餐', '夜宵', '外卖', '买菜', '零食', '水果', '聚餐', '其他'] },
  { name: '饮品', emoji: '🥤', bg: '#eaf7fb', subs: ['咖啡', '奶茶', '饮料', '其他'] },
  { name: '香烟', emoji: '🚬', bg: '#f1eef2', subs: ['香烟', '雪茄', '电子烟', '烟丝', '其他'] },
  { name: '酒', emoji: '🍷', bg: '#f7edf3', subs: ['啤酒', '白酒', '红酒', '洋酒', '清酒', '鸡尾酒', '其他'] },
  { name: '交通出行', emoji: '🚇', bg: '#e9f3ff', subs: ['地铁', '公交', '打车', '共享单车', '加油', '停车', '火车', '飞机', '其他'] },
  { name: '购物', emoji: '🛍️', bg: '#fff0f4', subs: ['日用百货', '洗漱用品', '网络购物', '服饰鞋包', '美妆护肤', '数码电器', '食品生鲜', '其他'] },
  { name: '居家生活', emoji: '🏠', bg: '#fff6da', subs: ['房租', '房贷', '物业', '水电燃气', '通讯网络', '家居用品', '维修家政', '其他'] },
  { name: '休闲娱乐', emoji: '🎬', bg: '#f1edff', subs: ['电影', 'K歌', '游戏', '会员订阅', '旅游', '酒店住宿', '演出活动', '其他'] },
  { name: '运动健身', emoji: '🏋️', bg: '#e8f7ea', subs: ['健身房', '球类运动', '游泳', '户外运动', '运动装备', '其他'] },
  { name: '医疗健康', emoji: '💊', bg: '#e9f9f2', subs: ['药品', '挂号问诊', '体检', '牙科', '眼科', '保健品', '其他'] },
  { name: '学习提升', emoji: '📚', bg: '#eaf4ff', subs: ['书籍', '课程培训', '考试报名', '文具打印', '其他'] },
  { name: '服饰美容', emoji: '👗', bg: '#fff0f5', subs: ['服饰鞋包', '美妆护肤', '美发美甲', '其他'] },
  { name: '人情往来', emoji: '🎁', bg: '#fff0e8', subs: ['红包', '礼物', '请客', '份子钱', '孝敬长辈', '其他'] },
  { name: '爱车养车', emoji: '🚗', bg: '#edf4ff', subs: ['加油', '充电费', '停车', '洗车保养', '维修', '车险年检', '其他'] },
  { name: '宠物', emoji: '🐾', bg: '#fff3e8', subs: ['粮食零食', '用品玩具', '洗澡美容', '宠物医疗', '其他'] },
  { name: '母婴亲子', emoji: '👶', bg: '#fff0f6', subs: ['奶粉辅食', '纸尿裤', '母婴用品', '玩具', '亲子早教', '其他'] },
  { name: '保险税费', emoji: '🧾', bg: '#eef1f8', subs: ['保险', '税费', '手续费', '贷款利息', '其他'] },
  { name: '其他支出', emoji: '📦', bg: '#f2f1f7', subs: ['其他'] }
];
const INCOME_CATS = [
  { name: '工资', emoji: '💰', bg: '#fff4da', subs: ['月薪', '加班费', '绩效提成', '其他'] },
  { name: '奖金', emoji: '🏆', bg: '#fff0dd', subs: ['年终奖', '季度奖', '全勤奖', '其他'] },
  { name: '兼职', emoji: '💼', bg: '#eaf4ff', subs: ['周末兼职', '线上兼职', '稿费', '外包', '其他'] },
  { name: '理财收益', emoji: '📈', bg: '#eafaf1', subs: ['基金', '股票', '利息', '分红', '其他'] },
  { name: '红包礼金', emoji: '🧧', bg: '#fff0f0', subs: ['红包', '礼金', '压岁钱', '其他'] },
  { name: '退款', emoji: '↩️', bg: '#eef4ff', subs: ['退货退款', '报销', '返现', '其他'] },
  { name: '二手闲置', emoji: '♻️', bg: '#eef8f1', subs: ['闲置出售', '转票', '其他'] },
  { name: '其他收入', emoji: '✨', bg: '#f3efff', subs: ['意外所得', '赔偿', '其他'] }
];
const CHART_COLORS = ['#5b8fff', '#8c7cff', '#ff9f6e', '#4fd0b0', '#ffcc5c', '#ff8aa5', '#66c6ff', '#b197ff', '#f4a6c8', '#aebbd8'];
const ACCOUNT_STYLE = {
  '微信': { emoji: '💬', bg: '#e9f9ef' },
  '支付宝': { emoji: '🅰️', bg: '#eaf3ff' },
  '银行卡': { emoji: '💳', bg: '#f1edff' },
  '花呗': { emoji: '🌸', bg: '#fff0f3' },
  '信用卡': { emoji: '💠', bg: '#eaf6ff' },
  '现金': { emoji: '💵', bg: '#fff6da' }
};
const FALLBACK_MODELS = [
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash' },
  { id: 'hy4std', name: 'Hy4' },
  { id: 'hy4flash-free', name: 'Hy4 flash' },
  { id: 'hy4flash', name: 'Hy4 flash' },
  { id: 'minimax-m4', name: 'MiniMax-M4' },
  { id: 'glm-5.4', name: 'GLM-5.4' },
  { id: 'glm-5.3', name: 'GLM-5.3' },
  { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash' },
  { id: 'glm-5.2', name: 'GLM-5.2' },
  { id: 'space-bunny', name: 'Space-Bunny' },
  { id: 'minimax-m3.1-flash', name: 'MiniMax-M3.1-Flash' },
  { id: 'kimi-k3.1-pro', name: 'Kimi-K3.1-Pro' },
  { id: 'kimi-k3-1', name: 'Kimi-K3' },
  { id: 'kimi-k2.8-preview', name: 'Kimi-K2.8-Preview' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' },
  { id: 'step-5', name: 'Step-5' },
  { id: 'mimo-v2.6-pro', name: 'Xiaomi MiMo-V2.6-Pro' }
];

function pad2(n) { return String(n).padStart(2, '0'); }
function monthStartDay() { return Math.max(1, Math.min(28, Number(state?.settings?.monthStartDay) || 1)); }
/** Reporting period named by its START month. day=1 is calendar month; day=5 means Dec5 → Jan4. */
function periodRange(ym) {
  const [y, m] = ym.split('-').map(Number); const d = monthStartDay();
  if (d === 1) return { start: `${ym}-01`, end: `${ym}-${pad2(new Date(y, m, 0).getDate())}`, label: `${y}年${m}月` };
  const s = new Date(y, m - 1, d, 12); const e = new Date(y, m, d - 1, 12);
  return { start: dateKey(s), end: dateKey(e), label: `${s.getFullYear()}年${s.getMonth() + 1}月${d}日–${e.getFullYear()}年${e.getMonth() + 1}月${e.getDate()}日` };
}
function statsPeriodKey(d = new Date()) { const day = d.getDate(), start = monthStartDay(); if (day >= start) return monthKey(d); const p = new Date(d.getFullYear(), d.getMonth() - 1, 1); return monthKey(p); }
function dateKey(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function dtKey(d) { return `${dateKey(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function monthKey(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; }
function inputDTValue(d) { return `${dateKey(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function uid(prefix = 'id') { return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function fmtNum(n) {
  const v = Math.abs(Number(n) || 0);
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function moneyParts(n) {
  const neg = Number(n) < 0;
  const str = fmtNum(n);
  const [whole, dec] = str.split('.');
  return { neg, whole, dec };
}
function fmtMoney(n) { return `${Number(n) < 0 ? '-' : ''}¥${fmtNum(n)}`; }
function fmtSigned(n, digits = 1) { return `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(digits)}`; }
function fmtCompact(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(1).replace(/\.0$/, '')}万`;
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, '');
}
function catMeta(name, type) {
  const src = catsFor(type);
  return src.find(c => c.name === name) || { name: name || (type === 'income' ? '其他收入' : '其他支出'), emoji: type === 'income' ? '✨' : '📦', bg: '#f2f1f7' };
}
function categorySubs(name, type) {
  const src = catsFor(type);
  return src.find(c => c.name === name)?.subs || [];
}
function catsFor(type) {
  const base = type === 'income' ? INCOME_CATS : EXPENSE_CATS;
  const custom = state?.customCategories?.[type === 'income' ? 'income' : 'expense'] || [];
  return base.concat(custom.filter(c => !base.some(b => b.name === c.name)).map(c => ({ ...c, bg: c.bg || '#eef3ff' })));
}
/** Display path in the original app's style: 餐饮-午餐 / 饮品-咖啡. Old records without a subcategory keep just the primary name. */
function categoryPath(t) {
  return t && t.subcategory ? `${t.category}-${t.subcategory}` : (t?.category || '');
}
function accountStyle(name) { return ACCOUNT_STYLE[name] || { emoji: '💳', bg: '#f1edff' }; }
function weekdayCn(dateStr) {
  const d = typeof dateStr === 'string' ? new Date(dateStr + 'T12:00:00') : dateStr;
  return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()];
}
function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
function relativeDayLabel(dateStr) {
  const today = dateKey(new Date());
  const d = new Date(); d.setDate(d.getDate() - 1);
  const y = dateKey(d);
  if (dateStr === today) return '今天';
  if (dateStr === y) return '昨天';
  const dt = new Date(dateStr + 'T12:00:00');
  return `${dt.getMonth() + 1}月${dt.getDate()}日`;
}

function seedState() {
  const now = new Date();
  const ym = monthKey(now);
  // A clean, usable ledger: only the default account channels are present, all with zero balance.
  // No sample bills, budgets, savings goals, chat history or fabricated asset amounts are created.
  const accounts = [
    { id: 'a_wechat', name: '微信', icon: '💬', openingBalance: 0, balance: 0 },
    { id: 'a_alipay', name: '支付宝', icon: '🅰️', openingBalance: 0, balance: 0 },
    { id: 'a_bank', name: '银行卡', icon: '💳', openingBalance: 0, balance: 0 },
    { id: 'a_huabei', name: '花呗', icon: '🌸', openingBalance: 0, balance: 0 },
    { id: 'a_cash', name: '现金', icon: '💵', openingBalance: 0, balance: 0 }
  ];
  return {
    version: 1,
    dataEpoch: DATA_EPOCH,
    createdAt: Date.now(),
    user: { name: '苏子', avatar: 'icon' },
    ledgers: [{ id: 'l_total', name: '总账本', emoji: '📒' }],
    currentLedgerId: 'l_total',
    accounts,
    tx: [],
    budget: { month: ym, total: 0, categories: {} },
    goals: [],
    trash: [],
    recurring: [],
    installments: [],
    categoryMemory: [],
    customCategories: { expense: [], income: [] },
    chat: [],
    settings: { bridgeUrl: '', bridgeToken: '', model: '', fallbackUrls: [], aiMode: 'manual', monthStartDay: 1, autoRecurring: true, quickAccount: '微信' }
  };
}

let state;
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.version === 1 && ACCEPTED_EPOCHS.includes(s.dataEpoch) && Array.isArray(s.tx) && s.budget && s.settings) {
        s.ledgers ||= [{ id: 'l_total', name: '总账本', emoji: '📒' }];
        s.accounts ||= [];
        s.goals ||= [];
        s.chat ||= [];
        s.settings.fallbackUrls ||= ['http://10.0.2.2:8787', 'http://127.0.0.1:8787'];
        s.settings.aiMode ||= 'direct';
        s.dataEpoch = DATA_EPOCH;
        // Preserve a user-chosen nickname/avatar; only replace the old hard-coded demo nickname.
        if (typeof normalizeUserProfile === 'function') normalizeUserProfile(s);
        s.trash ||= [];
        s.recurring ||= [];
        s.installments ||= [];
        s.categoryMemory ||= [];
        s.customCategories ||= { expense: [], income: [] }; s.customCategories.expense ||= []; s.customCategories.income ||= [];
        s.settings.monthStartDay = Math.max(1, Math.min(28, Number(s.settings.monthStartDay) || 1));
        if (typeof s.settings.autoRecurring !== 'boolean') s.settings.autoRecurring = true;
        if (!s.settings.quickAccount || !s.accounts.some(a => a.name === s.settings.quickAccount)) s.settings.quickAccount = '微信';
        if (typeof v2MigrateAccountBalances === 'function') v2MigrateAccountBalances(s);
        if (typeof v3MigrateTobaccoAlcohol === 'function') v3MigrateTobaccoAlcohol(s);
        try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch {}
        return s;
      }
    }
  } catch (e) { console.warn('load state failed', e); }
  const fresh = seedState();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(fresh)); } catch {}
  return fresh;
}
function saveState() {
  if (typeof v2RecomputeBalances === 'function') v2RecomputeBalances();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { console.warn('save state failed', e); toast('本地存储空间不足，请清理旧账单'); }
}
function currentLedger() { return state.ledgers.find(l => l.id === state.currentLedgerId) || state.ledgers[0]; }
function ledgerName(id) { return (state.ledgers.find(l => l.id === id) || {}).name || '总账本'; }

/* UI transient state (not persisted) */
const ui = {
  tab: 'home', overlay: null, sheet: null, busy: false, busyText: '正在理解你的意思',
  hideHeroAmount: false, billMonth: monthKey(), billDate: null, billFilter: 'all', searchOpen: false, search: '',
  manualType: 'expense', settingsTesting: false, voiceActive: false, lastAIError: '',
  scrollTops: { home: 0, bills: 0, stats: 0, me: 0 }
};
const bridge = { status: 'checking', models: [], defaultModel: 'deepseek-v4.1-flash', accountState: '', message: '' };
/* Native direct-to-LegacyAI transport (present only inside the Android APK). */
const direct = { available: false, configured: false, valid: false, accessValid: false, refreshValid: false, accessExpiresAt: 0, refreshExpiresAt: 0, nickname: '', lastError: '' };

function summarize(ym = statsPeriodKey()) {
  const r = periodRange(ym);
  const txs = state.tx.filter(t => { const d = t.date.slice(0, 10); return d >= r.start && d <= r.end; });
  const expenseIds = new Set(state.tx.filter(t => t.type === 'expense').map(t => t.id));
  const refundNetByOrigin = {};
  for (const t of state.tx) if (t.type === 'income' && t.refundOf && expenseIds.has(t.refundOf)) refundNetByOrigin[t.refundOf] = round2((refundNetByOrigin[t.refundOf] || 0) + Math.max(0, t.amount - (Math.max(0, Number(t.fee)) || 0)));
  let expense = 0, income = 0, expCount = 0, incCount = 0, budgetExpense = 0;
  const byCat = {}, budgetByCat = {};
  for (const t of txs) {
    const fee = Math.max(0, Number(t.fee) || 0);
    if (t.type === 'income') { if (t.refundOf && expenseIds.has(t.refundOf)) continue; income += Math.max(0, t.amount - fee); incCount++; }
    else { const net = round2(Math.max(0, t.amount + fee - (refundNetByOrigin[t.id] || 0))); expense += net; expCount++; byCat[t.category] = round2((byCat[t.category] || 0) + net); if (!t.excludeFromBudget) { budgetExpense += net; budgetByCat[t.category] = round2((budgetByCat[t.category] || 0) + net); } }
  }
  expense = round2(expense); income = round2(income); budgetExpense = round2(budgetExpense);
  return { txs, expense, income, balance: round2(income - expense), expCount, incCount, byCat, budgetExpense, budgetByCat, refundNetByOrigin };
}
function todayExpense() {
  const k = dateKey(new Date());
  return round2(state.tx.filter(t => t.type === 'expense' && t.date.startsWith(k)).reduce((a, t) => a + t.amount, 0));
}
function budgetMetrics() {
  const total = Number(state.budget.total) || 0;
  const sum = summarize(state.budget.month || statsPeriodKey());
  const spent = sum.budgetExpense;
  const remaining = round2(total - spent);
  const pct = total > 0 ? spent / total * 100 : 0;
  const now = new Date();
  const dim = daysInMonth(state.budget.month || monthKey());
  const daysLeft = ((state.budget.month === monthKey()) ? Math.max(1, dim - now.getDate() + 1) : dim);
  const dailyAvailable = remaining / daysLeft;
  return { total, spent, remaining, pct, dailyAvailable, sum };
}
function totalAssets() { return round2(state.accounts.reduce((a, c) => a + (Number(c.balance) || 0), 0)); }
function monthLabel(ym) { const [y, m] = ym.split('-').map(Number); return `${y}年${m}月`; }
function monthlyCategoryBudgets() {
  const ym = state.budget.month || statsPeriodKey();
  const sum = summarize(ym).budgetByCat;
  return Object.entries(state.budget.categories || {}).filter(([, v]) => Number(v) > 0).map(([name, budget]) => ({ name, budget: Number(budget), used: sum[name] || 0, pct: budget > 0 ? (sum[name] || 0) / budget * 100 : 0 }));
}
