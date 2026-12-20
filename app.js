'use strict';
/* زیرساخت برنامه موبایل: قفل اثر انگشت، پنجره‌ها، ناوبری، همگام‌سازی، پیش‌نویس و فایل‌ها (نماها در ui.js) */
const $ = s => document.querySelector(s);
const esc = Core.esc, fm = Core.fmt;
const COMPANY = 'تجربه تجارت آروین', APP_VER = '5.0';
let S = null, SQL = null, dirty = 0, changeSeq = 0, busy = false, blocked = false, NAV = [], V = null;
const A = {}, views = {};

// ---------------------------------------------------------------- ذخیره امن (IndexedDB) + قفل اثر انگشت (WebAuthn)
const idb = new Promise(r => { const q = indexedDB.open('arvin', 1); q.onupgradeneeded = () => q.result.createObjectStore('k'); q.onsuccess = () => r(q.result); });
const kv = async (m, k, v) => { const d = await idb; return new Promise((res, rej) => { const t = d.transaction('k', 'readwrite').objectStore('k'), q = m === 'get' ? t.get(k) : m === 'del' ? t.delete(k) : t.put(v, k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
const pk = (cred, ext) => navigator.credentials.get({ publicKey: { challenge: Sync.rnd(32), allowCredentials: [{ id: cred, type: 'public-key' }], userVerification: 'required', extensions: ext } });
async function wrapKey(mode, cred) {
  if (mode === 'prf') { const r = await pk(cred, { prf: { eval: { first: Sync.enc.encode('arvin-wrap') } } }), f = r.getClientExtensionResults().prf?.results?.first; if (!f) throw Error('PRF'); return Sync.aesKey(new Uint8Array(await crypto.subtle.digest('SHA-256', f)), ['encrypt', 'decrypt']); }
  await pk(cred); return kv('get', 'wk');
}
async function lockSave() {
  if (!navigator.credentials) throw Error('این مرورگر از قفل اثر انگشت پشتیبانی نمی‌کند');
  const cred = new Uint8Array((await navigator.credentials.create({ publicKey: { challenge: Sync.rnd(32), rp: { name: 'Arvin' }, user: { id: Sync.rnd(16), name: 'arvin', displayName: 'arvin' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, extensions: { prf: {} } } })).rawId);
  let mode = 'prf', k; try { k = await wrapKey('prf', cred); } catch { mode = 'lock'; k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await kv('put', 'wk', k); }
  const iv = Sync.rnd(12), core = { repo: S.repo, token: S.token, key: S.key };
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, Sync.enc.encode(JSON.stringify(core))));
  await kv('put', 'cfg', { cred, mode, iv, data }); return mode;
}
async function unlock(c) { const k = await wrapKey(c.mode, c.cred); S = JSON.parse(Sync.dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv }, k, c.data))); }
const savePrefs = () => kv('put', 'prefs', { auto: !!S.auto, delay: S.delay, keep: S.keep });

// ---------------------------------------------------------------- پنجره‌ها و پیام‌ها
function toast(m, ms = 3500) { const t = $('#t'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => { t.style.display = 'none'; }, ms); }
function overlay(html) { const o = document.createElement('div'); o.className = 'ov'; o.innerHTML = `<div class=dlg>${html}</div>`; document.body.appendChild(o); return o; }
function ask(title, msg, btns) {
  return new Promise(res => {
    const o = overlay(`<h3>${esc(title)}</h3><p>${esc(msg)}</p>` + btns.map((b, i) => `<div class=row><button class="${i === 0 ? 'p' : i === btns.length - 1 ? '' : 'a'}" data-i=${i}>${esc(b)}</button></div>`).join(''));
    o.onclick = e => { const b = e.target.closest('button'); if (b) { o.remove(); res(+b.dataset.i); } else if (e.target === o) { o.remove(); res(-1); } };
  });
}
const confirmQ = (title, msg, yes = 'بله') => ask(title, msg, [yes, 'انصراف']).then(i => i === 0);
// فرم کوچک چندفیلدی؛ fields: [{k,l,v,money?}] ← {k:value} یا null
function dialogForm(title, fields) {
  return new Promise(res => {
    const o = overlay(`<h3>${esc(title)}</h3>` + fields.map((f, i) => `<label>${esc(f.l)}</label><input id=df${i} value="${esc(f.money ? (f.v ? fm(f.v) : '') : f.v || '')}" ${f.money ? 'inputmode=numeric dir=ltr oninput="A.mf(this)"' : ''}>`).join('') + `<div class=row><button class=p id=ok>ذخیره</button><button id=no>انصراف</button></div>`);
    setTimeout(() => o.querySelector('#df0').focus(), 60);
    o.querySelector('#ok').onclick = () => { const r = {}; fields.forEach((f, i) => { const v = o.querySelector('#df' + i).value.trim(); r[f.k] = f.money ? Core.fromDisplay(Core.parseMoney(v)) : v; }); o.remove(); res(r); };
    o.querySelector('#no').onclick = () => { o.remove(); res(null); };
  });
}
async function withBusy(text, fn) {
  if (busy) return;
  busy = true; const o = document.createElement('div'); o.className = 'busy'; o.innerHTML = `<div><div class=spin></div><div id=bt>${esc(text)}</div></div>`; document.body.appendChild(o);
  Sync.onProgress = t => { const e = $('#bt'); if (e) e.textContent = t; };
  try { return await fn(); } finally { busy = false; o.remove(); Sync.onProgress = () => { }; }
}
const act = async (f, ...a) => { try { return await f(...a); } catch (e) { console.error(e); toast(e.message || String(e), 6000); } };
A.mf = el => { const n = Core.parseMoney(el.value); el.value = n ? n.toLocaleString('en-US') : ''; };

// ---------------------------------------------------------------- ناوبری
function render() {
  V = NAV[NAV.length - 1]; const v = views[V.t](V);
  $('#app').innerHTML = v.html; $('#h').textContent = v.title || COMPANY;
  $('#bk').style.display = NAV.length > 1 ? 'inline' : 'none';
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === NAV[0].t));
  $('#nav').style.display = Core.db() ? 'flex' : 'none'; updateBar();
  if (v.after) v.after(); if (!v.keep) scrollTo(0, 0);
}
function updateBar() { $('#bar').style.display = dirty ? 'block' : 'none'; $('#dot').className = blocked ? 'e' : dirty ? 'd' : ''; }
A.tab = t => { NAV = [{ t }]; A.formDirty = 0; render(); };
A.go = v => { NAV.push(v); history.pushState(null, ''); A.formDirty = 0; render(); };
A.replace = v => { NAV[NAV.length - 1] = v; A.formDirty = 0; render(); };
A.back = async () => {
  if (A.formDirty && ['orderForm', 'itemForm'].includes(V.t)) { const r = await ask('تغییرات ذخیره نشده', 'تغییرات این فرم ذخیره نشده است.', ['ذخیره', 'ذخیره نکن', 'ادامه ویرایش']); if (r === 0) return act(A.saveForm); if (r !== 1) return; }
  A.formDirty = 0; if (NAV.length > 1) history.back();
};
A.pop = () => { A.formDirty = 0; if (NAV.length > 1) history.back(); else render(); };
window.addEventListener('popstate', () => { if (NAV.length > 1) { NAV.pop(); A.formDirty = 0; render(); } });
A.fd = () => { A.formDirty = 1; };

// ---------------------------------------------------------------- پیش‌نویس رمزشده (تا اگر برنامه بسته شد تغییرات نپرد)
let draftT; const pfMap = new Map();
Core.onChange = () => { dirty = 1; changeSeq++; updateBar(); clearTimeout(draftT); draftT = setTimeout(saveDraft, 1500); scheduleAuto(); };
async function saveDraft() {
  try {
    if (!S || !Core.db() || !dirty) return; const key = Sync.fromb64(S.key), db = await Sync.encrypt(key, Sync.exportDB()), files = [], pf = [];
    for (const e of Core.FILES.values()) {
      files.push({ p: e.p, h: e.h || null, s: e.s, pend: !!e.bytes });
      if (e.bytes) { const k = 'pf:' + e.p; pf.push(k); if (pfMap.get(k) !== e.bytes) { await kv('put', k, await Sync.encrypt(key, e.bytes)); pfMap.set(k, e.bytes); } }
    }
    await kv('put', 'draft', { base: Sync.BASE, files, pf, db, sd: [...Core.sumDirty], sa: Core.sumAll, man: Sync.M });
  } catch (e) { console.warn('draft', e); }
}
async function clearDraft() { clearTimeout(draftT); try { const d = await kv('get', 'draft'); for (const k of new Set([...(d?.pf || []), ...pfMap.keys()])) await kv('del', k); await kv('del', 'draft'); } catch { } pfMap.clear(); }
async function tryRestoreDraft() {
  const d = await kv('get', 'draft'); if (!d) return;
  if (d.base !== Sync.LATEST) {
    const c = await ask('تغییرات ذخیره‌نشده قبلی', `روی این گوشی تغییراتی ذخیره‌نشده مانده (بر پایه نسخه ${d.base}) ولی روی گیت‌هاب نسخه ${Sync.LATEST} هست.`, ['نگه داشتن تغییرات (بعداً با رونویسی ارسال شود)', 'دور انداختن تغییرات']);
    if (c !== 0) { await clearDraft(); return; }
  }
  const key = Sync.fromb64(S.key); Core.setDB(new SQL.Database(await Sync.decrypt(key, d.db))); Core.migrate(); Core.loadFiles([]);
  for (const f of d.files) { const e = { p: f.p, h: f.h, s: f.s }; if (f.pend) { e.bytes = await Sync.decrypt(key, await kv('get', 'pf:' + f.p)); pfMap.set('pf:' + f.p, e.bytes); } Core.FILES.set(e.p, e); }
  Core.sumDirty = new Set(d.sd); Core.sumAll = d.sa; Sync.M = d.man; Sync.BASE = d.base; dirty = 1; toast('تغییرات ذخیره‌نشده‌ی قبلی بازیابی شد');
}
window.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); });

// ---------------------------------------------------------------- همگام‌سازی
function finishPush(r, seq) { if (seq === changeSeq) { dirty = 0; clearDraft(); } blocked = false; toast(r.changed ? `نسخه ${r.n} ارسال شد ✓` : 'تغییری برای ارسال نبود'); render(); }
async function conflict(e) {
  const c = await ask('نسخه جدیدتر روی گیت‌هاب', `روی گیت‌هاب نسخه ${e.remoteN} وجود دارد که روی این گوشی نیست (احتمالاً از رایانه یا گوشی دیگر).\n\n• دریافت: تغییرات این گوشی از بین می‌رود و آخرین نسخه گیت‌هاب بارگذاری می‌شود.\n• ارسال و رونویسی: داده‌های این گوشی به‌عنوان نسخه جدید ثبت می‌شود.`, ['دریافت نسخه گیت‌هاب', 'ارسال و رونویسی', 'فعلاً هیچ‌کدام']);
  if (c === 0) await A.pull(true); else if (c === 1) { const seq = changeSeq, r = await withBusy('در حال ارسال…', () => Sync.push(true)); if (r) finishPush(r, seq); } else { blocked = true; updateBar(); }
}
A.push = () => act(async () => {
  if (!Core.db() || busy) return; const seq = changeSeq;
  try { const r = await withBusy('در حال ارسال…', () => Sync.push()); if (r) finishPush(r, seq); } catch (e) { if (e instanceof Sync.ConflictError) return conflict(e); throw e; }
});
A.pull = (force, n = null) => act(async () => {
  if (dirty && !force && !await confirmQ('تغییرات ارسال‌نشده', 'تغییرات ارسال‌نشده‌ی این گوشی از بین می‌رود. ادامه؟')) return;
  const r = await withBusy('در حال دریافت…', () => Sync.pull(n)); if (!r) return;
  dirty = 0; blocked = false; await clearDraft(); if (r.n !== r.latest) { dirty = 1; changeSeq++; }   // نسخه قدیمی: با ارسال، به‌عنوان نسخه جدید ثبت می‌شود
  NAV = [{ t: NAV[0].t === 'lock' || NAV[0].t === 'setup' ? 'orders' : NAV[0].t }]; render(); toast(r.n === r.latest ? `نسخه ${r.n} دریافت شد` : `نسخه ${r.n} بارگذاری شد؛ برای بازگردانی «ذخیره تغییرات» را بزنید`, 5000);
});
let autoT;
function scheduleAuto() {
  clearTimeout(autoT); if (!(S && S.auto && dirty && !blocked)) return;
  autoT = setTimeout(async () => {
    if (busy) return scheduleAuto(); const seq = changeSeq; busy = true;
    try { const r = await Sync.push(); finishPush(r, seq); } catch (e) { if (e instanceof Sync.ConflictError) { blocked = true; updateBar(); toast('تداخل با نسخه گیت‌هاب؛ از صفحه همگام‌سازی تصمیم بگیرید', 6000); } else toast('ارسال خودکار ناموفق: ' + e.message, 6000); } finally { busy = false; }
  }, (S.delay || 20) * 1000);
}
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// ---------------------------------------------------------------- فایل‌ها
async function prepFile(f) {
  let bytes, name = f.name || 'file';
  if (/^image\//.test(f.type) && !/gif|svg/.test(f.type) && f.size > 350 * 1024) {
    try {
      const bmp = await createImageBitmap(f), k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .82));
      if (blob && blob.size < f.size) { bytes = new Uint8Array(await blob.arrayBuffer()); name = name.replace(/\.[^.]*$/, '') + '.jpg'; }
    } catch { }
  }
  if (!bytes) bytes = new Uint8Array(await f.arrayBuffer());
  if (bytes.length > Core.MAX_FILE) throw Error(`حجم «${name}» بیشتر از ۵۰ مگابایت است و همگام نمی‌شود`);
  return { name, bytes };
}
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', pdf: 'application/pdf', txt: 'text/plain', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const extOf = n => (n.split('.').pop() || '').toLowerCase();
async function saveFile(name, blob) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000);
}
function showFile(name, bytes) {
  const type = MIME[extOf(name)] || 'application/octet-stream', blob = new Blob([bytes], { type }), url = URL.createObjectURL(blob), img = type.startsWith('image/');
  const o = document.createElement('div'); o.className = 'lb';
  o.innerHTML = `${img ? `<img src="${url}">` : `<div class=c style="text-align:center"><b>${esc(name)}</b><div class=m>${Core.humanSize(bytes.length)}</div></div>`}<div class=row><button class=a id=sv>ذخیره / اشتراک‌گذاری</button>${type === 'application/pdf' ? '<button id=op>باز کردن</button>' : ''}<button id=cl>بستن</button></div>`;
  document.body.appendChild(o);
  o.querySelector('#sv').onclick = () => saveFile(name, blob); const op = o.querySelector('#op'); if (op) op.onclick = () => window.open(url, '_blank');
  o.querySelector('#cl').onclick = () => { o.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); };
}
A.viewFile = (oid, fn) => act(async () => {
  const e = Core.filePathOf(oid, fn); if (!e) throw Error('این فایل در همگام‌سازی وجود ندارد');
  const bytes = e.bytes || await withBusy('در حال دریافت فایل…', () => Sync.fileBytes(e)); if (bytes) showFile(fn, bytes);
});

// ---------------------------------------------------------------- شروع و اتصال
A.connect = () => act(async () => {
  const r = $('#r').value, k = $('#k').value, p = $('#p').value; if (!r.trim() || !k.trim() || !p) throw Error('همه فیلدها را پر کنید');
  await withBusy('در حال اتصال…', async () => { await Sync.connect(r, k, p, scrypt); S = Sync.S; await Sync.pull(); });
  if (!Core.db()) return; const mode = await lockSave(); await savePrefs();
  NAV = [{ t: 'orders' }]; render(); toast(mode === 'prf' ? 'قفل اثر انگشت (حالت قوی) فعال شد' : 'قفل اثر انگشت (قفل برنامه) فعال شد');
});
A.clearConn = () => act(async () => { if (await confirmQ('پاک کردن اتصال', 'اتصال این گوشی پاک شود؟ (تغییرات ارسال‌نشده هم از بین می‌رود)')) { await clearDraft(); await kv('del', 'cfg'); await kv('del', 'wk'); location.reload(); } });
A.boot = async () => {
  try {
    SQL = SQL || await initSqlJs({ locateFile: f => f }); Sync.init({ SQL, Core });
    const c = await kv('get', 'cfg'); if (!c) { NAV = [{ t: 'setup' }]; return render(); }
    NAV = [{ t: 'lock' }]; render(); await unlock(c);
    const pr = (await kv('get', 'prefs')) || {}; Object.assign(S, { auto: !!pr.auto, delay: pr.delay || 20, keep: pr.keep || 10 }); Sync.S = S;
    await withBusy('در حال دریافت اطلاعات…', async () => { await Sync.pull(); await tryRestoreDraft(); });
    NAV = [{ t: 'orders' }]; render(); scheduleAuto();
  } catch (e) { console.error(e); toast(e.message || String(e), 8000); }
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
window.addEventListener('load', () => setTimeout(() => A.boot(), 0));
