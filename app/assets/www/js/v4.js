/* 苏子记账 v4 · 批量操作（账单页多选后批量改分类/账户/预算标记/移入回收站） */
function v4BatchCandidates() {
  if (ui.search.trim() || (typeof v3FilterActive === 'function' && v3FilterActive())) return state.tx.filter(t => txMatchesBillView(t)).slice().sort((a, b) => b.date.localeCompare(a.date));
  const ym = ui.billMonth || monthKey(); let list = state.tx.filter(t => String(t.date).startsWith(ym));
  return list.slice().sort((a, b) => b.date.localeCompare(a.date));
}
function v4BatchSheetHtml() {
  const list = v4BatchCandidates(); const accs = state.accounts.map(a => a.name);
  const expCats = catsFor('expense'), incCats = catsFor('income');
  const rows = list.map(t => `<label class="v4-batch-row"><input type="checkbox" name="ids" value="${t.id}"><span class="v4-batch-ico" style="background:${catMeta(t.category,t.type).bg}">${catMeta(t.category,t.type).emoji}</span><span class="v4-batch-main"><b>${v2Esc(t.note || t.category)}</b><small>${v2Esc(t.date.slice(0, 10))} · ${v2Esc(categoryPath(t))} · ${v2Esc(t.account)}</small></span><strong class="${t.type === 'income' ? 'inc' : ''}">${t.type === 'income' ? '+' : '-'}¥${fmtNum(t.amount)}</strong></label>`).join('');
  if (!list.length) return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">☑ 批量操作</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="empty" style="padding:30px 10px">当前账单视图没有可操作的账单。</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">☑ 批量操作</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">当前列表共 ${list.length} 笔${ui.billMonth ? `（${ui.billMonth} 月视图）` : ''}。勾选要处理的账单，再选一个统一动作；批量改账户后各账户余额会自动重算。</div><form id="v4BatchForm" autocomplete="off"><label class="v4-select-all"><input type="checkbox" id="v4SelectAll"><span>全选 / 取消全选当前 ${list.length} 笔</span></label><div class="v4-batch-list">${rows}</div><div class="v4-batch-panel"><label class="form-label">统一动作</label><select class="field" name="batchAction" id="v4BatchAction"><option value="account">改账户</option><option value="category">改一级分类（细分会清空）</option><option value="exclude">标记为「不计入预算」</option><option value="include">恢复「计入预算」</option><option value="delete">移入回收站（30天内可恢复）</option></select><div id="v4BatchValueWrap"><label class="form-label">目标账户</label><select class="field" name="batchValue" id="v4BatchValue">${accs.map(a => `<option value="${v2Esc(a)}">${v2Esc(a)}</option>`).join('')}</select></div><div class="v2-hint">改分类和改账户只修改所选账单，不会改金额、日期或备注。删除会遵守退款保护：带关联退款的原消费会被跳过。</div><button class="btn-primary" type="submit">应用到已勾选的账单</button><button class="btn-soft" type="button" data-action="close-sheet">取消</button></div></form>`;
}
function v4BatchRefreshValue() {
  const action = document.getElementById('v4BatchAction')?.value; const wrap = document.getElementById('v4BatchValueWrap'); const sel = document.getElementById('v4BatchValue'); if (!wrap || !sel) return;
  if (action === 'category') { const inc = [...catsFor('income')], exp = [...catsFor('expense')]; sel.innerHTML = `<optgroup label="支出分类">${exp.map(c => `<option value="${v2Esc(c.name)}">${c.emoji} ${v2Esc(c.name)}</option>`).join('')}</optgroup><optgroup label="收入分类">${inc.map(c => `<option value="${v2Esc(c.name)}">${c.emoji} ${v2Esc(c.name)}</option>`).join('')}</optgroup>`; wrap.classList.remove('hidden'); } else if (action === 'account') { sel.innerHTML = state.accounts.map(a => `<option value="${v2Esc(a.name)}">${v2Esc(a.name)}</option>`).join(''); wrap.classList.remove('hidden'); } else wrap.classList.add('hidden');
}
function v4BatchApply(form) {
  const ids = new FormData(form).getAll('ids'); const action = form.querySelector('#v4BatchAction').value; const value = form.querySelector('#v4BatchValue').value;
  if (!ids.length) { toast('先勾选要批量处理的账单'); return; }
  const selected = ids.map(id => state.tx.find(t => t.id === id)).filter(Boolean); if (!selected.length) { toast('没有找到选中的账单'); return; }
  let changed = 0, skipped = 0, note = '';
  if (action === 'account') { if (!state.accounts.some(a => a.name === value)) { toast('目标账户不存在'); return; } for (const t of selected) { t.account = value; changed++; } note = `已把 ${changed} 笔账的账户改为「${value}」，余额已自动重算`; }
  else if (action === 'category') { for (const t of selected) { if (!catsFor(t.type).some(c => c.name === value)) { skipped++; continue; } t.category = value; t.subcategory = ''; changed++; } note = `已把 ${changed} 笔账的一级分类改为「${value}」${skipped ? `，${skipped} 笔因收支类型不兼容跳过` : ''}`; }
  else if (action === 'exclude' || action === 'include') { for (const t of selected) { t.excludeFromBudget = action === 'exclude'; changed++; } note = `已把 ${changed} 笔账设为「${action === 'exclude' ? '不计入预算' : '计入预算'}」`; }
  else if (action === 'delete') { const now = Date.now(); const trash = state.trash || (state.trash = []); for (const t of selected) { if (t.type === 'expense' && state.tx.some(r => r.type === 'income' && r.refundOf === t.id)) { skipped++; continue; } state.tx = state.tx.filter(x => x.id !== t.id); trash.unshift({ ...t, deletedAt: now }); changed++; } state.trash = trash.slice(0, 300); note = `已把 ${changed} 笔账移入回收站${skipped ? `，${skipped} 笔带退款关联的消费已跳过` : ''}`; }
  if (!changed) { toast(note || '没有可修改的账单'); return; }
  saveState(); closeSheet(); render({ keepScroll: false }); toast(note);
}
const v4PreviousRenderBills = renderBills;
renderBills = function () { let html = v4PreviousRenderBills(); const marker = '<div class="head-actions"><button class="head-action" type="button" data-action="export">导出</button>'; if (html.includes(marker)) html = html.replace(marker, '<div class="head-actions"><button class="head-action" type="button" data-action="v4-batch-open">批量</button><button class="head-action" type="button" data-action="export">导出</button>'); return html; };
document.addEventListener('click', (e) => { const el = e.target.closest('[data-action]'); if (!el) return; if (el.dataset.action === 'v4-batch-open') { ui.sheet = { type: 'v4-batch' }; renderSheet(); } });
document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'v4BatchForm') { e.preventDefault(); v4BatchApply(e.target); } });
document.addEventListener('change', (e) => { if (e.target && e.target.id === 'v4SelectAll') { const f = document.getElementById('v4BatchForm'); if (f) f.querySelectorAll('input[name="ids"]').forEach(x => { x.checked = e.target.checked; }); } else if (e.target && e.target.id === 'v4BatchAction') { v4BatchRefreshValue(); } });

/* v4 M11 · automatic local snapshots. Entirely on this phone: no network, no account. */
const V4_SNAP_KEY = 'suzi-ledger-local-snapshots-v1';
function v4Snapshots() { try { const a = JSON.parse(localStorage.getItem(V4_SNAP_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function v4MakeSnapshot(reason = '手动快照') {
  const list = v4Snapshots(); const snap = { id: 'snap_' + Date.now() + '_' + Math.floor(Math.random() * 1000), at: new Date().toISOString(), day: v2DateKey(), reason, txCount: state.tx.length, state: JSON.parse(JSON.stringify(state)) };
  list.unshift(snap); if (list.length > 7) list.length = 7;
  for (let keep = list.length; keep >= 1; keep--) { try { localStorage.setItem(V4_SNAP_KEY, JSON.stringify(list.slice(0, keep))); return { ok: true, kept: keep, dropped: list.length - keep }; } catch (e) { /* quota: retry keeping fewer snapshots */ } }
  return { ok: false, kept: 0, dropped: list.length };
}
function v4SnapshotBoot() { try { const list = v4Snapshots(); const today = v2DateKey(); if (!list.some(s => s.day === today)) v4MakeSnapshot('每日自动快照'); } catch (e) { /* snapshots never block bookkeeping */ } }
function v4SnapTime(iso) { const d = new Date(iso); if (isNaN(d.getTime())) return v2Esc(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function v4SnapshotsHtml() {
  const list = v4Snapshots();
  const rows = list.map((s, i) => `<div class="v2-card"><div class="v2-row-main"><span class="v2-r-ico">${i === 0 ? '🕒' : '🗂️'}</span><div class="v2-grow"><b>${v4SnapTime(s.at)} ${i === 0 ? '<small class="v4-latest">最新</small>' : ''}</b><small>${v2Esc(s.reason || '自动快照')} · ${s.txCount ?? s.state?.tx?.length ?? 0} 笔账单 · 保留在手机本地</small></div><div class="v2-actions" style="border:0;margin:0;padding:0"><button type="button" data-action="v4-snapshot-restore" data-id="${v2Esc(s.id)}">恢复</button><button type="button" class="danger" data-action="v4-snapshot-delete" data-id="${v2Esc(s.id)}">删除</button></div></div></div>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">🛟 自动本地备份 · 快照</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">每天第一次打开苏子记账时，自动把整本账本保存一份本地快照（最近保留 7 份，含手动）。全部只放在本机浏览器存储里：不上云、不发给别人；恢复前会再确认，当前状态不会被自动覆盖成快照。</div><button class="btn-primary" type="button" data-action="v4-snapshot-create">＋ 现在立即创建一份快照</button><div class="section-title-row" style="margin-top:13px"><span class="section-title">可恢复的快照</span><span class="section-sub">${list.length} / 7 份</span></div>${list.length ? `<div class="v2-list">${rows}</div>` : '<div class="v2-hint">还没有快照。点上面按钮立即创建，或明天打开 App 时自动创建。</div>'}<div class="v2-hint">快照包含账单、账户、预算、目标、周期规则、自定义分类和设置；不含已导入的 GGUF 模型。若要做跨手机保存，请另外用「完整 JSON 备份」导出到文件。</div><button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
function v4RestoreSnapshot(id) {
  const snap = v4Snapshots().find(s => s.id === id); if (!snap || !snap.state) { v2Toast('快照不存在'); return; }
  if (!window.confirm(`恢复到 ${v4SnapTime(snap.at)} 的快照？\n当前账本会回到快照时的状态（${snap.txCount ?? snap.state.tx?.length ?? 0} 笔账单）。`)) return;
  try { const restored = JSON.parse(JSON.stringify(snap.state)); restored.settings ||= {}; restored.settings.quickAccount ||= '微信'; restored.customCategories ||= { expense: [], income: [] }; restored.recurring ||= []; restored.trash ||= []; restored.goals ||= []; state = restored; v2MigrateAccountBalances(state); if (typeof v3MigrateTobaccoAlcohol === 'function') v3MigrateTobaccoAlcohol(state); saveState(); closeSheet(); ui.tab = 'home'; render({ keepScroll: false }); v2Toast(`已恢复到 ${v4SnapTime(snap.at)} 的本地快照`); } catch (e) { v2Toast('快照恢复失败：' + (e.message || e)); }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]'); if (!el) return; const a = el.dataset.action;
  if (a === 'v4-snapshots-open') { ui.sheet = { type: 'v4-snapshots' }; renderSheet(); }
  else if (a === 'v4-snapshot-create') { const r = v4MakeSnapshot('手动快照'); if (!r.ok) { v2Toast('本机存储空间不足，未创建快照'); return; } renderSheet(); v2Toast(`已创建本地快照${r.dropped ? `，自动清理了 ${r.dropped} 份最旧快照` : ''}`); }
  else if (a === 'v4-snapshot-restore') { v4RestoreSnapshot(el.dataset.id); }
  else if (a === 'v4-snapshot-delete') { if (!window.confirm('删除这份本地快照？不会影响当前账本。')) return; localStorage.setItem(V4_SNAP_KEY, JSON.stringify(v4Snapshots().filter(s => s.id !== el.dataset.id))); renderSheet(); v2Toast('快照已删除'); }
});
