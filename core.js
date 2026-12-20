'use strict';
/* هسته برنامه: منطق حسابداری، دیتابیس، فایل‌ها، گزارش‌ها و خروجی Excel
   (هم‌ارز ماژول‌های database / storage / report_builders / exports برنامه رایانه) */
(function (root) {
const Core = {};
let D = null;
Core.setDB = d => { D = d; };
Core.db = () => D;
Core.onChange = null;                       // برنامه اصلی این را برای «تغییر جدید» تنظیم می‌کند

// ---------------------------------------------------------------- ثابت‌ها
const ORDER_FILES_DIR = '\u0641\u0627\u06cc\u0644\u200c\u0647\u0627\u06cc \u0633\u0641\u0627\u0631\u0634';  // «فایل‌های سفارش»
const SUMMARY_NAME = '\u062e\u0644\u0627\u0635\u0647 \u0633\u0641\u0627\u0631\u0634.txt';                 // «خلاصه سفارش.txt»
const ITEM_PREFIX = '\u0622\u06cc\u062a\u0645';                                                            // «آیتم»
const KIND_LABELS = { out: 'پرداخت از حساب', in: 'واریز به حساب' };
const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
Object.assign(Core, { ORDER_FILES_DIR, SUMMARY_NAME, ITEM_PREFIX, KIND_LABELS, MONTHS, MAX_FILE: 50 * 1024 * 1024 });

// ---------------------------------------------------------------- ابزارهای SQL
const q = (s, p = []) => { const st = D.prepare(s); try { st.bind(p); const r = []; while (st.step()) r.push(st.getAsObject()); return r; } finally { st.free(); } };
const q1 = (s, p) => q(s, p)[0];
const run = (s, p = []) => { D.run(s, p); Core.onChange && Core.onChange(); };
Core.q = q; Core.q1 = q1; Core.run = run;

// ---------------------------------------------------------------- متن و عدد
const toEn = s => String(s == null ? '' : s).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660);
Core.toEn = toEn;
Core.cur = 'toman';
const U = () => (Core.cur === 'rial' ? 10 : 1);
Core.currencyLabel = () => (Core.cur === 'rial' ? 'ریال' : 'تومان');
Core.toDisplay = n => Math.trunc(n) * U();
Core.fromDisplay = n => (Core.cur === 'rial' ? Math.floor((n + 5) / 10) : n);
Core.fmt = n => (Math.trunc(n) * U()).toLocaleString('en-US');
Core.money = n => Core.fmt(n) + ' ' + Core.currencyLabel();
Core.signed = (n, plus) => { n = Math.trunc(n); let t = Core.fmt(n); if (plus && n > 0) t = '+' + t; return '\u200e' + t; };
Core.parseMoney = t => { const d = toEn(t).replace(/\D/g, ''); return d ? parseInt(d, 10) : 0; };
Core.orderNo = id => String(id).padStart(3, '0');
Core.humanSize = n => { const u = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت']; let i = 0; n = +n; while (n >= 1024 && i < 3) { n /= 1024; i++; } return i ? n.toFixed(1) + ' ' + u[i] : Math.trunc(n) + ' ' + u[0]; };

// ---------------------------------------------------------------- تاریخ شمسی
const div = (a, b) => Math.trunc(a / b), mod = (a, b) => a - Math.trunc(a / b) * b;
const JB = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
function jalCal(jy) {
  let gy = jy + 621, leapJ = -14, jp = JB[0], jm, jump, n, i;
  if (jy < jp || jy >= JB[JB.length - 1]) throw new Error('Invalid Jalaali year ' + jy);
  for (i = 1; i < JB.length; i++) { jm = JB[i]; jump = jm - jp; if (jy < jm) break; leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4); jp = jm; }
  n = jy - jp; leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150, march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4); if (leap === -1) leap = 4;
  return { leap, gy, march };
}
const g2d = (gy, gm, gd) => { let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408; return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752; };
function d2j(jdn) {
  let j = 4 * jdn + 139361631; j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308, gm = mod(div(i, 153), 12) + 1, gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  let jy = gy - 621; const r = jalCal(jy), jdn1f = g2d(gy, 3, r.march); let k = jdn - jdn1f, jm, jd;
  if (k >= 0) { if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 }; k -= 186; }
  else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
  jm = 7 + div(k, 30); jd = mod(k, 30) + 1; return { jy, jm, jd };
}
Core.gregToJalali = (gy, gm, gd) => d2j(g2d(gy, gm, gd));
Core.daysInMonth = (y, m) => (m <= 6 ? 31 : m <= 11 ? 30 : (jalCal(y).leap === 0 ? 30 : 29));
Core.todayYMD = () => { const n = new Date(); const j = d2j(g2d(n.getFullYear(), n.getMonth() + 1, n.getDate())); return [j.jy, j.jm, j.jd]; };
Core.fmtYMD = (y, m, d) => String(y).padStart(4, '0') + '/' + String(m).padStart(2, '0') + '/' + String(d).padStart(2, '0');
Core.todayStr = () => Core.fmtYMD(...Core.todayYMD());
Core.parseYMD = t => {
  const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(toEn(t || '')); if (!m) return null;
  let y = +m[1], mo = +m[2], d = +m[3];
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  if (y < 100) y += 1400; return [y, mo, d];
};
const cmpArr = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
const ymdKey = t => Core.parseYMD(t) || [0, 0, 0];
Core.nowStamp = () => { const n = new Date(), p = x => String(x).padStart(2, '0'); return n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate()) + ' ' + p(n.getHours()) + ':' + p(n.getMinutes()) + ':' + p(n.getSeconds()); };
Core.fmtDeletedAt = ts => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(ts || ''); if (!m) return ts || '';
  const j = d2j(g2d(+m[1], +m[2], +m[3])); return Core.fmtYMD(j.jy, j.jm, j.jd) + '  ' + m[4] + ':' + m[5];
};

// ---------------------------------------------------------------- نام امن
const BAD = /[<>:"\/\\|?*\x00-\x1f]/g;
const safeName = (s, limit = 100) => { s = String(s || '').replace(BAD, ' ').replace(/\s+/g, ' ').trim(); s = Array.from(s).slice(0, limit).join('').trim(); return s.replace(/^[ .]+|[ .]+$/g, ''); };
Core.safeName = safeName;
const extOf = n => { const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i) : ''; };
const stemOf = n => { const i = n.lastIndexOf('.'); return i > 0 ? n.slice(0, i) : n; };

// ---------------------------------------------------------------- دیتابیس: طرح و مهاجرت
Core.migrate = () => {
  const cols = t => q(`pragma table_info(${t})`).map(r => r.name);
  const tables = q("select name from sqlite_master where type='table'").map(r => r.name);
  for (const t of ['settings', 'accounts', 'orders', 'statuses', 'purchases', 'attachments']) if (!tables.includes(t)) throw new Error('ساختار دیتابیس ناقص است؛ یک بار برنامه رایانه را باز و همگام کنید.');
  if (cols('purchases').includes('account')) throw new Error('دیتابیس قدیمی است؛ یک بار برنامه رایانه را باز و همگام کنید.');
  D.run('PRAGMA foreign_keys=ON');
  let ch = false;
  const add = (t, c, def) => { if (!cols(t).includes(c)) { D.run(`alter table ${t} add column ${c} ${def}`); ch = true; } };
  add('accounts', 'opening', 'integer not null default 0');
  add('orders', 'income_account_id', 'integer references accounts(id) on delete restrict');
  add('orders', 'deposit', 'integer not null default 0');
  add('orders', 'deleted_at', 'text');
  add('purchases', 'kind', "text not null default 'out'");
  add('purchases', 'deleted_at', 'text');
  Core.cur = Core.getSetting('currency', 'toman') === 'rial' ? 'rial' : 'toman';
  return ch;
};

// ---------------------------------------------------------------- تنظیمات
Core.getSetting = (k, d) => { const r = q1('select value v from settings where key=?', [k]); return r ? r.v : d; };
Core.setSetting = (k, v) => run('insert or replace into settings(key,value) values(?,?)', [k, String(v)]);
Core.depositOn = () => Core.getSetting('deposit_enabled', '1') === '1';
Core.setCurrency = u => { Core.setSetting('currency', u); Core.cur = u === 'rial' ? 'rial' : 'toman'; Core.touchAll(); };
Core.setDeposit = on => { Core.setSetting('deposit_enabled', on ? '1' : '0'); Core.touchAll(); };

// ---------------------------------------------------------------- حساب‌ها
Core.listAccounts = () => q('select id, name from accounts order by id');
Core.accountsFull = () => q('select id, name, opening from accounts order by id');
Core.accountUsage = () => {
  const u = {};
  q('select account_id a, count(*) n from purchases group by account_id').forEach(r => { u[r.a] = r.n; });
  q('select income_account_id a, count(*) n from orders where income_account_id is not null group by income_account_id').forEach(r => { u[r.a] = (u[r.a] || 0) + r.n; });
  return u;
};
Core.addAccount = (name, opening = 0) => { run('insert into accounts(name, opening) values(?,?)', [name, opening]); return q1('select last_insert_rowid() i').i; };
Core.renameAccount = (id, name) => { run('update accounts set name=? where id=?', [name, id]); Core.touchAll(); };
Core.setAccountOpening = (id, v) => run('update accounts set opening=? where id=?', [v, id]);
Core.deleteAccount = id => run('delete from accounts where id=?', [id]);
Core.accountTotals = () => {
  const t = {};
  q(`select p.account_id a, coalesce(sum(case when p.kind='in' then p.amount end),0) i, coalesce(sum(case when p.kind='out' then p.amount end),0) o
     from purchases p join orders o on o.id=p.order_id where p.deleted_at is null and o.deleted_at is null group by p.account_id`).forEach(r => { t[r.a] = [r.i, r.o]; });
  q('select income_account_id a, coalesce(sum(income),0) s from orders where income_account_id is not null and deleted_at is null group by income_account_id').forEach(r => { const c = t[r.a] || [0, 0]; t[r.a] = [c[0] + r.s, c[1]]; });
  return t;
};
// گردش یک حساب (قدیمی‌ترین اول): {pid, oid, company, title, no, date, kind, amount, desc}
Core.accountMovements = aid => {
  const rows = q(`select p.id pid, p.order_id oid, o.company, o.title, p.no, p.date, p.kind, p.amount, p.description \`desc\`
     from purchases p join orders o on o.id=p.order_id where p.account_id=? and p.deleted_at is null and o.deleted_at is null`, [aid]);
  q('select id oid, company, title, date, income from orders where income_account_id=? and income<>0 and deleted_at is null', [aid])
    .forEach(o => rows.push({ pid: 0, oid: o.oid, company: o.company, title: o.title, no: 0, date: o.date, kind: 'in', amount: o.income, desc: '' }));
  rows.sort((a, b) => cmpArr([...ymdKey(a.date), a.oid, a.no, a.pid], [...ymdKey(b.date), b.oid, b.no, b.pid]));
  return rows;
};
// گردش با موجودی پس از هر ردیف
Core.accountLedger = aid => {
  const a = q1('select id, name, opening from accounts where id=?', [aid]); let bal = a.opening;
  const rows = Core.accountMovements(aid).map(m => {
    const delta = m.kind === 'in' ? m.amount : -m.amount; bal += delta;
    const label = [Core.orderNo(m.oid), m.company, m.title].filter(Boolean).join(' - ');
    const kt = KIND_LABELS[m.kind] || '';
    return { oid: m.oid, date: m.date, label, itemText: m.no === 0 ? `مبلغ سفارش (${kt})` : `${m.no} (${kt})`, desc: m.desc, delta, bal };
  });
  return { id: a.id, name: a.name, opening: a.opening, rows, final: bal };
};

// ---------------------------------------------------------------- وضعیت‌ها
Core.listStatuses = () => q('select id, name from statuses order by sort, id');
Core.statusNames = () => Core.listStatuses().map(s => s.name);
Core.statusUsage = () => { const u = {}; q('select status s, count(*) n from orders group by status').forEach(r => { u[r.s] = r.n; }); return u; };
Core.addStatus = name => { const n = q1('select coalesce(max(sort), -1)+1 n from statuses').n; run('insert into statuses(name, sort) values(?,?)', [name, n]); };
Core.renameStatus = (id, nw) => { const old = q1('select name from statuses where id=?', [id]).name; run('update statuses set name=? where id=?', [nw, id]); run('update orders set status=? where status=?', [nw, old]); Core.touchAll(); };
Core.deleteStatus = id => run('delete from statuses where id=?', [id]);
Core.moveStatus = (id, delta) => {
  const ids = Core.listStatuses().map(s => s.id), i = ids.indexOf(id), j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]]; ids.forEach((x, p) => run('update statuses set sort=? where id=?', [p, x]));
};

// ---------------------------------------------------------------- سفارش‌ها
Core.ordersSummary = (search = '') => q(`
  select o.id, o.company, o.title, o.date, o.status,
         o.income + coalesce(sum(case when p.kind='in' then p.amount end),0) income,
         coalesce(sum(case when p.kind='out' then p.amount end),0) cost
  from orders o left join purchases p on p.order_id=o.id and p.deleted_at is null
  where o.deleted_at is null and (o.company like ?1 or o.title like ?1 or o.status like ?1)
  group by o.id order by o.id desc`, ['%' + search + '%']);
Core.ordersWithBaseDate = () => {
  const orders = q(`select o.id, o.company, o.title, o.date, o.status,
     o.income + coalesce((select sum(p.amount) from purchases p where p.order_id=o.id and p.kind='in' and p.deleted_at is null),0) income,
     coalesce((select sum(p.amount) from purchases p where p.order_id=o.id and p.kind='out' and p.deleted_at is null),0) cost
     from orders o where o.deleted_at is null`);
  const pd = {}; q('select order_id o, date d from purchases where deleted_at is null').forEach(r => { (pd[r.o] = pd[r.o] || []).push(r.d); });
  return orders.map(o => {
    const c = [o.date, ...(pd[o.id] || [])].map(Core.parseYMD).filter(Boolean).sort(cmpArr);
    return { oid: o.id, company: o.company, title: o.title, status: o.status, income: o.income, cost: o.cost, base: c[0] || null };
  });
};
Core.activeOrderIds = () => q('select id from orders where deleted_at is null order by id').map(r => r.id);
Core.allOrderIds = () => q('select id from orders order by id').map(r => r.id);
Core.getOrder = id => q1('select company, title, date, status, income, notes, income_account_id, deposit, deleted_at from orders where id=?', [id]);
Core.orderExists = id => !!q1('select 1 x from orders where id=?', [id]);
Core.isOrderDeleted = id => { const r = q1('select deleted_at d from orders where id=?', [id]); return !!(r && r.d); };
Core.nextOrderId = () => { const used = new Set(q('select id from orders').map(r => r.id)); let n = 1; while (used.has(n)) n++; return n; };
// ذخیره سفارش؛ شماره سفارش را برمی‌گرداند
Core.saveOrder = o => {
  let id = o.id;
  if (id == null) {
    id = Core.nextOrderId();
    run('insert into orders(id,company,title,date,status,income,notes,income_account_id,deposit) values(?,?,?,?,?,?,?,?,?)',
      [id, o.company, o.title, o.date, o.status, o.income, o.notes, o.accountId == null ? null : o.accountId, o.deposit]);
  } else {
    run('update orders set company=?,title=?,date=?,status=?,income=?,notes=?,income_account_id=?,deposit=? where id=?',
      [o.company, o.title, o.date, o.status, o.income, o.notes, o.accountId == null ? null : o.accountId, o.deposit, id]);
  }
  Core.touch(id); return id;
};
Core.trashOrder = id => { run('update orders set deleted_at=? where id=? and deleted_at is null', [Core.nowStamp(), id]); };
Core.restoreOrder = id => { run('update orders set deleted_at=null where id=?', [id]); Core.touch(id); };
Core.trashedOrders = () => q('select id, company, title, date, status, deleted_at from orders where deleted_at is not null order by deleted_at desc, id desc');
Core.purgeOrder = (id, deleteFiles) => {
  const dir = Core.orderDirName(id);
  run('delete from orders where id=?', [id]);
  run("update sqlite_sequence set seq=(select coalesce(max(id),0) from orders) where name='orders'");
  Core.sumDirty.delete(id);
  if (deleteFiles) for (const p of [...Core.FILES.keys()]) if (p.startsWith(dir + '/')) Core.FILES.delete(p);
};

// ---------------------------------------------------------------- آیتم‌ها
Core.purchases = oid => q(`select p.id, p.no, p.date, p.account_id, a.name account_name, p.amount, p.description, p.kind
  from purchases p join accounts a on a.id=p.account_id where p.order_id=? and p.deleted_at is null order by p.no, p.id`, [oid]);
Core.purchase = id => q1('select id, order_id, no, date, account_id, amount, description, kind from purchases where id=?', [id]);
Core.trashedPurchases = oid => q(`select p.id, p.no, p.date, p.account_id, a.name account_name, p.amount, p.description, p.kind, p.deleted_at
  from purchases p join accounts a on a.id=p.account_id where p.order_id=? and p.deleted_at is not null order by p.deleted_at desc, p.no`, [oid]);
Core.trashedPurchaseCount = oid => q1('select count(*) n from purchases where order_id=? and deleted_at is not null', [oid]).n;
Core.trashPurchase = (id, oid) => { run('update purchases set deleted_at=? where id=? and deleted_at is null', [Core.nowStamp(), id]); Core.touch(oid); };
Core.restorePurchase = (id, oid) => { run('update purchases set deleted_at=null where id=?', [id]); Core.touch(oid); };
Core.savePurchase = (id, oid, p) => {
  if (id == null) {
    const no = q1('select coalesce(max(no),0)+1 n from purchases where order_id=?', [oid]).n;
    run('insert into purchases(order_id,no,date,account_id,amount,description,kind) values(?,?,?,?,?,?,?)', [oid, no, p.date, p.accountId, p.amount, p.desc, p.kind]);
    id = q1('select last_insert_rowid() i').i;
  } else run('update purchases set date=?,account_id=?,amount=?,description=?,kind=? where id=?', [p.date, p.accountId, p.amount, p.desc, p.kind, id]);
  Core.touch(oid); return id;
};
Core.purgePurchase = (id, oid, deleteFiles) => {
  const names = Core.attachList(oid, id).map(a => a.filename);
  run('delete from purchases where id=?', [id]);
  run('delete from attachments where order_id=? and purchase_id=?', [oid, id]);
  if (deleteFiles) { const dir = Core.orderDirName(oid) + '/' + ORDER_FILES_DIR + '/'; names.forEach(n => Core.FILES.delete(dir + n)); }
  Core.touch(oid);
};

// ---------------------------------------------------------------- نام پوشه و فایل‌ها (هم‌ارز storage.py)
Core.orderNames = id => q1('select company, title from orders where id=?', [id]) || { company: '', title: '' };
Core.orderDirName = id => {
  const { company, title } = Core.orderNames(id);
  const parts = [Core.orderNo(id), safeName(company, 50)]; if (title) parts.push(safeName(title, 40));
  return parts.filter(Boolean).join(' - ');
};
const fileBase = id => { const { company, title } = Core.orderNames(id); return safeName(title, 60) || safeName(company, 60) || Core.orderNo(id); };
const filePrefix = (id, pid) => { const b = fileBase(id); if (pid == null) return b + ' '; const p = Core.purchase(pid); return `${b} ${ITEM_PREFIX} ${p ? p.no : 0} - `; };
Core.attachList = (oid, pid) => q('select id, filename from attachments where order_id=? and purchase_id is ? order by id', [oid, pid == null ? null : pid]);
Core.allAttachments = oid => q('select id, purchase_id pid, filename from attachments where order_id=? order by id', [oid]);
Core.attachmentCounts = oid => { const c = {}; q('select purchase_id p, count(*) n from attachments where order_id=? and purchase_id is not null group by purchase_id', [oid]).forEach(r => { c[r.p] = r.n; }); return c; };

Core.FILES = new Map();                 // مسیر نسبی ← {p, h, s, bytes?}  (هم‌ارز فهرست files در مانیفست)
Core.sumDirty = new Set(); Core.sumAll = false;
Core.loadFiles = list => { Core.FILES = new Map(); (list || []).forEach(e => Core.FILES.set(e.p, { p: e.p, h: e.h, s: e.s })); Core.sumDirty = new Set(); Core.sumAll = false; };
Core.touch = id => { if (id != null) Core.sumDirty.add(id); };
Core.touchAll = () => { Core.sumAll = true; };
Core.attachPath = (oid, filename) => Core.orderDirName(oid) + '/' + ORDER_FILES_DIR + '/' + filename;
Core.filePathOf = (oid, filename) => Core.FILES.get(Core.attachPath(oid, filename));
Core.foldersWithNumber = id => {
  const pre = Core.orderNo(id) + ' - ', s = new Set();
  for (const p of Core.FILES.keys()) { const d = p.split('/')[0]; if (p.includes('/') && d.startsWith(pre)) s.add(d); }
  return [...s].sort();
};
Core.removeFolders = names => { for (const p of [...Core.FILES.keys()]) if (names.includes(p.split('/')[0])) Core.FILES.delete(p); };
const usedStems = (oid, dir) => {
  const s = new Set(Core.allAttachments(oid).map(a => stemOf(a.filename).toLowerCase()));
  const pre = dir + '/' + ORDER_FILES_DIR + '/';
  for (const p of Core.FILES.keys()) if (p.startsWith(pre)) s.add(stemOf(p.slice(pre.length)).toLowerCase());
  return s;
};
const nextName = (oid, pid, srcName, used) => {
  const prefix = filePrefix(oid, pid), ext = extOf(srcName); let n = 1;
  while (used.has((prefix + n).toLowerCase())) n++;
  used.add((prefix + n).toLowerCase()); return prefix + n + ext;
};
// adds: [{name, bytes}]  removes: [id]
Core.applyAttachments = (oid, pid, adds, removes) => {
  const dir = Core.orderDirName(oid), base = dir + '/' + ORDER_FILES_DIR + '/';
  for (const id of removes || []) {
    const r = q1('select filename f from attachments where id=?', [id]);
    if (r) { Core.FILES.delete(base + r.f); run('delete from attachments where id=?', [id]); }
  }
  const used = usedStems(oid, dir);
  for (const a of adds || []) {
    const fn = nextName(oid, pid, a.name, used), p = base + fn;
    Core.FILES.set(p, { p, s: a.bytes.length, bytes: a.bytes });
    run('insert into attachments(order_id,purchase_id,filename) values(?,?,?)', [oid, pid == null ? null : pid, fn]);
  }
  Core.touch(oid);
};
// نام همه فایل‌های سفارش را به الگوی «عنوان + عدد» برمی‌گرداند
Core.normalizeFiles = oid => {
  const base = Core.orderDirName(oid) + '/' + ORDER_FILES_DIR + '/', counters = {}, plan = [];
  for (const a of Core.allAttachments(oid)) {
    const k = a.pid == null ? 'o' : a.pid; counters[k] = (counters[k] || 0) + 1;
    const nw = filePrefix(oid, a.pid) + counters[k] + extOf(a.filename);
    if (nw !== a.filename && Core.FILES.has(base + a.filename)) plan.push([a.id, a.filename, nw]);
  }
  const staged = plan.map(([id, old, nw]) => { const e = Core.FILES.get(base + old); Core.FILES.delete(base + old); return [id, e, nw]; });
  for (const [id, e, nw0] of staged) {
    let nw = nw0, n = 1; while (Core.FILES.has(base + nw)) nw = stemOf(nw0) + ` (${n++})` + extOf(nw0);
    e.p = base + nw; Core.FILES.set(e.p, e); run('update attachments set filename=? where id=?', [nw, id]);
  }
};
// اگر نام/عنوان سفارش عوض شده، مسیر فایل‌ها (پوشه سفارش) هم عوض می‌شود
Core.renameOrderFolder = (oid, oldName) => {
  const nw = Core.orderDirName(oid); if (!oldName || oldName === nw) return;
  const ents = [...Core.FILES.keys()].filter(p => p.startsWith(oldName + '/'));
  if (!ents.length || [...Core.FILES.keys()].some(p => p.startsWith(nw + '/'))) return;
  for (const p of ents) { const e = Core.FILES.get(p); Core.FILES.delete(p); e.p = nw + p.slice(oldName.length); Core.FILES.set(e.p, e); }
};

// ---------------------------------------------------------------- «خلاصه سفارش.txt»
Core.buildSummary = oid => {
  const o = Core.getOrder(oid); if (!o || o.deleted_at) return null;
  const purchases = Core.purchases(oid), m = Core.money;
  const total = purchases.filter(p => p.kind === 'out').reduce((s, p) => s + p.amount, 0);
  const received = purchases.filter(p => p.kind === 'in').reduce((s, p) => s + p.amount, 0);
  const perOut = {}, perIn = {}; Core.listAccounts().forEach(a => { perOut[a.name] = 0; });
  for (const p of purchases) { const b = p.kind === 'out' ? perOut : perIn; b[p.account_name] = (b[p.account_name] || 0) + p.amount; }
  const accNames = {}; Core.listAccounts().forEach(a => { accNames[a.id] = a.name; });
  const L = [];
  L.push(`خلاصه سفارش شماره ${Core.orderNo(oid)}`, '='.repeat(44), `سفارش‌دهنده: ${o.company}`);
  if (o.title) L.push(`عنوان: ${o.title}`);
  L.push(`تاریخ: ${o.date}`, `وضعیت: ${o.status}`);
  if (o.notes) { L.push('توضیحات:'); L.push(o.notes); }
  L.push('', '--- خلاصه مالی ---');
  L.push(`درآمد سفارش: ${m(o.income)}` + (o.income_account_id in accNames ? `   (واریز به حساب: ${accNames[o.income_account_id]})` : ''));
  if (Core.depositOn()) { L.push(`بیعانه دریافتی: ${m(o.deposit)}`); L.push(`مانده مبلغ سفارش: ${m(o.income - o.deposit)}`); }
  L.push(`واریزی‌ها (واریز به حساب): ${m(received)}`);
  for (const [n, v] of Object.entries(perIn)) L.push(`   - ${n}: ${m(v)}`);
  L.push(`جمع کل درآمد: ${m(o.income + received)}`, `جمع پرداخت‌ها (پرداخت از حساب): ${m(total)}`);
  for (const [n, v] of Object.entries(perOut)) L.push(`   - ${n}: ${m(v)}`);
  L.push(`سود خالص: ${m(o.income + received - total)}`, '', '--- آیتم‌ها ---');
  if (!purchases.length) L.push('(آیتمی ثبت نشده)');
  for (const p of purchases) {
    L.push(`${p.no}) ${KIND_LABELS[p.kind] || ''} | تاریخ: ${p.date} | حساب: ${p.account_name} | مبلغ: ${m(p.amount)}`);
    if (p.description) L.push(`    شرح: ${p.description}`);
    const f = Core.attachList(oid, p.id); if (f.length) L.push('    فایل‌ها: ' + f.map(x => x.filename).join('، '));
  }
  const of = Core.attachList(oid, null);
  if (of.length) { L.push('', '--- فایل‌های سفارش ---'); of.forEach(f => L.push(`  ${f.filename}`)); }
  L.push('', `آخرین به‌روزرسانی: ${Core.todayStr()}`);
  return L.join('\n') + '\n';
};
const utf8 = s => new TextEncoder().encode(s);
Core.flushSummaries = () => {
  const ids = Core.sumAll ? Core.activeOrderIds() : [...Core.sumDirty];
  for (const oid of ids) {
    const t = Core.buildSummary(oid); if (t == null) continue;
    const bytes = new Uint8Array([0xEF, 0xBB, 0xBF, ...utf8(t)]), p = Core.orderDirName(oid) + '/' + SUMMARY_NAME;
    Core.FILES.set(p, { p, s: bytes.length, bytes });
  }
  Core.sumDirty = new Set(); Core.sumAll = false;
};

// ---------------------------------------------------------------- داشبورد
Core.dashboard = (mode, y, m, status) => {
  const all = Core.ordersWithBaseDate(); let noDate = 0; const rows = [];
  for (const r of all) {
    if (!r.base) { noDate++; continue; }
    if (r.base[0] !== y || (mode === 'month' && r.base[1] !== m)) continue;
    if (status && r.status !== status) continue; rows.push(r);
  }
  rows.sort((a, b) => cmpArr([...a.base, a.oid], [...b.base, b.oid]));
  const inc = rows.reduce((s, r) => s + r.income, 0), cost = rows.reduce((s, r) => s + r.cost, 0);
  const win = rows.filter(r => r.income - r.cost > 0).length, loss = rows.filter(r => r.income - r.cost < 0).length;
  const order = Core.statusNames(); [...new Set(rows.map(r => r.status))].filter(s => !order.includes(s)).sort().forEach(s => order.push(s));
  const byStatus = order.map(s => [s, rows.filter(r => r.status === s).length]).filter(x => x[1]);
  const byMonth = []; for (let mo = 1; mo <= 12; mo++) { const rs = rows.filter(r => r.base[1] === mo); byMonth.push({ month: mo, n: rs.length, inc: rs.reduce((s, r) => s + r.income, 0), cost: rs.reduce((s, r) => s + r.cost, 0) }); }
  const periodName = mode === 'month' ? `${MONTHS[m - 1]} ${y}` : `سال ${y}`;
  return { mode, y, m, status, rows, noDate, inc, cost, net: inc - cost, win, loss, even: rows.length - win - loss, byStatus, byMonth, periodName };
};

// ---------------------------------------------------------------- گزارش‌ها (هم‌ارز report_builders.py)
const M = n => ({ k: 'm', v: Core.toDisplay(n) }), S = n => ({ k: 's', v: Core.toDisplay(n) }), I = n => ({ k: 'i', v: n });
Core.cellText = c => c == null ? '' : typeof c === 'object' ? (c.k === 'i' ? String(c.v) : '\u200e' + Math.trunc(c.v).toLocaleString('en-US')) : String(c);
const Rep = (title, subtitle, sections, notes, landscape, sheetName) => ({ title, subtitle: subtitle || [], sections, notes: notes || [], landscape: !!landscape, sheetName: sheetName || 'گزارش' });
const Sec = (heading, columns, rows, total) => ({ heading: heading || '', columns: columns || [], rows: rows || [], total: total || null });
Core.ordersReport = (rows, search) => {
  const u = Core.currencyLabel(), inc = rows.reduce((s, r) => s + r.income, 0), cost = rows.reduce((s, r) => s + r.cost, 0);
  const sec = Sec('', ['شماره', 'سفارش‌دهنده', 'عنوان', 'تاریخ', 'وضعیت', `درآمد (${u})`, `جمع پرداخت‌ها (${u})`, `سود خالص (${u})`],
    rows.map(r => [Core.orderNo(r.id), r.company, r.title, r.date, r.status, M(r.income), M(r.cost), S(r.income - r.cost)]),
    ['', 'جمع کل', '', '', '', M(inc), M(cost), S(inc - cost)]);
  const sub = [`تعداد سفارش‌ها: ${rows.length}`]; if (search) sub.push(`فیلتر جستجو: ${search}`);
  return Rep('لیست سفارش‌ها', sub, [sec], [], true, 'لیست سفارش‌ها');
};
Core.dashboardReport = d => {
  const u = Core.currencyLabel(), title = d.mode === 'month' ? 'داشبورد ماهانه' : 'داشبورد سالانه';
  const data = d.rows.map(r => [r.company, r.title, Core.fmtYMD(...r.base), r.status, M(r.income), M(r.cost), S(r.income - r.cost)]);
  const secs = [Sec(`آمار ${d.periodName}`, [], [['تعداد سفارش‌ها', I(d.rows.length)], ['جمع درآمد', M(d.inc)], ['جمع پرداخت‌ها', M(d.cost)], ['سود / زیان خالص', S(d.net)],
    ['سفارش‌های سودده', I(d.win)], ['سفارش‌های زیان‌ده', I(d.loss)], ['سر به سر', I(d.even)]])];
  const cnt = new Map(); d.rows.forEach(r => cnt.set(r.status, (cnt.get(r.status) || 0) + 1));   // ترتیب ردیف‌ها، مثل برنامه رایانه
  if (cnt.size) secs.push(Sec('تفکیک وضعیت', ['وضعیت', 'تعداد'], [...cnt].map(([k, v]) => [k, I(v)])));
  secs.push(Sec('سفارش‌ها', ['سفارش‌دهنده', 'عنوان', 'تاریخ', 'وضعیت', `درآمد (${u})`, `جمع پرداخت‌ها (${u})`, `سود / زیان (${u})`], data, data.length ? ['جمع', '', '', '', M(d.inc), M(d.cost), S(d.net)] : null));
  if (d.mode === 'year') secs.push(Sec('خلاصه ماه‌به‌ماه', ['ماه', 'تعداد سفارش', `درآمد (${u})`, `جمع پرداخت‌ها (${u})`, `سود / زیان (${u})`],
    d.byMonth.map(b => [MONTHS[b.month - 1], I(b.n), M(b.inc), M(b.cost), S(b.inc - b.cost)]), ['جمع سال', I(d.rows.length), M(d.inc), M(d.cost), S(d.net)]));
  const sub = [`دوره: ${d.periodName}`]; if (d.status) sub.push(`فیلتر وضعیت: ${d.status}`);
  const notes = ['مبنای تاریخ هر سفارش، قدیمی‌ترین تاریخ ثبت‌شده برای آن (سفارش یا آیتم‌ها) است.'];
  if (d.noDate) notes.push(`${d.noDate} سفارش هیچ تاریخ معتبری ندارد و در داشبورد نیامده است.`);
  return Rep(title, sub, secs, notes, true, title);
};
Core.accountReport = led => {
  const u = Core.currencyLabel(), rows = [['—', 'موجودی اولیه', '', '', '', S(led.opening)]];
  led.rows.forEach(r => rows.push([r.date, r.label, r.itemText, r.desc, S(r.delta), S(r.bal)]));
  const got = led.rows.reduce((s, r) => s + (r.delta > 0 ? r.delta : 0), 0), spent = -led.rows.reduce((s, r) => s + (r.delta < 0 ? r.delta : 0), 0);
  const sec = Sec('', ['تاریخ', 'سفارش', 'آیتم', 'شرح', `تغییر موجودی (${u})`, `موجودی بعد از آن (${u})`], rows);
  const sum = Sec('خلاصه', [], [['موجودی اولیه', S(led.opening)], ['جمع واریزی‌ها', M(got)], ['جمع پرداختی‌ها', M(spent)], ['موجودی فعلی', S(led.final)]]);
  return Rep(`گردش حساب «${led.name}»`, [`واحد مبلغ: ${u}`], [sum, sec], [], true, 'گردش حساب');
};
Core.orderSummaryReport = oid => {
  const o = Core.getOrder(oid), purchases = Core.purchases(oid), u = Core.currencyLabel();
  const total = purchases.filter(p => p.kind === 'out').reduce((s, p) => s + p.amount, 0), received = purchases.filter(p => p.kind === 'in').reduce((s, p) => s + p.amount, 0);
  const accNames = {}; Core.listAccounts().forEach(a => { accNames[a.id] = a.name; });
  const info = [['سفارش‌دهنده', o.company]]; if (o.title) info.push(['عنوان', o.title]); info.push(['تاریخ', o.date], ['وضعیت', o.status]); if (o.notes) info.push(['توضیحات', o.notes]);
  const fin = [['درآمد سفارش', M(o.income)]];
  if (o.income_account_id in accNames) fin.push(['واریز مبلغ سفارش به حساب', accNames[o.income_account_id]]);
  if (Core.depositOn()) fin.push(['بیعانه دریافتی', M(o.deposit)], ['مانده مبلغ سفارش', M(o.income - o.deposit)]);
  fin.push(['واریزی‌ها (واریز به حساب)', M(received)], ['جمع کل درآمد', M(o.income + received)], ['جمع پرداخت‌ها (پرداخت از حساب)', M(total)], ['سود خالص', S(o.income + received - total)]);
  const per = {}; if (o.income_account_id in accNames && o.income) per[accNames[o.income_account_id]] = [o.income, 0];
  for (const p of purchases) { const e = per[p.account_name] = per[p.account_name] || [0, 0]; e[p.kind === 'in' ? 0 : 1] += p.amount; }
  const perRows = Object.entries(per).filter(([, v]) => v[0] || v[1]).map(([n, v]) => [n, M(v[0]), M(v[1]), S(v[0] - v[1])]);
  const counts = Core.attachmentCounts(oid);
  const items = purchases.map(p => [I(p.no), KIND_LABELS[p.kind] || '', p.date, p.account_name, M(p.amount), p.description, counts[p.id] ? I(counts[p.id]) : '']);
  const secs = [Sec('مشخصات سفارش', [], info), Sec('خلاصه مالی', [], fin)];
  if (perRows.length) secs.push(Sec('تفکیک حساب‌ها', ['حساب', `واریز (${u})`, `پرداخت (${u})`, `خالص (${u})`], perRows));
  secs.push(Sec('آیتم‌ها', ['#', 'نوع', 'تاریخ', 'حساب', `مبلغ (${u})`, 'شرح', 'تعداد فایل'], items.length ? items : [['', 'آیتمی ثبت نشده', '', '', '', '', '']]));
  const files = Core.attachList(oid, null); if (files.length) secs.push(Sec('فایل‌های سفارش', ['نام فایل'], files.map(f => [f.filename])));
  return Rep(`خلاصه سفارش شماره ${Core.orderNo(oid)}`, [`واحد مبلغ: ${u}`], secs, [], false, `سفارش ${Core.orderNo(oid)}`);
};

// ---------------------------------------------------------------- HTML گزارش (پیش‌نمایش و چاپ/PDF)
const escH = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
Core.esc = escH;
Core.reportHTML = (r, company) => {
  const cell = (c, kv, first) => {
    if (c && typeof c === 'object') { const cls = c.k === 's' ? (c.v >= 0 ? ' pos' : ' neg') : ''; return `<td class="num${cls}">${escH(Core.cellText(c))}</td>`; }
    return `<td${kv && first ? ' class="kv"' : ''}>${escH(c).replace(/\n/g, '<br>')}</td>`;
  };
  let h = `<h1>${escH(r.title)}</h1><div class="co">${escH(company || '')}</div>`;
  r.subtitle.forEach(s => { h += `<div>${escH(s)}</div>`; });
  h += `<div class="dt">تاریخ گزارش: ${Core.todayStr()}</div>`;
  for (const s of r.sections) {
    if (s.heading) h += `<h2>${escH(s.heading)}</h2>`;
    h += '<div class="tw"><table>';
    if (s.columns.length) h += '<thead><tr>' + s.columns.map(c => `<th>${escH(c)}</th>`).join('') + '</tr></thead>';
    h += '<tbody>' + s.rows.map(row => '<tr>' + row.map((c, i) => cell(c, !s.columns.length, i === 0)).join('') + '</tr>').join('');
    if (s.total) h += '<tr class="tot">' + s.total.map((c, i) => cell(c, false, i === 0)).join('') + '</tr>';
    h += '</tbody></table></div>';
  }
  r.notes.forEach(n => { h += `<p class="note">${escH(n)}</p>`; });
  return h;
};

// ---------------------------------------------------------------- خروجی Excel (xlsx بدون وابستگی)
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const now = new Date(), dt = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), tm = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const parts = [], cen = []; let off = 0;
  for (const f of files) {
    const name = utf8(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
    h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
    c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), name); off += 30 + name.length + f.data.length;
  }
  const csz = cen.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}
const xe = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = div(n - 1, 26); } return s; };
// سبک‌ها: 0 پیش‌فرض، 1 عنوان، 2 نام شرکت، 3 تیتر بخش، 4 سربرگ جدول، 5 متن، 6 متن پررنگ، 7 مبلغ، 8 مبلغ رنگی، 9 عدد، 10-12 همان‌ها پررنگ، 13 یادداشت
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="[Color10]#,##0;[Red]-#,##0;0"/></numFmts>
<fonts count="7"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="15"/><color rgb="FF1E2B3C"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF8F7248"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FF8F7248"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF545356"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E2B3C"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD3D5D9"/></left><right style="thin"><color rgb="FFD3D5D9"/></right><top style="thin"><color rgb="FFD3D5D9"/></top><bottom style="thin"><color rgb="FFD3D5D9"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="164" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="165" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="1" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
Core.reportXLSX = (rep, company) => {
  const rows = [], widths = {}; let r = 1;
  const put = (R, c, v, st) => { rows[R] = rows[R] || []; rows[R][c] = [v, st]; };
  const w = (c, n) => { widths[c] = Math.max(widths[c] || 8, Math.min(n, 60)); };
  const typed = (R, c, v, bold, border) => {
    if (v && typeof v === 'object') { const st = (v.k === 'm' ? 7 : v.k === 's' ? 8 : 9) + (bold ? 3 : 0); put(R, c, v.v, st); w(c, Core.cellText(v).length + 2); }
    else { put(R, c, v == null ? '' : String(v), bold ? 6 : 5); w(c, String(v == null ? '' : v).length + 2); }
  };
  put(r++, 1, rep.title, 1); put(r++, 1, company || '', 2); rep.subtitle.forEach(s => put(r++, 1, s, 0)); put(r, 1, `تاریخ گزارش: ${Core.todayStr()}`, 0); r += 2;
  for (const s of rep.sections) {
    if (s.heading) put(r++, 1, s.heading, 3);
    if (s.columns.length) { s.columns.forEach((c, i) => { put(r, i + 1, c, 4); w(i + 1, String(c).length + 4); }); r++; }
    const kv = !s.columns.length;
    for (const row of s.rows) { row.forEach((v, i) => typed(r, i + 1, v, kv && i === 0)); r++; }
    if (s.total) { s.total.forEach((v, i) => typed(r, i + 1, v, true)); r++; }
    r++;
  }
  rep.notes.forEach(n => put(r++, 1, n, 13));
  let sd = '';
  rows.forEach((row, R) => { if (!row) return; sd += `<row r="${R}">`; row.forEach((cell, c) => { if (!cell) return; const [v, st] = cell, ref = colL(c) + R; sd += typeof v === 'number' ? `<c r="${ref}" s="${st}"><v>${v}</v></c>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`; }); sd += '</row>'; });
  const cols = '<cols>' + Object.keys(widths).map(c => `<col min="${c}" max="${c}" width="${widths[c]}" customWidth="1"/>`).join('') + '</cols>';
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews>${cols}<sheetData>${sd}</sheetData><printOptions horizontalCentered="1"/><pageSetup orientation="${rep.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const name = xe((rep.sheetName || 'گزارش').replace(/[\[\]:*?\/\\]/g, '').slice(0, 31) || 'گزارش');
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zipStore([
    { name: '[Content_Types].xml', data: utf8(X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>') },
    { name: '_rels/.rels', data: utf8(X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: utf8(X + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: utf8(X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
    { name: 'xl/styles.xml', data: utf8(STYLES) },
    { name: 'xl/worksheets/sheet1.xml', data: utf8(sheet) },
  ]);
};

if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof self !== 'undefined' ? self : globalThis);
