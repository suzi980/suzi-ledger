/* 苏子记账 · 加密云端备份（坚果云 WebDAV）
 * 账本在本机用备份密码 AES-256-GCM 加密后才上传。坚果云只存密文；应用密码/备份密码由 Android Keystore 保护。 */
const V7_CLOUD_META_KEY = 'suzi-cloud-meta-v1', V7_MANIFEST = 'SuziLedger-backup-manifest.json';
const v7Cloud = { pending: new Map(), seq: 0, busy: false, notice: '', error: '', entries: [], setupOpen: false, loaded: false };
function v7CloudNative() { return typeof window.SuziNative !== 'undefined' && typeof window.SuziNative.cloudRequest === 'function' && typeof window.SuziNative.cloudEncrypt === 'function'; }
function v7SecGet(k) { try { return (window.SuziNative && typeof window.SuziNative.secureGet === 'function') ? String(window.SuziNative.secureGet('cloud_' + k) || '') : ''; } catch (e) { return ''; } }
function v7SecPut(k, v) { try { return !!(window.SuziNative && window.SuziNative.securePut && window.SuziNative.securePut('cloud_' + k, v)); } catch (e) { return false; } }
function v7Config() { return { url: v7SecGet('url'), user: v7SecGet('user'), appPassword: v7SecGet('appPassword'), passphrase: v7SecGet('backupPassword') }; }
function v7HasConfig() { const c = v7Config(); return !!(c.url && c.user && c.appPassword && c.passphrase); }
function v7Meta() { try { const m = JSON.parse(localStorage.getItem(V7_CLOUD_META_KEY) || '{}'); return Object.assign({ enabled: false, auto: true, lastBackupAt: '', lastAutoDay: '', lastError: '' }, m); } catch (e) { return { enabled: false, auto: true, lastBackupAt: '', lastAutoDay: '', lastError: '' }; } }
function v7SaveMeta(m) { try { localStorage.setItem(V7_CLOUD_META_KEY, JSON.stringify(m)); } catch (e) {} }
function v7Esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function v7UrlEnc(s) { return encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()); }
function v7BaseUrl(u) { u = String(u || '').trim(); if (!/^https:\/\//i.test(u)) throw new Error('WebDAV 地址必须以 https:// 开头'); if (!u.endsWith('/')) u += '/'; return u; }
function v7FileUrl(c, name) {
  let base = v7BaseUrl(c.url);
  // Nutstore WebDAV exposes the account's files inside 「我的坚果云」. PUT directly on /dav/ returns 404.
  if (/^https:\/\/dav\.jianguoyun\.com\/dav\/$/i.test(base)) base += v7UrlEnc('我的坚果云') + '/';
  return base + v7UrlEnc(name);
}
function v7B64Text(text) { const bytes = new TextEncoder().encode(String(text)); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function v7B64DecodeUtf8(b64) { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder('utf-8').decode(bytes); }
function v7Stamp(d) { return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`; }
function v7FmtTime(iso) { const d = new Date(iso); if (isNaN(d.getTime())) return '—'; return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function v7FmtBytes(n) { n = Number(n) || 0; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(1) + ' KB'; return (n / 1048576).toFixed(2) + ' MB'; }
function v7Native(op, c, fileName, dataBase64) { return new Promise((resolve, reject) => {
  if (!v7CloudNative()) { reject(new Error('云端备份需在安卓 APK 内使用')); return; }
  const id = 'cloud_' + (++v7Cloud.seq) + '_' + Date.now(); const timer = setTimeout(() => { if (v7Cloud.pending.delete(id)) reject(new Error('连接云端超时，请检查网络后重试')); }, 70000);
  v7Cloud.pending.set(id, { resolve, reject, timer });
  try { window.SuziNative.cloudRequest(JSON.stringify({ id, op, url: v7FileUrl(c, fileName), user: c.user, password: c.appPassword, dataBase64: dataBase64 || '' })); } catch (e) { clearTimeout(timer); v7Cloud.pending.delete(id); reject(e); }
}); }
window.SuziCloud = { onResult(id, json) { const p = v7Cloud.pending.get(id); if (!p) return; clearTimeout(p.timer); v7Cloud.pending.delete(id); try { const r = JSON.parse(json); if (r.ok) p.resolve(r); else { const e = new Error(r.error || '云端请求失败'); e.status = r.status || 0; p.reject(e); } } catch (e) { p.reject(e); } } };
async function v7GetManifest(c) {
  try { const r = await v7Native('get', c, V7_MANIFEST); const obj = JSON.parse(v7B64DecodeUtf8(r.dataBase64 || '') || '{}'); return Array.isArray(obj.entries) ? obj : { entries: [] }; }
  catch (e) { if (e.status === 404) return { entries: [] }; throw e; }
}
async function v7PutManifest(c, entries) { const manifest = { app: 'suzi-ledger', format: 'suzi-cloud-manifest-v1', updatedAt: new Date().toISOString(), entries }; await v7Native('put', c, V7_MANIFEST, v7B64Text(JSON.stringify(manifest))); }
function v7RenderCloud(keepFocus) { if (ui.sheet && ui.sheet.type === 'v7-cloud') renderSheet(); }
async function v7CloudBackup(kind = 'manual', opts = {}) {
  if (v7Cloud.busy) { toast('正在处理云端备份，请稍候'); return false; }
  const c = v7Config(); if (!v7HasConfig()) { v7Cloud.error = '请先完成云端备份配置'; v7Cloud.setupOpen = true; v7RenderCloud(); return false; }
  // Never create a brand-new empty backup on top of an existing real ledger after reinstall.
  const cloudHasData = (v7Cloud.entries || []).some(e => (Number(e.txCount) || 0) > 0);
  if (state.tx.length === 0 && kind === 'auto') { v7Cloud.error = ''; v7Cloud.notice = '当前账本是空的，本次未上传空白的自动备份；记下第一笔后会正常自动备份。'; v7RenderCloud(); return false; }
  if (state.tx.length === 0 && !opts.fromSetup && cloudHasData) { if (!window.confirm('当前本机账本是空的（0笔），云端已有带账单的备份。\n仍要新建一份空白备份吗？如果是要找回旧账，请取消后点旧版本的「下载并恢复」。')) return false; }
  if (state.tx.length === 0 && opts.fromSetup) { v7Cloud.error = ''; v7Cloud.notice = `连接成功！云端有 ${v7Cloud.entries.length} 个备份。当前本机账本是空的，未上传空备份；请点下面有账单的版本「下载并恢复」。`; v7RenderCloud(); return false; }
  v7Cloud.busy = true; v7Cloud.error = ''; v7Cloud.notice = kind === 'auto' ? '正在自动加密并上传今日备份…' : '正在加密并上传到坚果云…'; v7RenderCloud();
  try {
    const now = new Date(); const payload = { format: 'suzi-cloud-payload-v1', createdAt: now.toISOString(), appVersion: VERSION, state: JSON.parse(JSON.stringify(state)) }; const plain = JSON.stringify(payload);
    const enc = String(window.SuziNative.cloudEncrypt(plain, c.passphrase)); if (enc.startsWith('ERROR:')) throw new Error(enc.slice(6));
    const suffix = Math.random().toString(36).slice(2, 6); const fileName = `SuziLedger-${kind}-${v7Stamp(now)}-${suffix}.szbk`;
    await v7Native('put', c, fileName, enc);
    const manifest = await v7GetManifest(c); let entries = manifest.entries.filter(e => e && e.name && e.name !== fileName);
    entries.unshift({ name: fileName, kind, at: now.toISOString(), size: Math.ceil(enc.length * 3 / 4), txCount: state.tx.length, appVersion: VERSION }); entries.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const autos = entries.filter(e => e.kind === 'auto'), manuals = entries.filter(e => e.kind === 'manual'); const keep = new Set([...autos.slice(0, 30), ...manuals.slice(0, 10)].map(e => e.name));
    for (const e of entries) { if (keep.has(e.name)) continue; try { await v7Native('delete', c, e.name); } catch (err) { if (err.status !== 404) keep.add(e.name); } }
    entries = entries.filter(e => keep.has(e.name)); await v7PutManifest(c, entries);
    const m = v7Meta(); m.lastBackupAt = now.toISOString(); m.lastAutoDay = v2DateKey(now); m.lastError = ''; m.enabled = true; v7SaveMeta(m); v7Cloud.entries = entries; v7Cloud.loaded = true; v7Cloud.notice = `备份成功 · ${v7FmtTime(m.lastBackupAt)} · 云端保留 ${entries.length} 个版本`; return true;
  } catch (e) { const msg = e.message || String(e); v7Cloud.error = (kind === 'auto' ? '今日自动备份未成功：' : '备份失败：') + msg; const m = v7Meta(); m.lastError = msg; v7SaveMeta(m); return false; }
  finally { v7Cloud.busy = false; v7RenderCloud(); }
}
async function v7CloudRefresh(silent = false) {
  if (v7Cloud.busy) return;
  const c = v7Config(); if (!v7HasConfig()) return; v7Cloud.busy = true; if (!silent) { v7Cloud.error = ''; v7Cloud.notice = '正在读取云端版本列表…'; v7RenderCloud(); }
  try { const manifest = await v7GetManifest(c); v7Cloud.entries = manifest.entries || []; v7Cloud.loaded = true; if (!silent) v7Cloud.notice = `已连接坚果云，云端有 ${v7Cloud.entries.length} 个备份版本`; } catch (e) { v7Cloud.error = '读取云端版本失败：' + (e.message || e); }
  finally { v7Cloud.busy = false; if (!silent) v7RenderCloud(); }
}
async function v7CloudRestore(name) {
  if (v7Cloud.busy) return; const c = v7Config(); const entry = v7Cloud.entries.find(e => e.name === name); if (!entry) return; if (!window.confirm(`从云端恢复「${v7FmtTime(entry.at)}」的备份？\n当前账本将回到那时的状态；恢复前会自动在本机保存一份当前快照。`)) return;
  v7Cloud.busy = true; v7Cloud.error = ''; v7Cloud.notice = '正在下载并解密云端备份…'; v7RenderCloud();
  try {
    const r = await v7Native('get', c, name); const plain = String(window.SuziNative.cloudDecrypt(r.dataBase64 || '', c.passphrase)); if (plain.startsWith('ERROR:')) throw new Error(plain.slice(6));
    let obj; try { obj = JSON.parse(plain); } catch (e) { throw new Error('云端文件解密后不是有效账本'); } if (!obj || obj.format !== 'suzi-cloud-payload-v1' || !obj.state || !Array.isArray(obj.state.tx)) throw new Error('备份格式不受支持或数据不完整');
    try { if (typeof v4MakeSnapshot === 'function') v4MakeSnapshot('云端恢复前自动快照'); } catch (e) {}
    const restored = JSON.parse(JSON.stringify(obj.state)); restored.settings ||= {}; restored.settings.quickAccount ||= '微信'; restored.customCategories ||= { expense: [], income: [] }; restored.customCategories.expense ||= []; restored.customCategories.income ||= []; restored.recurring ||= []; restored.installments ||= []; restored.trash ||= []; restored.goals ||= []; restored.categoryMemory ||= [];
    state = restored; v2MigrateAccountBalances(state); if (typeof v3MigrateTobaccoAlcohol === 'function') v3MigrateTobaccoAlcohol(state); if (typeof normalizeUserProfile === 'function') normalizeUserProfile(state); saveState(); v7Cloud.busy = false; v7Cloud.error = ''; v7Cloud.notice = ''; closeSheet(); ui.tab = 'home'; ui.overlay = null; render({ keepScroll: false }); toast(`已从云端恢复到 ${v7FmtTime(entry.at)} 的账本`);
  } catch (e) { v7Cloud.error = '恢复失败：' + (e.message || e); v7Cloud.busy = false; v7RenderCloud(); }
}
async function v7CloudDelete(name) {
  if (v7Cloud.busy) return; const c = v7Config(); if (!window.confirm('删除这份云端备份？只删除云端这一份，不影响当前手机账本。')) return;
  v7Cloud.busy = true; v7Cloud.error = ''; v7Cloud.notice = '正在删除云端版本…'; v7RenderCloud();
  try { await v7Native('delete', c, name); const entries = v7Cloud.entries.filter(e => e.name !== name); await v7PutManifest(c, entries); v7Cloud.entries = entries; v7Cloud.notice = '云端版本已删除'; } catch (e) { v7Cloud.error = '删除失败：' + (e.message || e); } finally { v7Cloud.busy = false; v7RenderCloud(); }
}
async function v7CloudAutoTick() {
  try { if (!v7CloudNative() || !v7HasConfig()) return; const m = v7Meta(); if (m.enabled === false || m.auto === false) return; if (m.lastAutoDay === v2DateKey(new Date())) return; await v7CloudBackup('auto'); } catch (e) { /* never blocks offline bookkeeping */ }
}
function v7CloudAutoHint() { const c = v7Config(); const m = v7Meta(); if (!c.url || !c.user || !c.appPassword || !c.passphrase) return '未设置'; return m.enabled === false ? '已暂停' : (m.auto === false ? '仅手动' : '每日自动'); }
function v7CloudSheetHtml() {
  const c = v7Config(), m = v7Meta(), has = v7HasConfig(), showForm = !has || v7Cloud.setupOpen; const busy = v7Cloud.busy ? 'disabled' : '';
  const notice = `<div class="v7-notice ${v7Cloud.error ? 'error' : ''}">${v7Cloud.error ? '⚠ ' + v7Esc(v7Cloud.error) : (v7Cloud.notice || (busy ? '正在处理…' : '账本在手机端加密后才上传，坚果云只能看到密文文件。'))}</div>`;
  if (!v7CloudNative()) return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">☁️ 云端备份 · 坚果云</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sub-empty">云端备份的 HTTPS 通讯、AES 加密和 Android Keystore 凭据保护只在安卓 APK 中提供；当前浏览器预览不能上传真实账本。</div>`;
  const d = v7Cloud.draft || {}; const val = (k, fallback = '') => d[k] !== undefined ? d[k] : fallback;
  if (showForm) return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">☁️ 云端备份设置</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">连接你自己的坚果云。建议先在坚果云客户端「设置 → 第三方应用管理」生成专用应用密码；这里填的是应用密码，不是坚果云登录主密码。</div>${notice}<form id="v7CloudForm" autocomplete="off"><label class="form-label">WebDAV 服务器地址</label><input class="field" name="url" type="url" required value="${v7Esc(val('url', c.url || 'https://dav.jianguoyun.com/dav/'))}"><label class="form-label">坚果云账号（邮箱）</label><input class="field" name="user" type="email" required value="${v7Esc(val('user', c.user || ''))}" placeholder="name@example.com"><label class="form-label">WebDAV 应用密码</label><input class="field" name="appPassword" type="password" required autocomplete="off" value="${v7Esc(val('appPassword'))}" placeholder="第三方应用管理里生成，不是登录密码"><label class="form-label">备份加密密码（至少8位，务必自己记住）</label><input class="field" name="passphrase" type="password" required minlength="8" autocomplete="new-password" value="${v7Esc(val('passphrase'))}" placeholder="忘记后云端密文无法恢复"><label class="form-label">再次输入备份加密密码</label><input class="field" name="passphrase2" type="password" required minlength="8" autocomplete="new-password" value="${v7Esc(val('passphrase2'))}" placeholder="确认备份加密密码"><label class="v7-check"><input type="checkbox" name="auto" ${val('auto', m.auto !== false) ? 'checked' : ''}><span>每天打开 App 自动加密上传一次；云端保留30个自动版本+最近10个手动版本</span></label><button class="btn-primary" type="submit" ${busy}>${v7Cloud.busy ? '正在验证连接…' : '保存并测试连接'}</button>${has ? '<button class="btn-soft" type="button" data-action="v7-cloud-cancel-setup">取消修改</button>' : ''}</form><div class="v2-hint">应用密码和备份密码会由 Android Keystore 生成的不可导出密钥加密后保存在本机，不写入账本备份、不上传。备份加密密码不存云端，换手机恢复时必须由你重新输入；忘记后无法解密。</div>`;
  const rows = v7Cloud.entries.map(e => `<div class="v7-cloud-row"><span class="v7-cloud-ico">${e.kind === 'manual' ? '☁️' : '🕒'}</span><div class="v7-cloud-info"><b>${v7FmtTime(e.at)} <small>${e.kind === 'manual' ? '手动' : '每日自动'}</small></b><small>${Number(e.txCount) || 0} 笔账单 · ${v7FmtBytes(e.size)} · AES-256 加密</small></div><div class="v7-cloud-actions"><button type="button" data-action="v7-cloud-restore" data-name="${v7Esc(e.name)}" ${busy}>下载并恢复</button><button type="button" class="danger" data-action="v7-cloud-delete" data-name="${v7Esc(e.name)}" ${busy}>删除</button></div></div>`).join('');
  const bestBackup = v7Cloud.entries.filter(e => (Number(e.txCount) || 0) > 0).sort((a, b) => (Number(b.txCount) || 0) - (Number(a.txCount) || 0))[0];
  const restoreHint = state.tx.length === 0 && bestBackup ? `<div class="v7-restore-callout"><b>💡 当前本机账本是空的</b><span>云端检测到备份有 <b>${Number(bestBackup.txCount)}</b> 笔账单。点下面「${v7FmtTime(bestBackup.at)}」那一行的 <em>下载并恢复</em>，就会下载密文、解密并找回账本。不要点0笔的空白版本。</span></div>` : '';
  return `<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-title">☁️ 云端备份 · 坚果云</div><button class="sheet-close" type="button" data-action="close-sheet">×</button></div><div class="sheet-sub">自动加密备份已${m.enabled === false ? '暂停' : '开启'}。换手机或卸载重装后：在自己的坚果云里找到同一个账号，填入本机配置的 WebDAV 应用密码与备份加密密码，即可下载恢复。</div>${notice}${restoreHint}<div class="v7-cloud-card"><div class="v7-cloud-line"><span>状态</span><b class="${m.enabled === false ? 'off' : 'on'}">${m.enabled === false ? '已暂停' : (m.auto === false ? '手动备份' : '每日自动备份')}</b></div><div class="v7-cloud-line"><span>账号</span><b>${v7Esc(c.user.replace(/^(.).*(@.*)$/, '$1•••$2'))}</b></div><div class="v7-cloud-line"><span>上次成功备份</span><b>${m.lastBackupAt ? v7FmtTime(m.lastBackupAt) : '尚未备份'}</b></div><div class="v7-cloud-line"><span>上次云端检查</span><b>${v7Cloud.entries.length} 个版本</b></div></div><button class="btn-primary" type="button" data-action="v7-cloud-backup" ${busy}>${v7Cloud.busy ? '处理中，请稍候…' : '⬆ 立即加密备份到云端'}</button><div class="v7-cloud-two"><button class="btn-soft" type="button" data-action="v7-cloud-refresh" ${busy}>刷新云端版本</button><button class="btn-soft" type="button" data-action="v7-cloud-edit" ${busy}>修改配置</button></div><div class="section-title-row" style="margin-top:12px"><span class="section-title">云端历史版本</span><span class="section-sub">自动保留30份 · 手动10份</span></div><div class="v7-cloud-list">${rows || `<div class="v2-hint">${v7Cloud.loaded ? '云端还没有备份，点上面「立即加密备份到云端」创建第一份。' : '点「刷新云端版本」读取云端历史。'}</div>`}</div><button class="btn-danger" type="button" data-action="v7-cloud-disable" ${busy}>暂停自动备份 / 清除本机云端凭据</button><div class="v2-hint">云端只保存密文备份文件，不含 GGUF 模型。每日自动备份在每天第一次打开 App 且有网络时触发；离线或失败不阻塞记账，下次打开重试。点某个版本的「下载并恢复」会从云端下载该版本、解密并替换当前账本。</div>`;
}
async function v7SaveCloudConfig(form) {
  if (v7Cloud.busy) return; const f = new FormData(form); const url = String(f.get('url') || '').trim(), user = String(f.get('user') || '').trim(), appPassword = String(f.get('appPassword') || '').trim(), passphrase = String(f.get('passphrase') || ''), pass2 = String(f.get('passphrase2') || ''), auto = f.get('auto') === 'on';
  v7Cloud.draft = { url, user, appPassword, passphrase, passphrase2: pass2, auto };
  if (!user || !appPassword) { v7Cloud.error = '请填写坚果云账号和应用密码'; v7RenderCloud(); return; } if (passphrase.length < 8) { v7Cloud.error = '备份加密密码至少8位'; v7RenderCloud(); return; } if (passphrase !== pass2) { v7Cloud.error = '两次输入的备份加密密码不一致'; v7RenderCloud(); return; }
  let base; try { base = v7BaseUrl(url); } catch (e) { v7Cloud.error = e.message; v7RenderCloud(); return; } const draft = { url: base, user, appPassword, passphrase }; v7Cloud.busy = true; v7Cloud.error = ''; v7Cloud.notice = '正在连接坚果云验证账号与应用密码…'; v7RenderCloud();
  try { const manifest = await v7GetManifest(draft); if (!v7SecPut('url', base) || !v7SecPut('user', user) || !v7SecPut('appPassword', appPassword) || !v7SecPut('backupPassword', passphrase)) throw new Error('Android Keystore 保存凭据失败'); v7Cloud.entries = manifest.entries || []; v7Cloud.loaded = true; v7Cloud.setupOpen = false; v7Cloud.draft = null; v7Cloud.notice = '连接成功！账号与应用密码验证通过。'; const m = v7Meta(); m.enabled = true; m.auto = auto; m.lastError = ''; v7SaveMeta(m); v7Cloud.busy = false; if (auto) await v7CloudBackup('manual', { fromSetup: true }); else v7RenderCloud(); }
  catch (e) { v7Cloud.busy = false; v7Cloud.error = '连接失败：' + (e.message || e); v7RenderCloud(); }
}
document.addEventListener('click', async (e) => { const el = e.target.closest('[data-action]'); if (!el) return; const a = el.dataset.action;
  if (a === 'v7-cloud-open') { ui.sheet = { type: 'v7-cloud' }; v7Cloud.notice = ''; v7Cloud.error = ''; v7Cloud.setupOpen = false; v7Cloud.draft = null; renderSheet(); if (v7CloudNative() && v7HasConfig()) { v7CloudRefresh(true).then(() => { if (ui.sheet && ui.sheet.type === 'v7-cloud') renderSheet(); }); } }
  else if (a === 'v7-cloud-backup') { await v7CloudBackup('manual'); }
  else if (a === 'v7-cloud-refresh') { await v7CloudRefresh(false); }
  else if (a === 'v7-cloud-edit') { v7Cloud.setupOpen = true; v7Cloud.draft = null; v7Cloud.error = ''; v7RenderCloud(); }
  else if (a === 'v7-cloud-cancel-setup') { v7Cloud.setupOpen = false; v7Cloud.error = ''; v7RenderCloud(); }
  else if (a === 'v7-cloud-restore') { await v7CloudRestore(el.dataset.name); }
  else if (a === 'v7-cloud-delete') { await v7CloudDelete(el.dataset.name); }
  else if (a === 'v7-cloud-disable') { if (!window.confirm('暂停自动云备份并清除本机保存的坚果云地址、账号、应用密码和备份加密密码？\n云端已有密文备份不会删除；以后可重新配置。')) return; for (const k of ['url', 'user', 'appPassword', 'backupPassword']) v7SecPut(k, null); const m = v7Meta(); m.enabled = false; m.auto = false; m.lastError = ''; v7SaveMeta(m); v7Cloud.entries = []; v7Cloud.loaded = false; v7Cloud.notice = '已暂停并清除本机云端凭据；云端文件未删除。'; v7Cloud.setupOpen = true; v7Cloud.draft = null; v7RenderCloud(); }
});
document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'v7CloudForm') { e.preventDefault(); v7SaveCloudConfig(e.target); } });
