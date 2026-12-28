/* 苏子记账 · 本地原创本地版 — interaction controller */
'use strict';

let toastTimer = null;
function toast(msg, ms = 2400) {
  const host = document.getElementById('toastHost');
  if (!host) return;
  host.innerHTML = `<div class="toast">${escapeHtml(msg)}</div>`;
  clearTimeout(toastTimer);
  const el = host.firstElementChild;
  toastTimer = setTimeout(() => { if (el && el.parentNode) { el.classList.add('out'); setTimeout(() => { if (el.parentNode) el.remove(); }, 230); } }, ms);
}

function updateComposerState() {
  const input = document.getElementById('chatInput');
  const mic = document.getElementById('micBtn');
  const send = document.getElementById('sendBtn');
  const has = !!input.value.trim();
  const showSend = has && !ui.voiceActive;
  send.classList.toggle('hidden', !showSend);
  mic.classList.toggle('hidden', showSend);
  mic.classList.toggle('listening', ui.voiceActive);
  input.placeholder = ui.voiceActive ? '正在听，请说话…' : (ui.tab === 'home' && !ui.overlay ? '和苏子说说你想做的事…' : '和苏子说说你想做的事…');
}

function setVoiceUI(active) {
  ui.voiceActive = active;
  const input = document.getElementById('chatInput');
  input.placeholder = active ? '正在听，请说话…' : '和苏子说说你想做的事…';
  input.disabled = active;
  updateComposerState();
  if (active) input.classList.add('is-listening'); else input.classList.remove('is-listening');
}

function startVoice() {
  if (ui.busy) { toast('等苏子回答完再说话哦'); return; }
  try {
    if (window.SuziNative && typeof window.SuziNative.startVoice === 'function') {
      window.SuziNative.startVoice();
      return;
    }
  } catch (e) { console.warn('native voice failed', e); }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('当前设备没有可用的语音识别服务，可以直接打字记账'); return; }
  try {
    const rec = new SR();
    rec.lang = 'zh-CN'; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onstart = () => setVoiceUI(true);
    rec.onresult = (ev) => { const t = ev.results?.[0]?.[0]?.transcript || ''; window.SuziVoice.onResult(t); };
    rec.onerror = (ev) => { const m = ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? '没有麦克风权限，请在系统设置里允许录音' : ev.error === 'no-speech' ? '没有听到声音，再说一次吧' : '语音识别暂时不可用，可以直接打字'; window.SuziVoice.onError(m); };
    rec.onend = () => { if (ui.voiceActive) setVoiceUI(false); };
    window.__suziRec = rec;
    rec.start();
  } catch (e) { setVoiceUI(false); toast('语音识别启动失败，可以直接打字记账'); }
}

window.SuziVoice = {
  onStart() { setVoiceUI(true); },
  onResult(text) {
    setVoiceUI(false);
    const t = String(text || '').trim();
    if (!t) { toast('没有听清，再说一次吧'); return; }
    if (MANUAL_ONLY && typeof submitVoiceEntry === 'function') { submitVoiceEntry(t); return; }
    const input = document.getElementById('chatInput');
    input.value = t; updateComposerState();
    setTimeout(() => { input.value = ''; updateComposerState(); sendMessage(t); }, 180);
  },
  onError(msg) { setVoiceUI(false); toast(String(msg || '语音识别暂时不可用，可以直接打字记账')); },
  onEnd() { if (ui.voiceActive) setVoiceUI(false); }
};

function saveTxForm(form) { submitTxForm(form); }

/* ---------- Monthly CSV export (100% local, no AI / no network) ---------- */
let pendingExport = null;
window.SuziExport = {
  onResult(ok, cancelled, message) {
    if (!pendingExport) return;
    const p = pendingExport; pendingExport = null; clearTimeout(p.timer);
    if (ok) p.resolve({ ok: true });
    else if (cancelled) p.resolve({ ok: false, cancelled: true });
    else p.reject(new Error(message || '保存文件失败'));
  }
};
function csvCell(value) {
  const s = String(value == null ? '' : value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function txSourceLabel(t) {
  return ({ seed: '演示数据', manual: '手动记账', quick: '速记', recurring: '周期自动', installment: '分期入账', ai: 'AI记账', import: '账单导入' })[t.createdBy] || '手动记账';
}
function buildMonthlyCsv(ym) {
  const rows = state.tx.filter(t => t.date.startsWith(ym)).slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
  const lines = [['日期', '类型', '金额', '分类', '子分类', '备注', '支付方式', '账本', '记录来源'].join(',')];
  let expense = 0, income = 0;
  for (const r of rows) {
    if (r.type === 'income') income += Number(r.amount) || 0; else expense += Number(r.amount) || 0;
    lines.push([r.date, r.type === 'income' ? '收入' : '支出', (Number(r.amount) || 0).toFixed(2), r.category || '', r.subcategory || '', r.note || '', r.account || '', ledgerName(r.ledger), txSourceLabel(r)].map(csvCell).join(','));
  }
  return { csv: '\uFEFF' + lines.join('\r\n') + '\r\n', rows, count: rows.length, expense: round2(expense), income: round2(income), filename: `苏子记账_${ym}.csv` };
}
function browserDownloadCsv(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function nativeExportCsv(filename, content) {
  return new Promise((resolve, reject) => {
    if (pendingExport) { reject(new Error('已有一个导出任务正在进行')); return; }
    const timer = setTimeout(() => { if (pendingExport) { pendingExport = null; reject(new Error('等待保存位置超时')); } }, 300000);
    pendingExport = { resolve, reject, timer };
    try { window.SuziNative.exportCsv(filename, content); }
    catch (e) { clearTimeout(timer); pendingExport = null; reject(e); }
  });
}
function nativeExportBinary(filename, base64) {
  return new Promise((resolve, reject) => {
    if (pendingExport) { reject(new Error('已有一个导出任务正在进行')); return; }
    const timer = setTimeout(() => { if (pendingExport) { pendingExport = null; reject(new Error('等待保存位置超时')); } }, 300000);
    pendingExport = { resolve, reject, timer };
    try { window.SuziNative.exportBinary(filename, base64); }
    catch (e) { clearTimeout(timer); pendingExport = null; reject(e); }
  });
}
async function exportMonthBills(ym) {
  if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) { toast('请选择要导出的月份'); return { ok: false }; }
  const built = buildMonthlyCsv(ym);
  if (!built.count) { toast('这个月份还没有账单可导出'); return { ok: false, empty: true }; }
  try {
    if (window.SuziNative && typeof window.SuziNative.exportCsv === 'function') {
      const res = await nativeExportCsv(built.filename, built.csv);
      if (res.cancelled) { toast('已取消导出'); return { ok: false, cancelled: true }; }
    } else {
      browserDownloadCsv(built.filename, built.csv);
    }
    toast(`已导出 ${built.count} 笔账单 · ${built.filename}`);
    return { ok: true, ...built };
  } catch (e) { toast(String(e.message || '导出失败，请重试')); return { ok: false, error: String(e.message || e) }; }
}

/* ---------- CSV import ---------- */
function parseCsvRows(text) {
  const rows = []; let row = [], field = '', inQ = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',' || ch === '\t' || ch === ';') { row.push(field.trim()); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field.trim()); field = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field.trim());
  if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
function findCol(header, aliases) {
  for (let i = 0; i < header.length; i++) { const h = String(header[i] || '').toLowerCase().replace(/\s|_/g, ''); if (aliases.some(a => h.includes(a))) return i; }
  return -1;
}
function normalizeImportDate(v) {
  let s = String(v || '').trim().replace(/[年月]/g, '-').replace(/日/g, ' ').replace(/\//g, '-').replace(/\./g, '-').replace(/\s+/g, ' ').trim();
  if (/^\d{10,13}$/.test(s)) { const d = new Date(Number(s) * (s.length === 10 ? 1000 : 1)); return dtKey(d); }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::\d{1,2})?)?/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 12), Number(m[5] || 0), 0);
  if (Number.isNaN(d.getTime())) return null;
  return dtKey(d);
}
function importCsvText(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return { added: 0, skipped: 0, error: '文件内容太少，需要表头和至少一行数据' };
  // External bills (WeChat/Alipay/bank exports) often have several metadata lines before the real header.
  let headerRow = 0;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const h = rows[i].map(x => String(x || '').trim().toLowerCase());
    if (findCol(h, ['日期', '时间', 'date', 'time', '交易时间', '付款时间']) >= 0 && findCol(h, ['金额', 'amount', 'money', '金额(元)', '金额（元）', '交易金额']) >= 0) { headerRow = i; break; }
  }
  const header = rows[headerRow].map(x => String(x || '').trim().toLowerCase());
  const iDate = findCol(header, ['日期', '时间', 'date', 'time', '交易时间', '付款时间']);
  const iAmount = findCol(header, ['金额', 'amount', 'money', '金额(元)', '金额（元）', '交易金额']);
  let iType = header.findIndex(h => ['收/支', '收支'].includes(h));
  if (iType < 0) iType = findCol(header, ['类型', 'type', '交易类型']);
  const iCat = findCol(header, ['分类', 'category', '类别', '交易分类']);
  const iSub = findCol(header, ['子分类', '二级分类', 'subcategory', 'subcategoryname']);
  const iNote = findCol(header, ['备注', 'note', 'memo', '商品', '说明', '交易对方', '商品名称']);
  if (iDate < 0 || iAmount < 0 || iType < 0) return { added: 0, skipped: 0, error: 'CSV 需要包含「日期」「金额」「类型」三列（支持常见中英文表头）' };
  let added = 0, skipped = 0;
  // Duplicate detection follows the original app's behaviour: the same type, amount,
  // note and payment account on the same calendar day is treated as a repeat import,
  // even when the two exports carry slightly different timestamps.
  const existing = new Set(state.tx.map(t => `${t.date.slice(0, 10)}|${t.type}|${Number(t.amount).toFixed(2)}|${t.note}|${t.account}`));
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r];
    const rawType = String(row[iType] || '').trim();
    if (/不计|中性|转账|ignore|neutral|transfer/i.test(rawType) || rawType === '/' || rawType === '\\') { skipped++; continue; }
    const type = /收入|入账|income|收款|退款/.test(rawType.toLowerCase()) ? 'income' : 'expense';
    const rawAmount = String(row[iAmount] || '').replace(/[¥￥,，\s元块]/g, '').replace(/^\((.*)\)$/, '-$1');
    const amount = Math.abs(parseFloat(rawAmount));
    const date = normalizeImportDate(row[iDate]);
    if (!date || !Number.isFinite(amount) || amount <= 0) { skipped++; continue; }
    let rawCat = String(row[iCat] || '').trim();
    let rawSub = iSub >= 0 ? String(row[iSub] || '').trim() : '';
    const allowedList = catsFor(type);
    const pathMatch = rawCat.match(/^(.+?)[-－·/](.+)$/);
    if (pathMatch && allowedList.some(c => c.name === pathMatch[1])) { rawCat = pathMatch[1]; if (!rawSub) rawSub = pathMatch[2]; }
    if (/^交通$/.test(rawCat) && type === 'expense') rawCat = '交通出行';
    const noteRaw = String(row[iNote] || '').trim().slice(0, 48);
    let category = allowedList.some(c => c.name === rawCat) ? rawCat : inferCategoryJS(`${rawCat} ${noteRaw}`, type);
    const subcategory = categorySubs(category, type).includes(rawSub) ? rawSub : '';
    let note = noteRaw || category;
    let accRaw = '';
    for (const k of ['微信', '支付宝', '花呗', '信用卡', '银行卡', '现金']) if (new RegExp(k).test(rawType) || new RegExp(k).test(noteRaw)) { accRaw = k; break; }
    // Some exports put payment account in a dedicated column.
    const iAcc = findCol(header, ['账户', '支付方式', '收/付款方式', 'account', 'payment']);
    if (iAcc >= 0) { const v = String(row[iAcc] || ''); if (/微信/.test(v)) accRaw = '微信'; else if (/支付宝/.test(v)) accRaw = '支付宝'; else if (/花呗/.test(v)) accRaw = '花呗'; else if (/信用卡/.test(v)) accRaw = '信用卡'; else if (/银行|储蓄|借记/.test(v)) accRaw = '银行卡'; else if (/现金/.test(v)) accRaw = '现金'; }
    let account = state.accounts.some(a => a.name === accRaw) ? accRaw : (type === 'income' ? '银行卡' : '微信');
    if (!state.accounts.some(a => a.name === account)) account = state.accounts[0]?.name || '现金';
    const key = `${date.slice(0, 10)}|${type}|${amount.toFixed(2)}|${note}|${account}`;
    if (existing.has(key)) { skipped++; continue; }
    existing.add(key);
    state.tx.unshift({ id: uid('imp'), type, amount: round2(amount), category, subcategory, note, account, ledger: state.currentLedgerId, date, createdBy: 'import' });
    added++;
  }
  if (added) saveState();
  return { added, skipped, error: null };
}
async function handleCsvFile(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) { toast('CSV 文件太大啦，请控制在 8MB 以内'); return; }
  try {
    const buf = await file.arrayBuffer();
    if (/\.(xlsx|xls)$/i.test(file.name || '')) {
      if (!window.XLSX) { toast('当前安装包没有 Excel 解析组件'); return; }
      const wb = XLSX.read(buf, { type: 'array' });
      if (!wb.SheetNames.length) { toast('Excel 文件里没有工作表'); return; }
      if (typeof v2ImportOriginalWorkbook === 'function') {
        const legacy = v2ImportOriginalWorkbook(wb);
        if (legacy.handled) {
          if (!legacy.added) { toast(legacy.skipped ? `没有新增账单，跳过 ${legacy.skipped} 条重复或无效记录` : '没有识别到可导入的账单'); return; }
          ui.tab = 'home'; ui.overlay = null; render({ keepScroll: false });
          toast(`旧版Excel识别成功：新增 ${legacy.added} 笔${legacy.skipped ? `，跳过 ${legacy.skipped} 条重复/无效` : ''}`);
          return;
        }
      }
      let totalAdded = 0, totalSkipped = 0, lastError = null;
      for (const sn of wb.SheetNames) {
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sn]);
        const rr = importCsvText(csv);
        if (rr.error) { lastError = rr.error; continue; }
        totalAdded += rr.added; totalSkipped += rr.skipped;
      }
      if (!totalAdded && lastError) { toast(lastError); return; }
      if (!totalAdded) { toast(totalSkipped ? `没有新增账单，跳过 ${totalSkipped} 条重复或无效记录` : '没有识别到可导入的账单'); return; }
      if (ui.tab !== 'bills' && ui.tab !== 'home') { ui.tab = 'home'; ui.overlay = null; }
      render({ keepScroll: false }); toast(`Excel 导入成功 ${totalAdded} 笔${totalSkipped ? `，跳过 ${totalSkipped} 条重复或无效记录` : ''}`); return;
    }
    let text = new TextDecoder('utf-8').decode(buf);
    if ((text.match(/\uFFFD/g) || []).length > 3) { try { text = new TextDecoder('gbk').decode(buf); } catch {} }
    const r = importCsvText(text);
    if (r.error) { toast(r.error); return; }
    if (!r.added) { toast(r.skipped ? `没有新增账单，跳过 ${r.skipped} 条重复或无效记录` : '没有识别到可导入的账单'); return; }
    if (ui.tab !== 'bills' && ui.tab !== 'home') { ui.tab = 'home'; ui.overlay = null; }
    render({ keepScroll: false });
    toast(`导入成功 ${r.added} 笔${r.skipped ? `，跳过 ${r.skipped} 条重复或无效记录` : ''}`);
  } catch (e) { toast('读取 CSV 失败，请检查文件编码（UTF-8 / GBK）'); }
  finally { document.getElementById('csvFile').value = ''; }
}

async function handlePhotoFile(file) {
  if (!file) return;
  if (!/^image\//.test(file.type || '')) { toast('请选择图片文件'); return; }
  if (file.size > 10 * 1024 * 1024) { toast('图片不要超过 10MB，可以先压缩或截图后再试'); document.getElementById('photoFile').value = ''; return; }
  try {
    const dataUrl = await new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = reject; fr.readAsDataURL(file); });
    sendMessage('帮我看看这张票据，识别金额和用途并记账', { imageDataUrl: dataUrl });
  } catch (e) { toast('读取图片失败，请重试'); }
  finally { document.getElementById('photoFile').value = ''; }
}

/* ---------- click delegation ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'tab') {
    if (ui.sheet) closeSheet();
    ui.tab = el.dataset.tab; ui.overlay = null; render(); document.getElementById('main').scrollTop = 0; document.getElementById('main').scrollLeft = 0; updateComposerState();
  } else if (a === 'overlay') {
    ui.overlay = el.dataset.overlay; render(); document.getElementById('main').scrollTop = 0;
  } else if (a === 'back') {
    ui.overlay = null; render(); updateComposerState();
  } else if (a === 'toggle-hero-eye') {
    ui.hideHeroAmount = !ui.hideHeroAmount; render({ keepScroll: true });
  } else if (a === 'manual') {
    closeSheet(); ui.manualType = 'expense'; openSheet({ type: 'tx', editId: null });
  } else if (a === 'quick-example') {
    const inp = document.getElementById('quickEntryInput');
    if (inp) { inp.value = el.dataset.text || ''; inp.focus(); }
  } else if (a === 'settings') {
    openSheet({ type: 'settings' });
  } else if (a === 'close-sheet') {
    closeSheet();
  } else if (a === 'plus') {
    const what = el.dataset.plus; closeSheet();
    if (what === 'manual') { setTimeout(() => openSheet({ type: 'tx', editId: null }), 60); }
    else if (what === 'voice') { setTimeout(startVoice, 80); }
    else if (what === 'photo') { setTimeout(() => document.getElementById('photoFile').click(), 80); }
    else if (what === 'csv') { setTimeout(() => document.getElementById('csvFile').click(), 80); }
    else if (what === 'budget') { ui.overlay = 'budget'; render(); }
    else if (what === 'goals') { ui.overlay = 'goals'; render(); }
  } else if (a === 'ledgers') {
    openSheet({ type: 'ledgers' });
  } else if (a === 'select-ledger') {
    selectLedger(el.dataset.id);
  } else if (a === 'create-ledger') {
    createLedger();
  } else if (a === 'v6-add-on-date') {
    if (!ui.billDate) return;
    ui.dateQuickError = '';
    openSheet({ type: 'v6-date-quick', date: ui.billDate });
  } else if (a === 'v3-refund-start') {
    const origin = state.tx.find(t => t.id === el.dataset.id && t.type === 'expense'); if (!origin) return;
    const already = state.tx.filter(t => t.type === 'income' && t.refundOf === origin.id).reduce((sum, t) => sum + Math.max(0, t.amount - (Number(t.fee) || 0)), 0);
    const remaining = round2(origin.amount + (Number(origin.fee) || 0) - already);
    if (remaining <= 0) { toast('这笔消费已经全部退款'); return; }
    openSheet({ type: 'tx', manualType: 'income', refundOf: origin.id, refundAmount: remaining });
  } else if (a === 'edit-tx') {
    openSheet({ type: 'tx', editId: el.dataset.id });
  } else if (a === 'ask-delete-tx') {
    ui.sheet = { type: 'delete-tx', editId: el.dataset.id }; renderSheet();
  } else if (a === 'confirm-delete-tx') {
    confirmDeleteTx(el.dataset.id);
  } else if (a === 'month-prev' || a === 'month-next') {
    const [y, m] = ui.billMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + (a === 'month-next' ? 1 : -1), 1);
    const next = monthKey(d);
    if (a === 'month-next' && next > monthKey()) return;
    ui.billMonth = next; ui.billDate = null; render(); document.getElementById('main').scrollTop = 0;
  } else if (a === 'select-date') {
    ui.billDate = ui.billDate === el.dataset.date ? null : el.dataset.date; render({ keepScroll: true });
  } else if (a === 'bill-filter') {
    ui.billFilter = el.dataset.filter; render({ keepScroll: true });
  } else if (a === 'toggle-search') {
    ui.searchOpen = !ui.searchOpen;
    if (!ui.searchOpen) { ui.search = ''; } else { ui.search = ''; ui.billFilter = 'all'; ui.billDate = null; }
    render({ keepScroll: true }); if (ui.searchOpen) { const inp = document.getElementById('billSearch'); if (inp) inp.focus(); }
  } else if (a === 'clear-search') {
    ui.search = ''; render({ keepScroll: true }); requestAnimationFrame(() => { const inp = document.getElementById('billSearch'); if (inp) inp.focus(); });
  } else if (a === 'import-csv') {
    closeSheet(); document.getElementById('csvFile').click();
  } else if (a === 'export') {
    openSheet({ type: 'export', month: ui.tab === 'bills' ? ui.billMonth : monthKey() });
  } else if (a === 'edit-budget') {
    openSheet({ type: 'budget' });
  } else if (a === 'category-detail') {
    openSheet({ type: 'category-detail', category: el.dataset.category });
  } else if (a === 'edit-category-budget') {
    openSheet({ type: 'cat-budget', category: el.dataset.category });
  } else if (a === 'clear-category-budget') {
    clearCategoryBudget(el.dataset.category);
  } else if (a === 'daily-detail') {
    openSheet({ type: 'day-detail', date: el.dataset.date });
  } else if (a === 'open-day-bills') {
    const date = el.dataset.date;
    closeSheet();
    ui.overlay = null; ui.tab = 'bills'; ui.billMonth = date.slice(0, 7); ui.billDate = date; ui.billFilter = 'all'; ui.searchOpen = false; ui.search = '';
    render();
    document.getElementById('main').scrollTop = 0;
    toast(`已定位到 ${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日的账单`);
  } else if (a === 'add-goal') {
    openSheet({ type: 'goal', preset: el.dataset.preset || '' });
  } else if (a === 'emoji-opt') {
    if (ui.sheet) { ui.sheet.emoji = el.dataset.emoji; el.parentElement.querySelectorAll('.emoji-opt').forEach(b => b.classList.toggle('active', b === el)); }
  } else if (a === 'edit-account') {
    openSheet({ type: 'asset', accountId: el.dataset.id });
  } else if (a === 'ask-insight') {
    const text = '帮我分析一下这个月的消费情况，并给我两条实用的建议';
    sendMessage(text);
  } else if (a === 'suggest') {
    sendMessage(el.dataset.text);
  } else if (a === 'voice-test') {
    startVoice();
  } else if (a === 'voice-entry') {
    startVoice();
  } else if (a === 'local-download') {
    if (localAiNativeAvailable()) { window.SuziNative.localAiOpenDownload(); toast('已打开魔搭模型页，请用浏览器下载 GGUF'); }
  } else if (a === 'local-import') {
    if (localAiNativeAvailable()) { localAi.feedback = ''; window.SuziNative.localAiImportModel(); }
  } else if (a === 'local-start') {
    if (localAiNativeAvailable()) { if (localAi.status) { localAi.status.starting = true; localAi.status.error = ''; } window.SuziNative.localAiStart(); localAiEnsurePoll(); render({ keepScroll: true }); }
  } else if (a === 'local-suggest') {
    const txt = el.dataset.text || ''; const inp = document.getElementById('localAiInput'); if (inp) inp.value = txt;
    sendLocalAiMessage(txt);
  } else if (a === 'local-clear') {
    if (!localAi.busy) { localAi.messages = []; render({ keepScroll: true }); }
  } else if (a === 'reset-demo') {
    if (window.confirm('确定清空全部数据？所有账单、预算、攒钱目标、账户余额都会恢复为空白初始状态，无法撤销。需要留存的账单请先导出 CSV。')) {
      localStorage.removeItem(STORE_KEY); state = seedState(); saveState(); ui.overlay = null; ui.tab = 'home'; ui.quickFeedback = null; ui.sheet = null; render(); toast('数据已全部清空');
    }
  }
});

/* ---------- forms and field changes ---------- */
document.addEventListener('submit', async (e) => {
  const form = e.target;
  if (!form || !form.id) return;
  if (form.id === 'txForm') { e.preventDefault(); submitTxForm(form); }
  else if (form.id === 'quickEntryForm') { e.preventDefault(); submitQuickEntry(form.querySelector('#quickEntryInput')?.value || ''); }
  else if (form.id === 'localAiForm') { e.preventDefault(); const inp = form.querySelector('#localAiInput'); sendLocalAiMessage(inp ? inp.value : ''); }
  else if (form.id === 'budgetForm') { e.preventDefault(); submitBudgetForm(form); }
  else if (form.id === 'categoryBudgetForm') { e.preventDefault(); submitCategoryBudgetForm(form); }
  else if (form.id === 'exportForm') { e.preventDefault(); submitExportForm(form); }
  else if (form.id === 'goalForm') { e.preventDefault(); submitGoalForm(form); }
  else if (form.id === 'assetForm') { e.preventDefault(); submitAssetForm(form); }
  else if (form.id === 'settingsForm') { e.preventDefault(); submitSettingsForm(form); }
});
function updateTxSubcats(kind) {
  const box = document.getElementById('txSubcats');
  if (!box) return;
  const k = kind === 'income' ? 'income' : 'expense';
  const parent = document.querySelector(`.cat-grid[data-kind="${k}"] input[type="radio"]:checked`)?.value || (k === 'income' ? '其他收入' : '其他支出');
  box.dataset.kind = k;
  box.innerHTML = subcatOptions(k, parent, '');
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.name === 'txType') {
    const type = t.value === 'income' ? 'income' : 'expense';
    document.querySelectorAll('#txForm .cat-grid').forEach(g => g.classList.toggle('hidden', g.dataset.kind !== type));
    const rw = document.getElementById('txRefundWrap'); if (rw) rw.classList.toggle('hidden', type !== 'income');
    const sw = document.getElementById('txTypeSwitch'); if (sw) sw.classList.toggle('income', type === 'income');
    updateTxSubcats(type);
  } else if (/^cat_(expense|income)$/.test(t.name || '')) {
    updateTxSubcats(t.name === 'cat_income' ? 'income' : 'expense');
  } else if (t.name === 'txSubcategory') {
    document.querySelectorAll('#txSubcats .subcat-chip').forEach(l => { const inp = l.querySelector('input'); if (inp) l.classList.toggle('active', inp.checked); });
  } else if (t.name === 'txAccount') {
    document.querySelectorAll('#txAccounts .quick-chip').forEach(l => { const inp = l.querySelector('input'); if (inp) l.classList.toggle('active', inp.checked); });
    const radio = t; if (radio.checked && radio.parentElement) { const acc = state.accounts.find(a => a.name === radio.value); if (acc && acc.balance < 0 && radio.value === '花呗') { /* no-op: labelled clearly */ } }
  } else if (t.name === 'aiMode') {
    const box = document.getElementById('bridgeFields'); if (box) box.classList.toggle('hidden', t.value !== 'bridge');
    const btn = document.querySelector('#settingsForm button[type="submit"]'); if (btn) btn.textContent = t.value === 'direct' ? '保存设置' : '测试并保存';
  } else if (t.name === 'exportMonth' && ui.sheet && ui.sheet.type === 'export') {
    ui.sheet.month = t.value || monthKey(); renderSheet();
  }
});

/* ---------- DOM listeners ---------- */
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('sendBtn').addEventListener('click', () => sendMessage(document.getElementById('chatInput').value));
  document.getElementById('micBtn').addEventListener('click', startVoice);
  document.getElementById('plusBtn').addEventListener('click', () => openSheet({ type: 'plus' }));
  document.getElementById('chatInput').addEventListener('input', updateComposerState);
  document.getElementById('chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendMessage(document.getElementById('chatInput').value); } });
  document.getElementById('csvFile').addEventListener('change', (e) => handleCsvFile(e.target.files?.[0]));
  document.getElementById('photoFile').addEventListener('change', (e) => handlePhotoFile(e.target.files?.[0]));
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'billSearch') {
      ui.search = e.target.value;
      const pos = e.target.selectionStart;
      render({ keepScroll: true });
      // Re-render switches between calendar mode and global history-results mode; keep typing uninterrupted.
      requestAnimationFrame(() => { const inp = document.getElementById('billSearch'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos ?? inp.value.length, pos ?? inp.value.length); } catch (_) { } } });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (ui.sheet) closeSheet(); else if (ui.overlay) { ui.overlay = null; render(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('[role="button"][data-action]')) { e.preventDefault(); e.target.click(); }
  });
});

/* ---------- boot ---------- */
function boot() {
  if (state) return;
  state = loadState();
  if (MANUAL_ONLY) {
    // Offline manual edition: no AI scripts, no bridge probes, no network requests.
    if (state.settings) { state.settings.bridgeToken = ''; state.settings.aiMode = 'manual'; saveState(); }
    if (typeof v2PurgeTrash === 'function' && v2PurgeTrash(30)) saveState();
    if (typeof v2ProcessRecurring === 'function') v2ProcessRecurring();
    if (typeof v5ProcessInstallments === 'function') { if (v5ProcessInstallments()) saveState(); }
    if (typeof v4SnapshotBoot === 'function') v4SnapshotBoot();
    setTimeout(() => { if (typeof v7CloudAutoTick === 'function') v7CloudAutoTick(); }, 1500);
    window.SuziApp = { getState: () => state, ui, exportMonthBills, buildMonthlyCsv, importCsvText };
    render();
    return;
  }
  // Online editions are kept in the project history; this distribution is offline-only.
  window.SuziApp = { getState: () => state, ui };
  render();
}
/** Leave Bills keyword-search mode completely in one step: clear query, close box,
 *  dismiss keyboard, restore normal calendar/list and bottom navigation. */
function exitBillsSearch() {
  const inp = document.getElementById('billSearch'); if (inp) inp.blur();
  ui.search = ''; ui.searchOpen = false; ui.billFilter = 'all';
  window.v6SearchKeyboardSeen = false;
  if (window.visualViewport) window.v6SearchBaseline = window.visualViewport.height;
  render({ keepScroll: false });
}
window.v6SearchBaseline = 0; window.v6SearchKeyboardSeen = false;
/** Track the Android soft keyboard through the visual viewport. Closing the keyboard must NOT exit
 *  search results: it only frees screen space so the user can keep scrolling. */
function v6HandleViewportResize(h) {
  if (!(ui && ui.tab === 'bills' && ui.searchOpen)) { window.v6SearchBaseline = h; window.v6SearchKeyboardSeen = false; return false; }
  if (!window.v6SearchBaseline) window.v6SearchBaseline = h;
  if (h < window.v6SearchBaseline - 120) window.v6SearchKeyboardSeen = true;
  else if (h >= window.v6SearchBaseline - 40) window.v6SearchKeyboardSeen = false;
  return false;
}
if (window.visualViewport) { window.v6SearchBaseline = window.visualViewport.height; window.visualViewport.addEventListener('resize', () => v6HandleViewportResize(window.visualViewport.height)); }
document.addEventListener('keydown', (e) => {
  if (!e.target || e.target.id !== 'billSearch' || !ui || !ui.searchOpen) return;
  if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.blur(); } // dismiss keyboard, keep results
});
/* Home quick-entry: while typing/soft keyboard is visible, lift the bottom navigation out of the
 * way instead of letting the keyboard push it over the page. It returns when keyboard closes/blur. */
window.v6QuickKeyboardVisible = false; window.v6QuickBaseline = window.visualViewport ? window.visualViewport.height : (window.innerHeight || 0);
function syncQuickTypingNav() {
  const bar = document.getElementById('tabbar'); if (!bar || !ui) return;
  const searchMode = MANUAL_ONLY && ui.tab === 'bills' && !!ui.searchOpen && !ui.overlay;
  const homeTyping = MANUAL_ONLY && ui.tab === 'home' && (!!ui.quickTyping || !!window.v6QuickKeyboardVisible) && !ui.overlay;
  bar.classList.toggle('hide', !!ui.overlay || searchMode || homeTyping);
}
function v6HandleQuickViewportResize(h) {
  if (!(ui && ui.tab === 'home' && MANUAL_ONLY && !ui.overlay)) { window.v6QuickBaseline = h; window.v6QuickKeyboardVisible = false; return false; }
  if (!window.v6QuickBaseline) window.v6QuickBaseline = h;
  if (h < window.v6QuickBaseline - 120) window.v6QuickKeyboardVisible = true;
  else if (window.v6QuickKeyboardVisible && h >= window.v6QuickBaseline - 40) { window.v6QuickKeyboardVisible = false; ui.quickTyping = false; }
  syncQuickTypingNav(); return false;
}
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => v6HandleQuickViewportResize(window.visualViewport.height));
document.addEventListener('focusin', (e) => { if (e.target && e.target.id === 'quickEntryInput') { ui.quickTyping = true; syncQuickTypingNav(); } });
document.addEventListener('focusout', (e) => { if (e.target && e.target.id === 'quickEntryInput') { ui.quickTyping = false; syncQuickTypingNav(); } });
document.addEventListener('pointerdown', (e) => { if (e.target && e.target.id === 'quickEntryInput') { ui.quickTyping = true; syncQuickTypingNav(); } });
document.addEventListener('input', (e) => { if (e.target && e.target.id === 'quickEntryInput') { ui.quickTyping = true; syncQuickTypingNav(); } });
window.SuziBack = function () {
  if (ui.sheet) { closeSheet(); return true; }
  if (ui.overlay) { ui.overlay = null; render(); updateComposerState(); return true; }
  if (ui.tab === 'bills' && ui.searchOpen) {
    // First Back with the soft keyboard visible only dismisses the keyboard; results stay.
    const kbOpen = !!(window.visualViewport && window.v6SearchBaseline && window.visualViewport.height < window.v6SearchBaseline - 120);
    if (kbOpen) { const inp = document.getElementById('billSearch'); if (inp) inp.blur(); window.v6SearchKeyboardSeen = false; return true; }
    // Back again from the full-screen result list exits search and restores normal Bills view.
    exitBillsSearch(); return true;
  }
  if (ui.tab !== 'home') { ui.tab = 'home'; render(); document.getElementById('main').scrollTop = 0; return true; }
  return false;
};
document.addEventListener('DOMContentLoaded', boot);

/* Expose for file:// pages where some WebViews fire load before DOMContentLoaded is registered. */
if (document.readyState === 'loading') { /* DOMContentLoaded will call boot */ } else if (!state) { boot(); }
