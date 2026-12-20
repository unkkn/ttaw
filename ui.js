'use strict';
/* نماها و عملیات برنامه (هم‌ارز صفحه‌های برنامه رایانه) */
const cu = () => Core.currencyLabel(), no3 = Core.orderNo, sg = Core.signed;
const cls = n => (n >= 0 ? 'pos' : 'neg');
const cmpA = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
const opt = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const moneyIn = (id, v) => `<input id=${id} inputmode=numeric dir=ltr placeholder="0" value="${v ? fm(v) : ''}" oninput="A.mf(this);A.fd()">`;
const readMoney = id => Core.fromDisplay(Core.parseMoney($('#' + id).value));
const kindName = k => Core.KIND_LABELS[k] || '';

// ---------------------------------------------------------------- انتخاب تاریخ شمسی (سال | ماه | روز)
function dateField(id, val, parts = 'ymd') {
  const t = Core.parseYMD(val) || Core.todayYMD(), ty = Core.todayYMD()[0], y = t[0], m = Math.min(Math.max(t[1], 1), 12);
  const lo = Math.min(ty - 5, y), hi = Math.max(ty + 2, y), yrs = []; for (let i = lo; i <= hi; i++) yrs.push([i, i]);
  const dm = dim(y, m), d = Math.min(t[2], dm), days = []; for (let i = 1; i <= dm; i++) days.push([i, i]);
  return `<div class=dt id=${id}><select id=${id}y onchange="A.dfc('${id}');A.fd()">${opt(yrs, y)}</select>` +
    (parts !== 'y' ? `<select id=${id}m onchange="A.dfc('${id}');A.fd()">${opt(Core.MONTHS.map((n, i) => [i + 1, `${i + 1} - ${n}`]), m)}</select>` : '') +
    (parts === 'ymd' ? `<select id=${id}d onchange="A.fd()">${opt(days, d)}</select>` : '') + '</div>';
}
const dim = (y, m) => { try { return Core.daysInMonth(y, m); } catch { return 29; } };
A.dfc = id => { const dEl = $('#' + id + 'd'); if (!dEl) return; const y = +$('#' + id + 'y').value, m = +$('#' + id + 'm').value, cur = +dEl.value, n = dim(y, m); let h = ''; for (let i = 1; i <= n; i++) h += `<option value=${i} ${i === Math.min(cur, n) ? 'selected' : ''}>${i}</option>`; dEl.innerHTML = h; };
const dateVal = id => Core.fmtYMD(+$('#' + id + 'y').value, $('#' + id + 'm') ? +$('#' + id + 'm').value : 1, $('#' + id + 'd') ? +$('#' + id + 'd').value : 1);

// ---------------------------------------------------------------- ورود / قفل
views.setup = () => ({ title: COMPANY, html: `<div class=hero><img src=logo-full.png alt=""><div class=m>اطلاعات شما رمزنگاری‌شده روی گیت‌هاب خودتان می‌ماند</div></div><div class=c><label style="margin-top:0">آدرس مخزن</label><input id=r dir=ltr placeholder="user/repo" autocapitalize=off autocomplete=off><div class=m>مثال: ali/arvin-data</div><label>توکن گیت‌هاب</label><input id=k dir=ltr type=password autocomplete=off><label>رمز رمزنگاری</label><input id=p type=password><div class=row><button class=p onclick="A.connect()">اتصال و فعال‌سازی اثر انگشت</button></div></div>` });
views.lock = () => ({ title: COMPANY, html: `<div class=hero style="padding-top:24px"><img src=logo-full.png alt=""></div><div class=c style="text-align:center"><p>برای باز کردن، اثر انگشت را تأیید کنید</p><button class=p onclick="A.boot()">باز کردن با اثر انگشت</button><div class=row><button onclick="A.clearConn()">پاک کردن اتصال</button></div></div>` });

// ---------------------------------------------------------------- لیست سفارش‌ها
const OS = { s: '', k: 'id', desc: true };
function orderRows() {
  const key = { id: x => x.id, company: x => x.company.toLowerCase(), title: x => x.title.toLowerCase(), date: x => Core.parseYMD(x.date) || [0, 0, 0], status: x => x.status.toLowerCase(), income: x => x.income, cost: x => x.cost, profit: x => x.income - x.cost }[OS.k];
  const r = Core.ordersSummary(OS.s); r.sort((a, b) => { const x = key(a), y = key(b), c = Array.isArray(x) ? cmpA(x, y) : x < y ? -1 : x > y ? 1 : 0; return OS.desc ? -c : c; }); return r;
}
function fillOrders() {
  const r = orderRows(), inc = r.reduce((s, o) => s + o.income, 0), cost = r.reduce((s, o) => s + o.cost, 0);
  $('#l').innerHTML = r.map(o => `<div class="c tap" onclick="A.open(${o.id})"><div class=r><b>${esc(o.company)}</b><b>${fm(o.income)} <span class=m>${cu()}</span></b></div><div class=m>${no3(o.id)} · ${esc(o.title)}</div><div class=r style="margin-top:6px"><span class=chip>${esc(o.status)}</span><span class=m>${esc(o.date)}</span><b class="${cls(o.income - o.cost)}">${sg(o.income - o.cost)}</b></div></div>`).join('') || '<div class=empty>سفارشی پیدا نشد</div>';
  $('#tot').innerHTML = `<div class=m>${r.length} سفارش</div><div class=tiles><div>جمع درآمد<b>${fm(inc)}</b></div><div>جمع پرداخت‌ها<b>${fm(cost)}</b></div><div>سود خالص<b class="${cls(inc - cost)}">${sg(inc - cost)}</b></div></div>`;
}
views.orders = () => {
  const n = Core.trashedOrders().length, cols = [['id', 'شماره'], ['company', 'سفارش‌دهنده'], ['title', 'عنوان'], ['date', 'تاریخ'], ['status', 'وضعیت'], ['income', 'درآمد'], ['cost', 'جمع پرداخت‌ها'], ['profit', 'سود خالص']];
  return { title: 'سفارش‌ها', keep: V.keep, after: fillOrders, html: `<input id=s type=search placeholder="جستجو (سفارش‌دهنده، عنوان، وضعیت)" value="${esc(OS.s)}" oninput="A.osearch(this.value)"><div class=sort><select onchange="OS.k=this.value;fillOrders()">${cols.map(([k, l]) => `<option value=${k} ${OS.k === k ? 'selected' : ''}>مرتب‌سازی: ${l}</option>`).join('')}</select><button onclick="OS.desc=!OS.desc;this.textContent=OS.desc?'▼':'▲';fillOrders()">${OS.desc ? '▼' : '▲'}</button></div><div id=l></div><div id=tot class=c></div><div class=row><button onclick="A.go({t:'trash'})">سطل بازیافت${n ? ` (${n})` : ''}</button><button onclick="A.report(Core.ordersReport(orderRows(),OS.s))">خروجی</button></div><button class="a fab" onclick="A.newOrder()">＋ سفارش جدید</button>` };
};
A.osearch = v => { OS.s = v; fillOrders(); };
A.open = id => A.go({ t: 'order', id });

// ---------------------------------------------------------------- پروفایل سفارش
const filesList = (oid, pid) => Core.attachList(oid, pid).map(a => { const e = Core.filePathOf(oid, a.filename); return `<div class=fl><span>📎 <bdi>${esc(a.filename)}</bdi></span><span class=m style="flex:none">${e ? Core.humanSize(e.s) : ''}</span><button class="s" onclick="A.viewFile(${oid},'${esc(a.filename).replace(/'/g, '&#39;')}')">نمایش</button></div>`; }).join('');
views.order = v => {
  const id = v.id, o = Core.getOrder(id); if (!o || o.deleted_at) return { title: '', html: '<div class=empty>سفارش پیدا نشد</div>' };
  const ps = Core.purchases(id), out = ps.filter(p => p.kind === 'out').reduce((s, p) => s + p.amount, 0), rec = ps.filter(p => p.kind === 'in').reduce((s, p) => s + p.amount, 0), all = o.income + rec, profit = all - out, dep = Core.depositOn(), nDel = Core.trashedPurchaseCount(id);
  const names = {}; Core.listAccounts().forEach(a => { names[a.id] = a.name; }); const per = {};
  if (o.income_account_id in names && o.income) per[names[o.income_account_id]] = [o.income, 0];
  ps.forEach(p => { const e = per[p.account_name] = per[p.account_name] || [0, 0]; e[p.kind === 'in' ? 0 : 1] += p.amount; });
  const perRows = Object.entries(per).filter(([, x]) => x[0] || x[1]);
  const files = filesList(id, null), counts = Core.attachmentCounts(id);
  return {
    title: `سفارش ${no3(id)}`, html: `<div class=c><div class=r><b>${esc(o.company)}</b><span class=chip>${esc(o.status)}</span></div><div class=m>${esc(o.title)} · ${esc(o.date)}</div>
<div class=tiles><div>درآمد کل<b>${fm(all)}</b></div><div>جمع پرداخت‌ها<b class=neg>${fm(out)}</b></div>${dep ? `<div>بیعانه دریافتی<b class=pos>${fm(o.deposit)}</b></div>` : ''}${dep ? `<div>مانده مبلغ سفارش<b class="${o.income - o.deposit > 0 ? 'neg' : 'pos'}">${fm(o.income - o.deposit)}</b></div>` : ''}<div class=big>سود / زیان خالص (${cu()})<b class="${cls(profit)}">${sg(profit)}</b></div></div>
<div class=m>مبلغ سفارش ${fm(o.income)} + واریزی‌ها ${fm(rec)}</div>${o.notes ? `<p style="white-space:pre-wrap">${esc(o.notes)}</p>` : ''}
${perRows.length ? `<div class=tw><table><tr><th>حساب</th><th>واریز</th><th>پرداخت</th><th>خالص</th></tr>${perRows.map(([n, x]) => `<tr><td>${esc(n)}</td><td class="num pos">${fm(x[0])}</td><td class="num neg">${fm(x[1])}</td><td class="num ${cls(x[0] - x[1])}"><b>${sg(x[0] - x[1])}</b></td></tr>`).join('')}</table></div>` : ''}
<div class="row wrap"><button onclick="A.editOrder(${id})">ویرایش سفارش</button><button class=a onclick="A.report(Core.orderSummaryReport(${id}))">خروجی خلاصه</button></div><div class=row><button class=d onclick="A.delOrder(${id})">حذف سفارش</button></div></div>
${files ? `<div class=c><b>فایل‌های سفارش</b>${files}</div>` : ''}
<div class=r style="margin:14px 0 8px"><b>آیتم‌های سفارش</b><button class="a s" onclick="A.editItem(${id})">＋ آیتم</button></div>
${ps.map(p => `<div class="c tap" onclick="A.editItem(${id},${p.id})"><div class=r><b class="${p.kind === 'in' ? 'pos' : 'neg'}">آیتم ${p.no} · ${p.kind === 'in' ? 'واریز' : 'پرداخت'}</b><b class="${p.kind === 'in' ? 'pos' : 'neg'}">${fm(p.amount)}</b></div><div class=m>${esc(p.account_name)} · ${esc(p.date)}${counts[p.id] ? ` · 📎 ${counts[p.id]}` : ''}</div>${p.description ? `<div class=m style="white-space:pre-wrap">${esc(p.description)}</div>` : ''}</div>`).join('') || '<div class=empty>آیتمی ثبت نشده</div>'}
${nDel ? `<button onclick="A.go({t:'delItems',oid:${id}})">آیتم‌های حذف‌شده (${nDel})</button>` : ''}`
  };
};
A.delOrder = id => act(async () => { if (await confirmQ('حذف سفارش', 'این سفارش به سطل بازیافت منتقل می‌شود (فایل‌هایش می‌ماند و هر وقت خواستید بازیابی می‌شود). ادامه می‌دهید؟')) { Core.trashOrder(id); A.pop(); toast('به سطل بازیافت رفت'); } });

// ---------------------------------------------------------------- ویجت فایل‌ها (در فرم سفارش و آیتم)
let FORM = null;
function fw() {
  const f = FORM, ex = f.existing.filter(a => !f.removes.includes(a.id));
  return ex.map(a => { const e = Core.filePathOf(f.oid, a.filename); return `<div class=fl><span>📎 <bdi>${esc(a.filename)}</bdi></span><span class=m style="flex:none">${e ? Core.humanSize(e.s) : ''}</span><button class=s type=button onclick="A.viewFile(${f.oid},'${esc(a.filename).replace(/'/g, '&#39;')}')">نمایش</button><button class="s d" type=button onclick="A.rmFile(${a.id})">حذف</button></div>`; }).join('') +
    f.adds.map((a, i) => `<div class=fl>${a.url ? `<img src="${a.url}">` : '📄'}<span><bdi>${esc(a.name)}</bdi> <span class=m>(جدید · ${Core.humanSize(a.bytes.length)})</span></span><button class="s d" type=button onclick="A.rmAdd(${i})">حذف</button></div>`).join('') || '<div class=m>فایلی نیست.</div>';
}
const fwBox = () => `<h4>فایل‌ها (عکس، فیش، فاکتور، ...)</h4><div class=c id=fwl>${fw()}</div><input type=file id=fi multiple hidden onchange="A.addFiles(this)"><input type=file id=fc accept="image/*" capture=environment hidden onchange="A.addFiles(this)"><div class=row><button type=button onclick="$('#fc').click()">📷 عکس گرفتن</button><button type=button onclick="$('#fi').click()">＋ انتخاب فایل</button></div>`;
const rfw = () => { $('#fwl').innerHTML = fw(); };
A.addFiles = inp => act(async () => { for (const f of inp.files) { const p = await prepFile(f); if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif)$/i.test(p.name)) p.url = URL.createObjectURL(new Blob([p.bytes])); FORM.adds.push(p); } inp.value = ''; A.fd(); rfw(); });
A.rmFile = id => { FORM.removes.push(id); A.fd(); rfw(); };
A.rmAdd = i => { const a = FORM.adds.splice(i, 1)[0]; if (a.url) URL.revokeObjectURL(a.url); A.fd(); rfw(); };

// ---------------------------------------------------------------- فرم سفارش
A.newOrder = () => { FORM = { oid: null, adds: [], removes: [], existing: [] }; A.go({ t: 'orderForm', id: null }); };
A.editOrder = id => { FORM = { oid: id, adds: [], removes: [], existing: Core.attachList(id, null) }; A.go({ t: 'orderForm', id }); };
views.orderForm = v => {
  const o = v.id != null ? Core.getOrder(v.id) : { company: '', title: '', date: Core.todayStr(), status: Core.statusNames()[0] || '', income: 0, notes: '', income_account_id: null, deposit: 0 }, dep = Core.depositOn();
  const sts = Core.statusNames(); if (o.status && !sts.includes(o.status)) sts.push(o.status);
  return {
    title: v.id != null ? `ویرایش سفارش ${no3(v.id)}` : 'سفارش جدید', html: `<div class=c oninput="A.fd()"><label style="margin-top:0">سفارش‌دهنده</label><input id=fco value="${esc(o.company)}" placeholder="مثلاً: شرکت ایکس"><label>عنوان</label><input id=fti value="${esc(o.title)}" placeholder="عنوان سفارش / شماره مناقصه"><label>تاریخ</label>${dateField('fdt', o.date)}<label>وضعیت</label><select id=fst>${opt(sts.map(s => [s, s]), o.status)}</select><label>درآمد - مبلغ سفارش (${cu()})</label>${moneyIn('fin', o.income)}<label>واریز مبلغ سفارش به حساب</label><select id=fac onchange="A.fd()">${opt([['', '— بدون حساب (روی موجودی حساب‌ها اثر نکند) —'], ...Core.listAccounts().map(a => [a.id, a.name])], o.income_account_id == null ? '' : o.income_account_id)}</select>${dep ? `<label>بیعانه (${cu()})</label>${moneyIn('fdp', o.deposit)}` : ''}<label>توضیحات</label><textarea id=fno>${esc(o.notes)}</textarea></div>${fwBox()}<div class=row><button class=p onclick="A.saveForm()">ذخیره سفارش و فایل‌ها</button></div>`
  };
};
async function saveOrder() {
  const company = $('#fco').value.trim(); if (!company) throw Error('نام سفارش‌دهنده را وارد کنید');
  const income = readMoney('fin'), dep = Core.depositOn(), old = FORM.oid != null ? Core.getOrder(FORM.oid) : null, deposit = dep ? readMoney('fdp') : (old ? old.deposit : 0);
  if (dep && deposit > income) throw Error('بیعانه نمی‌تواند از مبلغ سفارش بیشتر باشد');
  if (FORM.oid == null) {
    const olds = Core.foldersWithNumber(Core.nextOrderId());
    if (olds.length) { const c = await ask('شماره سفارش قبلاً استفاده شده', `سفارش جدید شماره ${no3(Core.nextOrderId())} می‌گیرد ولی فایل‌هایی با همین شماره (احتمالاً از یک سفارش حذف‌شده) مانده:\n\n${olds.map(x => '• ' + x).join('\n')}`, ['پوشه قدیمی پاک شود', 'نگه دار و ادامه بده', 'انصراف']); if (c === 2 || c === -1) return; if (c === 0) Core.removeFolders(olds); }
  }
  const oldName = FORM.oid != null ? Core.orderDirName(FORM.oid) : null, acc = $('#fac').value;
  const id = Core.saveOrder({ id: FORM.oid, company, title: $('#fti').value.trim(), date: dateVal('fdt'), status: $('#fst').value, income, notes: $('#fno').value.trim(), accountId: acc === '' ? null : +acc, deposit });
  if (oldName) { Core.renameOrderFolder(id, oldName); if (oldName !== Core.orderDirName(id)) Core.normalizeFiles(id); }
  Core.applyAttachments(id, null, FORM.adds, FORM.removes); FORM.adds.forEach(a => a.url && URL.revokeObjectURL(a.url));
  A.formDirty = 0; if (FORM.oid == null) A.replace({ t: 'order', id }); else A.pop(); toast('✓ ذخیره شد');
}

// ---------------------------------------------------------------- فرم آیتم
A.editItem = (oid, id) => {
  if (!Core.listAccounts().length) return toast('اول از «تنظیمات» حداقل یک حساب اضافه کنید');
  FORM = { oid, pid: id || null, adds: [], removes: [], existing: id ? Core.attachList(oid, id) : [] }; A.go({ t: 'itemForm', oid, id });
};
views.itemForm = v => {
  const p = v.id ? Core.purchase(v.id) : { kind: 'out', date: Core.todayStr(), account_id: Core.listAccounts()[0].id, amount: 0, description: '' };
  return {
    title: v.id ? `ویرایش آیتم ${p.no}` : 'آیتم جدید', html: `<div class=c oninput="A.fd()"><label style="margin-top:0">نوع</label><select id=ik onchange="$('#ial').textContent=this.value=='out'?'از حساب':'به حساب'">${opt([['out', kindName('out')], ['in', kindName('in')]], p.kind)}</select><label>تاریخ</label>${dateField('idt', p.date)}<label id=ial>${p.kind === 'out' ? 'از حساب' : 'به حساب'}</label><select id=iac>${opt(Core.listAccounts().map(a => [a.id, a.name]), p.account_id)}</select><label>مبلغ (${cu()})</label>${moneyIn('iam', p.amount)}<label>شرح</label><textarea id=ide>${esc(p.description)}</textarea></div>${fwBox()}<div class=row><button class=p onclick="A.saveForm()">ذخیره آیتم</button>${v.id ? `<button class=d onclick="A.delItem(${v.oid},${v.id})">حذف</button>` : ''}</div>`
  };
};
async function saveItem() {
  const amount = readMoney('iam'); if (amount <= 0) throw Error('مبلغ را وارد کنید');
  const pid = Core.savePurchase(FORM.pid, FORM.oid, { date: dateVal('idt'), accountId: +$('#iac').value, amount, desc: $('#ide').value.trim(), kind: $('#ik').value });
  Core.applyAttachments(FORM.oid, pid, FORM.adds, FORM.removes); FORM.adds.forEach(a => a.url && URL.revokeObjectURL(a.url)); A.formDirty = 0; A.pop(); toast('✓ ذخیره شد');
}
A.saveForm = () => act(() => (V.t === 'orderForm' ? saveOrder() : saveItem()));
A.delItem = (oid, id) => act(async () => { if (await confirmQ('حذف آیتم', 'این آیتم حذف شود؟\n(به «آیتم‌های حذف‌شده» می‌رود و هر وقت خواستید بازیابی می‌شود)')) { Core.trashPurchase(id, oid); A.formDirty = 0; A.pop(); } });

// ---------------------------------------------------------------- آیتم‌های حذف‌شده و سطل بازیافت
views.delItems = v => {
  const r = Core.trashedPurchases(v.oid);
  return { title: `آیتم‌های حذف‌شده — ${no3(v.oid)}`, html: (r.map(p => `<div class=c><div class=r><b class="${p.kind === 'in' ? 'pos' : 'neg'}">آیتم ${p.no} · ${p.kind === 'in' ? 'واریز' : 'پرداخت'}</b><b>${fm(p.amount)}</b></div><div class=m>${esc(p.account_name)} · ${esc(p.date)} · حذف: ${Core.fmtDeletedAt(p.deleted_at)}</div>${p.description ? `<div class=m>${esc(p.description)}</div>` : ''}<div class=row><button class=p onclick="A.restoreItem(${v.oid},${p.id})">بازیابی</button><button class=d onclick="A.purgeItem(${v.oid},${p.id})">حذف نهایی</button></div></div>`).join('') || '<div class=empty>آیتم حذف‌شده‌ای نیست</div>') + '<div class=m>آیتم‌های حذف‌شده در جمع‌ها و موجودی حساب‌ها حساب نمی‌شوند.</div>' };
};
A.restoreItem = (oid, id) => { Core.restorePurchase(id, oid); render(); };
A.purgeItem = (oid, id) => act(async () => {
  if (!await confirmQ('حذف نهایی', 'این آیتم برای همیشه حذف می‌شود و دیگر قابل بازیابی نیست. مطمئنی؟')) return;
  const n = Core.attachList(oid, id).length; let del = false; if (n) del = await confirmQ('فایل‌های آیتم', `${n} فایل پیوست این آیتم هم پاک شود؟`);
  Core.purgePurchase(id, oid, del); render();
});
views.trash = () => {
  const r = Core.trashedOrders();
  return { title: 'سطل بازیافت', html: (r.map(o => `<div class=c><div class=r><b>${esc(o.company)}</b><span class=chip>${esc(o.status)}</span></div><div class=m>${no3(o.id)} · ${esc(o.title)} · ${esc(o.date)}</div><div class=m>تاریخ حذف: ${Core.fmtDeletedAt(o.deleted_at)}</div><div class=row><button class=p onclick="A.restoreOrder(${o.id})">بازیابی</button><button class=d onclick="A.purgeOrder(${o.id})">حذف نهایی</button></div></div>`).join('') || '<div class=empty>سطل خالی است</div>') + `<div class=m>سفارش‌های حذف‌شده در لیست‌ها، داشبورد و موجودی حساب‌ها حساب نمی‌شوند. شماره آن‌ها تا حذف نهایی رزرو است.</div>${r.length ? '<div class=row><button class=d onclick="A.emptyTrash()">خالی کردن سطل</button></div>' : ''}` };
};
A.restoreOrder = id => { Core.restoreOrder(id); render(); };
const hasFiles = id => Core.FILES && [...Core.FILES.keys()].some(p => p.startsWith(Core.orderDirName(id) + '/'));
A.purgeOrder = id => act(async () => {
  if (!await confirmQ('حذف نهایی', 'این سفارش و همه آیتم‌هایش برای همیشه حذف می‌شود و دیگر قابل بازیابی نیست. مطمئنی؟')) return;
  const del = hasFiles(id) ? await confirmQ('فایل‌ها', 'فایل‌های این سفارش هم پاک شود؟ (اگر «خیر» بزنید فایل‌ها می‌مانند)') : false;
  Core.purgeOrder(id, del); render();
});
A.emptyTrash = () => act(async () => {
  const r = Core.trashedOrders(); if (!await confirmQ('خالی کردن سطل', `${r.length} سفارش برای همیشه حذف می‌شود و دیگر قابل بازیابی نیست. مطمئنی؟`)) return;
  let del = false; if (r.some(o => hasFiles(o.id))) { const c = await ask('فایل‌ها', 'فایل‌های این سفارش‌ها هم پاک شود؟', ['فایل‌ها هم پاک شود', 'فایل‌ها بماند', 'انصراف']); if (c === 2 || c === -1) return; del = c === 0; }
  r.forEach(o => Core.purgeOrder(o.id, del)); render();
});

// ---------------------------------------------------------------- داشبورد
const DS = { mode: 'month', y: 0, m: 0, st: '' };
views.dash = () => {
  if (!DS.y) { const t = Core.todayYMD(); DS.y = t[0]; DS.m = t[1]; }
  const d = Core.dashboard(DS.mode, DS.y, DS.m, DS.st || null), ty = Core.todayYMD()[0], yrs = []; for (let i = Math.min(ty - 5, DS.y); i <= Math.max(ty + 2, DS.y); i++) yrs.push([i, i]);
  return {
    title: DS.mode === 'month' ? 'داشبورد ماهانه' : 'داشبورد سالانه', keep: V.keep, html: `<div class=seg><button class="${DS.mode === 'month' ? 'on' : ''}" onclick="A.dmode('month')">ماهانه</button><button class="${DS.mode === 'year' ? 'on' : ''}" onclick="A.dmode('year')">سالانه</button></div>
<div class=dt style="margin-top:12px"><select onchange="DS.y=+this.value;A.dr()">${opt(yrs, DS.y)}</select>${DS.mode === 'month' ? `<select onchange="DS.m=+this.value;A.dr()">${opt(Core.MONTHS.map((n, i) => [i + 1, n]), DS.m)}</select>` : ''}</div>
<select style="margin-top:10px" onchange="DS.st=this.value;A.dr()">${opt([['', 'همه وضعیت‌ها'], ...Core.statusNames().map(s => [s, s])], DS.st)}</select>
<div class=c style="margin-top:12px"><b>آمار ${esc(d.periodName)}</b><div class=tiles><div>تعداد سفارش‌ها<b>${d.rows.length}</b></div><div>جمع درآمد<b>${fm(d.inc)}</b></div><div>جمع پرداخت‌ها<b>${fm(d.cost)}</b></div><div class=big>سود / زیان خالص (${cu()})<b class="${cls(d.net)}">${sg(d.net)}</b></div></div>
<div class=m>سودده: ${d.win} · زیان‌ده: ${d.loss} · سر به سر: ${d.even}</div><div class=m>${d.byStatus.length ? 'تفکیک وضعیت: ' + d.byStatus.map(([s, n]) => `${esc(s)}: ${n}`).join(' · ') : 'تفکیک وضعیت: —'}</div>${d.noDate ? `<div class=m>${d.noDate} سفارش هیچ تاریخ معتبری ندارد و در داشبورد نمی‌آید.</div>` : ''}</div>
${DS.mode === 'year' ? `<div class=tw><table><tr><th>ماه</th><th>تعداد</th><th>درآمد</th><th>پرداخت‌ها</th><th>سود / زیان</th></tr>${d.byMonth.map(b => `<tr><td>${Core.MONTHS[b.month - 1]}</td><td class=num>${b.n}</td><td class=num>${fm(b.inc)}</td><td class=num>${fm(b.cost)}</td><td class="num ${b.n ? cls(b.inc - b.cost) : ''}">${sg(b.inc - b.cost)}</td></tr>`).join('')}<tr class=tot><td>جمع سال</td><td class=num>${d.rows.length}</td><td class=num>${fm(d.inc)}</td><td class=num>${fm(d.cost)}</td><td class=num>${sg(d.net)}</td></tr></table></div>` : ''}
${d.rows.map(r => `<div class="c tap" onclick="A.open(${r.oid})"><div class=r><b>${esc(r.company)}</b><b class="${cls(r.income - r.cost)}">${sg(r.income - r.cost)}</b></div><div class=m>${esc(r.title)} · ${Core.fmtYMD(...r.base)} · ${esc(r.status)}</div><div class=m>درآمد ${fm(r.income)} · پرداخت ${fm(r.cost)}</div></div>`).join('') || '<div class=empty>سفارشی در این دوره نیست</div>'}
<div class=row><button onclick="A.report(Core.dashboardReport(Core.dashboard(DS.mode,DS.y,DS.m,DS.st||null)))">خروجی</button></div>`
  };
};
A.dmode = m => { DS.mode = m; A.dr(); };
A.dr = () => { V.keep = 1; render(); V.keep = 0; };

// ---------------------------------------------------------------- حساب‌ها
views.accts = () => {
  const tot = Core.accountTotals(); let grand = 0;
  const rows = Core.accountsFull().map(a => { const [i, o] = tot[a.id] || [0, 0], live = a.opening + i - o; grand += live; return `<div class="c tap" onclick="A.go({t:'acct',id:${a.id}})"><div class=r><b>${esc(a.name)}</b><b class="${cls(live)}">${sg(live)} ${cu()}</b></div><div class=m>واریزی ${fm(i)} · پرداختی ${fm(o)}</div></div>`; });
  return { title: 'مدیریت حساب‌ها', html: `<div class=c><div class=r><b>جمع موجودی همه حساب‌ها</b><b class="${cls(grand)}">${sg(grand)} ${cu()}</b></div></div>${rows.join('') || '<div class=empty>حسابی ثبت نشده</div>'}<button class="a fab" onclick="A.accountDlg()">＋ حساب جدید</button>` };
};
A.accountDlg = id => act(async () => {
  const a = id ? Core.q1('select name, opening from accounts where id=?', [id]) : { name: '', opening: 0 };
  const r = await dialogForm(id ? 'ویرایش حساب' : 'حساب جدید', [{ k: 'name', l: 'نام حساب', v: a.name }, { k: 'opening', l: `موجودی اولیه (${cu()})`, v: a.opening, money: true }]); if (!r) return;
  if (!r.name) throw Error('نام حساب را وارد کنید');
  try { if (id) { if (r.name !== a.name) Core.renameAccount(id, r.name); Core.setAccountOpening(id, r.opening); } else Core.addAccount(r.name, r.opening); } catch (e) { throw Error(/UNIQUE/.test(e.message) ? 'حسابی با این نام وجود دارد' : e.message); }
  render();
});
A.delAccount = id => act(async () => {
  const a = Core.q1('select name from accounts where id=?', [id]), n = Core.accountUsage()[id] || 0;
  if (n) return toast(`حساب «${a.name}» در ${n} آیتم/سفارش استفاده شده و حذف نمی‌شود؛ می‌توانید نامش را ویرایش کنید`, 6000);
  if (await confirmQ('حذف حساب', `حساب «${a.name}» حذف شود؟`)) { Core.deleteAccount(id); A.pop(); }
});
views.acct = v => {
  const led = Core.accountLedger(v.id), got = led.rows.reduce((s, r) => s + (r.delta > 0 ? r.delta : 0), 0), spent = -led.rows.reduce((s, r) => s + (r.delta < 0 ? r.delta : 0), 0);
  return {
    title: led.name, html: `<div class=c><div class=tiles><div>موجودی اولیه<b>${sg(led.opening)}</b></div><div>جمع واریزی‌ها<b class=pos>${fm(got)}</b></div><div>جمع پرداختی‌ها<b class=neg>${fm(spent)}</b></div><div class=big>موجودی فعلی (${cu()})<b class="${cls(led.final)}">${sg(led.final)}</b></div></div><div class="row wrap"><button onclick="A.accountDlg(${v.id})">ویرایش نام / موجودی اولیه</button><button onclick="A.report(Core.accountReport(Core.accountLedger(${v.id})))">خروجی گردش</button></div><div class=row><button class=d onclick="A.delAccount(${v.id})">حذف حساب</button></div></div>
<b>گردش حساب</b><div class=m style="margin-bottom:6px">برای دیدن سفارش، روی ردیف بزنید.</div>
${[...led.rows].reverse().map(r => `<div class="c tap" onclick="A.open(${r.oid})"><div class=r><span class=m>${esc(r.date)}</span><b class="${cls(r.delta)}">${sg(r.delta, true)}</b></div><div>${esc(r.label)}</div><div class=m>${esc(r.itemText)}${r.desc ? ' · ' + esc(r.desc) : ''}</div><div class=m>موجودی بعد از آن: <b class="${cls(r.bal)}">${sg(r.bal)}</b></div></div>`).join('')}
<div class=c><div class=r><b>موجودی اولیه</b><b class="${cls(led.opening)}">${sg(led.opening)}</b></div></div>`
  };
};

// ---------------------------------------------------------------- همگام‌سازی
views.sync = () => {
  const vs = [...Sync.VERS].reverse();
  return {
    title: 'همگام‌سازی با گیت‌هاب', html: `<div class=c><div>مخزن: <span dir=ltr>${esc(S.repo)}</span></div><div>نسخه بارگذاری‌شده: <b>${Sync.LOADED}</b> · آخرین نسخه روی گیت‌هاب: <b>${Sync.LATEST}</b></div><div style="margin-top:6px">${blocked ? '<b class=neg>تداخل با نسخه گیت‌هاب؛ تصمیم بگیرید</b>' : dirty ? '<b class=neg>تغییرات ارسال‌نشده دارید</b>' : '<span class=pos>همه چیز همگام است</span>'}</div>
<div class=row><button class=p onclick="A.push()">همگام‌سازی الان (ارسال)</button></div><div class=row><button onclick="A.pull()">دریافت مجدد آخرین نسخه</button><button onclick="A.refreshVers()">به‌روزرسانی لیست</button></div></div>
<b>نسخه‌های روی گیت‌هاب</b>${vs.map(x => `<div class=c><div class=r><b>نسخه ${x.n}${x.n === Sync.LOADED ? ' ✓' : ''}</b><span class=m>${Core.fmtDeletedAt(Core.nowStampOf(x.time))}</span></div><div class=m>${Core.humanSize(x.size)}</div>${x.n !== Sync.LOADED ? `<div class=row><button onclick="A.pull(false,${x.n})">بارگذاری این نسخه</button></div>` : ''}</div>`).join('') || '<div class=empty>لیست نسخه‌ها خالی است</div>'}<div class=m>بارگذاری نسخه قدیمی‌تر، آن را روی گوشی می‌آورد؛ با «ذخیره تغییرات» به‌عنوان نسخه‌ی جدید ثبت می‌شود.</div>`
  };
};
Core.nowStampOf = d => { const p = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
A.refreshVers = () => act(async () => { await withBusy('در حال دریافت لیست نسخه‌ها…', () => Sync.remote()); render(); });

// ---------------------------------------------------------------- تنظیمات
views.settings = () => {
  const usage = Core.statusUsage(), au = Core.accountUsage(), sts = Core.listStatuses();
  return {
    title: 'تنظیمات', html: `<div class=c><b>واحد پول</b><label style="margin-top:8px">واحد نمایش و ورود مبالغ</label><select onchange="A.setCur(this.value)">${opt([['toman', 'تومان'], ['rial', 'ریال']], Core.cur)}</select><div class=m>مبالغ ثبت‌شده تغییری نمی‌کنند؛ فقط نمایش و ورود مبلغ‌ها (۱ تومان = ۱۰ ریال).</div>
<label class=ck><input type=checkbox ${Core.depositOn() ? 'checked' : ''} onchange="A.setDep(this.checked)">فعال‌سازی فیلد «بیعانه» در سفارش</label></div>
<div class=c><div class=r><b>وضعیت‌های سفارش</b><button class="a s" onclick="A.statusDlg()">＋ افزودن</button></div>${sts.map((s, i) => `<div class=fl><span>${esc(s.name)}${usage[s.name] ? ` <span class=m>(${usage[s.name]} سفارش)</span>` : ''}</span><button class=s onclick="A.mvStatus(${s.id},-1)" ${i ? '' : 'disabled'}>▲</button><button class=s onclick="A.mvStatus(${s.id},1)" ${i < sts.length - 1 ? '' : 'disabled'}>▼</button><button class=s onclick="A.statusDlg(${s.id})">ویرایش</button><button class="s d" onclick="A.delStatus(${s.id})">حذف</button></div>`).join('')}<div class=m>تغییر نام یک وضعیت در سفارش‌های موجود هم اعمال می‌شود.</div></div>
<div class=c><div class=r><b>حساب‌ها</b><button class="a s" onclick="A.accountDlg()">＋ افزودن</button></div>${Core.accountsFull().map(a => `<div class=fl><span>${esc(a.name)}${au[a.id] ? ` <span class=m>(${au[a.id]} مورد)</span>` : ''}</span><button class=s onclick="A.accountDlg(${a.id})">ویرایش</button><button class="s d" onclick="A.delAccount(${a.id})">حذف</button></div>`).join('')}</div>
<div class=c><b>گیت‌هاب و همگام‌سازی</b><div class=m dir=ltr style="text-align:right">${esc(S.repo)}</div>
<label class=ck><input type=checkbox ${S.auto ? 'checked' : ''} onchange="A.setAuto(this.checked)">ارسال خودکار بعد از هر تغییر</label><label>تأخیر ارسال خودکار (ثانیه)</label><input inputmode=numeric dir=ltr value="${S.delay || 20}" onchange="A.setNum('delay',this.value,5,600)"><label>تعداد نسخه‌های نگه‌داشته‌شده روی گیت‌هاب</label><input inputmode=numeric dir=ltr value="${S.keep || 10}" onchange="A.setNum('keep',this.value,1,100)">
<div class=row><button onclick="A.newToken()">تغییر توکن</button><button class=d onclick="A.clearConn()">پاک کردن اتصال این گوشی</button></div></div><div class=m style="text-align:center">نسخه برنامه موبایل ${APP_VER}</div>`
  };
};
A.setCur = u => { Core.setCurrency(u); render(); };
A.setDep = on => Core.setDeposit(on);
A.setAuto = on => { S.auto = on; savePrefs(); scheduleAuto(); };
A.setNum = (k, v, lo, hi) => { const n = Math.min(hi, Math.max(lo, parseInt(Core.toEn(v), 10) || lo)); S[k] = n; savePrefs(); render(); };
A.statusDlg = id => act(async () => {
  const old = id ? Core.listStatuses().find(s => s.id === id).name : '', r = await dialogForm(id ? 'ویرایش وضعیت' : 'وضعیت جدید', [{ k: 'name', l: 'نام وضعیت', v: old }]); if (!r || !r.name || r.name === old) return;
  try { id ? Core.renameStatus(id, r.name) : Core.addStatus(r.name); } catch (e) { throw Error(/UNIQUE/.test(e.message) ? 'وضعیتی با این نام وجود دارد' : e.message); } render();
});
A.delStatus = id => act(async () => {
  const s = Core.listStatuses().find(x => x.id === id), n = Core.statusUsage()[s.name] || 0;
  if (n) return toast(`وضعیت «${s.name}» در ${n} سفارش استفاده شده؛ اول وضعیت آن سفارش‌ها را عوض کنید`, 6000);
  if (Core.listStatuses().length <= 1) return toast('حداقل یک وضعیت باید باقی بماند');
  if (await confirmQ('حذف وضعیت', `وضعیت «${s.name}» حذف شود؟`)) { Core.deleteStatus(id); render(); }
});
A.mvStatus = (id, d) => { Core.moveStatus(id, d); render(); };
A.newToken = () => act(async () => {
  const r = await dialogForm('تغییر توکن گیت‌هاب', [{ k: 't', l: 'توکن جدید', v: '' }]); if (!r || !r.t) return;
  const old = S.token; S.token = r.t.trim();
  try { await withBusy('در حال بررسی توکن…', () => Sync.remote()); await lockSave(); toast('توکن به‌روز شد'); } catch (e) { S.token = old; throw e; }
});

// ---------------------------------------------------------------- گزارش (پیش‌نمایش، Excel، PDF)
A.report = rep => A.go({ t: 'report', rep });
views.report = v => ({ title: v.rep.title, html: `<div class=row style="margin:0 0 12px"><button class=p onclick="A.xlsx()">ذخیره Excel</button><button class=a onclick="A.pdf()">PDF / چاپ</button></div><div class=report id=rep>${Core.reportHTML(v.rep, COMPANY)}</div><div class=m style="margin-top:8px">برای PDF، در پنجره چاپ گزینه «ذخیره به‌صورت PDF» را انتخاب کنید.</div>` });
const repName = r => Core.safeName(r.title, 80) + ' ' + Core.todayStr().replace(/\//g, '-');
A.xlsx = () => act(() => saveFile(repName(V.rep) + '.xlsx', new Blob([Core.reportXLSX(V.rep, COMPANY)], { type: MIME.xlsx })));
A.pdf = () => {
  $('#printbox').innerHTML = `<div class=report>${Core.reportHTML(V.rep, COMPANY)}</div>`;
  let st = $('#pgcss'); if (!st) { st = document.createElement('style'); st.id = 'pgcss'; document.head.appendChild(st); }
  st.textContent = `@page{size:A4 ${V.rep.landscape ? 'landscape' : 'portrait'};margin:10mm}`;
  const prev = document.title; document.title = repName(V.rep); window.print(); setTimeout(() => { document.title = prev; }, 1500);
};
