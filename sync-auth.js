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
  function stashLocal() {
    var raw = localRaw();
    if (!raw) return;
    var key = 'appsync.' + COL + '.replaced.' + new Date().toISOString() + '.' + Math.random().toString(36).slice(2, 8);
    localStorage.setItem(key, raw); // If this fails, leave the current copy alone.
    var mine = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('appsync.' + COL + '.replaced.') === 0) mine.push(k); }
    mine.sort();
    while (mine.length > 8) localStorage.removeItem(mine.shift());
  }
  var failN = 0, bar = null;
  function syncFail(showNow) {
    failN++;
    ui('\u0645\u0634 \u0642\u0627\u062f\u0631 \u064a\u062d\u0641\u0638 \u062f\u0644\u0648\u0642\u062a\u064a \u2014 \u0647\u064a\u062d\u0627\u0648\u0644 \u062a\u0627\u0646\u064a');
    if (!showNow && failN < 2) return;
    try {
      if (!bar) {
        bar = document.createElement('div');
        bar.setAttribute('dir', 'rtl');
        bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147482999;background:#b91c1c;color:#fff;padding:9px 12px;font:13px/1.5 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center';
        document.body.appendChild(bar);
      }
      bar.textContent = '\u26a0\ufe0f \u0627\u0644\u062d\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0633\u062d\u0627\u0628\u0629 \u0648\u0627\u0642\u0641 \u2014 \u0627\u0644\u0644\u064a \u0628\u062a\u0633\u062c\u0644\u0647 \u0645\u062d\u0641\u0648\u0638 \u0639\u0644\u0649 \u0627\u0644\u062c\u0647\u0627\u0632 \u0628\u0633. \u0627\u062a\u0623\u0643\u062f \u0625\u0646\u0643 \u062f\u0627\u062e\u0644 \u0628\u062d\u0633\u0627\u0628\u0643 \u0648\u0641\u064a\u0647 \u0646\u062a.';
    } catch (e) {}
  }
  function syncOk() { failN = 0; if (bar) { try { bar.remove(); } catch (e) {} bar = null; } }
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
      acceptRemote(remote, rat, raw);
    };
    var b2 = document.createElement('button');
    b2.textContent = 'ارفع بيانات الجهاز';
    b2.style.cssText = 'flex:1;padding:9px 10px;border:0;border-radius:9px;background:#3a444a;color:#fff;font:13px inherit;cursor:pointer';
    b2.onclick = function () { panel.remove(); panel = null; setS(LS_SENT, ''); push(); };
    row.appendChild(b1); row.appendChild(b2);
    panel.appendChild(row);
    document.body.appendChild(panel);
  }

  function ownerSignedIn() { return auth && auth.currentUser && String(auth.currentUser.email || '').toLowerCase() === ADMIN; }
  function push() {
    if (!db || !ownerSignedIn()) return;
    if (pushing) { pending = true; return; }
    var c = collect();
    if (!c.size) { if (localRaw()) syncFail(true); return; }
    var raw = JSON.stringify(c.data);
    if (raw === getS(LS_SENT)) return;
    var ref = db.collection(COL).doc(DOC);
    var readSucceeded = false;
    pushing = true;
    db.runTransaction(function (tx) {
      readSucceeded = false;
      return tx.get(ref).then(function (snap) {
        var d = snap.exists ? snap.data() : null;
        var cur = d ? JSON.parse(d.data) : {};
        if (!cur || Array.isArray(cur) || typeof cur !== 'object' || (d && typeof cur[KEYS[0]] !== 'string')) throw Error('Invalid cloud copy');
        if (!ownerSignedIn()) throw Error('Signed out');
        var out = {}, k;
        for (k in c.data) if (Object.prototype.hasOwnProperty.call(c.data, k)) {
          out[k] = c.data[k];
          if (typeof cur[k] === 'string' && cur[k] !== out[k] && typeof window.__spMergeJson === 'function') out[k] = window.__spMergeJson(cur[k], out[k]);
        }
        var payload = JSON.stringify(out), at = Math.max(Date.now(), getN(LS_AT) + 1, Number(d && d.at || 0) + 1);
        readSucceeded = true;
        if (d && payload === d.data) return { at: Number(d.at || 0), raw: payload, data: out };
        tx.set(ref, { at: at, dev: dev(), data: payload });
        return { at: at, raw: payload, data: out };
      });
    }).then(function (written) {
      var current = JSON.stringify(collect().data);
      if (current === raw && raw !== written.raw) {
        apply(written.data);
        refreshApp();
      }
      if (written.at >= getN(LS_AT)) { setN(LS_AT, written.at); setS(LS_SENT, written.raw); }
      pushing = false; syncOk();
      if (pending || (current !== raw && current !== written.raw)) { pending = false; push(); }
    }).catch(function () {
      pushing = false; pending = false;
      syncFail(!readSucceeded);
      setTimeout(push, 20000);
    });
  }
  function apply(remote) {
    var updates = [];
    for (var k in remote) {
      if (!Object.prototype.hasOwnProperty.call(remote, k) || KEYS.indexOf(k) < 0 || typeof remote[k] !== 'string') continue;
      if (localStorage.getItem(PREFIX + k) !== remote[k]) updates.push([PREFIX + k, remote[k]]);
    }
    if (!updates.length) return false;
    stashLocal();
    applying = true;
    try { updates.forEach(function (pair) { localStorage.setItem(pair[0], pair[1]); }); }
    finally { applying = false; }
    return true;
  }
  function refreshApp() {
    var active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) {
      ui('فيه تحديث من جهاز تاني، اضغط هنا بعد الحفظ', function () { if (window.__spRefreshFromStorage) window.__spRefreshFromStorage(); });
    } else if (window.__spRefreshFromStorage) { window.__spRefreshFromStorage(); }
  }
  function acceptRemote(remote, rat, raw) {
    if (rat <= getN(LS_AT)) return;
    try {
      var next = {}, k;
      for (k in remote) if (Object.prototype.hasOwnProperty.call(remote, k)) {
        var cur = localStorage.getItem(PREFIX + k), v = remote[k];
        next[k] = cur && typeof v === 'string' && cur !== v && typeof window.__spMergeJson === 'function' ? window.__spMergeJson(cur, v) : v;
      }
      var touched = apply(next);
      setN(LS_AT, rat); setS(LS_SENT, raw); syncOk();
      if (JSON.stringify(next) !== raw) push();
      if (touched) refreshApp();
    } catch (e) { syncFail(true); }
  }
  function start() {
    if (unsub) return;
    unsub = db.collection(COL).doc(DOC).onSnapshot({ includeMetadataChanges: true }, function (snap) {
      if (snap.metadata && (snap.metadata.hasPendingWrites || snap.metadata.fromCache)) return;
      if (!snap.exists) { if (collect().size > 0) push(); return; }
      var d = snap.data() || {};
      var rat = Number(d.at || 0), raw = String(d.data || '');
      if (!raw) return;
      if (rat <= getN(LS_AT)) { if (rat === getN(LS_AT) && raw !== JSON.stringify(collect().data)) push(); return; }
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
      acceptRemote(remote, rat, raw);
    }, function () { syncFail(true); });
  }

  function stop() { if (unsub) { unsub(); unsub = null; } }

  var SS_REDIR = 'appsync.' + COL + '.redirect';
  function setRedirectFlag(v) { try { if (v) sessionStorage.setItem(SS_REDIR, '1'); else sessionStorage.removeItem(SS_REDIR); } catch (e) {} }
  function getRedirectFlag() { try { return sessionStorage.getItem(SS_REDIR) === '1'; } catch (e) { return false; } }
  function toRedirect(p) {
    setRedirectFlag(true);
    ui('بيفتح صفحة تسجيل الدخول…');
    var go = function () {
      return auth.signInWithRedirect(p).catch(function () {
        setRedirectFlag(false);
        ui('تعذر فتح تسجيل الدخول — اضغط هنا وجرّب تاني', signIn);
      });
    };
    try { auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).then(go, go); } catch (e) { go(); }
  }
  function signIn() {
    if (!auth) return;
    var p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    /* نافذة جوجل الأول؛ لو المتصفح منعها أو فشلت نروح للتحويل في نفس التاب */
    auth.signInWithPopup(p).catch(function () { toRedirect(p); });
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
      try {
        auth.getRedirectResult().then(function (res) {
          var was = getRedirectFlag();
          setRedirectFlag(false);
          if (res && res.user) {
            var em2 = String(res.user.email || '').toLowerCase();
            ui(em2 === ADMIN ? 'تم تسجيل الدخول ✓' : 'الحساب ده مش صاحب البرنامج');
          } else if (was) {
            ui('الدخول ما كملش — اضغط هنا وجرّب تاني', signIn);
          }
        }).catch(function () {
          var was = getRedirectFlag();
          setRedirectFlag(false);
          if (was) ui('تعذر الدخول — اضغط هنا وجرّب تاني', signIn);
        });
      } catch (e) {}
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
    _vf.src='vfix.js?v=3';
    _vf.setAttribute('data-vfix','1');
    (document.head||document.documentElement).appendChild(_vf);
  }
}catch(e){}

/* ---- زرار «تنسيق»: تحميل النسخة المصححة (fmtfix.js) ---- */
try{
  if(!document.querySelector('script[data-fmtfix]')){
    var _ff=document.createElement('script');
    _ff.src='fmtfix.js?v=20261223b';
    _ff.setAttribute('data-fmtfix','1');
    (document.head||document.documentElement).appendChild(_ff);
  }
}catch(e){}
