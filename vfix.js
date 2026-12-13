/* Staff Profile — فيديوهات الشيخ: تشغيل بضغطة واحدة + إعادة محاولة عند انقطاع التنزيل.
   يُحمَّل بعد السكربت الأساسي، ويستبدل دوال الفيديوهات فقط. */
(function(){
 if(window.__sheikhFix) return; window.__sheikhFix=1;

 function note(t){var n=document.getElementById('vn'); if(n) n.textContent=t||'';}
 function findV(id){for(var i=0;i<VIDS.length;i++) if(VIDS[i][0]===id) return VIDS[i]; return null;}
 function singleName(id){var v=findV(id); return (v&&v[2].length===1)?id+'.mp4':null;}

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
  var reader=r.body.getReader(), last=have;
  while(true){ var st=await reader.read(); if(st.done)break; chunks.push(st.value); have+=st.value.length; if(onProg)onProg(have);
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
  var c=await caches.open(VCK);
  await c.put(vKey(id), new Response(blob,{headers:{'Content-Type':'video/mp4'}}));
  VCACHED.add(id);
  for(var j=0;j<sizes.length;j++){ try{await vIdbPut('part:'+id+':'+j,new ArrayBuffer(0))}catch(e){} }
 }

 function show(src,onFail){
  var o=document.getElementById('vov');
  if(!o){
   o=document.createElement('div'); o.id='vov';
   o.style.cssText='position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:10px';
   o.innerHTML='<div style="width:100%;max-width:860px"><video id="vv" controls autoplay playsinline style="width:100%;max-height:80vh;background:#000;border-radius:14px;display:block"></video><div id="vn" style="color:#fff;font-size:13px;text-align:center;margin-top:8px;opacity:.92"></div><div style="display:flex;justify-content:center;margin-top:10px"><button onclick="vClose()" style="border:0;background:#fff;color:#0a434a;font:inherit;font-weight:700;padding:9px 18px;border-radius:12px;cursor:pointer">✕ إغلاق</button></div></div>';
   o.addEventListener('click',function(e){ if(e.target===o) vClose(); });
   document.body.appendChild(o);
  }
  o.style.display='flex';
  var v=document.getElementById('vv');
  v.onerror=null;
  if(!src){ try{v.pause();v.removeAttribute('src');v.load()}catch(e){} note(typeof onFail==='string'?onFail:'…'); return v; }
  note('');
  if(typeof onFail==='function'){ v.onerror=function(){ try{v.onerror=null}catch(e){} onFail(); }; }
  v.src=src; var p=v.play(); if(p&&p.catch) p.catch(function(){});
  return v;
 }

 window.vShow=show;

 window.vPlay=function(ev,id){
  if(!findV(id)) return true;
  ev.preventDefault();
  var yt=function(){ location.href='https://www.youtube.com/watch?v='+id; };
  (async function(){
   var hit=null;
   try{ var c=await caches.open(VCK); hit=await c.match(vKey(id)); }catch(e){}
   if(hit){ VCACHED.add(id); try{ var b=await hit.blob(); show(URL.createObjectURL(b)); return; }catch(e){} }
   VCACHED.delete(id);
   if(!navigator.onLine){ alert('الفيديو ده لسه مش متخزن على الجهاز، والنت مقفول.\nوصّل النت مرة واحدة واضغط «نزّل الفيديوهات» وبعدها هيشتغل بدون نت.'); return; }
   var f=singleName(id);
   if(f){ show(VBASE+f,yt); return; }
   try{
    show(null,'⏳ بنجهّز الفيديو ده…');
    await cacheOne(id,function(have,tot){ note('⏳ بنجهّز الفيديو… '+Math.min(100,Math.round(have/tot*100))+'%'); });
    var c2=await caches.open(VCK); var r=await c2.match(vKey(id)); if(!r) throw new Error('x');
    var bb=await r.blob(); show(URL.createObjectURL(bb));
   }catch(e){ yt(); }
  })();
  return false;
 };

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
})();
