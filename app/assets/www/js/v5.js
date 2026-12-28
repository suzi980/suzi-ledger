/* 苏子记账 v5 · M12 储蓄目标自动跟踪 */
function goalEffective(g) {
  if (!g || !g.auto) return { saved: round2(Number(g?.saved) || 0), note: '' };
  if (g.auto.type === 'account') { const acc = state.accounts.find(a => a.name === g.auto.account); const saved = acc ? round2(Math.max(0, Number(acc.balance) || 0)) : 0; const remain = Math.max(0, round2(g.target - saved)); return { saved, note: `跟随「${g.auto.account}」余额自动更新` }; }
  if (g.auto.type === 'monthly') { const now = new Date(); const [sy, sm] = String(g.auto.startMonth || monthKey()).split('-').map(Number); const months = Math.max(0, (now.getFullYear() - sy) * 12 + (now.getMonth() + 1 - sm)); const saved = round2((Number(g.saved) || 0) + (Number(g.auto.amount) || 0) * months); const remain = Math.max(0, round2(g.target - saved)); let note = `每月自动存 ¥${fmtNum(g.auto.amount)} · 已累计 ${months} 期`; if (remain > 0 && g.auto.amount > 0) { const more = Math.ceil(remain / g.auto.amount); const d = new Date(now.getFullYear(), now.getMonth() + more, 1); note += ` · 预计 ${d.getFullYear()}年${d.getMonth() + 1}月达成`; } return { saved, note }; }
  return { saved: round2(Number(g.saved) || 0), note: '' };
}
document.addEventListener('change', (e) => {
  if (!e.target || e.target.id !== 'goalAutoSelect') return; const mode = e.target.value;
  document.getElementById('goalAutoAccountWrap')?.classList.toggle('hidden', mode !== 'account');
  document.getElementById('goalAutoMonthlyWrap')?.classList.toggle('hidden', mode !== 'monthly');
});

/* ---------------- M14 · 分期计划 ---------------- */
function v5InstPart(plan, i, kind) {
  const total = round2(kind === 'fee' ? Number(plan.totalFee) || 0 : Number(plan.totalPrincipal) || 0); const n = Number(plan.periods) || 1;
  const each = round2(total / n); return i < n ? each : round2(total - each * (n - 1));
}
function v5InstDue(plan, i) {
  const [y, m, d] = String(plan.startDate).split('-').map(Number); const first = new Date(y, m - 1 + (i - 1), 1); const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(); return `${first.getFullYear()}-${pad2(first.getMonth() + 1)}-${pad2(Math.min(d || 1, last))}`;
}
function v5ProcessInstallments(asOf = new Date(), onlyPlanId = '', payoffAll = false) {
  let made = 0; const today = v2DateKey(asOf); state.installments ||= [];
  for (const p of state.installments) { if (onlyPlanId && p.id !== onlyPlanId) continue; p.posted ||= []; if (p.earlySettledAt) continue;
    for (let i = 1; i <= p.periods; i++) { if (p.posted.includes(i)) continue; const due = v5InstDue(p, i); if (!payoffAll && due > today) continue; const principal = v5InstPart(p, i, 'principal'), fee = v5InstPart(p, i, 'fee'); const date = payoffAll && due > today ? today : due;
      state.tx.unshift({ id: uid('insttx'), date: `${date} 09:00`, type: 'expense', amount: principal, fee, category: p.category, subcategory: p.subcategory || '', note: `${p.title} · 第${i}/${p.periods}期${payoffAll && due > today ? '（提前结清）' : ''}`.slice(0, 48), account: p.account, ledger: state.currentLedgerId || 'l_total', excludeFromBudget: false, createdBy: 'installment', installmentPlanId: p.id, installmentNo: i, installmentTotal: p.periods }); p.posted.push(i); made++; }
  }
  return made;
}
function v5InstallmentsSheetHtml() {
  const plans = state.installments || []; const cards = plans.map(p => { p.posted ||= []; const posted = p.posted.length; const remain = p.periods - posted; const total = round2(p.totalPrincipal + p.totalFee); const paidP = p.posted.reduce((a, i) => a + v5InstPart(p, i, 'principal'), 0), paidF = p.posted.reduce((a, i) => a + v5InstPart(p, i, 'fee'), 0); const pct = p.periods ? posted / p.periods * 100 : 0; const meta = catMeta(p.category); const rows = Array.from({ length: p.periods }, (_, k) => { const i = k + 1, done = p.posted.includes(i); return `<div class="v5-inst-row ${done ? 'done' : ''}"><span class="v5-inst-dot">${done ? '✓' : i}</span><span class="v5-inst-row-main"><b>第 ${i} 期 · ${v5InstDue(p, i)}</b><small>本金 ¥${fmtNum(v5InstPart(p, i, 'principal'))} + 手续费 ¥${fmtNum(v5InstPart(p, i, 'fee'))}</small></span><strong>¥${fmtNum(round2(v5InstPart(p, i, 'principal') + v5InstPart(p, i, 'fee')))}</strong><em>${done ? '已入账' : '待还'}</em></div>`; }).join(''); return `<article class="v5-inst-card"><div class="v5-inst-head"><span class="v5-inst-ico" style="background:${meta.bg}">${meta.emoji}</span><div class="v5-inst-title"><b>${v2Esc(p.title)}</b><small>${v2Esc(p.account)} · ${v2Esc(p.category)}${p.subcategory ? '-' + v2Esc(p.subcategory) : ''} · 首期 ${p.startDate}</small></div><span class="v5-inst-status ${remain ? '' : 'done'}">${remain ? `剩余 ${remain} 期` : '已结清 ✓'}</span></div><div class="v5-inst-nums"><div><small>总本金</small><b>¥${fmtNum(p.totalPrincipal)}</b></div><div><small>总手续费</small><b>¥${fmtNum(p.totalFee)}</b></div><div><small>总还款</small><b>¥${fmtNum(total)}</b></div><div><small>每期约</small><b>¥${fmtNum(total / p.periods)}</b></div></div><div class="v5-inst-progress"><i style="width:${pct}%"></i></div><div class="v5-inst-paid"><span>已还 <b>${posted}/${p.periods}</b> 期 · 本金 ¥${fmtNum(paidP)} + 手续费 ¥${fmtNum(paidF)}</span><span>剩余 <b>${remain}</b> 期 · 待还 ¥${fmtNum(round2(total - paidP - paidF))}</span></div><details class="v5-inst-details"><summary>查看每期还款计划</summary><div class="v5-inst-rows">${rows}</div></details><div class="v5-inst-actions">${remain ? `<button type="button" class="btn-soft" data-action="v5-inst-payoff" data-id="${p.id}">提前结清剩余 ${remain} 期</button>` : ''}<button type="button" class="v5-inst-delete" data-action="v5-inst-delete" data-id="${p.id}">删除计划记录</button></div></article>`; }).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">💳 分期计划</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">把一笔大额消费拆成多期：设定总本金、总手续费、期数、首期还款日与付款账户。到期的每一期会自动生成一笔「分期入账」账单（本金记金额、手续费单列），并自动扣减账户余额；未到期的只显示在计划里，不会提前算支出。</div><button class="btn-primary" type="button" data-action="v5-inst-new">＋ 新建分期计划</button>${cards ? `<div class="v5-inst-list">${cards}</div>` : '<div class="v2-hint" style="text-align:center;padding:20px 4px">还没有分期计划。例如：手机¥3000分6期，总手续费¥180，每月还本金¥500+手续费¥30。</div>'}<div class="v2-hint">每期本金=总本金÷期数，除不尽时最后一期补齐尾差；手续费同样按期均摊、最后一期补尾差。提前结清会把剩余各期本金与手续费按今天一次性入账，不减免手续费。</div>`;
}
function v5InstFormHtml() {
  const accs = state.accounts.map(a => a.name); const defaultAcc = accs.includes(state.settings?.quickAccount) ? state.settings.quickAccount : (accs[0] || '微信'); const cats = catsFor('expense'); const now = new Date(); const next = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return `<div class="sheet-grip"></div><div class="sheet-head"><button class="v2-back-inline" type="button" data-action="v5-inst-back">‹</button><div class="sheet-title" style="flex:1">新建分期计划</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">例如买手机总本金¥3000，总手续费¥180，分6期：每期本金¥500、手续费¥30，总计每期¥530。到期会自动入账，不需手动记每期。</div><form id="v5InstForm" autocomplete="off"><label class="form-label">分期名称</label><input class="field" name="title" maxlength="24" required placeholder="例如：新手机分期"><div class="field-row" style="margin-top:9px"><div style="flex:1"><label class="form-label">总本金（元）</label><input class="field" name="principal" type="text" inputmode="decimal" required placeholder="3000"></div><div style="flex:1"><label class="form-label">总手续费（元）</label><input class="field" name="fee" type="text" inputmode="decimal" placeholder="0"></div></div><div class="field-row" style="margin-top:9px"><div style="flex:1"><label class="form-label">期数（2–60）</label><input class="field" name="periods" type="number" min="2" max="60" step="1" required placeholder="6"></div><div style="flex:1"><label class="form-label">首期还款日</label><input class="field" name="startDate" type="date" required value="${v2DateKey(next)}"></div></div><label class="form-label">还款账户</label><select class="field" name="account">${accs.map(a => `<option value="${v2Esc(a)}" ${a === defaultAcc ? 'selected' : ''}>${v2Esc(a)}</option>`).join('')}</select><label class="form-label">消费分类</label><select class="field" name="category" id="v5InstCategory">${cats.map(c => `<option value="${v2Esc(c.name)}" ${c.name === '购物' ? 'selected' : ''}>${c.emoji} ${v2Esc(c.name)}</option>`).join('')}</select><label class="form-label">二级分类（选填）</label><select class="field" name="subcategory" id="v5InstSub">${['', ...categorySubs('购物', 'expense')].map(x => `<option value="${v2Esc(x)}">${x ? v2Esc(x) : '不细分'}</option>`).join('')}</select><div class="v2-hint">首期还款日可以选今天或过去日期（补录已有分期），到期未记的期数会立刻自动补记；未来期数等日期到了、打开 App 时自动入账。</div><button class="btn-primary" type="submit">保存并生成到期账单</button></form>`;
}
function v5SubmitInstallment(form) {
  const get = n => String(form.querySelector(`[name="${n}"]`)?.value || '').trim(); const title = get('title').slice(0, 24); const principal = parseAmount(get('principal')), fee = parseAmount(get('fee') || '0'), periods = parseInt(get('periods'), 10); const startDate = get('startDate'); const account = get('account'), category = get('category'); const subRaw = get('subcategory'); const sub = categorySubs(category, 'expense').includes(subRaw) ? subRaw : '';
  if (!title) { toast('请填写分期名称'); return; } if (!Number.isFinite(principal) || principal <= 0 || principal > 1e9) { toast('总本金要大于0'); return; } if (!Number.isFinite(fee) || fee < 0) { toast('手续费不能为负数，没有请填0'); return; } if (!Number.isInteger(periods) || periods < 2 || periods > 60) { toast('期数请填2到60之间的整数'); return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) { toast('请选择有效的首期还款日'); return; } if (!state.accounts.some(a => a.name === account)) { toast('还款账户不存在'); return; } if (!catsFor('expense').some(c => c.name === category)) { toast('请选择有效的支出分类'); return; }
  const plan = { id: uid('inst'), title, totalPrincipal: round2(principal), totalFee: round2(fee), periods, startDate, account, category, subcategory: sub, posted: [], createdAt: Date.now() }; state.installments ||= []; state.installments.unshift(plan); const made = v5ProcessInstallments(new Date(), plan.id, false); saveState(); closeSheet(); ui.sheet = { type: 'v5-installments' }; renderSheet(); render({ keepScroll: true }); toast(made ? `分期计划已创建，已自动补记到期的 ${made} 期` : '分期计划已创建，首期到期后会自动入账');
}
document.addEventListener('click', (e) => { const el = e.target.closest('[data-action]'); if (!el) return; const a = el.dataset.action;
  if (a === 'v5-installments-open') { ui.sheet = { type: 'v5-installments' }; renderSheet(); }
  else if (a === 'v5-inst-new') { ui.sheet = { type: 'v5-installment-form' }; renderSheet(); }
  else if (a === 'v5-inst-back') { ui.sheet = { type: 'v5-installments' }; renderSheet(); }
  else if (a === 'v5-inst-payoff') { const p = (state.installments || []).find(x => x.id === el.dataset.id); if (!p) return; const remain = p.periods - (p.posted || []).length; if (remain <= 0) return; if (!window.confirm(`提前结清「${p.title}」剩余 ${remain} 期？\n剩余本金和手续费将按今天一次性入账，手续费不减免。`)) return; const made = v5ProcessInstallments(new Date(), p.id, true); p.earlySettledAt = v2DateKey(); saveState(); renderSheet(); render({ keepScroll: true }); v2Toast(`已提前结清：剩余 ${made} 期已计入账本`); }
  else if (a === 'v5-inst-delete') { const p = (state.installments || []).find(x => x.id === el.dataset.id); if (!p) return; const posted = (p.posted || []).length; if (!window.confirm(`删除分期计划「${p.title}」？\n已入账的 ${posted} 笔账单会保留在账本里，只删除计划记录。`)) return; state.installments = state.installments.filter(x => x.id !== p.id); saveState(); renderSheet(); render({ keepScroll: true }); v2Toast('分期计划记录已删除，已入账账单保留'); }
});
document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'v5InstForm') { e.preventDefault(); v5SubmitInstallment(e.target); } });
document.addEventListener('change', (e) => { if (e.target && e.target.id === 'v5InstCategory') { const sub = document.getElementById('v5InstSub'); if (sub) { sub.innerHTML = ['', ...categorySubs(e.target.value, 'expense')].map(x => `<option value="${v2Esc(x)}">${x ? v2Esc(x) : '不细分'}</option>`).join(''); } } });
document.addEventListener('click', (e) => { const el = e.target.closest('[data-action="v5-goal-delete"]'); if (!el) return; const g = (state.goals || []).find(x => x.id === el.dataset.id); if (!g) return; if (!window.confirm(`删除目标「${g.title}」？\n只删除这个目标计划，不会删除任何账单或账户余额。`)) return; state.goals = state.goals.filter(x => x.id !== g.id); saveState(); render({ keepScroll: true, keepOverlayScroll: true }); toast(`目标「${g.title}」已删除`); });

/* ---------------- 个人资料：可修改昵称与头像 ---------------- */
const V5_AVATARS = ['icon', '🐱', '🐶', '🦊', '🐼', '🐨', '🐰', '🦁', '🐯', '🐷', '🐸', '🐵', '🦄', '🐙', '🐳', '🦋', '🌸', '🍀', '🌙', '⭐', '☕', '🧋', '📚', '🎧', '🎯', '💰', '🏠', '🚗', '🧸', '🍎'];
function normalizeUserProfile(s) {
  const legacy = '\u5c0f\u5496';
  if (!s.user || typeof s.user !== 'object') s.user = {};
  if (!s.user.name || s.user.name === legacy) s.user.name = '苏子';
  s.user.avatar ||= 'icon';
  return s.user;
}
function userAvatarHtml(cls = 'me-avatar') {
  const a = state?.user?.avatar || 'icon';
  return a === 'icon' ? `<img class="${cls}" src="img/suzi-icon.png" alt="头像">` : `<span class="${cls} avatar-emoji" aria-label="头像">${escapeHtml(a)}</span>`;
}
function v5ProfileSheetHtml() {
  const draft = ui.profileDraftAvatar || state.user.avatar || 'icon'; const name = ui.profileDraftName ?? state.user.name ?? '苏子';
  const preview = draft === 'icon' ? `<img class="profile-preview-img" src="img/suzi-icon.png" alt="当前头像">` : `<span class="profile-preview-emoji">${escapeHtml(draft)}</span>`;
  const choices = V5_AVATARS.map(a => `<button type="button" class="avatar-choice ${draft === a ? 'active' : ''}" data-action="v5-avatar-pick" data-avatar="${a}" aria-label="选择头像 ${a === 'icon' ? '苏子记账图标' : a}">${a === 'icon' ? '<img src="img/suzi-icon.png" alt="">' : escapeHtml(a)}</button>`).join('');
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">👤 个人资料</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">昵称和头像只保存在这台手机，用来显示首页问候语和「我的」财务空间，不会上传、不影响账本统计。</div><form id="v5ProfileForm" autocomplete="off"><div class="profile-preview"><span class="profile-preview-avatar">${preview}</span><div><b>${escapeHtml(name)}</b><small>这是你的本地私人账本</small></div></div><label class="form-label">用户名 / 昵称（最多12个字）</label><input class="field" name="nickname" maxlength="12" required value="${escapeHtml(name)}" placeholder="输入你的名字"><label class="form-label">选择头像</label><input type="hidden" name="avatar" value="${escapeHtml(draft)}"><div class="avatar-grid">${choices}</div><button class="btn-primary" type="submit">保存个人资料</button></form><button class="btn-soft" type="button" data-action="close-sheet">取消</button>`;
}
function v5SubmitProfile(form) {
  const name = String(form.querySelector('[name="nickname"]').value || '').trim().slice(0, 12); if (!name) { toast('用户名不能为空'); return; } const avatar = V5_AVATARS.includes(ui.profileDraftAvatar) ? ui.profileDraftAvatar : 'icon'; state.user = { name, avatar }; saveState(); ui.profileDraftAvatar = ''; ui.profileDraftName = ''; closeSheet(); render({ keepScroll: true }); toast('昵称和头像已更新');
}
document.addEventListener('click', (e) => { const el = e.target.closest('[data-action]'); if (!el) return; const a = el.dataset.action;
  if (a === 'v5-profile-open') { ui.profileDraftAvatar = state.user.avatar || 'icon'; ui.profileDraftName = state.user.name || '苏子'; ui.sheet = { type: 'v5-profile' }; renderSheet(); }
  else if (a === 'v5-avatar-pick') { ui.profileDraftAvatar = el.dataset.avatar; renderSheet(); }
});
document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'v5ProfileForm') { e.preventDefault(); v5SubmitProfile(e.target); } });
document.addEventListener('input', (e) => { if (e.target && e.target.name === 'nickname' && e.target.closest('#v5ProfileForm')) ui.profileDraftName = e.target.value; });
