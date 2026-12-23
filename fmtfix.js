/* Staff Profile — إصلاح زرار «✨ تنسيق» (build b, 2026-12-23)
   المشكلة: الزرار كان بيقارن الناتج بالمدخل، فلو النص فيه «إلا أن» أو أي كلمة معروفة
   مفيش حاجة بتتغير ويقول «النص منسق بالفعل». وكمان قاموسه مكانش عارف أخطاء شائعة
   زي «مره» و«صوتة» و«يردي» و«قولته» و«عايزك».
   الحل: النسخة المصححة من دوال التنسيق بتتحمّل بعد سكربت الصفحة (زي vfix.js) وبتستبدلها:
   - الزرار بينسّق كل نص دايمًا، ومفيش حالة «منسق بالفعل» توقفه.
   - قواعد للأخطاء الشائعة والصيغ العامية المتكررة.
   - النص الإنجليزي/الأرقام بيتساب زي ما هو، والأوقات زي 9:30 مش بتتغير.
   لو التصحيح اتنقل جوه index.html في تحديث جاي، امحي تحميل الملف ده من sync-auth.js. */
(function(){
 if(window.__fmtFixB) return; window.__fmtFixB=1;
 if(typeof arabicFormalize!=='function' || typeof AF_PHRASES==='undefined' || typeof AF_WORDS==='undefined') return;

 /* 1) قواعد جديدة (تتنفذ قبل قاموس الكلمات) */
 var EXTRA=[
  [/(?:^|\s)(?:و)?قولت(?:ه|لها|لي)\s+(?:أكثر|أكتر)\s+من\s+مر(?:ة|ه)/g, ' تكرر إبلاغه'],
  [/(?:^|\s)(?:و)?عا(?:يز|وز)ك\s+/g, ' بضرورة '],
  [/إلا\s+أن\s+لم\s+/g, 'إلا أنه لم '],
  [/(^|\s)(?:و)?علي\s+صوت(?:ة|ه)/g, '$1ورفع صوته']
 ];
 for(var i=EXTRA.length-1;i>=0;i--) AF_PHRASES.unshift(EXTRA[i]);
 /* قاعدة «معنا الشفت» لازم تكون في الآخر، بعد قاعدة «في الشفت -> بالشفت» */
 AF_PHRASES.push([/(معنا|معه|معها|معاهم|معهم)\s+(الشفت|الوحدة|القسم|المستشفى|الإدارة)/g, '$1 في $2']);

 /* 2) قاعدة النقطتين القديمة كانت بتخرب الأوقات (9:30 -> 9: 30) */
 for(var j=AF_PHRASES.length-1;j>=0;j--){
  try{ if(String(AF_PHRASES[j][0].source)==='\\s*:\\s*') AF_PHRASES.splice(j,1); }catch(e){}
 }

 /* 3) كلمات وصيغ أفعال ناقصة */
 var W={'مره':'مرة','صوتة':'صوته','يردي':'يردّ','يردى':'يردّ','يرد':'يردّ','قولته':'أبلغته','قولتله':'أبلغته',
  'عايزك':'بضرورة','عاوزك':'بضرورة','اتكلم':'تحدث','اتكلمت':'تحدثت','اتكلموا':'تحدثوا'};
 for(var k in W) AF_WORDS[k]=W[k];
 var M={'تحضر':'الحضور','يحضرون':'الحضور','تحضرون':'الحضور','تتعاون':'التعاون','تنسق':'التنسيق','تلتزم':'الالتزام',
  'تشارك':'المشاركة','ترفض':'رفض','تختار':'اختيار','تبدي':'إبداء','تقدم':'تقديم','تبلغ':'إبلاغ','تعمل':'العمل',
  'تتابع':'متابعة','تبدأ':'البدء','تستلم':'استلام','تنفذ':'تنفيذ','يصر':'إصرار','تصر':'إصرار'};
 for(var k2 in M) AF_MASDAR[k2]=M[k2];

 /* 4) الدوال المصححة */
function __AF_PUNCT(s){
  s = s.replace(/[ \t]+/g, ' ');
  s = s.replace(/\s*،\s*/g, '، ');
  s = s.replace(/\s*؛\s*/g, '؛ ');
  s = s.replace(/\s*([.!؟?])\s*/g, '$1 ');
  s = s.replace(/([،؛])\s*([.!؟])/g, '$2');
  s = s.replace(/،\s*،+/g, '،');
  s = s.replace(/\.{2,}/g, '.');
  s = s.replace(/؟{2,}/g, '؟');
  s = s.replace(/!{2,}/g, '!');
  s = s.replace(/\s+$/gm, '');
  s = s.replace(/^\s+/gm, '');
  s = s.replace(/ +/g, ' ');
  s = s.replace(/([^\d\s])\s*:\s*([^\d\s])/g, '$1: $2');
  s = s.replace(/\s+([،؛.!؟])/g, '$1');
  return s;
}function __AF_FLOW(s){
  s = s.replace(/(^|[\s،])(?:بس|لكن)\s+/g, '$1إلا أن ');
  s = s.replace(/([^\s،])\s+إلا\s+أنه?\s+/g, '$1، إلا أنه ');
  s = s.replace(/إلا\s+أن\s+هو\s+/g, 'إلا أنه ');
  s = s.replace(/إلا\s+أن\s+هي\s+/g, 'إلا أنها ');
  s = s.replace(/(^|[\s،])(?:علشان|عشان)\s+(?=[يتن][\u0621-\u064A]{2,})/g, '$1لكي ');
  s = s.replace(/(^|[\s،])(?:علشان|عشان)\s+/g, '$1من أجل ');
  s = s.replace(/(^|[\s،])و?\s*رغم\s+إن\s+/g, '$1رغم أن ');
  s = s.replace(/(^|[\s،])و?\s*مع\s+إن\s+/g, '$1رغم أن ');
  s = s.replace(/(^|[\s،])بعدين\s+/g, '$1بعد ذلك ');
  // «بضرورة / أهمية / حرية / رفض …» + فعل مضارع -> مصدر أو «أن + فعل»
  s = s.replace(/(بضرورة|أهمية|حرية|إمكانية|فرصة|رفض)\s+([يتن][\u0621-\u064A]{2,})((?:\s*(?:و|أو)\s*[يتن][\u0621-\u064A]{2,})*)/g, function(all, head, v1, rest){
    var verbs = [v1].concat((rest||'').split(/\s*(?:و|أو)\s*/).filter(Boolean));
    var ok = verbs.every(function(v){ return AF_MASDAR[v]; });
    if(ok) return head + ' ' + verbs.map(function(v){ return AF_MASDAR[v]; }).join(' و');
    return head + ' أن ' + [v1].concat((rest||'').split(/\s*(?:و|أو)\s*/).filter(Boolean)).join(' و');
  });
  s = s.replace(/(?:ال)?شهر\s+هذا/g, 'هذا الشهر');
  s = s.replace(/أسبوع\s+هذا/g, 'هذا الأسبوع');
  s = s.replace(/يوم\s+هذا/g, 'هذا اليوم');
  s = s.replace(/(^|[\s،])عا(?:يز|وز)\s+(?=أ)/g, '$1أرغب في ');
  s = s.replace(/(يحتاج|تحتاج|يحتاجون|تحتاجين)\s+([أينت][\u0621-\u064A]{2,})/g, '$1 إلى أن $2');
  s = s.replace(/(يحتاج|تحتاج|يحتاجون|تحتاجين)\s+(ال[\u0621-\u064A]{2,})/g, '$1 إلى $2');
  s = s.replace(/إلا\s+أن\s+دون\s+جدوى/g, 'دون جدوى');
  s = s.replace(/(أوضح|أؤكد|أشير)\s+إن\s+/g, '$1 أن ');
  // «يرغب في» + فعل -> «يرغب في أن + فعل»
  s = s.replace(/(يرغب في|ترغب في|يرغبون في)\s+([أيتن][\u0621-\u064A]{2,})/g, '$1 أن $2');
  s = s.replace(/إلا\s+أنه?\s+دون\s+جدوى/g, 'دون جدوى');
  s = s.replace(/(^|[\s،])لا\s+س([\u0621-\u064A]{2,})/g, '$1لن $2');
  s = s.replace(/من\s+أجل\s+(?:عنده|عندها|عندهم|عندنا)\s+/g, 'نظرًا لوجود ');
  s = s.replace(/(الحضور|التواجد|الرفض|التعاون)\s+(الشفت|الوحدة|القسم|العمل)/g, '$1 في $2');
  return s;
}function __AF_LINE(line){
  var s = afPunctuation(line);
  var listMark = '';
  var mm = /^([•\-–*]|\d+[.)])\s*/.exec(s);
  if(mm){ listMark = mm[0].trim() + ' '; s = s.slice(mm[0].length); }
  if(!s.trim()) return listMark.trim();
  if(!/[\u0621-\u064A]/.test(s)) return (listMark + s.trim()).trim();   /* إنجليزي أو أرقام: زي ما هو */
  var wcount = s.split(/\s+/).filter(Boolean).length;
  if(wcount >= 2){
    for(var i=0;i<AF_PHRASES.length;i++) s = s.replace(AF_PHRASES[i][0], AF_PHRASES[i][1]);
    s = afWordsPass(s);
    s = afFlow(s);
  }
  s = afPunctuation(s);
  s = afSentences(s);
  s = afPunctuation(s);
  if(s && !/[.!؟]$/.test(s)) s += '.';
  s = s.replace(/\s*\.\s*$/, '.');
  return (listMark + s.trim()).trim();
}function __AF_NOTE(){
 const a=$('mf'); if(!a) return;
 const src=(a.value||mfree||'').trim();
 if(!src){ tell('اكتب الملاحظة الأول، وبعدين اضغط تنسيق'); return; }
 const out=arabicFormalize(src);
 mfree=out; render();
 const b=$('mf'); if(b){ try{ b.focus(); b.setSelectionRange(b.value.length,b.value.length); b.scrollIntoView({block:'center'}) }catch(e){} }
 ack(out===src?'تم التنسيق ✓ — النص سليم زي ما هو':'تم التنسيق ✓ — راجع النص قبل الحفظ');
}
 /* استبدال الدوال العامة اللي الصفحة بتستخدمها */
 afPunctuation = __AF_PUNCT;
 afFlow = __AF_FLOW;
 afLine = __AF_LINE;
 fmtNote = __AF_NOTE;
})();
