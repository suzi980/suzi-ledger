/* 苏子记账 · 日历选日补记：直接在这一天用一句话速记（一句话多笔、自动分类、默认扣款账户） */
function v6DateQuickSheetHtml() {
  const day = ui.sheet.date; const dt = new Date(day + 'T12:00:00'); const dateLabel = `${dt.getFullYear()}年${dt.getMonth() + 1}月${dt.getDate()}日 ${weekdayCn(day)}`; const cur = state.settings?.quickAccount || '微信'; const accounts = state.accounts.map(a => a.name);
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">📅 补记 · 一句话速记</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">不用先打开完整表单：像首页一样打一句就能记。这里的日期固定为你选中的那一天，支持多笔、自动分类和智能纠错记忆。</div>
  <div class="v6dq-date"><span class="v6dq-cal">📅</span><div><small>记账日期</small><b>${dateLabel}</b></div><span class="v6dq-fixed">已锁定</span></div>
  <form id="v6DateQuickForm" class="quick-entry-form v6dq-form" autocomplete="off"><select name="account" class="v6dq-account" aria-label="默认扣款账户">${accounts.map(a => `<option value="${v2Esc(a)}" ${a === cur ? 'selected' : ''}>${v2Esc(a)}</option>`).join('')}</select><input id="v6DateQuickInput" name="quickText" type="text" enterkeyhint="done" placeholder="例如：午饭13、打车26.5" value="${v2Esc(ui.dateQuickDraft || '')}" aria-label="在这一天用一句话速记"><button type="submit">记在这天</button></form>
  <div class="quick-entry-examples v6dq-examples"><span>点一下试试</span><button type="button" data-action="v6-date-example" data-text="午饭13">午饭13</button><button type="button" data-action="v6-date-example" data-text="打车26.5">打车26.5</button><button type="button" data-action="v6-date-example" data-text="买咖啡18支付宝">买咖啡18支付宝</button><button type="button" data-action="v6-date-example" data-text="工资8000">工资8000</button></div>
  ${ui.dateQuickError ? `<div class="v2-hint" style="color:#d45d6b;margin-top:8px">${v2Esc(ui.dateQuickError)}</div>` : ''}
  <div class="v2-hint">· 一笔：<b>午饭13</b>、<b>买咖啡18支付宝</b>（写明支付宝/微信等账户时以文字为准）；<br>· 多笔：<b>午饭13，晚饭20</b> 会自动拆成两笔，都记在 ${dt.getMonth() + 1}月${dt.getDate()}日；<br>· 不写账户的支出从上面所选账户扣款；收入没写账户仍默认进银行卡；<br>· 日期、时间取所选日期与当前时分，保存后自动回到这一天的流水。</div>`;
}
document.addEventListener('click', (e) => { const el = e.target.closest('[data-action="v6-date-example"]'); if (!el) return; ui.dateQuickDraft = el.dataset.text || ''; const inp = document.getElementById('v6DateQuickInput'); if (inp) { inp.value = ui.dateQuickDraft; inp.focus(); } });
document.addEventListener('input', (e) => { if (e.target && e.target.id === 'v6DateQuickInput') { ui.dateQuickDraft = e.target.value; ui.dateQuickError = ''; } });
document.addEventListener('submit', (e) => {
  if (!e.target || e.target.id !== 'v6DateQuickForm') return; e.preventDefault();
  const form = e.target, input = form.querySelector('#v6DateQuickInput'), raw = String(input.value || '').trim(), account = form.querySelector('select[name="account"]')?.value || state.settings?.quickAccount || '微信', date = ui.sheet.date || ui.billDate;
  if (!raw) { ui.dateQuickDraft = ''; ui.dateQuickError = '先打一句，例如：午饭13'; renderSheet(); return; }
  const parsed = parseQuickEntries(raw, new Date(), account);
  if (!parsed.records.length) { ui.dateQuickDraft = raw; ui.dateQuickError = parsed.error || '没识别到金额，试试「午饭13」'; renderSheet(); return; }
  ui.dateQuickDraft = ''; ui.dateQuickError = '';
  const ok = submitQuickEntry(raw, { dateOverride: date, account, fromDateSheet: true });
  if (!ok) { ui.dateQuickDraft = raw; ui.dateQuickError = '这句暂时没识别出来，换个写法试试'; renderSheet(); }
});
