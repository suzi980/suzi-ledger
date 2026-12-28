/* 苏子记账 · 本地原创本地版 — bottom sheets and their submit handlers */
'use strict';

function openSheet(sheet) { ui.sheet = sheet; renderSheet(); }
function closeSheet() {
  const root = document.getElementById('sheetRoot');
  root.classList.remove('open');
  ui.sheet = null;
  setTimeout(() => { if (!ui.sheet) { root.innerHTML = ''; root.classList.remove('open'); } }, 190);
}
function renderSheet() {
  const root = document.getElementById('sheetRoot');
  if (!ui.sheet) { root.innerHTML = ''; root.classList.remove('open'); return; }
  const type = ui.sheet.type;
  root.innerHTML = `<div class="sheet-backdrop" data-action="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true">${type === 'tx' ? txSheetHtml() : type === 'plus' ? plusSheetHtml() : type === 'ledgers' ? ledgerSheetHtml() : type === 'settings' ? settingsSheetHtml() : type === 'budget' ? budgetSheetHtml() : type === 'cat-budget' ? catBudgetSheetHtml() : type === 'category-detail' ? categoryDetailSheetHtml() : type === 'day-detail' ? dailyDetailSheetHtml() : type === 'export' ? exportSheetHtml() : type === 'goal' ? goalSheetHtml() : type === 'asset' ? assetSheetHtml() : type === 'delete-tx' ? deleteTxSheetHtml() : (typeof v2SheetHtml === 'function' ? v2SheetHtml(type) : '')}</div>`;
  requestAnimationFrame(() => { if (ui.sheet) root.classList.add('open'); });
}

/* ---------- Transaction sheet ---------- */
function subcatOptions(kind, parent, selected = '') {
  const subs = categorySubs(parent, kind);
  const none = `<label class="quick-chip subcat-chip ${!selected ? 'active' : ''}"><input type="radio" name="txSubcategory" value="" ${!selected ? 'checked' : ''} style="display:none">不细分</label>`;
  return none + subs.map(s => `<label class="quick-chip subcat-chip ${selected === s ? 'active' : ''}"><input type="radio" name="txSubcategory" value="${escapeHtml(s)}" ${selected === s ? 'checked' : ''} style="display:none">${escapeHtml(s)}</label>`).join('');
}
function txSheetHtml() {
  const editId = ui.sheet.editId;
  const tx = editId ? state.tx.find(t => t.id === editId) : null;
  const isEdit = !!tx;
  const kind = tx ? tx.type : (ui.sheet.manualType || ui.manualType || 'expense');
  const linkedOrigin = ui.sheet.refundOf ? state.tx.find(t => t.id === ui.sheet.refundOf && t.type === 'expense') : null;
  const selectedRefundOf = tx ? (tx.refundOf || '') : (linkedOrigin?.id || '');
  const defaultAcc = tx ? tx.account : (linkedOrigin ? linkedOrigin.account : (state.accounts.find(a => a.name === (kind === 'income' ? '银行卡' : (state.settings?.quickAccount || '微信')))?.name || state.accounts[0]?.name));
  const defaultLedger = tx ? tx.ledger : (linkedOrigin ? linkedOrigin.ledger : state.currentLedgerId);
  const chosenNow = new Date(); const prefillDay = !tx && /^\d{4}-\d{2}-\d{2}$/.test(String(ui.sheet.prefillDate || '')) ? ui.sheet.prefillDate : '';
  const defaultDate = tx ? tx.date.replace(' ', 'T') : (prefillDay ? `${prefillDay}T${pad2(chosenNow.getHours())}:${pad2(chosenNow.getMinutes())}` : inputDTValue(chosenNow));
  const selectedParent = tx ? tx.category : (kind === 'income' ? (linkedOrigin ? '退款' : '工资') : '餐饮');
  const catOptions = (kind) => (catsFor(kind)).map(c => `<label class="cat-option"><input type="radio" name="cat_${kind}" value="${c.name}" ${tx ? (tx.category === c.name ? 'checked' : (kind === 'income' && linkedOrigin && c.name === '退款' ? 'checked' : '')) : (c.name === (kind === 'income' ? (linkedOrigin ? '退款' : '工资') : '餐饮') ? 'checked' : '')}><span class="co-inner"><span class="co-emoji">${c.emoji}</span><span>${c.name}</span></span></label>`).join('');
  const refundCandidates = state.tx.filter(t => t.type === 'expense' && t.id !== editId).slice().sort((a, b) => b.date.localeCompare(a.date));
  const refundOptions = refundCandidates.map(t => `<option value="${t.id}" ${selectedRefundOf === t.id ? 'selected' : ''}>${escapeHtml(t.date.slice(0, 10))} · ${escapeHtml(t.category)} · ${escapeHtml(t.note || '')} · ¥${fmtNum(t.amount + (Number(t.fee) || 0))}</option>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${isEdit ? '编辑账单' : '记一笔'}</div><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">×</button></div>
  <form id="txForm" autocomplete="off">
    <div class="type-switch ${kind === 'income' ? 'income' : ''}" id="txTypeSwitch"><label><input type="radio" name="txType" value="expense" ${kind !== 'income' ? 'checked' : ''}><span>支出</span></label><label><input type="radio" name="txType" value="income" ${kind === 'income' ? 'checked' : ''}><span>收入</span></label></div>
    <div class="amount-field-wrap" style="margin-top:11px"><span class="cur">¥</span><input id="txAmount" name="amount" type="text" inputmode="decimal" placeholder="0.00" value="${tx ? escapeHtml(String(tx.amount)) : (ui.sheet.refundAmount ? escapeHtml(String(ui.sheet.refundAmount)) : '')}" autocomplete="off"></div>
    <div class="form-label">分类</div>
    <div class="cat-grid ${kind === 'income' ? 'hidden' : ''}" data-kind="expense">${catOptions('expense')}</div>
    <div class="cat-grid income-grid ${kind === 'income' ? '' : 'hidden'}" data-kind="income">${catOptions('income')}</div>
    <div class="subcat-wrap" id="txSubWrap"><div class="form-label subcat-label">细分分类 <small>可选 · 对应原版「一级-二级」</small></div><div class="quick-chips subcat-chips" id="txSubcats" data-kind="${kind}">${subcatOptions(kind, selectedParent, tx?.subcategory || '')}</div></div>
    <div class="form-label">账户</div>
    <div class="quick-chips" id="txAccounts">${state.accounts.map(a => `<label class="quick-chip ${tx ? (tx.account === a.name ? 'active' : '') : (defaultAcc === a.name ? 'active' : '')}"><input type="radio" name="txAccount" value="${escapeHtml(a.name)}" ${tx ? (tx.account === a.name ? 'checked' : '') : (defaultAcc === a.name ? 'checked' : '')} style="display:none">${escapeHtml(a.icon || accountStyle(a.name).emoji)} ${escapeHtml(a.name)}</label>`).join('')}</div>
    <div class="field-row" style="margin-top:12px"><div style="flex:1;min-width:0"><div class="form-label" style="margin-top:0">备注</div><input class="field" name="note" type="text" maxlength="48" value="${tx ? escapeHtml(tx.note || '') : (linkedOrigin ? escapeHtml('退款：' + (linkedOrigin.note || linkedOrigin.category)) : '')}" placeholder="写点什么，方便以后想起来"></div></div>
    <div class="field-row" style="margin-top:8px"><div style="flex:1"><div class="form-label" style="margin-top:0">手续费（选填）</div><input class="field" name="fee" type="text" inputmode="decimal" placeholder="0.00" value="${tx && tx.fee ? tx.fee : ''}"></div><label class="v2-check"><input type="checkbox" name="excludeFromBudget" ${tx?.excludeFromBudget ? 'checked' : ''}> 不计入预算</label></div>
    <div id="txRefundWrap" class="${kind === 'income' ? '' : 'hidden'}"><label class="form-label">退款关联原消费 <small style="font-weight:500;color:#9299b0">选填 · 只对收入显示</small></label><select class="field" name="refundOf"><option value="">不关联 · 普通收入</option>${refundOptions}</select><div class="v2-hint">选择原支出后，这笔钱不算新收入，而是冲减原消费金额与原分类；可部分退款、可分多次退，累计不能超过原支出。</div></div>
    <div class="form-label">日期与账本</div>
    <div class="field-row"><input class="field" type="datetime-local" name="date" value="${escapeHtml(defaultDate)}" style="flex:1.3"><select class="field" name="ledger" style="flex:1">${state.ledgers.map(l => `<option value="${l.id}" ${l.id === defaultLedger ? 'selected' : ''}>${escapeHtml(l.emoji || '📒')} ${escapeHtml(l.name)}</option>`).join('')}</select></div>
    <button class="btn-primary" type="submit">${isEdit ? '保存修改' : '保存这一笔'}</button>
    ${isEdit && tx.type === 'expense' ? `<button class="btn-soft" type="button" data-action="v3-refund-start" data-id="${tx.id}">↩ 这笔消费发生退款 / 退货</button>` : ''}
    ${isEdit ? `<button class="btn-danger" type="button" data-action="ask-delete-tx" data-id="${tx.id}">删除这笔账单</button>` : ''}
  </form>`;
}

function parseAmount(v) { return Number(String(v || '').replace(/[,，¥￥\s元块]/g, '')); }

function submitTxForm(form) {
  const editId = ui.sheet?.editId;
  const existing = editId ? state.tx.find(t => t.id === editId) : null;
  const type = form.querySelector('input[name="txType"]:checked')?.value === 'income' ? 'income' : 'expense';
  const amount = parseAmount(form.querySelector('#txAmount').value);
  if (!Number.isFinite(amount) || amount <= 0) { toast('请输入大于 0 的金额'); return; }
  if (amount > 1e9) { toast('金额太大啦，检查一下有没有输错'); return; }
  const grid = form.querySelector(`.cat-grid[data-kind="${type}"]`);
  const cat = grid.querySelector('input[type="radio"]:checked')?.value || (type === 'income' ? '其他收入' : '其他支出');
  const subRaw = form.querySelector('input[name="txSubcategory"]:checked')?.value || '';
  const subcategory = categorySubs(cat, type).includes(subRaw) ? subRaw : '';
  const account = form.querySelector('input[name="txAccount"]:checked')?.value || state.accounts[0]?.name || '现金';
  const note = String(form.querySelector('input[name="note"]').value || '').trim().slice(0, 48) || cat;
  const dtRaw = form.querySelector('input[name="date"]').value;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dtRaw)) { toast('请选择有效的日期和时间'); return; }
  const date = dtRaw.slice(0, 16).replace('T', ' ');
  const ledger = form.querySelector('select[name="ledger"]').value || state.currentLedgerId;
  const feeRaw = parseAmount(form.querySelector('input[name="fee"]')?.value || '0'); const fee = Number.isFinite(feeRaw) && feeRaw > 0 ? round2(feeRaw) : 0; const excludeFromBudget = !!form.querySelector('input[name="excludeFromBudget"]')?.checked;
  let refundOf = type === 'income' ? String(form.querySelector('select[name="refundOf"]')?.value || '') : '';
  if (refundOf) { const origin = state.tx.find(t => t.id === refundOf && t.type === 'expense'); if (!origin) { toast('关联的原消费不存在，请重新选择'); return; } const already = state.tx.filter(t => t.type === 'income' && t.refundOf === refundOf && t.id !== editId).reduce((a, t) => a + Math.max(0, t.amount - (Number(t.fee) || 0)), 0); const originalTotal = origin.amount + (Number(origin.fee) || 0); const remaining = round2(originalTotal - already); const refundNet = round2(amount - fee); if (refundNet <= 0) { toast('退款金额扣手续费后必须大于 0'); return; } if (refundNet > remaining + 0.001) { toast(`这笔原消费最多还能退 ¥${fmtNum(Math.max(0, remaining))}，请检查退款金额`); return; } }
  const beforeCategory = existing?.category, beforeSubcategory = existing?.subcategory;
  if (existing) {
    Object.assign(existing, { type, amount: round2(amount), category: cat, subcategory, note, account, ledger, date, fee, excludeFromBudget, refundOf });
    toast('账单已更新');
  } else {
    state.tx.unshift({ id: uid('tx'), type, amount: round2(amount), category: cat, subcategory, note, account, ledger, date, fee, excludeFromBudget, refundOf, createdBy: 'manual' });
    toast('已记一笔，继续保持记账好习惯');
  }
  if (typeof rememberSmartCategory === 'function' && (!existing || beforeCategory !== cat || beforeSubcategory !== subcategory)) rememberSmartCategory(type, note, cat, subcategory);
  saveState();
  closeSheet();
  render();
}

function deleteTxSheetHtml() {
  const tx = state.tx.find(t => t.id === ui.sheet.editId);
  if (!tx) return '<div class="sheet-grip"></div><div class="sheet-title">账单已不存在</div>';
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">删除这笔账单？</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">「${escapeHtml(tx.note || tx.category)}」${tx.type === 'expense' ? '-' : '+'}¥${fmtNum(tx.amount)}，删除后统计和预算会一起重新计算。</div><button class="btn-danger" type="button" data-action="confirm-delete-tx" data-id="${tx.id}">确定删除</button><button class="btn-soft" type="button" data-action="close-sheet">再想想</button>`;
}
function confirmDeleteTx(id) {
  const linkedRefunds = state.tx.filter(t => t.type === 'income' && t.refundOf === id); if (linkedRefunds.length) { toast(`这笔消费有 ${linkedRefunds.length} 笔退款关联，请先编辑退款单取消关联`); return; }
  const i = state.tx.findIndex(t => t.id === id);
  if (i < 0) { closeSheet(); return; }
  const [tx] = state.tx.splice(i, 1);
  state.trash ||= [];
  state.trash.unshift({ ...tx, deletedAt: Date.now(), origin: 'tx' });
  if (state.trash.length > 300) state.trash.length = 300;
  saveState(); closeSheet(); render(); toast('已移入回收站，可在「我的 → 回收站」恢复');
}

/* ---------- Plus menu ---------- */
function plusSheetHtml() {
  const items = [
    ['manual', '📝', '手动记账', '自己填金额和分类', 'q-orange'],
    ['voice', '🎙️', '语音记账', '说一句就记好', 'q-pink'],
    ['photo', '📷', '拍票据识别', '让苏子读图记账', 'q-blue'],
    ['csv', '📥', '导入账单', 'CSV 批量导入去重', 'q-green'],
    ['budget', '🎯', '预算管理', '总预算与分类预算', 'q-orange'],
    ['goals', '🐷', '攒钱目标', '给想买的东西攒一笔', 'q-pink']
  ];
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">想怎么记？</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div>
  <div class="plus-grid">${items.map(([k, em, title, sub, cls]) => `<button class="action-row" type="button" data-action="plus" data-plus="${k}"><span class="action-ico ${cls}">${em}</span><span><span class="action-title" style="display:block">${title}</span><span class="action-sub" style="display:block">${sub}</span></span></button>`).join('')}</div>
  <div class="settings-hint" style="text-align:center;padding-top:12px">语音与拍照识别需要手机已安装语音服务；文字记账随时可用。</div>`;
}

/* ---------- Ledger sheet ---------- */
function ledgerSheetHtml() {
  const list = state.ledgers.map(l => `<button class="ledger-option" type="button" data-action="select-ledger" data-id="${l.id}"><span class="led-ico">${l.emoji || '📒'}</span><span>${escapeHtml(l.name)}</span>${l.id === state.currentLedgerId ? '<span class="check">✓</span>' : ''}</button>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">切换账本</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div>${list}
  <div class="ledger-new"><input class="field" id="newLedgerName" maxlength="12" placeholder="新账本名称，例如：旅行" autocomplete="off"><button type="button" data-action="create-ledger">新建账本</button></div>
  <div class="settings-hint">每个账本独立标记账单；首页和统计展示所有账本的合计，AI 记账默认写入当前账本。</div>`;
}
function selectLedger(id) {
  if (!state.ledgers.some(l => l.id === id)) return;
  state.currentLedgerId = id; saveState(); closeSheet(); render({ keepScroll: true }); toast(`已切换到「${ledgerName(id)}」`);
}
function createLedger() {
  const input = document.getElementById('newLedgerName');
  const name = String(input?.value || '').trim().slice(0, 12);
  if (!name) { toast('先给新账本起个名字'); return; }
  if (state.ledgers.some(l => l.name === name)) { toast('已经有同名账本啦'); return; }
  const l = { id: uid('led'), name, emoji: '📒' };
  state.ledgers.push(l); state.currentLedgerId = l.id; saveState(); renderSheet(); render({ keepScroll: true }); toast(`已新建并切换到「${name}」`);
}

/* ---------- Budget editor ---------- */
function budgetSheetHtml() {
  const b = state.budget;
  const rows = catsFor('expense').map(c => `<div style="display:flex;align-items:center;gap:9px;margin-top:7px"><span style="width:34px;height:34px;border-radius:11px;background:${c.bg};display:grid;place-items:center;font-size:18px;flex-shrink:0">${c.emoji}</span><span style="flex:0 0 66px;font-size:12.5px;color:#4f556e;font-weight:600">${c.name}</span><input class="field" style="height:40px;flex:1;border-radius:14px;font-family:var(--font-num)" type="text" inputmode="decimal" name="bcat_${c.name}" placeholder="0" value="${b.categories[c.name] ? b.categories[c.name] : ''}"></div>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${ui.sheet.preset === 'addcat' ? '添加分类预算' : '调整本月预算'}</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div>
  <div class="sheet-sub">留空的分类视为未设置；分类预算合计不能超过总预算，超支的分类会以暖色提醒。</div>
  <form id="budgetForm" autocomplete="off"><label class="form-label">本月总预算（元）</label><input class="field" style="font-family:var(--font-num);font-weight:700;font-size:17px" name="budgetTotal" type="text" inputmode="decimal" value="${b.total || ''}" placeholder="例如 4000">
  <div class="form-label" style="display:flex;justify-content:space-between">分类预算（选填）<span style="font-weight:500;color:#a5a7b9">单位：元</span></div>${rows}
  <button class="btn-primary" type="submit">保存预算</button></form>`;
}
function submitBudgetForm(form) {
  const total = parseAmount(form.querySelector('[name="budgetTotal"]').value);
  if (!Number.isFinite(total) || total <= 0) { toast('月预算要大于 0 哦'); return; }
  const cats = {};
  for (const c of catsFor('expense')) {
    const raw = String(form.querySelector(`[name="bcat_${c.name}"]`).value || '').trim();
    if (!raw) continue;
    const v = parseAmount(raw);
    if (!Number.isFinite(v) || v < 0) { toast(`「${c.name}」的预算金额无效`); return; }
    if (v > 0) cats[c.name] = round2(v);
  }
  const sum = Object.values(cats).reduce((a, b) => a + b, 0);
  if (sum > total + 0.005) { toast(`分类预算合计 ¥${fmtNum(sum)} 不能超过总预算 ¥${fmtNum(total)}`); return; }
  state.budget.total = round2(total); state.budget.categories = cats; state.budget.month = monthKey();
  saveState(); closeSheet(); render({ keepScroll: true }); toast('预算已更新，苏子会按新预算帮你盯着');
}

/* ---------- Category spending detail (tap a category card) ---------- */
function categoryDetailSheetHtml() {
  const name = ui.sheet.category;
  const meta = catMeta(name);
  const ym = state.budget.month || monthKey();
  const txs = state.tx.filter(t => t.type === 'expense' && t.category === name && t.date.startsWith(ym)).slice().sort((a, b) => b.date.localeCompare(a.date));
  const used = round2(txs.reduce((a, t) => a + t.amount, 0));
  const budget = Number(state.budget.categories?.[name]) || 0;
  const avg = txs.length ? used / txs.length : 0;
  const over = budget > 0 && used > budget + 0.005;
  const pct = budget > 0 ? used / budget * 100 : 0;
  const remain = round2(budget - used);
  const remainText = budget <= 0 ? '尚未设置该分类预算' : over ? `已超出预算 ¥${fmtNum(-remain)}` : `预算还剩 ¥${fmtNum(remain)} · 已用 ${Math.round(pct)}%`;
  const rows = txs.map(t => {
    const d = t.date.slice(0, 10);
    const dd = new Date(d + 'T12:00:00');
    return `<button class="tx-row" type="button" data-action="edit-tx" data-id="${t.id}">
      <span class="tx-ico" style="background:${meta.bg}">${meta.emoji}</span>
      <span class="tx-main"><span class="tx-title">${escapeHtml(t.note || t.category)}${t.subcategory ? ` <em class="tx-subtag">${escapeHtml(t.subcategory)}</em>` : ''}</span><span class="tx-sub">${dd.getMonth() + 1}月${dd.getDate()}日 ${escapeHtml(t.date.slice(11))} · ${escapeHtml(t.account)}${t.ledger !== state.currentLedgerId ? ` · ${escapeHtml(ledgerName(t.ledger))}` : ''}</span></span>
      <span class="tx-right"><span class="tx-amt expense">-¥${fmtNum(t.amount)}</span><span class="tx-time" style="display:block">点击可编辑</span></span>
    </button>`;
  }).join('');
  const subMap = {};
  for (const t of txs) { const k = t.subcategory || '未细分'; subMap[k] ||= { count: 0, sum: 0 }; subMap[k].count++; subMap[k].sum = round2(subMap[k].sum + t.amount); }
  const subBreakdown = Object.entries(subMap).sort((a, b) => b[1].sum - a[1].sum).map(([k, v]) => `<span class="cat-sub-pill"><b>${escapeHtml(k)}</b> ${v.count}笔 · ¥${fmtNum(v.sum)}</span>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${meta.emoji} ${escapeHtml(name)} · 支出明细</div><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">×</button></div>
  <div class="sheet-sub">${monthLabel(ym)} · 这里只统计真实账单中分类为「${escapeHtml(name)}」的支出。</div>
  <div class="cat-detail-hero" style="background:linear-gradient(135deg, ${meta.bg} 0%, #f5f2ff 62%, #fff6ef 100%)">
    <div class="cat-detail-top"><span class="cat-detail-icon" style="background:rgba(255,255,255,.72)">${meta.emoji}</span><span class="cat-detail-name">${escapeHtml(name)}</span><span class="cat-detail-count">${txs.length} 笔</span></div>
    <div class="cat-detail-label">本月已花</div>
    <div class="cat-detail-amount">¥${fmtNum(used)}</div>
    <div class="cat-detail-mini"><span>平均每笔 <b>¥${fmtNum(avg)}</b></span><span>${txs.length ? `最大一笔 <b>¥${fmtNum(Math.max(...txs.map(t => t.amount)))}</b>` : '本月暂无支出'}</span></div>
    ${budget > 0 ? `<div class="cat-budget-bar" style="margin-top:11px;background:rgba(255,255,255,.7)"><i class="${over ? 'over' : ''}" style="width:${Math.min(100, pct)}%"></i></div>` : ''}
    <div class="cat-detail-budget ${over ? 'over' : ''}">${budget > 0 ? `分类预算 ¥${fmtNum(budget)} · ${remainText}` : remainText}</div>
  </div>
  ${txs.length ? `<div class="cat-sub-breakdown"><div class="cat-sub-title">细分小计</div><div class="cat-sub-pills">${subBreakdown}</div></div>` : ''}
  <div class="section-title-row" style="margin:16px 3px 9px"><span class="section-title" style="font-size:13px">每一笔花在哪（${txs.length} 笔）</span><span class="section-sub">合计 ¥${fmtNum(used)}</span></div>
  ${txs.length ? `<div class="bill-group-card" style="margin-bottom:4px">${rows}</div>` : `<div class="empty" style="padding:24px 10px"><img src="img/suzi-icon.png" alt="">本月「${escapeHtml(name)}」还没有支出记录</div>`}
  <button class="btn-primary" type="button" data-action="edit-category-budget" data-category="${escapeHtml(name)}">${budget > 0 ? `调整「${escapeHtml(name)}」预算` : `给「${escapeHtml(name)}」设置预算`}</button>
  <button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}

/* ---------- Single category budget editor ---------- */
function categoryBudgetAllowance(name) {
  const total = Number(state.budget.total) || 0;
  const others = Object.entries(state.budget.categories || {}).filter(([k]) => k !== name).reduce((a, [, v]) => a + Number(v || 0), 0);
  return { total: round2(total), others: round2(others), max: round2(Math.max(0, total - others)) };
}
function catBudgetSheetHtml() {
  const name = ui.sheet.category;
  const meta = catMeta(name);
  const ym = state.budget.month || monthKey();
  const used = round2(summarize(ym).byCat[name] || 0);
  const current = Number(state.budget.categories?.[name]) || 0;
  const allow = categoryBudgetAllowance(name);
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${meta.emoji} ${escapeHtml(name)} · 分类预算</div><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">×</button></div>
  <div class="sheet-sub">本月已用 <b style="color:#2f354d">¥${fmtNum(used)}</b>，当前预算 <b style="color:#2f354d">¥${fmtNum(current)}</b>${current > 0 ? `（已用 ${Math.round(used / current * 100)}%）` : ''}。修改额度只会影响这个分类，其他分类和总预算保持不变。</div>
  <form id="categoryBudgetForm" autocomplete="off"><input type="hidden" name="category" value="${escapeHtml(name)}">
  <label class="form-label">${escapeHtml(name)}每月预算额度（元）</label>
  <input class="field" style="font-family:var(--font-num);font-weight:750;font-size:19px" name="categoryBudget" type="text" inputmode="decimal" value="${current || ''}" placeholder="输入新的预算金额">
  <div class="settings-hint">本月总预算 ¥${fmtNum(allow.total)}，其余分类已分配 ¥${fmtNum(allow.others)}，本分类最高可设 ¥${fmtNum(allow.max)}。保存后预算进度会立即按真实账单重算。</div>
  <button class="btn-primary" type="submit">保存分类预算</button></form>
  ${current > 0 ? `<button class="btn-danger" type="button" data-action="clear-category-budget" data-category="${escapeHtml(name)}">取消这个分类的预算</button>` : ''}
  <button class="btn-soft" type="button" data-action="close-sheet">先不改</button>`;
}
function submitCategoryBudgetForm(form) {
  const name = ui.sheet?.category;
  if (!name) return;
  const raw = String(form.querySelector('[name="categoryBudget"]').value || '').trim();
  const val = parseAmount(raw);
  if (!raw || !Number.isFinite(val) || val <= 0) { toast('请输入大于 0 的分类预算金额'); return; }
  const allow = categoryBudgetAllowance(name);
  if (val > allow.max + 0.005) { toast(`其余分类已分配 ¥${fmtNum(allow.others)}，「${name}」最高可设 ¥${fmtNum(allow.max)}`); return; }
  state.budget.categories ||= {};
  state.budget.categories[name] = round2(val);
  state.budget.month = monthKey();
  saveState(); closeSheet(); render({ keepScroll: true });
  toast(`「${name}」预算已调整为 ¥${fmtNum(val)}`);
}
function clearCategoryBudget(name) {
  if (!name || !state.budget.categories) return;
  delete state.budget.categories[name];
  saveState(); closeSheet(); render({ keepScroll: true });
  toast(`已取消「${name}」的分类预算，额度释放给其他分类`);
}

/* ---------- Dynamic daily budget detail (tap a day cell) ---------- */
function dailyDetailSheetHtml() {
  const date = ui.sheet.date;
  const d = new Date(date + 'T12:00:00');
  const ym = state.budget.month || monthKey();
  const days = daysInMonth(ym);
  const total = Number(state.budget.total) || 0;
  const base = total > 0 ? total / days : 0;
  const txs = state.tx.filter(t => t.date.startsWith(date)).slice().sort((a, b) => b.date.localeCompare(a.date));
  const spent = round2(txs.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0));
  const income = round2(txs.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0));
  const diff = round2(spent - base);
  const over = total > 0 && diff > 0.005;
  const isFuture = date > dateKey(new Date());
  const rows = txs.map(t => {
    const meta = catMeta(t.category, t.type); const inc = t.type === 'income';
    return `<button class="tx-row" type="button" data-action="edit-tx" data-id="${t.id}"><span class="tx-ico" style="background:${meta.bg}">${meta.emoji}</span><span class="tx-main"><span class="tx-title">${escapeHtml(t.note || t.category)}</span><span class="tx-sub">${escapeHtml(categoryPath(t))} · ${escapeHtml(t.account)}</span></span><span class="tx-right"><span class="tx-amt ${inc ? 'income' : 'expense'}">${inc ? '+' : '-'}¥${fmtNum(t.amount)}</span><span class="tx-time" style="display:block">${escapeHtml(t.date.slice(11))}</span></span></button>`;
  }).join('');
  let compareText;
  if (total <= 0) compareText = '本月还没有设置总预算，先在预算管理里设置总预算。';
  else if (diff > 0.005) compareText = `比日均基准多花 ¥${fmtNum(diff)}${over ? '，这一天超出了日均预算' : ''}。`;
  else if (diff < -0.005) compareText = `比日均基准少花 ¥${fmtNum(-diff)}。`;
  else compareText = '当天支出与日均基准持平。';
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">${d.getMonth() + 1}月${d.getDate()}日 · ${weekdayCn(date)}</div><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">×</button></div>
  <div class="sheet-sub">动态日预算明细 · ${isFuture ? '这一天还没到，下面是当前账本的记录。' : '按本月总预算平均分配到每一天。'}</div>
  <div class="settings-status ${over ? 'error' : 'online'}" style="line-height:1.9">
    <div style="display:flex;justify-content:space-between"><span>每日预算基准</span><b>¥${fmtNum(base)}</b></div>
    <div style="display:flex;justify-content:space-between"><span>当天实际支出</span><b style="${spent > 0 ? 'color:#e86848' : ''}">¥${fmtNum(spent)}</b></div>
    <div style="display:flex;justify-content:space-between"><span>当天收入</span><b style="color:#e99654">+¥${fmtNum(income)}</b></div>
    <div style="display:flex;justify-content:space-between"><span>相对日均基准</span><b style="color:${over ? '#e85858' : diff < -0.005 ? '#1c9d78' : '#3f4a67'}">${diff > 0 ? '+' : diff < 0 ? '-' : ''}¥${fmtNum(Math.abs(diff))}</b></div>
  </div>
  <div class="settings-hint" style="margin:-2px 3px 12px;color:#727891">${compareText} 这里的“基准”是总预算 ÷ 当月天数；每日实际花销按真实账单实时汇总。</div>
  <div class="section-title-row" style="margin:4px 3px 9px"><span class="section-title" style="font-size:13px">当天账单（${txs.length} 笔）</span><span class="section-sub">${spent > 0 ? `支出 ¥${fmtNum(spent)}` : '暂无支出'}</span></div>
  ${txs.length ? `<div class="bill-group-card" style="margin-bottom:4px">${rows}</div>` : `<div class="empty" style="padding:22px 10px"><img src="img/suzi-icon.png" alt="">这一天还没有账单记录</div>`}
  <button class="btn-primary" type="button" data-action="open-day-bills" data-date="${date}">查看当天完整账单</button>
  <button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}

/* ---------- Monthly CSV export sheet ---------- */
function exportSheetHtml() {
  const ym = /^\d{4}-\d{2}$/.test(String(ui.sheet.month || '')) ? ui.sheet.month : monthKey();
  const sum = summarize(ym);
  const count = sum.expCount + sum.incCount;
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">导出账单</div><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">×</button></div>
  <div class="sheet-sub">完全在手机本地生成 CSV 文件，不联网、不调用 AI、不上传账本。保存位置由你选择，可发给微信文件传输助手或存到 WPS / Excel 打开。</div>
  <form id="exportForm" autocomplete="off"><label class="form-label">选择要导出的月份</label><input class="field" type="month" name="exportMonth" value="${escapeHtml(ym)}">
  <div class="settings-status online" style="margin-top:12px;line-height:1.9">
    <div style="display:flex;justify-content:space-between"><b>${monthLabel(ym)}账单</b><span>${count} 笔</span></div>
    <div style="display:flex;justify-content:space-between"><span>支出合计</span><b style="color:#246bff">¥${fmtNum(sum.expense)}</b></div>
    <div style="display:flex;justify-content:space-between"><span>收入合计</span><b style="color:#e99654">+¥${fmtNum(sum.income)}</b></div>
  </div>
  <div class="settings-hint" style="margin-top:10px;line-height:1.75">导出列：日期、类型、金额、分类、子分类、备注、支付方式、账本、记录来源。<br>文件为 UTF-8（带 BOM）的 .csv，用 Excel / WPS 直接打开中文不乱码；同一文件也可再导入本 App，重复账单会自动跳过。</div>
  <button class="btn-primary" type="submit">${count ? `导出 ${count} 笔为 CSV 文件` : '这个月还没有账单'}</button></form>
  <button class="btn-soft" type="button" data-action="v2-export-xlsx" data-month="${escapeHtml(ym)}">同时导出 Excel 工作簿（.xlsx）</button>
  <button class="btn-soft" type="button" data-action="close-sheet">关闭</button>`;
}
async function submitExportForm(form) {
  const ym = String(form.querySelector('[name="exportMonth"]').value || '');
  if (!/^\d{4}-\d{2}$/.test(ym)) { toast('请选择要导出的月份'); return; }
  ui.sheet.month = ym;
  const r = await exportMonthBills(ym);
  if (r && r.ok) closeSheet();
}

/* ---------- Goal editor ---------- */
const GOAL_PRESETS = {
  emergency: { title: '先存一笔应急金', target: 3000, saved: 0, emoji: '🏦', kind: 'save', tip: '每周存 ¥100，30 周攒下 3,000 元应急金。' },
  coffee: { title: '这个月咖啡奶茶少一点', target: 200, saved: 0, emoji: '☕', kind: 'limit', tip: '每周给自己 ¥50 的快乐额度，超了就换一天自制咖啡～' }
};
const GOAL_EMOJIS = ['🎯', '📱', '💻', '✈️', '🏠', '🚗', '📷', '🐱', '🏦', '☕', '🎁', '💍'];
function goalSheetHtml() {
  const p = ui.sheet.preset && GOAL_PRESETS[ui.sheet.preset] ? GOAL_PRESETS[ui.sheet.preset] : {};
  const emoji = ui.sheet.emoji || p.emoji || '🎯';
  const kind = p.kind || 'save';
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">新建攒钱目标</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div>
  <div class="sheet-sub">${kind === 'limit' ? '这是一个限额目标：把「已花」控制在上限以内。' : '给想买的东西或想存下的钱设一个数字，苏子会陪你一点点靠近。'}</div>
  <form id="goalForm" autocomplete="off"><label class="form-label">选个图标</label><div class="emoji-picker">${GOAL_EMOJIS.map(e => `<button type="button" class="emoji-opt ${e === emoji ? 'active' : ''}" data-action="emoji-opt" data-emoji="${e}">${e}</button>`).join('')}</div>
  <label class="form-label">目标名称</label><input class="field" name="goalTitle" maxlength="24" placeholder="例如：攒钱买新手机" value="${escapeHtml(p.title || '')}">
  <div class="field-row"><div style="flex:1"><label class="form-label">${kind === 'limit' ? '预算上限' : '目标金额'}（元）</label><input class="field" style="font-family:var(--font-num)" name="goalTarget" type="text" inputmode="decimal" placeholder="6000" value="${p.target || ''}"></div><div style="flex:1"><label class="form-label">${kind === 'limit' ? '已花' : '已攒'}（元）</label><input class="field" style="font-family:var(--font-num)" name="goalSaved" type="text" inputmode="decimal" placeholder="0" value="${p.saved || ''}"></div></div>
  ${kind === 'limit' ? '' : `<label class="form-label">自动跟踪方式</label><select class="field" name="goalAuto" id="goalAutoSelect"><option value="manual">手动记录（默认）</option><option value="account">跟随账户余额自动更新</option><option value="monthly">每月固定存一笔，自动累计</option></select><div id="goalAutoAccountWrap" class="hidden"><label class="form-label">绑定哪个账户</label><select class="field" name="goalAccount">${state.accounts.map(a => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.icon || '')} ${escapeHtml(a.name)} · 当前 ¥${fmtNum(a.balance)}</option>`).join('')}</select><div class="v2-hint">此目标已攒金额将实时等于该账户当前余额（负数按0计）；账户随账单自动涨跌，目标进度也自动更新，剩余=目标−账户余额。</div></div><div id="goalAutoMonthlyWrap" class="hidden"><div class="field-row"><div style="flex:1"><label class="form-label">每月自动存（元）</label><input class="field" name="goalMonthly" type="text" inputmode="decimal" placeholder="500"></div><div style="flex:1"><label class="form-label">开始月份</label><input class="field" name="goalStartMonth" type="month" value="${monthKey()}"></div></div><div class="v2-hint">上面的「已攒」作为起始本金；从开始月份的下一个月起，每经过一个自然月自动累计一笔，无需手动更新。例如起始500、每月存500，过2个月已攒自动变1500。</div></div>`}
  <button class="btn-primary" type="submit">开始跟进</button></form>`;
}
function submitGoalForm(form) {
  const title = String(form.querySelector('[name="goalTitle"]').value || '').trim().slice(0, 24);
  if (!title) { toast('先给目标起个名字吧'); return; }
  const target = parseAmount(form.querySelector('[name="goalTarget"]').value);
  if (!Number.isFinite(target) || target <= 0) { toast('目标金额要大于 0 哦'); return; }
  const rawSaved = String(form.querySelector('[name="goalSaved"]').value || '').trim();
  const saved = rawSaved ? parseAmount(rawSaved) : 0;
  if (!Number.isFinite(saved) || saved < 0) { toast('已攒金额需要是不小于 0 的数字'); return; }
  const emoji = ui.sheet.emoji || (ui.sheet.preset && GOAL_PRESETS[ui.sheet.preset]?.emoji) || '🎯';
  const preset = ui.sheet.preset && GOAL_PRESETS[ui.sheet.preset];
  const goalKind = preset?.kind || 'save'; let auto = null; const autoMode = form.querySelector('[name="goalAuto"]')?.value || 'manual';
  if (goalKind === 'save' && autoMode === 'account') { const account = form.querySelector('[name="goalAccount"]')?.value || ''; if (!state.accounts.some(a => a.name === account)) { toast('请选择要绑定的账户'); return; } auto = { type: 'account', account }; }
  else if (goalKind === 'save' && autoMode === 'monthly') { const monthly = parseAmount(form.querySelector('[name="goalMonthly"]')?.value || ''); const startMonth = form.querySelector('[name="goalStartMonth"]')?.value || monthKey(); if (!Number.isFinite(monthly) || monthly <= 0) { toast('请输入大于0的每月存款金额'); return; } if (!/^\d{4}-\d{2}$/.test(startMonth)) { toast('请选择有效的开始月份'); return; } auto = { type: 'monthly', amount: round2(monthly), startMonth }; }
  const goal = { id: uid('goal'), title, emoji, kind: goalKind, target: round2(target), saved: round2(saved), auto, tip: preset?.tip || (preset?.kind === 'limit' ? '每花一笔都看一眼剩余额度，守住它就很棒。' : '每周存一点，目标会越来越近。'), createdAt: Date.now() };
  state.goals.unshift(goal); saveState(); closeSheet(); render({ keepScroll: true }); toast('新目标已开始跟进，加油！');
}

/* ---------- Asset balance editor ---------- */
function assetSheetHtml() {
  const acc = state.accounts.find(a => a.id === ui.sheet.accountId);
  if (!acc) return '<div class="sheet-grip"></div><div class="sheet-title">账户不存在</div>';
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">调整「${escapeHtml(acc.name)}」余额</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">填入这个账户当前实际剩下的钱；花呗、信用卡等欠款请填负数。保存后会反推新的期初余额，以后新增/修改/删除账单会自动增减这个账户余额。当前账单累计影响 ¥${v2Esc(fmtNum(v2AccountNetFlow(acc.name)))}。</div><form id="assetForm" autocomplete="off"><label class="form-label">当前余额（元）</label><input class="field" style="font-family:var(--font-num);font-size:20px;font-weight:700" name="accountBalance" type="text" inputmode="decimal" value="${acc.balance}" placeholder="0.00"><button class="btn-primary" type="submit">保存余额</button></form>`;
}
function submitAssetForm(form) {
  const acc = state.accounts.find(a => a.id === ui.sheet.accountId);
  if (!acc) return;
  const val = parseAmount(form.querySelector('[name="accountBalance"]').value);
  if (!Number.isFinite(val) || Math.abs(val) > 1e12) { toast('请输入有效的余额数字'); return; }
  acc.openingBalance = round2(val - v2AccountNetFlow(acc.name)); acc.balance = round2(val); saveState(); closeSheet(); render({ keepScroll: true }); toast(`「${acc.name}」余额已更新，后续账单会自动联动`);
}

/* ---------- AI engine settings ---------- */
function settingsSheetHtml() {
  const s = state.settings;
  const models = bridge.models && bridge.models.length ? bridge.models : FALLBACK_MODELS;
  const hasCur = models.some(m => m.id === s.model);
  const opts = models.map(m => `<option value="${escapeHtml(m.id)}" ${m.id === s.model ? 'selected' : ''}>${escapeHtml(m.name || m.id)}</option>`).join('') + (!hasCur && s.model ? `<option value="${escapeHtml(s.model)}" selected>${escapeHtml(s.model)}</option>` : '');
  const mode = direct.available ? (s.aiMode === 'bridge' ? 'bridge' : 'direct') : 'bridge';
  const expiry = (() => { const d = new Date(direct.accessExpiresAt); return isNaN(d.getTime()) ? '未知' : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; })();
  let statusText;
  let statusCls = '';
  if (mode === 'direct') {
    if (!direct.available) statusText = '<b>浏览器预览模式</b><br>手机 APK 内才包含原生直连引擎；当前预览走电脑桥接。';
    else if (ui.sheet.testing) statusText = '<b>正在检查直连状态…</b>';
    else if (direct.configured && direct.valid) {
      statusCls = 'online';
      statusText = `<b>LegacyAI 手机直连已就绪</b><br>手机直接用 HTTPS 访问 LegacyAI 模型网关（与 dsh-connect-legacyai 同一上游协议），电脑无需开机。当前登录态有效至 ${expiry}，过期前会自动续期。`;
    } else {
      statusCls = 'error';
      statusText = '<b>手机直连登录态已过期</b><br>请在电脑上重新登录 LegacyAI，运行 tools/provision-direct.mjs 生成新会话并重装 APK。期间仍可使用本地规则记账。';
    }
  } else {
    if (ui.sheet.testing) statusText = '<b>正在测试连接…</b><br>正在读取 LegacyAI 登录态和模型目录';
    else if (bridge.status === 'online') { statusCls = 'online'; statusText = `<b>电脑桥接已连接</b><br>登录态正常 · 共 ${bridge.models.length} 个模型可选 · 请求经电脑上的 dsh-connect-legacyai shim 转发。`; }
    else if (bridge.status === 'unauthorized') { statusCls = 'error'; statusText = '<b>Token 无效</b><br>请填写电脑端 bridge/token.txt 里的最新 Token，再点「测试并保存」。'; }
    else if (bridge.status === 'signed-out') { statusCls = 'error'; statusText = '<b>LegacyAI 未登录</b><br>请先在这台电脑上打开并登录 LegacyAI 桌面端，然后重试。'; }
    else if (bridge.status === 'error') { statusCls = 'error'; statusText = '<b>连接异常</b><br>电脑端桥接已响应，但上游暂时不可用，稍后再试。'; }
    else if (!s.bridgeToken) statusText = '<b>尚未配置桥接</b><br>在电脑上运行 bridge/server.mjs，把屏幕打印的地址和 Token 填到这里。';
    else statusText = '<b>未连接到电脑桥接</b><br>请确认手机和电脑在同一 Wi-Fi，且电脑端 bridge/server.mjs 正在运行；或把连接方式切回「手机直连」。';
  }
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">AI 引擎 · LegacyAI</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div>
  <div class="sheet-sub">沿用 dsh-connect-legacyai 的模型通道：手机直连模式把该插件的 LegacyAI 上游请求协议移植到手机原生层，用你自己账号的登录态直接访问云端模型，电脑可以关机。</div>
  <div class="settings-status ${statusCls}" id="settingsStatus">${statusText}</div>
  <form id="settingsForm" autocomplete="off">
  ${direct.available ? `<label class="form-label">连接方式</label><select class="field model-select" name="aiMode" id="aiModeSelect"><option value="direct" ${mode === 'direct' ? 'selected' : ''}>📱 手机直连 LegacyAI（电脑无需开机）</option><option value="bridge" ${mode === 'bridge' ? 'selected' : ''}>💻 电脑局域网桥接（备用 / 调试）</option></select>` : ''}
  <label class="form-label">对话模型</label><select class="field model-select" name="model">${opts}</select>
  <div id="bridgeFields" class="${mode === 'bridge' ? '' : 'hidden'}">
    <label class="form-label">桥接地址（电脑桥接时使用）</label><input class="field" id="setUrl" name="bridgeUrl" type="url" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="http://192.168.1.10:8787" value="${escapeHtml(s.bridgeUrl)}">
    <div class="settings-hint">安卓模拟器可填 http://10.0.2.2:8787；真机请填电脑的局域网 IP。手机直连模式不需要填写。</div>
    <label class="form-label">桥接 Token（电脑桥接时使用）</label><input class="field" id="setToken" name="bridgeToken" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="粘贴电脑端打印的 Bridge token" value="${escapeHtml(s.bridgeToken)}">
  </div>
  <button class="btn-primary" type="submit" ${ui.sheet.testing ? 'disabled' : ''}>${ui.sheet.testing ? '正在测试连接…' : (mode === 'direct' ? '保存设置' : '测试并保存')}</button></form>
  <button class="btn-soft" type="button" data-action="close-sheet">稍后再说</button>`;
}
async function submitSettingsForm(form) {
  const mode = form.querySelector('[name="aiMode"]')?.value || (direct.available ? (state.settings.aiMode || 'direct') : 'bridge');
  const model = form.querySelector('[name="model"]').value;
  state.settings.aiMode = mode; state.settings.model = model;
  if (mode === 'direct') {
    saveState(); refreshDirectStatus(); render({ keepScroll: true });
    toast(direct.valid ? '已启用手机直连 LegacyAI，电脑可以关机' : '直连登录态已过期，请重新生成直连会话');
    return;
  }
  const url = String(form.querySelector('[name="bridgeUrl"]').value || '').trim().replace(/\/+$/, '');
  const token = String(form.querySelector('[name="bridgeToken"]').value || '').trim();
  if (!/^https?:\/\//i.test(url)) { toast('桥接地址需要以 http:// 或 https:// 开头'); return; }
  state.settings.bridgeUrl = url; state.settings.bridgeToken = token;
  saveState();
  ui.sheet.testing = true; renderSheet();
  await checkBridge({ force: true });
  ui.sheet.testing = false; renderSheet(); render({ keepScroll: true });
  if (bridge.status === 'online') toast('电脑桥接已连接，可以开始问苏子了');
  else if (bridge.status === 'unauthorized') toast('Token 不正确，请核对电脑端的桥接 Token');
  else toast('暂未连上桥接，请检查地址和 Wi-Fi');
}
