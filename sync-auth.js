/* مزامنة الأجهزة لملف الموظفين.
   بتشتغل بس بعد تسجيل الدخول بحساب صاحب الملف، ومحدش تاني يقدر يقرا أو يكتب.
   تصميم وتطوير: محمد طه · جميع الحقوق محفوظة */
(function () {
  var CFG = window.APP_SYNC || {};
  if (!CFG.col || !window.firebase) return;
  var COL = CFG.col, DOC = CFG.doc || 'main', PREFIX = CFG.prefix || '', KEYS = CFG.keys || [];
  var MAXLEN = CFG.maxLen || 300000, ADMIN = String(CFG.admin || '').toLowerCase();
  var LS_DEV = 'appsync.dev';
  var LS_AT = 'appsync.' + COL + '.at';
  var LS_SENT = 'appsync.' + COL + '.sent';
  var LS_BOOT = 'appsync.' + COL + '.boot';
  var db = null, auth = null, unsub = null, applying = false, wTimer = null, pushing = false, pending = false, panel = null, chip = null, chipTimer = null;

  function dev() {
    var d = '';
    try { d = localStorage.getItem(LS_DEV) || ''; } catch (e) {}
    if (!d) { d = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); try { localStorage.setItem(LS_DEV, d); } catch (e) {} }
    return d;
  }
  function getN(k) { try { var v = localStorage.getItem(k); return v === null ? 0 : Number(v) || 0; } catch (e) { return 0; } }
  function setN(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function getS(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function setS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function collect() {
    var out = {}, n = 0;
    for (var i = 0; i < KEYS.length; i++) {
      var k = KEYS[i], raw = null;
      try { raw = localStorage.getItem(PREFIX + k); } catch (e) {}
      if (raw === null || raw.length > MAXLEN) continue;
      out[k] = raw; n += raw.length;
    }
    return { data: out, size: n };
  }

  function staffCount(json) {
    try {
      var o = typeof json === 'string' ? JSON.parse(json) : json;
      if (!o || !o.staff || !o.staff.length) return 0;
      return o.staff.length;
    } catch (e) { return 0; }
  }
  function localRaw() { try { return localStorage.getItem(PREFIX + KEYS[0]) || ''; } catch (e) { return ''; } }
  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function backupLocal() {
    try {
      var raw = localRaw();
      if (!raw) return;
      localStorage.setItem('appsync.' + COL + '.backup.' + stamp(), raw);
      localStorage.setItem('appsync.' + COL + '.backup', raw);
    } catch (e) {}
  }
  function backupCloud() {
    if (!db) return;
    var raw = localRaw();
    if (!raw) return;
    try { db.collection(COL).doc('bak-' + dev() + '-' + stamp()).set({ at: Date.now(), dev: 'bak-' + dev(), data: JSON.stringify(collect().data) }); } catch (e) {}
  }
  function bestCopy() {
    var best = null, n = 0, from = '';
    try {
      var a = JSON.parse(localStorage.getItem('endo_snaps') || '[]');
      for (var i = 0; i < a.length; i++) {
        var c = staffCount(a[i] && a[i].j);
        if (c > n) { n = c; best = a[i].j; from = 'snap'; }
      }
    } catch (e) {}
    try {
      var bk = localStorage.getItem('appsync.' + COL + '.backup') || '';
      var cb = staffCount(bk);
      if (cb > n) { n = cb; best = bk; from = 'backup'; }
    } catch (e) {}
    return { json: best, n: n, from: from };
  }
  function restoreFromSnaps() {
    try {
      if (staffCount(localRaw()) > 0) return false;
      var b = bestCopy(), best = b.json, n = b.n;
      if (!best || n === 0) return false;
      if (n <= staffCount(localRaw())) { return false; }
      backupLocal();
      localStorage.setItem(PREFIX + KEYS[0], best);
      try { localStorage.removeItem(LS_AT); localStorage.removeItem(LS_SENT); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }

  function ui(msg, onClick) {
    if (!document.body) return;
    if (!chip) {
      chip = document.createElement('div');
      chip.setAttribute('dir', 'rtl');
      chip.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483000;font:12px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:rgba(28,34,38,.86);color:#fff;padding:5px 11px;border-radius:999px;transition:opacity .25s;box-shadow:0 2px 8px rgba(0,0,0,.18);max-width:72vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      document.body.appendChild(chip);
    }
    chip.textContent = msg;
    chip.style.opacity = '1';
    chip.style.pointerEvents = onClick ? 'auto' : 'none';
    chip.style.cursor = onClick ? 'pointer' : 'default';
    chip.onclick = onClick || null;
    if (chipTimer) clearTimeout(chipTimer);
    chipTimer = setTimeout(function () { chip.style.opacity = '0'; }, 2600);
  }

  function ask(remote, rat, raw) {
    if (panel || !document.body) return;
    panel = document.createElement('div');
    panel.setAttribute('dir', 'rtl');
    panel.style.cssText = 'position:fixed;inset:auto 10px 10px 10px;z-index:2147483001;background:#1f262a;color:#fff;border-radius:14px;padding:12px 14px;font:13px/1.7 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3)';
    var t = document.createElement('div');
    t.textContent = 'الجهاز ده فيه بيانات، وفيه بيانات متزامنة من جهاز تاني. تحب نعمل إيه؟';
    panel.appendChild(t);
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;margin-top:10px';
    var b1 = document.createElement('button');
    b1.textContent = 'استخدم نسخة السحابة';
    b1.style.cssText = 'flex:1;padding:9px 10px;border:0;border-radius:9px;background:#0c7a6b;color:#fff;font:13px inherit;cursor:pointer';
    b1.onclick = function () {
      backupLocal();
      backupCloud();
      panel.remove(); panel = null;
      apply(remote); setN(LS_AT, rat); setS(LS_SENT, raw);
      location.reload();
    };
    var b2 = document.createElement('button');
    b2.textContent = 'ارفع بيانات الجهاز';
    b2.style.cssText = 'flex:1;padding:9px 10px;border:0;border-radius:9px;background:#3a444a;color:#fff;font:13px inherit;cursor:pointer';
    b2.onclick = function () { panel.remove(); panel = null; setS(LS_SENT, ''); push(); };
    row.appendChild(b1); row.appendChild(b2);
    panel.appendChild(row);
    document.body.appendChild(panel);
  }

  function push() {
    if (!db || !auth || !auth.currentUser) return;
    if (pushing) { pending = true; return; }
    var c = collect();
    if (c.size === 0) return;
    var raw = JSON.stringify(c.data);
    if (raw === getS(LS_SENT)) return;
    pushing = true;
    var at = Date.now();
    db.collection(COL).doc(DOC).set({ at: at, dev: dev(), data: raw })
      .then(function () {
        setN(LS_AT, at); setS(LS_SENT, raw); pushing = false;
        if (pending) { pending = false; push(); }
      })
      .catch(function (e) {
        pushing = false;
        ui('مش قادر يحفظ دلوقتي — هيحاول تاني');
        setTimeout(push, 20000);
      });
  }

  function apply(remote) {
    applying = true;
    for (var k in remote) {
      if (!Object.prototype.hasOwnProperty.call(remote, k)) continue;
      if (KEYS.indexOf(k) < 0) continue;
      var v = remote[k];
      if (typeof v !== 'string') continue;
      try { if (localStorage.getItem(PREFIX + k) !== v) localStorage.setItem(PREFIX + k, v); } catch (e) {}
    }
    applying = false;
  }

  function start() {
    if (unsub) return;
    unsub = db.collection(COL).doc(DOC).onSnapshot(function (snap) {
      if (!snap.exists) { if (collect().size > 0) push(); return; }
      var d = snap.data() || {};
      var rat = Number(d.at || 0), raw = String(d.data || '');
      if (!raw || rat <= getN(LS_AT)) return;
      if (String(d.dev || '') === dev()) { setN(LS_AT, rat); setS(LS_SENT, raw); return; }
      var remote = {};
      try { remote = JSON.parse(raw) || {}; } catch (e) { return; }
      /* never let the cloud wipe this device: an empty cloud copy loses to local data */
      var remoteN = staffCount(remote[KEYS[0]]);
      var localN = staffCount(localRaw());
      if (remoteN === 0 && localN > 0) { setS(LS_SENT, ''); push(); return; }
      /* fewer records in the cloud copy than here: ask before dropping any */
      if (localN > 0 && remoteN < localN) { setS(LS_SENT, ''); push(); ui('النسخة السحابية أقل من بياناتك — بياناتك اترفعت'); return; }
      var boot = '';
      try { boot = sessionStorage.getItem(LS_BOOT) || ''; } catch (e) {}
      if (!boot) { try { sessionStorage.setItem(LS_BOOT, '1'); } catch (e) {} }
      if (!boot && getN(LS_AT) === 0 && collect().size > 0) { ask(remote, rat, raw); return; }
      apply(remote); setN(LS_AT, rat); setS(LS_SENT, raw);
      if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
        ui('فيه تحديث من جهاز تاني — اضغط هنا', function () { location.reload(); });
      } else {
        ui('جاري تحديث البيانات…');
        setTimeout(function () { location.reload(); }, 500);
      }
    }, function () {});
  }

  function stop() { if (unsub) { unsub(); unsub = null; } }

  function signIn() {
    if (!auth) return;
    var p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    auth.signInWithPopup(p).catch(function () {
      ui('تعذر الدخول — جرّب تاني', signIn);
    });
  }

  var refreshBtn = null;
  function addRefreshButton() {
    if (refreshBtn || !document.body) return;
    refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.setAttribute('dir', 'rtl');
    refreshBtn.textContent = '🔄 تحديث';
    refreshBtn.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:2147483000;font:12px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#fff;color:#1f262a;border:1px solid rgba(0,0,0,.15);padding:6px 12px;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,.18);cursor:pointer';
    refreshBtn.onclick = function () {
      if (!navigator.onLine) { ui('مفيش إنترنت دلوقتي'); return; }
      /* always hard-reload the app itself: drop the service worker + its caches, then open a cache-busted URL.
         Signing in is a separate step and must never block the refresh. */
      ui('بيحدّث…');
      try { sessionStorage.setItem('appsync.refreshed', '1'); } catch (e) {}
      var done = false;
      var go = function () {
        if (done) return; done = true;
        var u = location.href.split('#')[0].replace(/[?&]v=[^&]*/g, '').replace(/[?&]$/, '');
        u += (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + Date.now();
        if (location.hash) u += location.hash;
        try { location.replace(u); } catch (e) { location.reload(); }
      };
      setTimeout(go, 1500);
      var steps = [];
      try { if (window.caches && caches.keys) steps.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })); } catch (e) {}
      try { if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) steps.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })); } catch (e) {}
      if (steps.length) { Promise.all(steps).then(go, go); } else { setTimeout(go, 50); }
      if (auth && !auth.currentUser) { setTimeout(function () { try { ui('لو عايز المزامنة سجّل دخول بجوجل من الكارت تحت'); } catch (e) {} }, 1600); }
    };
    document.body.appendChild(refreshBtn);
  }
  function refreshNotice() {
    var f = '';
    try { f = sessionStorage.getItem('appsync.refreshed') || ''; } catch (e) {}
    if (!f) return;
    try { sessionStorage.removeItem('appsync.refreshed'); } catch (e) {}
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    setTimeout(function () { ui('تم التحديث ' + p(d.getHours()) + ':' + p(d.getMinutes())); }, 600);
  }

  function offerSnap() {
    try {
      var localN = staffCount(localRaw());
      var best = bestCopy().n;
      if (best > localN && localN >= 0 && best > 0) {
        setTimeout(function () {
          ui('فيه نسخة محفوظة فيها ' + best + ' زميل — اضغط للاسترجاع', function () {
            if (restoreFromSnaps()) { location.reload(); }
          });
        }, 1200);
      }
    } catch (e) {}
  }

  function boot() {
    try {
      addRefreshButton();
      offerSnap();
      refreshNotice();
      var booted = '';
      try { booted = sessionStorage.getItem(LS_BOOT) || ''; } catch (e) {}
      if (!booted) {
        try { sessionStorage.setItem(LS_BOOT, '1'); } catch (e) {}
        if (restoreFromSnaps()) { location.reload(); return; }
      }
      firebase.initializeApp(CFG.fb);
      db = firebase.firestore();
      auth = firebase.auth();
      try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
      auth.onAuthStateChanged(function (u) {
        var em = u ? String(u.email || '').toLowerCase() : '';
        if (u && em === ADMIN) { start(); ui('المزامنة شغالة ✓'); }
        else { stop(); ui('مزامنة الأجهزة — سجّل دخول بجوجل', signIn); }
      });
    } catch (e) {}
  }

  try {
    var orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      orig.call(this, k, v);
      try {
        if (this !== window.localStorage || applying) return;
        if (String(k).indexOf(PREFIX) !== 0) return;
        if (KEYS.indexOf(String(k).slice(PREFIX.length)) < 0) return;
        clearTimeout(wTimer);
        wTimer = setTimeout(push, 1200);
      } catch (e) {}
    };
  } catch (e) {}

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
