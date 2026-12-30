/* Speech-only post-processing. This never mutates catalogue, written reply,
 * SKU, prices, calculator or model. Keep unknown constructs unchanged. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else root.MariaSpeechText=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const ones=['','один','два','три','четыре','пять','шесть','семь','восемь','девять'];
 const feminine=['','одна','две','три','четыре','пять','шесть','семь','восемь','девять'];
 const teens=['десять','одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать'];
 const tens=['','','двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто'];
 const hundreds=['','сто','двести','триста','четыреста','пятьсот','шестьсот','семьсот','восемьсот','девятьсот'];
 function form(n,list){const a=n%100,b=n%10;return list[(a>=11&&a<=14)?2:b===1?0:b>=2&&b<=4?1:2]}
 function tri(n,f=false){const r=n%100,a=[hundreds[Math.floor(n/100)]];if(r>=10&&r<=19)a.push(teens[r-10]);else a.push(tens[Math.floor(r/10)],(f?feminine:ones)[r%10]);return a.filter(Boolean).join(' ')}
 function integer(n,f=false){
  if(!Number.isSafeInteger(n)||n<0||n>999999999)return null;
  if(n===0)return 'ноль';const a=[],m=Math.floor(n/1e6),k=Math.floor(n%1e6/1000),r=n%1000;
  if(m)a.push(tri(m),form(m,['миллион','миллиона','миллионов']));
  if(k)a.push(tri(k,true),form(k,['тысяча','тысячи','тысяч']));
  if(r)a.push(tri(r,f));return a.join(' ')
 }
 const units={
  area:['квадратный метр','квадратных метра','квадратных метров','квадратного метра',false],
  volume:['кубический метр','кубических метра','кубических метров','кубического метра',false],
  metre:['метр','метра','метров','метра',false],
  linear:['погонный метр','погонных метра','погонных метров','погонного метра',false],
  mm:['миллиметр','миллиметра','миллиметров','миллиметра',false],
  cm:['сантиметр','сантиметра','сантиметров','сантиметра',false],
  pc:['штука','штуки','штук','штуки',true],
  pack:['упаковка','упаковки','упаковок','упаковки',true],
  pct:['процент','процента','процентов','процента',false],
  rub:['рубль','рубля','рублей','рубля',false]
 };
 const NUM='(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3}){1,2}|\\d{1,9})(?:[.,]\\d{1,3})?';
 function parse(n){
  const clean=n.replace(/[ \u00a0\u202f]/g,'').replace(',','.');
  if(!/^\d{1,9}(?:\.\d{1,3})?$/.test(clean))return null;
  const [a,b='']=clean.split('.'),frac=b.replace(/0+$/,'');const whole=Number(a);
  if(!Number.isSafeInteger(whole)||whole>999999999)return null;
  return {whole,frac}
 }
 function quantity(raw,unit){
  const p=parse(raw);if(!p)return null;
  const u=units[unit];
  if(!p.frac)return {words:integer(p.whole,u?.[4]),unit:u?form(p.whole,u.slice(0,3)):''};
  if(unit==='rub'&&p.frac.length<=2){const cents=Number(p.frac.padEnd(2,'0'));return {words:integer(p.whole)+' '+form(p.whole,['рубль','рубля','рублей'])+' '+integer(cents,true),unit:form(cents,['копейка','копейки','копеек'])}};
  const q=Number(p.frac),den=[null,['десятая','десятых'],['сотая','сотых'],['тысячная','тысячных']][p.frac.length];
  if(!den)return null;
  const words=integer(p.whole,true)+' '+form(p.whole,['целая','целых','целых'])+' '+integer(q,true)+' '+form(q,[den[0],den[1],den[1]]);
  return {words,unit:u?u[3]:''}
 }
 const unitName=u=>{
  const t=u.toLowerCase().replace(/\s/g,'');
  if(/^(?:м²|м2|кв\.?(?:м)\.?|квадратн)/u.test(t))return 'area';
  if(/^(?:м³|м3|куб\.?(?:м)\.?)/u.test(t))return 'volume';
  if(/^пог\.?м\.?$/u.test(t))return 'linear';
  if(/^(?:мм|миллиметр)/u.test(t))return 'mm';
  if(/^(?:см|сантиметр)/u.test(t))return 'cm';
  if(/^(?:м|метр)/u.test(t))return 'metre';
  if(/^шт/u.test(t))return 'pc';
  if(/^уп/u.test(t))return 'pack';
  if(t==='%')return 'pct';
  if(t==='₽'||/^руб/u.test(t))return 'rub';
  return null
 };
 // Match only explicit quantities and units, never arbitrary SKU digits.
 const U='(?:м[²³23]|кв\\.?[ \\u00a0\\u202f]*м\\.?|куб\\.?[ \\u00a0\\u202f]*м\\.?|пог\\.?[ \\u00a0\\u202f]*м\\.?|мм|см|м|шт\\.?|уп\\.?|упак\\.?|упаковок|упаковки|упаковка|%|₽|руб\\.?|рубл(?:ей|я|ь))';
 const boundary='(^|[^0-9A-Za-zА-Яа-яЁё.,×–—-])';
 const end='(?![0-9A-Za-zА-Яа-яЁё²³])';
 const explicit=new RegExp(boundary+'('+NUM+')[ \\t\\u00a0\\u202f]*('+U+')'+end,'giu');
 const room=new RegExp(boundary+'('+NUM+')[ \\t\\u00a0\\u202f]*[×xхXХ][ \\t\\u00a0\\u202f]*('+NUM+')[ \\t\\u00a0\\u202f]+(м|метр(?:а|ов)?)'+end,'giu');
 const brands=[
  [/AGE\s+ART\s+SLIM/giu,'Айджард Слим'],
  [/AGE\s+ART/giu,'Айджард'],
  [/AXIMA/giu,'Аксима'],
  [/BOBO/giu,'Бобо']
 ];
 // Only well-known, unambiguous collection transliterations. SKU strings and
 // unknown Latin names remain intact rather than inventing the brand or name.
 const collections=[['Barcelona','Барселона'],['Livorno','Ливорно'],['Carrara','Каррара'],['Medan','Медан'],['Madrid','Мадрид'],['Bari','Бари'],['Berlin','Берлин'],['Amsterdam','Амстердам'],['Bergen','Берген'],['Delhi','Дели'],['Ronda','Ронда'],['Travertino','Травертино']];
 const ordinal=['','Первый вариант','Второй вариант','Третий вариант','Четвёртый вариант','Пятый вариант'];
 function normalize(text){
  let s=String(text??'').replace(/\r\n?/g,'\n');
  // Existing tile-size normalization runs first, so this is metres only,
  // never reinterpret a written millimetre dimension.
  s=s.replace(room,(all,lead,x,y,u)=>{
   const a=quantity(x,null),b=quantity(y,'metre');if(!a||!b)return all;
   if((parse(x)?.whole??999)>100||(parse(y)?.whole??999)>100)return all;
   return lead+a.words+' на '+b.words+' '+b.unit
  });
  s=s.replace(explicit,(all,lead,n,u,offset,whole)=>{
   const key=unitName(u),q=key&&quantity(n,key);if(!q)return all;
   // A compact third dimension or numeric identifier must not be partially read.
   if(/[0-9×xхXХ]\s*[×xхXХ]\s*$/u.test(whole.slice(0,offset+lead.length)))return all;
   const punctuation=u.endsWith('.')&&/^(?:шт|уп|упак|руб|пог\.?\s*м|кв\.?\s*м|куб\.?\s*м)\.$/iu.test(u)&&/^(?:\s*$|\s+[А-ЯЁA-Z0-9])/.test(whole.slice(offset+all.length))?'.':'';
   return lead+q.words+' '+q.unit+punctuation
  });
  const word=(token,spoken)=>{const re=new RegExp('(^|[^A-Za-zА-Яа-яЁё0-9])('+token+')(?![A-Za-zА-Яа-яЁё0-9])','giu');s=s.replace(re,(_,p)=>p+spoken)};
  for(const [re,spoken] of brands)word(re.source,spoken);
  for(const [name,spoken] of collections)word(name,spoken);
  word('НДС','эн дэ эс');word('КП','коммерческое предложение');
  s=s.replace(/(^|\n)\s*([1-5])\.[ \t]+/g,(_,p,n)=>p+ordinal[Number(n)]+'. ');
  // Pause at real separate lines and semicolons without duplicate punctuation.
  s=s.replace(/;[ \t]*/g,'. ').replace(/\s*\n+\s*/g,'. ').replace(/([.!?])\s*\.\s*/g,'$1 ').replace(/\s{2,}/g,' ').trim();
  s=s.replace(/(^|[.!?]\s+)([а-яё])/gu,(_,p,c)=>p+c.toLocaleUpperCase('ru'));
  return s
 }
 function limit(text,max=500){
  const s=String(text??'').trim();if(s.length<=max)return s;
  const questions=s.match(/(?:^|[.!?]\s+)([^.!?]{1,140}\?)\s*$/u),q=questions?.[1]?.trim();
  const capacity=q?max-q.length-1:max;
  const h=s.slice(0,capacity),at=Math.max(h.lastIndexOf('. '),h.lastIndexOf('! '),h.lastIndexOf('? '));
  if(at>=100)return h.slice(0,at+1)+(q?' '+q:'');
  // If no complete clause fits, retain the existing safety behavior (word
  // boundary) rather than splice an unrelated question onto an incomplete one.
  const head=s.slice(0,max),cut=head.lastIndexOf(' ');return cut>0?head.slice(0,cut):head
 }
 return {normalize,limit,integer,quantity};
});
