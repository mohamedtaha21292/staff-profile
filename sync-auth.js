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
  var db = null, auth = null, unsub = null, applying = false, wTimer = null, pushing = false, pending = false, panel = null, chip = null, chipTimer = null, chipTxt = null, chipX = null;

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
  function isJunk(s) {
    try {
      if (!s) return true;
      if (String(s.name || '').trim() === 'تجربة') return true;
      return !/^\d+$/.test(String(s.id)) && !String(s.sap || '').trim();
    } catch (e) { return false; }
  }
  function cleanJson(j) {
    try {
      var o = typeof j === 'string' ? JSON.parse(j) : j;
      if (!o || !o.staff || !o.staff.length) return null;
      o.staff = o.staff.filter(function (x) { return !isJunk(x); });
      if (!o.staff.length) return null;
      return { obj: o, json: JSON.stringify(o), n: o.staff.length, ids: o.staff.map(function (x) { return String(x.id); }) };
    } catch (e) { return null; }
  }
  function purgeSnaps() {
    try {
      var a = JSON.parse(localStorage.getItem('endo_snaps') || '[]'), out = [], changed = false;
      for (var i = 0; i < a.length; i++) {
        var c = cleanJson(a[i] && a[i].j);
        if (c) { if (c.json !== a[i].j) changed = true; a[i].j = c.json; out.push(a[i]); } else { changed = true; }
      }
      if (changed) localStorage.setItem('endo_snaps', JSON.stringify(out));
    } catch (e) {}
    try {
      var k = 'appsync.' + COL + '.backup', b = localStorage.getItem(k);
      if (b) { var cb = cleanJson(b); if (cb) localStorage.setItem(k, cb.json); }
    } catch (e) {}
  }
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
    var best = null, n = 0, from = '', ids = [], sig = '';
    try {
      var a = JSON.parse(localStorage.getItem('endo_snaps') || '[]');
      for (var i = 0; i < a.length; i++) {
        var c = cleanJson(a[i] && a[i].j);
        if (c && c.n > n) { n = c.n; best = c.json; from = 'snap'; ids = c.ids; }
      }
    } catch (e) {}
    try {
      var bk = localStorage.getItem('appsync.' + COL + '.backup') || '';
      var cb = cleanJson(bk);
      if (cb && cb.n > n) { n = cb.n; best = cb.json; from = 'backup'; ids = cb.ids; }
    } catch (e) {}
    sig = ids.slice().sort().join(',');
    return { json: best, n: n, from: from, ids: ids, sig: sig };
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

  function hideChip() { try { if (chipTimer) clearTimeout(chipTimer); if (chip) { chip.style.opacity = '0'; chip.style.pointerEvents = 'none'; } } catch (e) {} }
  function ui(msg, onClick, onDismiss) {
    if (!document.body) return;
    if (!chip) {
      chip = document.createElement('div');
      chip.setAttribute('dir', 'rtl');
      chip.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483000;font:12px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:rgba(28,34,38,.86);color:#fff;padding:5px 11px;border-radius:999px;transition:opacity .25s;box-shadow:0 2px 8px rgba(0,0,0,.18);max-width:72vw;display:flex;align-items:center;gap:8px';
      chipTxt = document.createElement('span');
      chipTxt.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58vw';
      chipX = document.createElement('span');
      chipX.textContent = '\u2715';
      chipX.style.cssText = 'font-weight:700;opacity:.85;padding:0 2px;cursor:pointer;flex:none';
      chip.appendChild(chipTxt); chip.appendChild(chipX);
      document.body.appendChild(chip);
    }
    chipTxt.textContent = msg;
    var act = !!(onClick || onDismiss);
    chip.style.opacity = '1';
    chip.style.pointerEvents = act ? 'auto' : 'none';
    chipX.style.display = act ? '' : 'none';
    chipTxt.style.cursor = onClick ? 'pointer' : 'default';
    chipTxt.onclick = function () { if (onClick) { hideChip(); onClick(); } };
    chipX.onclick = function (e) { try { e.stopPropagation(); } catch (x) {} hideChip(); if (onDismiss) onDismiss(); };
    if (chipTimer) clearTimeout(chipTimer);
    chipTimer = setTimeout(function () { hideChip(); if (onClick && onDismiss) onDismiss(); }, onClick ? 12000 : 2600);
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

  function cardAuth() {
    if (!document.body) return;
    var all = document.querySelectorAll('button, a'), anchor = null;
    for (var i = 0; i < all.length; i++) {
      var t = String(all[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (t.indexOf('دخول') === 0 && t.length < 12 && all[i].id !== 'syncCardBtn') { anchor = all[i]; break; }
    }
    var btn = document.getElementById('syncCardBtn');
    if (!anchor) { if (btn) btn.remove(); return; }
    var u = auth && auth.currentUser ? String(auth.currentUser.email || '') : '';
    if (!u) { if (btn) btn.remove(); return; }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'syncCardBtn';
      btn.type = 'button';
      btn.setAttribute('dir', 'rtl');
      btn.style.cssText = 'display:block;width:100%;margin-top:10px;padding:8px 12px;border:1px solid rgba(0,0,0,.12);background:#f1f5f5;color:#33484c;border-radius:10px;font:13px/1.5 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;cursor:pointer';
    }
    btn.textContent = 'خروج (' + u + ')';
    btn.onclick = function () { if (!auth) return; if (auth.currentUser) auth.signOut(); else signIn(); };
    if (anchor.parentNode && btn.previousElementSibling !== anchor) anchor.parentNode.insertBefore(btn, anchor.nextSibling);
  }
  function watchCard() {
    try {
      var mo = new MutationObserver(function () { clearTimeout(watchCard.t); watchCard.t = setTimeout(cardAuth, 150); });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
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
      /* hard refresh: drop the service worker and its caches, then reload the SAME url.
         The address bar must never keep a ?v= cache-buster. */
      ui('بيحدّث…');
      try { sessionStorage.setItem('appsync.refreshed', '1'); } catch (e) {}
      var done = false;
      var go = function () { if (done) return; done = true; try { location.reload(); } catch (e) { location.href = location.pathname; } };
      setTimeout(go, 1600);
      var steps = [];
      try { if (window.caches && caches.keys) steps.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })); } catch (e) {}
      try { if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) steps.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })); } catch (e) {}
      if (steps.length) { Promise.all(steps).then(go, go); } else { setTimeout(go, 60); }
      if (auth && !auth.currentUser) { setTimeout(function () { try { ui('لو عايز المزامنة سجّل دخول بجوجل من الكارت تحت'); } catch (e) {} }, 1700); }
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
      var localIds = [];
      try { var lo = JSON.parse(localRaw()); localIds = (lo && lo.staff ? lo.staff : []).map(function (x) { return String(x.id); }); } catch (e) {}
      var localN = localIds.length;
      var b = bestCopy();
      if (!b.json || !b.n) return;
      if (localN > 0) return;
      var seen = '';
      try { seen = localStorage.getItem('appsync.' + COL + '.snapseen') || ''; } catch (e) {}
      if (seen && seen === b.sig) return;
      setTimeout(function () {
        ui('فيه نسخة محفوظة فيها ' + b.n + ' زميل — اضغط للاسترجاع', function () {
          if (restoreFromSnaps()) { location.reload(); }
        }, function () { try { localStorage.setItem('appsync.' + COL + '.snapseen', b.sig); } catch (e) {} });
      }, 1200);
    } catch (e) {}
  }

  function boot() {
    try {
      addRefreshButton();
      cardAuth(); watchCard();
      setTimeout(cardAuth, 800); setTimeout(cardAuth, 2500);
      purgeSnaps();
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
        else { stop(); if (u) ui('الحساب ده مش صاحب البرنامج'); }
        cardAuth();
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

/* ---- فيديوهات الشيخ: تحميل إصلاح التشغيل بضغطة واحدة (vfix.js) ---- */
try{
  if(!document.querySelector('script[data-vfix]')){
    var _vf=document.createElement('script');
    _vf.src='vfix.js?v=1';
    _vf.setAttribute('data-vfix','1');
    (document.head||document.documentElement).appendChild(_vf);
  }
}catch(e){}
