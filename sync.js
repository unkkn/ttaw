'use strict';
/* همگام‌سازی با گیت‌هاب — سازگار با sync_core.py برنامه رایانه
   ساختار مخزن:  meta.json | versions/NNNNNN_<UTC>_<size>.enc (مانیفست رمزشده) | blobs/<hmac>.enc (دیتابیس و فایل‌ها) */
(function (root) {
const Sync = {};
const enc = new TextEncoder(), dec = new TextDecoder();
const subtle = (root.crypto || globalThis.crypto).subtle;
const VERSION_RE = /^versions\/(\d{6})_(\d{8}T\d{6}Z)_(\d+)\.enc$/;
const CHECK_TEXT = 'arvin-sync-check';
const BLOB_CACHE_LIMIT = 40 * 1024 * 1024;

// ---------------------------------------------------------------- ابزارهای پایه
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const tob64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const fromb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const aesKey = (k, u) => subtle.importKey('raw', k, 'AES-GCM', false, u);
async function encrypt(k, d) { const n = rnd(12); return cat(new Uint8Array([65, 49]), n, new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: n }, await aesKey(k, ['encrypt']), d))); }
async function decrypt(k, b) {
  if (b[0] !== 65 || b[1] !== 49 || b.length < 30) throw Error('فایل رمزشده نامعتبر است');
  try { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: b.slice(2, 14) }, await aesKey(k, ['decrypt']), b.slice(14))); }
  catch { throw Error('رمز اشتباه است یا فایل خراب شده'); }
}
async function cid(k, d) { const h = await subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return [...new Uint8Array(await subtle.sign('HMAC', h, d))].map(x => x.toString(16).padStart(2, '0')).join(''); }
Object.assign(Sync, { enc, dec, cat, tob64, fromb64, rnd, aesKey, encrypt, decrypt, cid });

class ConflictError extends Error { constructor(n) { super(`روی گیت‌هاب نسخه جدیدتری (نسخه ${n}) وجود دارد.`); this.remoteN = n; } }
Sync.ConflictError = ConflictError;

// ---------------------------------------------------------------- وضعیت
Sync.S = null;            // {repo, token, key, auto, delay, keep, br}
Sync.SQL = null; Sync.Core = null;
Sync.HEAD = null; Sync.TREE = null; Sync.F = {}; Sync.VERS = [];
Sync.M = null;            // مانیفست نسخه بارگذاری‌شده
Sync.BASE = 0;            // شماره نسخه‌ای که کار فعلی بر پایه آن است
Sync.LATEST = 0;          // آخرین نسخه روی گیت‌هاب (آخرین بار که خوانده شد)
Sync.LOADED = 0;          // نسخه‌ای که واقعاً بارگذاری شده (ممکن است قدیمی‌تر از آخرین باشد)
Sync.onProgress = () => { };
const progress = t => Sync.onProgress(t);
Sync.init = ({ SQL, Core }) => { Sync.SQL = SQL; Sync.Core = Core; };

// ---------------------------------------------------------------- API گیت‌هاب
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function GH(method, path, body, opt = {}) {
  const S = Sync.S; let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    let r;
    try {
      r = await fetch('https://api.github.com/repos/' + S.repo + path, {
        method, cache: method === 'GET' && !opt.cacheable ? 'no-store' : 'default',
        headers: { Authorization: 'Bearer ' + S.token, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        body: (method === 'GET' || !body) ? undefined : JSON.stringify(body),
      });
    } catch { last = Error('ارتباط با گیت‌هاب برقرار نشد. اینترنت را بررسی کنید.'); await sleep(1200 * (attempt + 1)); continue; }
    if (r.status >= 500) { last = Error('خطای سرور گیت‌هاب (' + r.status + ')'); await sleep(1200 * (attempt + 1)); continue; }
    if (opt.ok && (r.ok || opt.ok.includes(r.status))) return { status: r.status, json: await r.json().catch(() => ({})) };
    if (!r.ok) {
      let msg = ''; try { msg = (await r.json()).message || ''; } catch { }
      throw Error(r.status === 401 ? 'توکن نامعتبر یا منقضی شده است' : r.status === 403 ? 'دسترسی توکن کافی نیست (Contents: Read and write) یا محدودیت تعداد درخواست گیت‌هاب. ' + msg : r.status === 404 ? 'مخزن پیدا نشد یا توکن به آن دسترسی ندارد' : 'خطای گیت‌هاب ' + r.status + ': ' + msg);
    }
    return opt.raw ? new Uint8Array(await r.arrayBuffer()) : r.json();
  }
  throw last;
}
const getBlob = sha => GH('GET', '/git/blobs/' + sha, null, { raw: true, cacheable: true });
const putBlob = async d => (await GH('POST', '/git/blobs', { content: tob64(d), encoding: 'base64' })).sha;

Sync.parseRepo = t => {
  t = (t || '').trim().replace(/^git@github\.com:/, '').replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\/+$/, '').replace(/\.git$/, '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(t)) throw Error('آدرس مخزن درست نیست. نمونه: username/repo');
  return t;
};

// خواندن وضعیت مخزن: شاخه، آخرین کامیت، درخت فایل‌ها و فهرست نسخه‌ها
async function remote() {
  const info = await GH('GET', '');
  if (info.permissions && !info.permissions.push) throw Error('توکن اجازه نوشتن روی این مخزن را ندارد');
  Sync.S.br = info.default_branch || 'main';
  const ref = await GH('GET', '/git/ref/heads/' + Sync.S.br, null, { ok: [404, 409] });
  if (ref.status === 404 || ref.status === 409) throw Error('مخزن هنوز راه‌اندازی نشده؛ اول از برنامه رایانه همگام‌سازی کنید');
  Sync.HEAD = ref.json.object ? ref.json.object.sha : ref.json.sha;
  const cm = await GH('GET', '/git/commits/' + Sync.HEAD);
  Sync.TREE = cm.tree.sha;
  const t = await GH('GET', '/git/trees/' + Sync.TREE + '?recursive=1');
  if (t.truncated) throw Error('تعداد فایل‌های مخزن بیش از حد زیاد شده است');
  Sync.F = {}; t.tree.forEach(e => { if (e.type === 'blob') Sync.F[e.path] = e.sha; });
  Sync.VERS = Object.keys(Sync.F).map(p => { const m = VERSION_RE.exec(p); if (!m) return null; const s = m[2]; return { n: +m[1], size: +m[3], path: p, sha: Sync.F[p], time: new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13), +s.slice(13, 15))) }; })
    .filter(Boolean).sort((a, b) => a.n - b.n);
  Sync.LATEST = Sync.VERS.length ? Sync.VERS[Sync.VERS.length - 1].n : 0;
}
Sync.remote = remote;

const manCache = {};
async function manifestOf(v, key) {
  if (!manCache[v.sha]) manCache[v.sha] = JSON.parse(dec.decode(await decrypt(key, await getBlob(v.sha))));
  return manCache[v.sha];
}

// ---------------------------------------------------------------- اتصال (برای گوشی جدید)
Sync.connect = async (repo, token, pw, scrypt) => {
  Sync.S = { repo: Sync.parseRepo(repo), token: token.trim(), auto: false, delay: 20, keep: 10 };
  progress('در حال اتصال…');
  await remote();
  if (!Sync.F['meta.json']) throw Error('در این مخزن بکاپی نیست');
  const meta = JSON.parse(dec.decode(await getBlob(Sync.F['meta.json'])));
  progress('در حال بررسی رمز…');
  const key = await scrypt.scrypt(enc.encode(pw), fromb64(meta.salt), 32768, 8, 1, 32);
  let ok = false; try { ok = dec.decode(await decrypt(key, fromb64(meta.check))) === CHECK_TEXT; } catch { }
  if (!ok) throw Error('رمز اشتباه است');
  Sync.S.key = tob64(key);
};

// ---------------------------------------------------------------- دریافت
// n = null یعنی آخرین نسخه. (دیتابیس، فهرست فایل‌ها و مانیفست را بارگذاری می‌کند)
Sync.pull = async (n = null) => {
  const { SQL, Core } = Sync, key = fromb64(Sync.S.key);
  progress('در حال بررسی مخزن…'); await remote();
  if (!Sync.VERS.length) throw Error('هنوز نسخه‌ای روی مخزن نیست');
  const v = n == null ? Sync.VERS[Sync.VERS.length - 1] : Sync.VERS.find(x => x.n === n);
  if (!v) throw Error('نسخه ' + n + ' دیگر روی مخزن وجود ندارد');
  progress('در حال دریافت اطلاعات…');
  const M = await manifestOf(v, key), sha = Sync.F['blobs/' + M.db + '.enc'];
  if (!sha) throw Error('فایل دیتابیس این نسخه روی مخزن نیست');
  const bytes = await decrypt(key, await getBlob(sha));
  if (await cid(key, bytes) !== M.db) throw Error('دیتابیس دریافت‌شده خراب است');
  const db = new SQL.Database(bytes);
  Core.setDB(db); const migrated = Core.migrate(); Core.loadFiles(M.files);
  Sync.M = M; Sync.LOADED = v.n; Sync.BASE = Sync.LATEST;
  return { n: v.n, latest: Sync.LATEST, migrated };
};

// ---------------------------------------------------------------- دریافت محتوای یک فایل پیوست
const bcache = new Map(); let bsize = 0;
const bput = (h, b) => { if (bcache.has(h)) return; bcache.set(h, b); bsize += b.length; while (bsize > BLOB_CACHE_LIMIT && bcache.size > 1) { const k = bcache.keys().next().value; bsize -= bcache.get(k).length; bcache.delete(k); } };
Sync.fileBytes = async e => {
  if (e.bytes) return e.bytes;
  if (bcache.has(e.h)) return bcache.get(e.h);
  const sha = Sync.F['blobs/' + e.h + '.enc']; if (!sha) throw Error('فایل روی مخزن پیدا نشد');
  const key = fromb64(Sync.S.key), b = await decrypt(key, await getBlob(sha));
  if (await cid(key, b) !== e.h) throw Error('فایل خراب است');
  bput(e.h, b); return b;
};

// ---------------------------------------------------------------- ارسال
function exportDB() { const b = Sync.Core.db().export(); Sync.Core.db().run('PRAGMA foreign_keys=ON'); return b; }   // export() تنظیمات pragma را بازنشانی می‌کند
Sync.exportDB = exportDB;
const pad6 = n => String(n).padStart(6, '0');
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }

Sync.push = async (overwrite = false) => {
  const { Core, S } = Sync, key = fromb64(S.key);
  progress('در حال بررسی مخزن…'); await remote();
  if (Sync.LATEST > Sync.BASE && !overwrite) throw new ConflictError(Sync.LATEST);
  Core.flushSummaries();
  const dbBytes = exportDB(), dh = await cid(key, dbBytes), M0 = Sync.M || {}, entries = [], todo = new Map();
  for (const e of Core.FILES.values()) {
    if (e.bytes) { e.h = await cid(key, e.bytes); e.s = e.bytes.length; if (!Sync.F['blobs/' + e.h + '.enc']) todo.set(e.h, e); }
    entries.push({ p: e.p, h: e.h, s: e.s });
  }
  entries.sort((a, b) => (a.p < b.p ? -1 : a.p > b.p ? 1 : 0));
  const latest = Sync.VERS[Sync.VERS.length - 1];
  if (latest && !overwrite && M0.db === dh && JSON.stringify((M0.files || []).map(f => [f.p, f.h]).sort()) === JSON.stringify(entries.map(f => [f.p, f.h]).sort())) return { changed: false, n: latest.n };

  const treeEntries = [], list = [...todo.values()], addEntry = (path, sha) => treeEntries.push({ path, mode: '100644', type: 'blob', sha });
  const dbPath = 'blobs/' + dh + '.enc', needDb = !Sync.F[dbPath], total = list.length + (needDb ? 1 : 0); let done = 0;
  await pool(list, 3, async e => { progress(`در حال ارسال فایل‌ها (${++done} از ${total})…`); addEntry('blobs/' + e.h + '.enc', await putBlob(await encrypt(key, e.bytes))); });
  if (needDb) { progress('در حال ارسال دیتابیس…'); addEntry(dbPath, await putBlob(await encrypt(key, dbBytes))); }

  const n = (latest ? latest.n : 0) + 1, now = new Date(), ts = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const size = dbBytes.length + entries.reduce((s, e) => s + e.s, 0);
  const manifest = { v: 1, time: now.toISOString(), dbd: 'pwa:' + dh, db: dh, files: entries, skipped: M0.skipped || [] };
  const vpath = `versions/${pad6(n)}_${ts}_${size}.enc`, msha = await putBlob(await encrypt(key, enc.encode(JSON.stringify(manifest))));
  addEntry(vpath, msha); manCache[msha] = manifest;
  let all = [...Sync.VERS, { n, size, path: vpath, sha: msha, time: now }], removed = [];

  // حذف نسخه‌های قدیمی‌تر از تعداد مجاز و فایل‌هایی که دیگر هیچ نسخه‌ای لازمشان ندارد
  const keep = Math.max(1, +S.keep || 10);
  if (all.length > keep) {
    try {
      progress('در حال پاک‌سازی نسخه‌های قدیمی…');
      const kept = all.slice(-keep), dropped = all.slice(0, -keep), refs = new Set();
      for (const v of kept) { const m = await manifestOf(v, key); refs.add(m.db); m.files.forEach(f => refs.add(f.h)); }
      dropped.forEach(v => { removed.push(v.path); treeEntries.push({ path: v.path, mode: '100644', type: 'blob', sha: null }); });
      Object.keys(Sync.F).filter(p => p.startsWith('blobs/') && !refs.has(p.slice(6, -4))).forEach(p => { removed.push(p); treeEntries.push({ path: p, mode: '100644', type: 'blob', sha: null }); });
      all = kept;
    } catch { removed = []; for (let i = treeEntries.length - 1; i >= 0; i--) if (treeEntries[i].sha === null) treeEntries.splice(i, 1); }
  }
  progress('در حال ثبت نسخه جدید…');
  const t = await GH('POST', '/git/trees', { base_tree: Sync.TREE, tree: treeEntries });
  const c = await GH('POST', '/git/commits', { message: 'sync ' + n, tree: t.sha, parents: [Sync.HEAD] });
  const r = await GH('PATCH', '/git/refs/heads/' + S.br, { sha: c.sha }, { ok: [422] });
  if (r.status === 422) throw Error('همزمان نسخه دیگری روی مخزن ثبت شد؛ چند لحظه بعد دوباره تلاش کنید');
  Sync.HEAD = c.sha; Sync.TREE = t.sha; treeEntries.forEach(e => { if (e.sha) Sync.F[e.path] = e.sha; else delete Sync.F[e.path]; });
  Sync.VERS = all; Sync.LATEST = Sync.BASE = Sync.LOADED = n; Sync.M = manifest;
  for (const e of Core.FILES.values()) if (e.bytes) { bput(e.h, e.bytes); delete e.bytes; }
  return { changed: true, n, removed: removed.length };
};

if (typeof module !== 'undefined' && module.exports) module.exports = Sync; else root.Sync = Sync;
})(typeof self !== 'undefined' ? self : globalThis);
