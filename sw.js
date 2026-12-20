const C='arvin-v5',A=['./','index.html','style.css','app.js','ui.js','core.js','sync.js','scrypt.js','sql-wasm.js','sql-wasm.wasm','manifest.webmanifest','icon-192.png','logo-full.png','Vazirmatn-Regular.woff','Vazirmatn-Bold.woff'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// کد برنامه: اول شبکه (تا نسخه جدید فوری بیاید)، اگر نبود کش. فایل‌های سنگین: اول کش.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.origin!=location.origin)return;
const heavy=/\.(wasm|png|woff2?)$/.test(u.pathname);
e.respondWith(caches.open(C).then(async c=>{const m=await c.match(e.request);
if(heavy&&m)return m;
try{const r=await fetch(e.request,{cache:'no-cache'});if(r.ok)c.put(e.request,r.clone());return r}catch{return m||Response.error()}}))});
