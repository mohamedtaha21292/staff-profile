/* Staff Profile — فيديوهات الشيخ: تشغيل جوه الصفحة بضغطة واحدة.
   بيحل مشكلة التعليق: كل فيديو بقى ليه صورة صغيرة، والضغط عليه بيفتح مشغّل واحد جوه البرنامج
   (مش تاب يوتيوب جديد ومش ملف من GitHub بيتعلّق)، وجنبه زرار «افتح على يوتيوب» لو المشغّل
   الداخلي ما اشتغلش. ولو الجهاز مش على النت بيشغّل النسخة المتخزنة على الجهاز.
   بيتحمّل من sync-auth.js بعد السكربت الأساسي، وبيستبدل دوال الفيديوهات بس. */
(function(){
 if(window.__sheikhFix) return; window.__sheikhFix=1;

 /* الصفحة الأساسية الجديدة (من 2026-12-21) بقت فيها المشغّل والصور بنفسها،
    فالسكربت ده مش بيعمل حاجة عليها. بيفضل موجود بس لو المتصفح لسه شايل نسخة قديمة
    من index.html، عشان ما ترجعش مشكلة الفيديو اللي بيتعلّق. */
 if(typeof window.vRows==='function') return;

 var CK='sheikh-videos-v1';
 function ckKey(id){ return 'https://sheikh-videos.local/'+id; }
 function $(id){ return document.getElementById(id); }
 function findV(id){ for(var i=0;i<VIDS.length;i++) if(VIDS[i][0]===id) return VIDS[i]; return null; }

 /* ================= تنزيل النسخة اللي بتشتغل بدون نت (زي ما كان + مفيش تجميد للصفحة) ================= */
 async function fetchPart(url,id,i,total,onProg){
  var buf=await vIdbGet('part:'+id+':'+i).catch(function(){return null});
  var have=buf?buf.byteLength:0;
  if(have>=total) return buf;
  var r=null,lastErr=null;
  for(var a=0;a<3;a++){
   try{ r=await fetch(url, have?{headers:{Range:'bytes='+have+'-'}}:{}); }catch(e){ r=null; lastErr=e; }
   if(r&&(r.ok||r.status===206)) break;
   if(r&&r.status>=400&&r.status<500&&r.status!==429){ lastErr=new Error('HTTP '+r.status); r=null; break; }
   if(r) lastErr=new Error('HTTP '+r.status);
   r=null; await new Promise(function(z){setTimeout(z,1500*(a+1))});
  }
  if(!r) throw (lastErr||new Error('الشبكة مش راضية تحمّل'));
  if(r.status===200&&have>0){ have=0; buf=null; }
  var chunks=[]; if(buf&&have) chunks.push(new Uint8Array(buf));
  function join(){var out=new Uint8Array(have),o=0; for(var k=0;k<chunks.length;k++){ out.set(chunks[k],o); o+=chunks[k].length; } return out.buffer;}
  var reader=r.body.getReader(), last=have, n=0;
  while(true){ var st=await reader.read(); if(st.done)break; chunks.push(st.value); have+=st.value.length; if(onProg)onProg(have);
   if((++n%40)===0) await new Promise(function(z){setTimeout(z,0)});
   if(have-last>8000000){ last=have; try{await vIdbPut('part:'+id+':'+i,join())}catch(e){} } }
  var ab=join(); await vIdbPut('part:'+id+':'+i,ab); return ab;
 }

 async function cacheOne(id,onProg){
  var v=findV(id); if(!v) throw new Error('فيديو مش معروف');
  var sizes=v[2], parts=[], cur=0, tot=0;
  for(var q=0;q<sizes.length;q++) tot+=sizes[q];
  for(var i=0;i<sizes.length;i++){
   var name=sizes.length===1?id+'.mp4':id+'.p'+(i+1), base=cur;
   var b=await fetchPart(VBASE+name,id,i,sizes[i],function(have){ if(onProg)onProg(base+have,tot,v[1]); });
   parts.push(b); cur+=sizes[i]; if(onProg)onProg(cur,tot,v[1]);
  }
  var blob=new Blob(parts,{type:'video/mp4'});
  var c=await caches.open(CK);
  await c.put(ckKey(id), new Response(blob,{headers:{'Content-Type':'video/mp4'}}));
  VCACHED.add(id);
  for(var j=0;j<sizes.length;j++){ try{await vIdbPut('part:'+id+':'+j,new ArrayBuffer(0))}catch(e){} }
 }

 window.vDownload=async function(){
  var btn=document.getElementById('vdl'), st=document.getElementById('vst');
  if(!btn||btn.dataset.busy==='1')return;
  if(!confirm('هتنزّل الفيديوهات مرة واحدة (حوالي '+vMB(vTotal())+') وبتتحفظ جوه البرنامج نفسه مش في مجلد التنزيلات، وبعدها بتشتغل بدون نت. سيب الصفحة مفتوحة لحد ما تخلص. نكمّل؟'))return;
  btn.dataset.busy='1'; var old=btn.textContent; btn.textContent='⏳ بنزّل…';
  try{ if(navigator.storage&&navigator.storage.persist) await navigator.storage.persist(); }catch(e){}
  var TOTAL=vTotal(), base=0;
  for(var q=0;q<VIDS.length;q++){ if(await vCached(VIDS[q][0])) base+=VIDS[q][2].reduce(function(a,b){return a+b},0); }
  var upd=function(cur,name){ if(!st)return; var pct=Math.min(100,Math.round(((base+cur)/TOTAL)*100)); st.innerHTML='⏳ '+pct+'% · '+vMB(base+cur)+' من '+vMB(TOTAL)+(name?' · '+name:''); };
  var failed=null;
  for(var k=0;k<VIDS.length;k++){
   var v=VIDS[k], id=v[0];
   if(await vCached(id)){ base+=v[2].reduce(function(a,b){return a+b},0); upd(0,''); continue; }
   try{ await cacheOne(id,function(cur,tot,nm){ upd(cur,nm); }); base+=v[2].reduce(function(a,b){return a+b},0); upd(0,''); }
   catch(e){ failed=v[1]+' ('+(e&&e.message||e)+')'; break; }
  }
  if(failed){ if(st) st.innerHTML='⚠️ وقف عند '+failed+' — دوس الزرار تاني وهيكمّل من نفس المكان'; }
  else { var n=0; for(var m=0;m<VIDS.length;m++){ if(await vCached(VIDS[m][0])) n++; }
   if(st) st.innerHTML='✅ خلص — '+n+' فيديو متخزن على الجهاز ('+vMB(TOTAL)+'). بيشتغلوا بدون نت من غير ما تفتح يوتيوب.'; }
  btn.dataset.busy='0'; btn.textContent=old;
 };

 /* ================= المشغّل: واحد بس، جوه الصفحة ================= */
 function stopTk(){
  var f=$('tkf'); if(f){ try{f.removeAttribute('src'); f.src='about:blank';}catch(e){} }
  var h=$('tkh'); if(h) h.style.display='flex';
 }
 function stopVid(){
  var f=$('vfr'), l=$('vloc'), b=$('vpl');
  if(f){ try{f.removeAttribute('src'); f.src='about:blank';}catch(e){} f.style.display='none'; }
  if(l){ try{l.pause(); l.removeAttribute('src'); l.load();}catch(e){} l.style.display='none'; }
  if(b) b.style.display='none';
  var t=$('vttl'); if(t) t.textContent='';
 }
 window.vStop=stopVid;
 window.vClose=stopVid;

 function embed(id){
  var f=$('vfr'), l=$('vloc');
  if(l){ l.style.display='none'; try{l.pause(); l.removeAttribute('src'); l.load();}catch(e){} }
  if(!f) return;
  f.style.display='block';
  f.src='https://www.youtube-nocookie.com/embed/'+id+'?rel=0&playsinline=1&autoplay=1';
 }

 async function playLocal(id){
  var f=$('vfr'), l=$('vloc');
  if(f){ f.style.display='none'; try{f.removeAttribute('src'); f.src='about:blank';}catch(e){} }
  var hit=null;
  try{ var c=await caches.open(CK); hit=await c.match(ckKey(id)); }catch(e){}
  if(!hit){ alert('الفيديو ده لسه مش متخزن على الجهاز، والنت مقفول.\nوصّل النت مرة واحدة واضغط «نزّل الفيديوهات» وبعدها هيشتغل بدون نت.'); return; }
  try{ var b=await hit.blob(); if(l){ l.style.display='block'; l.src=URL.createObjectURL(b); var p=l.play(); if(p&&p.catch) p.catch(function(){}); } }catch(e){}
 }

 window.vPlay=function(ev,id){
  var v=findV(id);
  if(!v) return true;
  if(ev&&ev.preventDefault) ev.preventDefault();
  var box=$('vpl');
  if(!box) return false;
  stopTk();
  box.style.display='block';
  var t=$('vttl'); if(t) t.textContent=v[1]||'';
  var y=$('vyt'); if(y) y.href='https://www.youtube.com/watch?v='+id;
  if(navigator.onLine) embed(id); else playLocal(id);
  try{ box.scrollIntoView({block:'nearest'}) }catch(e){}
  return false;
 };

 /* ================= تحسين الكارت بعد ما الصفحة تترسم ================= */
 function enhance(){
  var q=document.getElementById('qov'); if(!q) return;

  /* 1) كارت «تلاوات ومقاطع»: بلاش مقطع يتفتح لوحده على طول (كان بيهنّج الجزء اللي تحت) */
  var tkw=$('tkw'), tkf=$('tkf');
  if(tkw&&tkf){
   if(!$('tkh')){
    var h=document.createElement('div'); h.id='tkh';
    h.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:12.5px;opacity:.85;text-align:center;padding:12px;z-index:1';
    h.textContent='اختار مقطع من تحت ويشتغل هنا';
    tkw.appendChild(h);
   }
   if(tkf.getAttribute('src')){ try{tkf.removeAttribute('src'); tkf.src='about:blank';}catch(e){} }
   var hh=$('tkh'); if(hh) hh.style.display='flex';
   var bs=q.querySelectorAll('.tkb');
   for(var i=0;i<bs.length;i++){ bs[i].style.background='none'; bs[i].style.color='var(--tx)'; }
  }

  /* 2) كارت «فيديوهات للشيخ»: مشغّل واحد + صورة صغيرة لكل فيديو */
  var cards=q.querySelectorAll('.card'), card=null;
  for(var c=0;c<cards.length;c++){ if((cards[c].textContent||'').indexOf('فيديوهات للشيخ')>=0){ card=cards[c]; break; } }
  if(!card) return;

  if(!$('vpl')){
   var box=document.createElement('div');
   box.id='vpl'; box.style.cssText='display:none;margin:0 0 10px';
   box.innerHTML='<div style="position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden"><iframe id="vfr" title="فيديو" allow="accelerometer;encrypted-media;picture-in-picture;fullscreen;autoplay" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0;display:none"></iframe><video id="vloc" controls playsinline style="position:absolute;inset:0;width:100%;height:100%;background:#000;display:none"></video></div><div id="vttl" style="margin-top:6px;font-size:13px;font-weight:700;line-height:1.4"></div><div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap"><a id="vyt" href="https://www.youtube.com/" target="_blank" rel="noopener" style="flex:none;border:1px solid var(--bd);background:var(--bg);color:var(--pri);text-decoration:none;font-weight:700;font-size:12.5px;padding:7px 11px;border-radius:10px">افتح على يوتيوب ↗</a><button type="button" onclick="vStop()" style="flex:none;border:1px solid var(--bd);background:var(--bg);color:var(--tx);font:inherit;font-size:12.5px;padding:7px 11px;border-radius:10px;cursor:pointer">✕ قفل المشغّل</button><div class="sub" style="flex:1;font-size:11px;line-height:1.4">لو مشتغلش هنا، دوس «افتح على يوتيوب»</div></div>';
   var sub=card.querySelector('.sub');
   if(sub&&sub.parentNode) sub.parentNode.insertBefore(box, sub.nextSibling);
   else card.insertBefore(box, card.firstChild);
  }

  var rows=card.querySelectorAll('a[onclick*="vPlay"]');
  for(var k=0;k<rows.length;k++){
   var a=rows[k];
   if(a.getAttribute('data-vf')) continue;
   var m=/vPlay\(event,'([^']+)'\)/.exec(a.getAttribute('onclick')||'');
   if(!m) continue;
   a.setAttribute('data-vf','1');
   a.style.gap='9px';
   var sp=document.createElement('span');
   sp.style.cssText='flex:none;width:78px;height:46px;border-radius:9px;overflow:hidden;background:#0b0b0b;display:block';
   var im=document.createElement('img');
   im.src='https://i.ytimg.com/vi/'+m[1]+'/mqdefault.jpg';
   im.setAttribute('loading','lazy'); im.setAttribute('decoding','async'); im.alt='';
   im.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
   im.onerror=function(){ this.style.visibility='hidden'; };
   sp.appendChild(im);
   a.insertBefore(sp, a.firstChild);
  }
 }

 /* أول ما يفتح صفحة القرآن */
 var _oq=window.openQuran;
 if(typeof _oq==='function'&&!_oq.__vf){
  var wrapped=function(){ var r=_oq.apply(this,arguments); try{ enhance(); }catch(e){} return r; };
  wrapped.__vf=1; window.openQuran=wrapped;
 }

 /* مشغّل واحد بس في الصفحة: لو فتح مقطع تلاوة، اقفل مشغّل الفيديوهات والعكس */
 var _ts=window.tkSet;
 if(typeof _ts==='function'&&!_ts.__vf){
  var w2=function(){ try{ stopVid(); }catch(e){} return _ts.apply(this,arguments); };
  w2.__vf=1; window.tkSet=w2;
 }

 try{ enhance(); }catch(e){}
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ try{ enhance(); }catch(e){} });
})();

/* ===== 2026-12-21: تشغيل فيديوهات يوتيوب جوه الصفحة بدل رسالة Watch on YouTube =====
   اللي اتأكد بالتجربة على نفس الصفحة: إطار يوتيوب من غير enablejsapi=1&autoplay=1&origin
   بيفضل واقف على Watch on YouTube، وبنفس الباراميترز دي نفس الفيديو بيشتغل جوه الصفحة.
   وبيغطي كارت «تلاوات ومقاطع مشهورة» وكارت «فيديوهات للشيخ». */
(function(){
 if(window.__ytEmbedFix) return; window.__ytEmbedFix=1;
 function fx(id){ return 'https://www.youtube-nocookie.com/embed/'+id+'?rel=0&playsinline=1&enablejsapi=1&autoplay=1&origin='+encodeURIComponent(location.origin); }
 /* سورة التكوير لعبد الباسط: صاحبها قافل التضمين (خطأ 150) — اتبدلت بتلاوة شغالة لنفس الشيخ ونفس السورة */
 try{ if(typeof TKR!=='undefined'&&TKR&&TKR.forEach){ TKR.forEach(function(r){ (r[2]||[]).forEach(function(x){ if(x[0]==='y'&&x[1]==='fb8KQ-2-cYk') x[1]='QPb5eS1iU3A'; }); }); } }catch(e){}
 function apply(){
  try{ var o=window.tkSet; if(typeof o==='function'&&!o.__fx){ var n=function(i){ var r=(typeof tkR!=='undefined')?tkR:0; var x=((TKR[r]||[])[2]||[])[i]; var out=o.apply(this,arguments); try{ if(x&&x[0]!=='t'){ var f=document.getElementById('tkf'); if(f) f.src=fx(x[1]); } }catch(e){} return out; }; n.__fx=1; window.tkSet=n; } }catch(e){}
  try{ var o2=window.vEmbed; if(typeof o2==='function'&&!o2.__fx){ var n2=function(id){ var out=o2.apply(this,arguments); try{ var f=document.getElementById('vfr'); if(f) f.src=fx(id); }catch(e){} return out; }; n2.__fx=1; window.vEmbed=n2; } }catch(e){}
 }
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',apply); else apply();
 setTimeout(apply,1500);
})();
