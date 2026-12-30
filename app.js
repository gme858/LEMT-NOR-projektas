{
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const GROUPS=['Mokymai','Įranga','Priemonės','Patalpos','Kelionės išlaidos ir dienpinigiai','Konferencijos','Atlyginimas','Projekto viešinimas'];
const STAT=['Planuojama','Kainų apklausa','Detalizuota','Pirkimas inicijuotas','Įsigyta'];
const ST={none:'Nedetalizuota',part:'Dalinai detalizuota',full:'Detalizuota',done:'Detalizavimas baigtas',over:'Viršija planą'};
const f0=new Intl.NumberFormat('lt-LT',{maximumFractionDigits:0}),f2=new Intl.NumberFormat('lt-LT',{minimumFractionDigits:2,maximumFractionDigits:2}),fq=new Intl.NumberFormat('lt-LT',{maximumFractionDigits:3});
const eur=n=>f0.format(n)+'\u00a0€', eu2=n=>(Number.isInteger(n)?f0:f2).format(n)+'\u00a0€';
const num=s=>{s=String(s??'').replace(/[\s\u00a0€]/g,'').replace(',','.');if(s==='')return null;const n=Number(s);return Number.isFinite(n)&&n>=0?n:NaN};
const lt=(n,a,b,c)=>n+' '+(n%10===1&&n%100!==11?a:n%10===0||(n%100>10&&n%100<20)?c:b);
const inp=n=>n==null?'':String(n).replace('.',',');
const ls={get(k){try{return localStorage.getItem('emt.'+k)}catch{return null}},set(k,v){try{localStorage.setItem('emt.'+k,v)}catch{}}};
const url=u=>/^https?:\/\//i.test(u||'')?u:'';
const api=window.EMT;let on=false,db=null,canW=false,me=null,plan=[],items=[],yrs={},ready={},year=ls.get('year')||'2027',open=new Set(),tab='apzvalga';

/* ---------- skaičiavimai ---------- */
const best=i=>(i.offers||[]).reduce((b,o,n)=>o.price>0&&(!b||o.price<b.price)?{...o,n}:b,null);
const cnt=i=>(i.qty??0)*(i.kits||1);
const unit=i=>i.price??best(i)?.price??null;
const tot=i=>(unit(i)??0)*cnt(i);
/* price – su PVM (pagal ją skaičiuojamas biudžetas), net – be PVM, vat – 21, 0 arba null, kai tarifas nenurodytas */
/* kainos užklausa saugoma prie tiekėjo: ask – need, asked arba got (nėra – nereikia), askedOn – kada susisiekta, askNote – pastabos */
const ASK={no:'Nereikia',need:'Reikia susisiekti',asked:'Laukiama atsakymo',got:'Atsakymas gautas'};
const askO=i=>(i.offers||[]).map((o,n)=>({...o,n})).filter(o=>o.ask);
/* late – neatsako ilgiau nei 7 dienas, nop – atsakė, bet kaina neįrašyta */
const ASKF={...ASK,late:'Neatsako ilgiau nei 7 d.',nop:'Atsakė, kaina neįrašyta'};
const askP=k=>k==='late'?o=>o.ask==='asked'&&!!o.askedOn&&(new Date(stamp())-new Date(o.askedOn))/864e5>7:k==='nop'?o=>o.ask==='got'&&!(o.price>0):o=>o.ask===k;
const askH=(i,k)=>k==='no'?!askO(i).length:askO(i).some(askP(k));
const vn=o=>o.vendor||'Tiekėjas '+(o.n+1);
/* prie tiekėjo prisegti failai: files – [{path,name,size,at,by}]. Pats failas laikomas atskirai („Supabase Storage“), įraše tik jo vieta ir vardas,
   todėl prekę kopijuojant ar atkuriant iš istorijos failai lieka. Kol prekė neišsaugota, pasirinktas failas yra lauke raw */
const FT={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',doc:'application/msword',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel',odt:'application/vnd.oasis.opendocument.text',ods:'application/vnd.oasis.opendocument.spreadsheet',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',msg:'application/vnd.ms-outlook',eml:'message/rfc822',adoc:'application/vnd.lt.archyvai.adoc-2008',asice:'application/vnd.etsi.asic-e+zip'};
const FMAX=20,FCNT=10,ext=n=>(/\.([a-z0-9]+)$/i.exec(n)?.[1]||'').toLowerCase(),fsz=b=>b>=1048576?fq.format(Math.round(b/104857.6)/10)+' MB':Math.max(1,Math.round(b/1024))+' KB';
const fname=o=>(o.files||[]).map(f=>f.name).join(', ');
/* trumpai galiojusi žyma visai prekei perkeliama jos tiekėjams, kurių kainos dar nėra */
const lift=({ask,asked,askedOn,replied,...i})=>{if(ask===true){const a=i.offers?.length?i.offers:[{vendor:'',url:'',price:null}],all=a.every(o=>o.price>0);i.offers=a.map(o=>o.ask||(o.price>0&&!all)?o:{...o,ask:replied?'got':asked?'asked':'need',askedOn:askedOn||'',askNote:''})}return i};
const r6=n=>Math.round(n*1e6)/1e6;
const unitN=i=>i.price!=null?i.net??null:best(i)?.net??null;
const two=(g,n,q=1)=>`<span class="num">${eu2(g*q)} <span class="sm mut">su PVM</span><div class="sm mut">${n==null?'be PVM nenurodyta':eu2(n*q)+' be PVM'}</div></span>`;
const vend=i=>(i.offers||[]).filter(o=>o.vendor||o.url||o.price>0||o.files?.length).length;
const priced=i=>(i.offers||[]).filter(o=>o.price>0).length;
/* prekės etapas pinigų kelyje: pirkimo etapai imami iš statuso, ankstesni – iš turimų tiekėjų kainų skaičiaus */
const stg=i=>i.status==='Įsigyta'?'got':i.status==='Pirkimas inicijuotas'?'buy':priced(i)>=3?'ready':'collect';
/* perspėjimas, kol neturima trijų tiekėjų su kainomis; pradėjus pirkti neberodomas */
const few=i=>{if(['buy','got'].includes(stg(i)))return'';const v=Math.max(0,3-vend(i)),p=Math.max(0,3-priced(i)),t=[v?`${v} ${v===1?'tiekėjo':'tiekėjų'}`:'',p>v?`${p} ${p===1?'kainos':'kainų'}`:''].filter(Boolean).join(' ir ');return t&&`<div class="few sm">Trūksta ${t}</div>`};
const of=id=>items.filter(i=>i.planId===id);
function L(p){const its=of(p.id),pl=(p.qty||0)*(p.price||0),det=its.reduce((s,i)=>s+tot(i),0);
  const st=!its.length?'none':det>pl+.005?'over':p.done?'done':det>=pl-.005&&pl>0?'full':'part';
  return{its,pl,det,st,fc:p.done?det:Math.max(pl,det)}}
const years=()=>[...new Set([2027,2028,2029,2030,...plan.map(p=>p.year),...Object.keys(yrs).map(Number)])].sort();
function Y(y){const ps=plan.filter(p=>y==='all'||p.year===+y),r={pl:0,det:0,fc:0,over:0,n:ps.length,dn:0};
  for(const p of ps){const l=L(p);r.pl+=l.pl;r.det+=l.det;r.fc+=l.fc;r.over+=Math.max(0,l.det-l.pl);if(l.st!=='none')r.dn++}
  if(y==='all'){const a=years().map(k=>yrs[k]?.alloc??null);r.alloc=a.includes(null)?null:a.reduce((s,x)=>s+x,0)}else r.alloc=yrs[y]?.alloc??null;
  r.res=r.alloc==null?null:r.alloc-r.fc;return r}
const inY=y=>year==='all'||y===+year;

/* ---------- piešimas ---------- */
const bar=(pl,det)=>{const m=Math.max(pl,det)||1;return `<div class="tr">${det>pl+.005?`<i class="o" style="width:100%"></i><i style="width:${pl/m*100}%"></i>`:`<i style="width:${det/m*100}%"></i>`}</div>`};
function drawYears(){
  const ys=years().map(y=>[y,Y(y)]),mx=Math.max(1,...ys.map(([,r])=>Math.max(r.pl,r.fc,r.alloc||0)))*1.01;
  $('yrs').innerHTML=ys.map(([y,r])=>`<button class="yr" data-y="${y}" aria-pressed="${year===String(y)}"><b>${y}</b><div class="yb"><i style="width:${r.pl/mx*100}%"></i><i class="d" style="width:${r.det/mx*100}%"></i>${r.alloc!=null&&r.fc>r.alloc?`<i class="o" style="left:${r.alloc/mx*100}%;width:${(r.fc-r.alloc)/mx*100}%"></i>`:''}${r.alloc!=null?`<u style="left:calc(${r.alloc/mx*100}% - 1px)"></u>`:''}</div><span class="num"><strong>${eur(r.pl)}</strong>${r.res==null?'skirta suma neįvesta':r.res<-.005?`<span class="ov">viršyta ${eur(-r.res)}</span>`:`rezervas ${eur(r.res)}`}</span></button>`).join('')
   +`<div class="key"><span><i style="background:#2f587f"></i>suplanuota</span><span><i style="background:var(--sky)"></i>detalizuota</span><span><i style="background:#fff;width:3px"></i>skirta suma</span></div>`;
  $('yf').innerHTML=['all',...years()].map(y=>`<button data-y="${y}" aria-pressed="${year===String(y)}">${y==='all'?'Visi metai':y}</button>`).join('');
  $('xyear').hidden=year==='all';$('xyear').textContent=`Atsisiųsti Excel – tik ${year} m.`;
}
function drawOver(){
  const r=Y(year),nm=year==='all'?'2027–2030 m.':year+' m.';
  const v=r.alloc==null?(year==='all'?`Iš viso suplanuota ${eur(r.pl)}. Bendras rezervas bus matomas, kai įvesite visų metų skirtas sumas.`:`Įveskite ${nm} skirtą sumą, kad matytumėte, kiek dar galima pridėti.`)
    :r.res<-.005?`${nm} biudžetas viršytas ${eur(-r.res)}.`:r.res<.005?`${nm} biudžetas suplanuotas visas, rezervo nėra.`:`${nm} dar galima pridėti įrangos ar paslaugų už ${eur(r.res)}.`;
  const gs=[...new Set([...GROUPS,...plan.map(p=>p.group)])].map(g=>{let pl=0,det=0;for(const p of plan)if(p.group===g&&inY(p.year)){const l=L(p);pl+=l.pl;det+=l.det}return{g,pl,det}}).filter(x=>x.pl||x.det).sort((a,b)=>b.pl-a.pl);
  const gm=Math.max(1,...gs.map(x=>Math.max(x.pl,x.det)));
  const pm=Object.fromEntries(plan.map(p=>[p.id,p])),its=items.filter(i=>pm[i.planId]&&inY(pm[i.planId].year));
  const big=plan.filter(p=>inY(p.year)&&!p.done).map(p=>({p,l:L(p)})).map(x=>({...x,left:x.l.pl-x.l.det})).filter(x=>x.left>0).sort((a,b)=>b.left-a.left).slice(0,6);
  const ls0=plan.filter(p=>inY(p.year)).map(p=>({p,l:L(p)})),lf=ls0.filter(x=>x.l.fc>x.l.det+.005),sumT=a=>a.reduce((t,i)=>t+tot(i),0);
  const SG=[{k:'left',t:'Liko detalizuoti',e:lf.reduce((t,x)=>t+x.l.fc-x.l.det,0),n:lf.length,w:lt(lf.length,'eilutė','eilutės','eilučių')},...[['collect','Renkamos kainos'],['ready','Paruošta pirkti'],['buy','Perkama'],['got','Įsigyta']].map(([k,t])=>{const a=its.filter(i=>stg(i)===k);return{k,t,e:sumT(a),n:a.length,w:lt(a.length,'prekė','prekės','prekių')}})];
  const all=SG.reduce((t,x)=>t+x.e,0);
  const path=`<section class="ov"><h2>Pinigų kelias</h2><p class="sm mut">Numatomos išlaidos ${eur(all)}: kiek dar tik suplanuota, o kiek jau įsigyta.</p>${all>0?`<div class="pth" role="img" aria-label="${esc(SG.map(x=>`${x.t} ${eur(x.e)}`).join(', '))}">${SG.filter(x=>x.e>0).map(x=>`<i class="s-${x.k}" style="flex-grow:${x.e/all}" title="${x.t}: ${eur(x.e)}, ${(x.e/all*100).toFixed(1).replace('.',',')} %"></i>`).join('')}</div>`:''}
  <div class="stg">${SG.map(x=>`<div><span class="sm"><i class="s-${x.k}"></i>${x.n?`<button class="lk" data-a="stage" data-id="${x.k}">${x.t}</button>`:x.t}</span><strong class="num">${eur(x.e)}</strong><span class="sm mut">${x.w}</span></div>`).join('')}</div></section>`;
  /* darbų sąrašas: skaičius sutampa su sąrašu, kurį atidaro nuoroda */
  const none=ls0.filter(x=>x.l.st==='none'),ov=ls0.filter(x=>x.l.st==='over'),col=its.filter(i=>stg(i)==='collect'),rd=its.filter(i=>stg(i)==='ready');
  const aq=k=>{const w=its.filter(i=>askH(i,k));return{n:w.reduce((t,i)=>t+askO(i).filter(askP(k)).length,0),r:lt(w.length,'prekė','prekės','prekių')}},nd=aq('need'),as=aq('asked'),la=aq('late'),np=aq('nop');
  const T=[ov.length&&['over',ov.length,['plano eilutė viršija','plano eilutės viršija','plano eilučių viršija'],' suplanuotą sumą','+'+eur(ov.reduce((t,x)=>t+x.l.det-x.l.pl,0)),1],
    ['ready',rd.length,['prekė turi','prekės turi','prekių turi'],' tris kainas, galima spręsti dėl pirkimo',eur(sumT(rd))],
    np.n&&['nop',np.n,['tiekėjas atsakė','tiekėjai atsakė','tiekėjų atsakė'],', bet kaina dar neįrašyta',np.r],
    ['need',nd.n,['tiekėjas, su kuriuo','tiekėjai, su kuriais','tiekėjų, su kuriais'],' reikia susisiekti dėl kainos',nd.r],
    ['asked',as.n,['tiekėjas dar neatsakė','tiekėjai dar neatsakė','tiekėjų dar neatsakė'],' į užklausą',as.r],
    la.n&&['late',la.n,['tiekėjas neatsako','tiekėjai neatsako','tiekėjų neatsako'],' ilgiau nei 7 dienas',la.r,1],
    ['collect',col.length,['prekė dar neturi','prekės dar neturi','prekių dar neturi'],' trijų tiekėjų kainų',eur(sumT(col))],
    ['none',none.length,['plano eilutė neišskaidyta','plano eilutės neišskaidytos','plano eilučių neišskaidyta'],' į prekes',eur(none.reduce((t,x)=>t+x.l.pl,0))]].filter(Boolean);
  const todo=`<div><h2>Ką daryti dabar</h2><ul class="todo dar">${T.map(([k,n,f,t,r,b])=>{const x=lt(n,...f).replace(/^\d+ /,'')+t;return `<li><strong class="num ${n?b?'bad':'':'mut'}">${n}</strong>${n?`<button class="lk" data-a="stage" data-id="${k}">${x}</button><span class="num sm mut">${r}</span>`:`<span class="mut">${x}</span>`}</li>`}).join('')}</ul></div>`;
  /* visi metai: lentelė grupė × metai, vieni metai: juostos */
  const kE=n=>new Intl.NumberFormat('lt-LT',{maximumFractionDigits:1}).format(n/1000),ys=years(),cell=(g,y)=>{const a=ls0.filter(x=>(!g||x.p.group===g)&&(!y||x.p.year===y)),pl=a.reduce((t,x)=>t+x.l.pl,0),det=a.reduce((t,x)=>t+x.l.det,0);
    if(!pl&&!det)return'<td class="mut">–</td>';const o=det>pl+.005,q=`${g||'Visos grupės'}, ${y?y+' m.':'visi metai'}: suplanuota ${eur(pl)}, detalizuota ${eur(det)}`;
    return `<td title="${esc(q)}"><button class="lk num" data-a="cell" data-id="${esc(g||'')}" data-yr="${y||'all'}" aria-label="${esc(q)}">${kE(pl)}</button><div class="tr"><i class="${o?'o':''}" style="width:${pl?Math.min(100,det/pl*100):100}%"></i></div></td>`};
  const grp=`<section class="ov">${year==='all'?`<h2>Veiklos pagal metus</h2><p class="sm mut">Suplanuota, tūkst. €. Juostelė rodo, kokia dalis jau detalizuota.</p>${gs.length?`<table class="mx"><thead><tr><th scope="col">Grupė</th>${ys.map(y=>`<th scope="col">${y}</th>`).join('')}<th scope="col">Iš viso</th></tr></thead><tbody>${gs.map(x=>`<tr><th scope="row">${esc(x.g)}</th>${ys.map(y=>cell(x.g,y)).join('')}${cell(x.g)}</tr>`).join('')}<tr class="t"><th scope="row">Iš viso</th>${ys.map(y=>cell('',y)).join('')}${cell('')}</tr></tbody></table>`:'<p class="empty">Plano eilučių dar nėra.</p>'}`:`<h2>Biudžetas pagal grupes</h2><p class="sm mut">Šviesi juosta – suplanuota, tamsi – detalizuota.</p>${gs.map(x=>`<div class="gr"><span>${esc(x.g)}</span><span class="num">${eur(x.pl)}</span><div class="tr" title="Detalizuota ${eur(x.det)}"><i class="pl" style="width:${x.pl/gm*100}%"></i><i class="${x.det>x.pl+.005?'o':''}" style="width:${x.det/gm*100}%"></i></div></div>`).join('')||'<p class="empty">Šiems metams plano eilučių dar nėra.</p>'}`}</section>`;
  const pr=its.filter(i=>unit(i)>0),nn=pr.filter(i=>unitN(i)==null).length,netS=pr.reduce((t,i)=>t+(unitN(i)??0)*cnt(i),0);
  const netT=!pr.length?'':nn===pr.length?'be PVM: tarifai dar nenurodyti':nn?`be PVM ${eur(netS)} (${lt(nn,'prekei','prekėms','prekių')} tarifas nenurodytas)`:`be PVM ${eur(netS)}`;
  const bestSum=its.filter(best).reduce((s,i)=>s+tot(i)-best(i).price*cnt(i),0);
  $('apzvalga').innerHTML=`<p class="ver">${esc(v)}</p>
  <p class="sm mut" style="margin-bottom:8px">Visos sumos su PVM, jei nenurodyta kitaip.</p><dl class="kf"><div><dt>Skirta suma</dt><dd class="num">${r.alloc==null?'–':eur(r.alloc)}${year!=='all'?`<small><button class="lk w" data-a="year" data-id="${esc(year)}">${r.alloc==null?'Įvesti':'Keisti'}</button></small>`:''}</dd></div>
  <div><dt>Suplanuota</dt><dd class="num">${eur(r.pl)}<small>${lt(r.n,'plano eilutė','plano eilutės','plano eilučių')}</small></dd></div>
  <div><dt>Detalizuota</dt><dd class="num">${eur(r.det)}<small>${r.pl?(r.det/r.pl*100).toFixed(1).replace('.',','):0} % plano<br>${netT}</small></dd></div>
  <div><dt>Rezervas</dt><dd class="num ${r.res<-.005?'bad':''}">${r.res==null?'–':eur(r.res)}<small>skirta minus numatomos išlaidos</small></dd></div></dl>
  ${path}<div class="two">${todo}
  <div><h2>Didžiausios neišskaidytos sumos</h2><ul class="todo">${big.map(x=>`<li><button class="lk" data-a="goto" data-id="${esc(x.p.id)}">${esc(x.p.name)}</button><span class="num">${eur(x.left)}</span><span class="sm mut">${esc(x.p.id)} · ${esc(x.p.group)}</span></li>`).join('')||'<li class="mut">Viskas detalizuota.</li>'}</ul></div></div>${Math.abs(bestSum)>.005?`<p class="sm mut" style="margin-top:14px">Perkant pagal geriausius pasiūlymus išlaidos būtų ${eur(Math.abs(bestSum))} ${bestSum>0?'mažesnės':'didesnės'}, nei numatyta.</p>`:''}${grp}`;
}
const CLIP='<svg width="13" height="14" viewBox="0 0 13 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M11.5 6.5l-5 5a3 3 0 0 1-4.3-4.3l5.5-5.5a2 2 0 0 1 2.9 2.9l-5.4 5.3a1 1 0 0 1-1.4-1.4l4.7-4.6"/></svg>';
const H=['Prekė ar paslauga','Kiekis','Vnt. kaina','Suma','Geriausias pasiūlymas','Kainos užklausa','Statusas'];
function itab(a,wp){return `<table class="stack"><thead><tr>${H.map((h,n)=>`<th${n>0&&n<4?' class="n"':''}>${h}</th>`).join('')}</tr></thead><tbody>${a.map(i=>{const b=best(i),u=unit(i);return `<tr><td><button class="lk" data-a="item" data-id="${esc(i.id)}">${esc(i.name)}</button>${wp?`<div class="sm mut">${esc(i.planId)} · ${esc(plan.find(p=>p.id===i.planId)?.name||'eilutė ištrinta')}</div>`:''}${i.note?`<div class="sm mut">${esc(i.note)}</div>`:''}<button class="lk sm w cpi" data-a="cpi" data-id="${esc(i.id)}" aria-label="Kopijuoti į kitą plano eilutę: ${esc(i.name)}">Kopijuoti</button></td>
<td class="n num" data-l="Kiekis"><span>${fq.format(cnt(i))}${i.kits>1?`<div class="sm mut">${fq.format(i.qty??0)} × ${fq.format(i.kits)} kompl.</div>`:''}</span></td><td class="n num" data-l="Vnt. kaina"><span>${u==null?'–':two(u,unitN(i))}${i.price==null&&b?'<div class="sm mut">iš pasiūlymo</div>':''}</span></td><td class="n num" data-l="Suma">${u==null?'–':two(u,unitN(i),cnt(i))}</td>
<td data-l="Geriausias"><span>${b?`<span>${url(b.url)?`<a href="${esc(b.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(b.vendor||'Tiekėjas '+(b.n+1))}</a>`:esc(b.vendor||'Tiekėjas '+(b.n+1))}<div class="sm">${two(b.price,b.net)}</div></span>`:'<span class="mut">kainų dar nėra</span>'}<div class="sm mut">${lt(vend(i),'tiekėjas','tiekėjai','tiekėjų')}, su kaina ${priced(i)}</div>${(i.offers||[]).map((o,n)=>(o.files||[]).map((f,m)=>`<button class="lk sm fo" data-a="file" data-id="${esc(i.id)}" data-n="${n}" data-m="${m}" aria-label="Atidaryti failą ${esc(f.name)}, ${esc(vn({...o,n}))}">${CLIP}<span>${esc(f.name)}<span class="mut"> · ${esc(vn({...o,n}))}</span></span></button>`).join('')).join('')}${few(i)}</span></td>
<td data-l="Užklausa"><div class="asl">${askO(i).map(o=>`<div><span class="sm">${esc(vn(o))}</span><strong class="sm ask-${o.ask}">${ASK[o.ask]}${o.askedOn?`, ${esc(o.askedOn)}`:''}</strong>${o.askNote?`<span class="sm mut nt">${esc(o.askNote)}</span>`:''}</div>`).join('')||'<span class="mut">Nereikia</span>'}<button class="lk sm w" data-a="${i.offers?.length?'askq':'item'}" data-id="${esc(i.id)}" aria-label="Kainos užklausa: ${esc(i.name)}">${askO(i).length?'Keisti':'Pažymėti'}</button></div></td>
<td data-l="Statusas"><select data-st="${esc(i.id)}" aria-label="Statusas: ${esc(i.name)}" ${canW?'':'disabled'}>${STAT.map(s=>`<option ${s===i.status?'selected':''}>${s}</option>`).join('')}</select></td></tr>`}).join('')}</tbody></table>`}
const byO=(a,b)=>(a.order||0)-(b.order||0);
/* rikiavimo režimas: eilutės tempiamos arba perkeliamos rodyklėmis tų pačių metų viduje */
let ordM=false,drag=null,mq=Promise.resolve();
const inYr=y=>plan.filter(p=>p.year===y).sort(byO);
/* keičiamas tik perkeltos eilutės numeris (tarp kaimynių); visi metai pernumeruojami tik tada, kai tarp jų nebėra vietos */
async function moveAfter(id,prev){const p=plan.find(p=>p.id===id);if(!p)return;const now=inYr(p.year),l=now.filter(x=>x.id!==id),k=prev?l.findIndex(x=>x.id===prev)+1:0;if(prev&&!k)return draw();if(now[k]?.id===id)return draw();
  const a=l[k-1]?.order,b=l[k]?.order,n=k===0?(b||0)-1:k===l.length?(a||0)+1:(a+b)/2;let w=[[id,n]];
  if(!(k===0||n-a>1e-6)||!(k===l.length||b-n>1e-6)){l.splice(k,0,p);w=l.map((x,i)=>[x.id,i+1]).filter(([i,o])=>plan.find(x=>x.id===i).order!==o)}
  const back=w.map(([i])=>['update','plan/'+i,{order:plan.find(x=>x.id===i).order||0}]);
  await act(w.map(([i,o])=>['update','plan/'+i,{order:o}]),'Eilutė perkelta',back);draw()}
const step=(id,up)=>mq=mq.then(async()=>{const p=plan.find(p=>p.id===id);if(!p)return;const l=inYr(p.year),i=l.findIndex(x=>x.id===id);if(up?i<1:i>l.length-2)return;await moveAfter(id,l[up?i-2:i+1]?.id);
  document.querySelector(`#plist [data-ro="${CSS.escape(id)}"]`)?.scrollIntoView({block:'nearest'})});
function drawOrd(){const f=document.activeElement?.closest?.('.ud [data-a]')?.dataset,fa=f?.a,fi=f?.id;$('plist').innerHTML='<p class="mut" style="margin-bottom:4px">Tempkite eilutę už taškų kairėje arba spauskite rodykles. Tvarka išsaugoma iškart ir matoma visai komandai. Eilučių numeriai nesikeičia.</p>'+years().filter(inY).map(y=>{const l=inYr(y);return l.length||year!=='all'?`<div class="yh"><h2>${y}</h2><span class="num mut">${lt(l.length,'eilutė','eilutės','eilučių')}</span></div>`+l.map((p,i)=>`<div class="ln ro" data-ro="${esc(p.id)}"><span class="hd" title="Tempkite"><svg width="12" height="20" viewBox="0 0 12 20" fill="currentColor" aria-hidden="true"><circle cx="3" cy="4" r="1.7"/><circle cx="9" cy="4" r="1.7"/><circle cx="3" cy="10" r="1.7"/><circle cx="9" cy="10" r="1.7"/><circle cx="3" cy="16" r="1.7"/><circle cx="9" cy="16" r="1.7"/></svg></span><span class="nm"><b>${esc(p.name)}</b><span class="sm mut">${esc(p.id)} · ${esc(p.group)} · ${eur(L(p).pl)}</span></span><span class="ud"><button class="b" data-a="up" data-id="${esc(p.id)}" aria-label="Perkelti aukščiau: ${esc(p.name)}" ${i?'':'disabled'}>↑</button><button class="b" data-a="dn" data-id="${esc(p.id)}" aria-label="Perkelti žemiau: ${esc(p.name)}" ${i<l.length-1?'':'disabled'}>↓</button></span></div>`).join(''):''}).join('');
  /* perpiešus grąžinamas židinys, kad klaviatūra būtų galima spausti iš eilės */
  if(fi){const u=document.querySelector(`#plist [data-ro="${CSS.escape(fi)}"] .ud`),b=u?.querySelector(`[data-a=${fa}]`);(b?.disabled?u.querySelector('button:not(:disabled)'):b)?.focus({preventScroll:true})}}
/* perkeliamos kaimynės, o ne tempiama eilutė: taip liečiant ekraną nenutrūksta tempimas */
function dragTo(y){const e=drag.el,mid=x=>{const r=x.getBoundingClientRect();return r.top+r.height/2};let n;while((n=e.previousElementSibling)?.dataset.ro&&y<mid(n))e.after(n);while((n=e.nextElementSibling)?.dataset.ro&&y>mid(n))e.before(n)}
function dragEnd(ok){if(!drag)return;const{el,from}=drag,id=el.dataset.ro,prev=el.previousElementSibling?.dataset.ro||'';drag=null;document.body.classList.remove('dgg');if(ok&&prev!==from)mq=mq.then(()=>moveAfter(id,prev));else draw()}
$('plist').addEventListener('pointerdown',e=>{const el=e.target.closest('.hd')?.closest('.ro');if(!el||!canW||e.button||drag)return;e.preventDefault();drag={el,y:e.clientY,from:el.previousElementSibling?.dataset.ro||'',id:e.pointerId};el.classList.add('dg');document.body.classList.add('dgg');
  const tick=()=>{if(!drag)return;const v=drag.y<80?-9:drag.y>innerHeight-80?9:0;if(v){scrollBy(0,v);dragTo(drag.y)}requestAnimationFrame(tick)};tick()});
addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag.id){drag.y=e.clientY;dragTo(e.clientY)}});
addEventListener('pointerup',e=>{if(drag&&e.pointerId===drag.id)dragEnd(true)});addEventListener('pointercancel',()=>dragEnd(false));addEventListener('keydown',e=>{if(e.key==='Escape')dragEnd(false)});
function drawPlan(){
  if(drag)return;if(!canW)ordM=false;$('planas').classList.toggle('ording',ordM);$('ordb').textContent=ordM?'Baigti rikiavimą':'Keisti tvarką';if(ordM)return drawOrd();
  const q=$('q').value.trim().toLowerCase(),g=$('pg').value,s=$('ps').value;let h='';
  for(const y of years().filter(inY)){
    const ps=plan.filter(p=>p.year===y&&(!g||p.group===g)).sort(byO).map(p=>({p,l:L(p)})).filter(({p,l})=>(!s||(s==='left'?l.fc>l.det+.005:l.st===s))&&(!q||(p.id+' '+p.name+' '+(p.note||'')).toLowerCase().includes(q)||l.its.some(i=>i.name.toLowerCase().includes(q))));
    if(!ps.length&&year==='all')continue;
    h+=`<div class="yh"><h2>${y}</h2><span class="num mut">${lt(ps.length,'eilutė','eilutės','eilučių')} · ${eur(ps.reduce((t,x)=>t+x.l.pl,0))}</span></div>`+(ps.map(({p,l})=>{const o=open.has(p.id);return `<div class="ln" id="l-${esc(p.id)}"><button class="lh" data-a="tog" data-id="${esc(p.id)}" aria-expanded="${o}"><svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M2 1l8 6-8 6z" fill="currentColor"/></svg><span><b>${esc(p.name)}</b><span class="sm mut">${esc(p.id)} · ${esc(p.group)} · ${fq.format(p.qty||0)} × ${eu2(p.price||0)} su PVM${p.net!=null?` (${eu2(p.net)} be PVM)`:''}</span></span><span class="r num"><span><strong>${eur(l.pl)}</strong><span class="sm ${l.st==='over'?'bad':'mut'}">${ST[l.st]}</span></span>${bar(l.pl,l.det)}<span class="sm mut"><span>detalizuota ${eur(l.det)}</span></span>${l.its.length?`<span class="sm mut"><span>įsigyta ${l.its.filter(i=>i.status==='Įsigyta').length} iš ${l.its.length}</span></span>`:''}</span></button>${o?lineIn(p,l):''}</div>`}).join('')||'<p class="empty">Nieko nerasta. Pakeiskite filtrą arba pridėkite naują eilutę.</p>');
  }
  $('plist').innerHTML=h||'<p class="empty">Nieko nerasta. Pakeiskite filtrą arba pridėkite naują eilutę.</p>';
}
function lineIn(p,l){const left=l.pl-l.det,id=esc(p.id);return `<div class="in">${p.note?`<p class="sm mut">${esc(p.note)}</p>`:''}${l.its.length?itab(l.its.slice().sort(byO)):'<p class="mut">Ši eilutė dar neišskaidyta į prekes ar paslaugas.</p>'}
<p class="sm" style="margin-top:12px">${left<-.005?`<span class="bad">Viršyta ${eu2(-left)}</span>`:p.done?`Detalizavimas baigtas, ${eu2(left)} grįžo į metų rezervą.`:`Liko detalizuoti ${eu2(Math.max(0,left))}`}</p>
<div class="act w"><button class="b p" data-a="newi" data-id="${id}">Pridėti prekę</button><button class="b" data-a="line" data-id="${id}">Keisti eilutę</button><button class="b" data-a="copy" data-id="${id}">Kopijuoti į kitus metus</button>${l.its.length?`<button class="b" data-a="done" data-id="${id}">${p.done?'Tęsti detalizavimą':'Detalizavimas baigtas'}</button>`:''}</div></div>`}
function drawItems(){
  const q=$('iq').value.trim().toLowerCase(),s=$('is').value,o=$('io').value,ka=$('ia').value,so=$('iso').value,pm=Object.fromEntries(plan.map(p=>[p.id,p]));
  const a=items.filter(i=>(year==='all'||pm[i.planId]?.year===+year)&&(!s||i.status===s)&&(!ka||askH(i,ka))&&(!o||(o==='collect'||o==='ready'?stg(i)===o:o==='lt3'?vend(i)<3:o==='nop'?priced(i)<Math.max(3,vend(i)):priced(i)>=3))&&(!q||(i.name+' '+i.planId+' '+(i.note||'')+' '+(i.offers||[]).map(x=>x.vendor+' '+(x.askNote||'')).join(' ')).toLowerCase().includes(q)));
  a.sort(so==='sum'?(x,y)=>tot(y)-tot(x):so==='name'?(x,y)=>x.name.localeCompare(y.name,'lt'):(x,y)=>{const a=pm[x.planId]||{},b=pm[y.planId]||{};return (a.year||0)-(b.year||0)||byO(a,b)||x.planId.localeCompare(y.planId)||byO(x,y)});
  $('ilist').innerHTML=a.length?`<p class="mut" style="margin-bottom:8px">${lt(a.length,'įrašas','įrašai','įrašų')} · ${eur(a.reduce((t,i)=>t+tot(i),0))}</p>`+itab(a,1):'<p class="empty">Prekių pagal šį filtrą nėra. Pridėkite naują arba pakeiskite filtrą.</p>';
}
function draw(){
  document.querySelectorAll('#tabs a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  const ok=ready.plan&&ready.items&&ready.years;
  $('yrs').hidden=tab!=='apzvalga'||!ok;$('yf').hidden=!ok||['istorija','komanda'].includes(tab);
  for(const t of['apzvalga','planas','prekes','istorija','komanda'])$(t).hidden=!ok||t!==tab;
  if(!ok)return;
  if(plan.length&&$('msg').textContent.startsWith('Duomenų dar nėra'))msg('');
  drawYears();({apzvalga:drawOver,planas:drawPlan,prekes:drawItems})[tab]?.();
  document.querySelectorAll('.w').forEach(e=>e.hidden=!canW);
}
let raf=0;const later=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)};

/* ---------- saugojimas ---------- */
let tt;function toast(t,undo){clearTimeout(tt);$('toast').innerHTML=`<span>${esc(t)}</span>${undo?'<button>Atšaukti</button>':''}`;$('toast').hidden=false;if(undo)$('toast').querySelector('button').onclick=()=>{$('toast').hidden=true;undo()};tt=setTimeout(()=>$('toast').hidden=true,undo?9000:4000)}
const errT=e=>e?.code==='conflict'?'Neišsaugota: įrašą ką tik pakeitė ar ištrynė kitas žmogus. Pažiūrėkite naujausią variantą.':e?.code==='denied'?'Neišsaugota: neturite redagavimo teisės.':e?.code==='file'?'Neišsaugota: failo įkelti nepavyko. Patikrinkite ryšį ir bandykite dar kartą.':e?.code==='last_admin'?'Turi likti bent vienas administratorius.':'Neišsaugota: nėra ryšio su duomenų baze. Bandykite dar kartą.';
async function put(ops){for(const[k,p,d]of ops)await(k==='del'?db.doc(p).delete():db.doc(p)[k](d))}
async function act(ops,msg,undo){try{await put(ops);if(msg)toast(msg,undo&&(()=>act(undo,'Atkurta')))}catch(e){toast(errT(e))}}
const bare=({id,...d})=>d;

/* ---------- formos ---------- */
let cur=null;
const when=t=>new Date(t).toLocaleString('lt-LT',{dateStyle:'short',timeStyle:'short'});
const metaT=p=>{const m=db.meta(p);return m?`<p class="sm mut" style="margin-top:14px">Paskutinis keitė: ${esc(m.updated_by||'nežinoma')}, ${esc(when(m.updated_at))}</p>`:''};
/* kai įrašą tuo pat metu pakeitė kitas žmogus, sprendžia naudotojas */
async function guard(path,ver,write,again){try{await write(ver);return true}catch(e){if(e.code!=='conflict')throw e;
  const m=db.meta(path);$('err').innerHTML=m?`${esc(m.updated_by||'Kitas žmogus')} ką tik pakeitė šį įrašą, todėl jūsų pakeitimai dar neišsaugoti. <button type="button" class="lk" id="cnew">Atmesti savo ir rodyti naujausią</button> arba <button type="button" class="lk" id="cmine">įrašyti savo variantą</button>`:'Šį įrašą ką tik ištrynė kitas žmogus.';$('err').hidden=false;
  if(m){$('cnew').onclick=()=>again();$('cmine').onclick=()=>{cur.ver=m.version;$('frm').requestSubmit()}}return false}}
const fld=(id,l,v,c='',x='')=>`<label class="${c}">${l}<input class="f" id="${id}" value="${esc(v)}" autocomplete="off" ${x}></label>`;
const sel=(id,l,o,v,c='')=>`<label class="${c}">${l}<select class="f" id="${id}">${o.map(x=>`<option value="${esc(x)}" ${String(x)===String(v)?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`;
const D='inputmode="decimal"';
function show(kind,key,title,body,save,o={}){$('frm').onclick=$('frm').onchange=null;FS=[];cur={kind,key,save,ver:o.path?db.meta(o.path)?.version:undefined};if(o.path)body+=metaT(o.path);
  $('frm').innerHTML=`<h2>${esc(title)}</h2>${body}<div class="ft"><span class="err" id="err" role="alert" hidden></span>${o.del?'<button type="button" class="b l bad" id="del">Ištrinti</button>':''}<button type="button" class="b" id="cancel">Atšaukti</button>${canW||o.any?`<button class="b p">${esc(o.ok||'Išsaugoti')}</button>`:''}</div>`;
  $('cancel').onclick=close;if(o.del)$('del').onclick=o.del;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
const close=()=>{$('dlg').close();cur=null};
$('dlg').addEventListener('close',()=>{if(!$('dlg').open)cur=null});
const bad=(m,id)=>{$('err').textContent=m;$('err').hidden=false;$(id)?.focus();return false};
$('frm').addEventListener('submit',async e=>{e.preventDefault();if(!cur)return;const b=$('frm').querySelector('.ft .p');b.disabled=true;try{if(await cur.save()!==false)close()}catch(x){bad(errT(x))}b.disabled=false});
const planOpts=()=>`<option value="">Pasirinkite…</option>`+years().map(y=>`<optgroup label="${y}">${plan.filter(p=>p.year===y).sort(byO).map(p=>`<option value="${esc(p.id)}">${esc(p.id)} ${esc(p.name.slice(0,90))}</option>`).join('')}</optgroup>`).join('');

/* kainos laukas: be PVM, tarifas, su PVM. Įvedus vieną kainą, kita apskaičiuojama. */
const PC={};
const pv=v=>v==null||Number.isNaN(v)?'':inp(Math.round(v*100)/100);
const other=s=>{const v=s.vat;if(s.by==='net')s.price=s.net==null||Number.isNaN(s.net)?s.net:v==null?null:r6(s.net*(1+v/100));else s.net=s.price==null||Number.isNaN(s.price)?s.price:v==null?null:r6(s.price/(1+v/100))};
const pcOf=o=>({price:o?.price??null,net:o?.net??null,vat:o?.vat??(o?.price!=null?null:21),by:o?.by||'gross'});
function pc(id,o,l){const s=PC[id]=pcOf(o);return `<div class="pc" data-pc="${id}"><label>${l} be PVM, €<input class="f" id="${id}n" data-k="net" ${D} autocomplete="off" value="${s.by==='net'?inp(s.net):pv(s.net)}"></label><label>PVM<select class="f" id="${id}v" data-k="vat">${s.vat==null?'<option value="">Nenurodytas</option>':''}<option value="21" ${s.vat===21?'selected':''}>21 %</option><option value="0" ${s.vat===0?'selected':''}>0 %</option></select></label><label>${l} su PVM, €<input class="f" id="${id}" data-k="price" ${D} autocomplete="off" value="${s.by==='gross'?inp(s.price):pv(s.price)}"></label><div class="sm mut" id="${id}t"></div></div>`}
function pcSet(id,o){const s=PC[id]=pcOf(o);$(id+'n').value=s.by==='net'?inp(s.net):pv(s.net);$(id).value=s.by==='gross'?inp(s.price):pv(s.price);if(s.vat==null&&!$(id+'v').querySelector('[value=""]'))$(id+'v').insertAdjacentHTML('afterbegin','<option value="">Nenurodytas</option>');$(id+'v').value=s.vat==null?'':String(s.vat);pcT(id)}
function pcIn(t){const w=t.closest?.('[data-pc]');if(!w)return;const id=w.dataset.pc,s=PC[id],k=t.dataset.k;
  if(k==='vat')s.vat=t.value===''?null:+t.value;else{s[k]=num(t.value);s.by=k==='net'?'net':'gross';if(k==='net'&&s.vat==null&&s.net>0){s.vat=21;$(id+'v').value='21'}}
  other(s);if(k!=='net'&&!(k==='vat'&&s.by==='net'))$(id+'n').value=pv(s.net);if(k!=='price'&&!(k==='vat'&&s.by==='gross'))$(id).value=pv(s.price);pcT(id)}
const pcT=id=>{const s=PC[id];$(id+'t').textContent=s.price>0&&s.net!=null&&s.vat!=null?`PVM suma: ${eu2(s.price-s.net)}`:s.by==='net'&&s.net>0&&s.vat==null?'Pasirinkite PVM tarifą.':''};
/* tuščia kaina saugoma be tarifo */
const pcGet=id=>{const s=PC[id];return s.price==null&&!Number.isNaN(s.net)?{price:null}:{price:s.price,net:s.net??null,vat:s.vat,by:s.by}};
function pcBad(id,l){const s=PC[id];if(Number.isNaN(s.price)||Number.isNaN(s.net))return bad(`${l} turi būti skaičius.`,Number.isNaN(num($(id+'n').value))?id+'n':id);if(s.by==='net'&&s.net!=null&&s.vat==null)return bad(`${l}: pasirinkite PVM tarifą.`,id+'v');return null}
/* užklausos laukai vienam tiekėjui: naudojami prekės formoje ir atskirame lange iš sąrašo */
const askB=(k,o)=>{const a=o.ask||'no';return `<div class="askb"><label>Kainos užklausa<select class="f" id="aq${k}">${Object.entries(ASK).map(([v,t])=>`<option value="${v}" ${v===a?'selected':''}>${t}</option>`).join('')}</select></label><label id="al${k}" ${a==='no'?'hidden':''}>Kada susisiekta (neprivaloma)<input class="f" type="date" id="ad${k}" value="${esc(o.askedOn||'')}"></label><label class="nt" id="am${k}" ${a==='no'?'hidden':''}>Užklausos pastabos<textarea class="f" id="an${k}" rows="2">${esc(o.askNote||'')}</textarea></label></div>`};
/* įrašyta data reiškia, kad jau susisiekta */
const askIn=t=>{const x=/^a([qd])(\d+)$/.exec(t.id);if(!x)return;const q=$('aq'+x[2]),d=$('ad'+x[2]);
  if(x[1]==='d'){if(d.value&&q.value==='need')q.value='asked'}else{if(q.value==='need')d.value='';$('al'+x[2]).hidden=$('am'+x[2]).hidden=q.value==='no'}};
const askG=k=>{const a=$('aq'+k).value;return a==='no'?{}:{ask:a,askedOn:$('ad'+k).value,askNote:$('an'+k).value.trim()}};
const askBad=(k,l)=>$('aq'+k).value!=='no'&&($('ad'+k).validity.badInput||$('ad'+k).value>stamp())?bad(`${l}: susisiekimo data negali būti ateityje.`,'ad'+k):null;
/* prisegti failai vienam tiekėjui. FS – šiuo metu atidaryto lango failai pagal tiekėjo eilės numerį */
let FS=[];
const filB=k=>`<div class="fil" id="fl${k}"></div>`;
function filD(k){const a=FS[k];$('fl'+k).innerHTML=`${a.length?`<ul>${a.map((f,m)=>`<li>${f.raw?`<span>${CLIP}${esc(f.name)}</span>`:`<button type="button" class="lk" data-fo="${k}:${m}">${CLIP}${esc(f.name)}</button>`}<span class="sm mut">${fsz(f.size)}${f.raw?', bus įkeltas išsaugojus':f.by?`, ${esc(f.by)}, ${esc(f.at||'')}`:''}</span>${canW?`<button type="button" class="lk sm" data-fx="${k}:${m}" aria-label="Pašalinti failą ${esc(f.name)}">Pašalinti</button>`:''}</li>`).join('')}</ul>`:''}${canW&&a.length<FCNT?`<button type="button" class="b" data-fa="${k}">${a.length?'Prisegti dar vieną failą':'Prisegti pasiūlymą'}</button><input type="file" id="fi${k}" data-fi="${k}" multiple hidden accept="${Object.keys(FT).map(x=>'.'+x).join()}">`:''}<span class="bad sm" id="fe${k}" role="alert"></span>`}
function filAdd(k,l){const er=[];for(const f of l){const e=ext(f.name);
    if(!FT[e])er.push(`„${f.name}“: tokio tipo failo prisegti negalima. Tinka PDF, Word, Excel, nuotraukos, el. laiškai, ADOC ir ASICE.`);
    else if(!f.size)er.push(`„${f.name}“ yra tuščias.`);else if(f.size>FMAX*1048576)er.push(`„${f.name}“ per didelis (${fsz(f.size)}). Didžiausias leidžiamas dydis – ${FMAX} MB.`);
    else if(FS[k].length>=FCNT)er.push(`Prie vieno tiekėjo telpa ${FCNT} failų. „${f.name}“ nepridėtas.`);
    else if(!FS[k].some(x=>x.raw&&x.name===f.name&&x.size===f.size))FS[k].push({name:f.name.slice(0,150),size:f.size,raw:f})}
  filD(k);$('fe'+k).textContent=er.join(' ')}
function filOn(n,os){FS=Array.from({length:n},(_,k)=>[...(os?.[k]?.files||[])]);for(let k=0;k<n;k++)filD(k);
  $('frm').onclick=e=>{const b=e.target.closest('[data-fo],[data-fx],[data-fa]');if(!b)return;const d=b.dataset;if(d.fa)return $('fi'+d.fa).click();const[k,m]=(d.fo||d.fx).split(':');
    if(d.fo)openF(FS[k][m]);else{FS[k].splice(m,1);filD(k);$('fl'+k).querySelector('[data-fa]')?.focus()}};
  $('frm').onchange=e=>{const k=e.target.dataset?.fi;if(k!=null)filAdd(+k,[...e.target.files])}}
/* įkeliama tik saugant. Jau įkeltas failas pažymimas, todėl bandant saugoti dar kartą jis nekeliamas iš naujo */
async function filUp(){const w=FS.flat().filter(f=>f.raw);let n=0;const say=t=>{if($('err')){$('err').className='err mut';$('err').textContent=t;$('err').hidden=false}};
  try{for(const f of w){say(`Įkeliamas failas ${++n} iš ${w.length}: ${f.name}`);f.path=await api.upload(f.raw,FT[ext(f.name)],f.name);f.at=stamp();f.by=me.name||me.username;delete f.raw}}
  catch(e){FS.forEach((_,k)=>$('fl'+k)&&filD(k));throw Object.assign(Error(e.message),{code:e.code==='denied'?'denied':'file'})}
  finally{if($('err')){$('err').className='err';$('err').hidden=true}}}
const filG=k=>FS[k]?.length?{files:FS[k].map(f=>({...f}))}:{};
/* langas atidaromas iškart paspaudus, kitaip naršyklė jį užblokuotų, kol laukiama nuorodos */
async function openF(f){const w=api.preview?null:window.open('','_blank');try{if(api.preview)return api.preview(f);const u=await api.fileUrl(f.path,['pdf','jpg','jpeg','png'].includes(ext(f.name))?null:f.name);if(w){w.opener=null;w.location.replace(u)}else location.assign(u)}
  catch(e){console.error(e);w?.close();const t=e.code==='missing'?'Failo saugykloje nebėra.':'Failo atidaryti nepavyko. Patikrinkite ryšį ir bandykite dar kartą.',k=FS.findIndex(a=>a.includes(f));if($('dlg').open&&$('fe'+k))$('fe'+k).textContent=t;else toast(t)}}
function askForm(id){const it=items.find(i=>i.id===id),os=it.offers||[];
  show('askq',id,'Kainos užklausa',`<p style="margin-bottom:14px">${esc(it.name)}</p><div class="fg">${os.map((o,n)=>`<fieldset><legend>${esc(vn({...o,n}))}</legend><div class="sm mut" style="grid-column:1/-1">${o.price>0?`Vnt. kaina ${eu2(o.price)} su PVM`:'Kainos dar nėra'}${url(o.url)?` · <a href="${esc(o.url)}" target="_blank" rel="noopener">Nuoroda</a>`:''}</div>${askB(n,o)}${filB(n)}</fieldset>`).join('')}</div>`,async()=>{
    for(let k=0;k<os.length;k++)if(askBad(k,vn({...os[k],n:k}))===false)return false;
    await filUp();const offers=os.map(({ask,askedOn,askNote,files,...o},k)=>({...o,...askG(k),...filG(k)}));
    if(!await guard('items/'+id,cur.ver,v=>db.doc('items/'+id).set({...bare(it),offers},{ver:v}),()=>askForm(id)))return false;toast('Užklausos išsaugotos')},{path:'items/'+id});filOn(os.length,os);
  $('frm').oninput=e=>askIn(e.target)}
function itemForm(id,pid,n,dr){
  const it=items.find(i=>i.id===id),v=dr||it||{planId:pid||'',offers:[],status:'Planuojama',kits:1};
  n=Math.max(3,n||0,(v.offers||[]).length);let auto=!it&&!dr;
  const off=k=>{const o=v.offers?.[k]||{};return `<fieldset id="fs${k}"><legend>Tiekėjas ${k+1}<span id="ob${k}"></span></legend>${fld('ov'+k,'Pavadinimas',o.vendor,'w2')}${pc('op'+k,o,'Vnt. kaina')}${fld('ou'+k,'Nuoroda',o.url,'w2','inputmode="url" placeholder="https://"')}<div class="sm mut" id="ot${k}" style="grid-column:1/-1"></div>${askB(k,o)}${filB(k)}</fieldset>`};
  show('item',{id,pid,n},it?'Prekė ar paslauga':'Nauja prekė ar paslauga',`<div class="fg"><label>Plano eilutė<select class="f" id="ip">${planOpts()}</select></label>
  ${fld('in','Pavadinimas',v.name)}${fld('iqy','Kiekis',inp(v.qty),'s3',D)}${fld('ik','Komplektų skaičius',inp(v.kits||1),'s3',D)}${pc('ipr',v,'Planuojama kaina')}
  <div class="sum" id="isum"></div>${Array.from({length:n},(_,k)=>off(k)).join('')}
  <div style="grid-column:span 6"><button type="button" class="b" id="more">Pridėti dar vieną tiekėją</button></div>
  ${sel('ist','Statusas',STAT,v.status,'s3')}<label>Pastabos<textarea class="f" id="ino" rows="2">${esc(v.note)}</textarea></label></div>`,save,
  {path:it&&'items/'+id,del:it&&canW?()=>{close();act([['del','items/'+id]],'Prekė ištrinta',[['set','items/'+id,bare(it)]])}:null});
  $('ip').value=v.planId;filOn(n,v.offers);
  const read=()=>({planId:$('ip').value,name:$('in').value.trim(),qty:num($('iqy').value),kits:num($('ik').value)??1,...pcGet('ipr'),status:$('ist').value,note:$('ino').value.trim(),offers:Array.from({length:n},(_,k)=>({vendor:$('ov'+k).value.trim(),...pcGet('op'+k),url:$('ou'+k).value.trim(),...askG(k),...filG(k)}))});
  const calc=()=>{const x=read(),b=best(x),c=cnt(x);
    x.offers.forEach((o,k)=>{const w=b&&b.n===k;$('fs'+k).className=w?'win':'';$('ob'+k).textContent=w?' – geriausias pasiūlymas':'';$('ot'+k).textContent=o.price>0&&c?`Iš viso už ${fq.format(c)} vnt.: ${eu2(o.price*c)} su PVM${o.net!=null?`, ${eu2(o.net*c)} be PVM`:''}`:''});
    const p=plan.find(p=>p.id===x.planId),u=unit(x);let h=u>0&&c?`<strong class="num">${fq.format(c)} × ${eu2(u)} = ${eu2(u*c)} su PVM</strong>${unitN(x)!=null?`<div class="sm num">${eu2(unitN(x)*c)} be PVM</div>`:''}`:'Įrašykite kiekį ir kainą.';
    if(p){const l=L(p),o=l.det-(it&&it.planId===p.id?tot(it):0),left=l.pl-o-(tot(x)||0);h+=`<div class="sm ${left<-.005?'bad':'mut'}">${left<-.005?`Viršys plano eilutę ${eu2(-left)}`:`Plano eilutėje dar liks ${eu2(left)}`} iš ${eu2(l.pl)}</div>`}
    if(b&&b.price!==x.price&&canW)h+=`<button type="button" class="lk sm" id="useb">Planuoti pagal geriausią kainą (${eu2(b.price)} su PVM)</button>`;
    $('isum').innerHTML=h;if($('useb'))$('useb').onclick=()=>{pcSet('ipr',b);calc()}};
  /* nauja prekė: pirmai eilutės prekei siūlomos plano reikšmės, kitoms – tas pats komplektų skaičius */
  const pre=()=>{if(!auto)return;const p=plan.find(p=>p.id===$('ip').value);if(!p)return;const o=of(p.id).sort(byO);
    if(o.length){$('iqy').value='1';$('ik').value=inp(o.at(-1).kits||1);pcSet('ipr',null)}else{$('iqy').value=inp(p.qty);$('ik').value='1';pcSet('ipr',p)}};
  $('frm').oninput=e=>{pcIn(e.target);askIn(e.target);if(['iqy','ik','ipr','iprn','iprv'].includes(e.target.id))auto=false;if(e.target.id==='ip')pre();calc()};
  $('more').onclick=()=>{const x=read(),v0=cur.ver;itemForm(id,pid,n+1,{...x,qty:Number.isNaN(x.qty)?null:x.qty});cur.ver=v0;$('ov'+n).focus()};
  for(let k=0;k<n;k++)pcT('op'+k);pcT('ipr');pre();calc();
  async function save(){const x=read();
    if(!x.planId)return bad('Pasirinkite plano eilutę.','ip');if(!x.name)return bad('Įrašykite pavadinimą.','in');
    for(const[k,i,l]of[['qty','iqy','Kiekis'],['kits','ik','Komplektų skaičius']])if(Number.isNaN(x[k]))return bad(l+' turi būti skaičius.',i);
    if(pcBad('ipr','Planuojama kaina')===false)return false;
    for(let k=0;k<n;k++){if(pcBad('op'+k,`Tiekėjo ${k+1} kaina`)===false)return false;if(x.offers[k].url&&!url(x.offers[k].url))return bad(`Tiekėjo ${k+1} nuoroda turi prasidėti https://`,'ou'+k);if(askBad(k,`Tiekėjas ${k+1}`)===false)return false}
    await filUp();x.offers=x.offers.map(({files,...o},k)=>({...o,...filG(k)})).filter(o=>o.vendor||o.url||o.price!=null||o.ask||o.files);x.order=it?.order??Math.max(0,...items.map(i=>i.order||0))+1;
    if(it){if(!await guard('items/'+id,cur.ver,v=>db.doc('items/'+id).set(x,{ver:v}),()=>itemForm(id)))return false}else await db.collection('items').doc().set(x);open.add(x.planId);toast(it?'Išsaugota':'Prekė pridėta')}
}
const nextId=y=>{const m=Math.max(0,...plan.filter(p=>p.id.startsWith(y+'-')).map(p=>+p.id.slice(5)||0));return y+'-'+String(m+1).padStart(2,'0')};
/* numerį skiria duomenų bazė: jei jį ką tik užėmė kitas žmogus, imamas kitas */
async function newLine(y,x){for(let n=0;n<8;n++){const id=nextId(y);try{await db.doc('plan/'+id).create({...x,year:y,done:false,order:Math.max(0,...plan.filter(p=>p.year===y).map(p=>p.order||0))+1});return id}catch(e){if(e.code!=='exists')throw e;await db.load()}}throw Object.assign(Error(),{code:'unavailable'})}
function lineForm(id){const p=plan.find(p=>p.id===id),v=p||{year:year==='all'?2027:+year,group:'Mokymai',qty:1};
  show('line',{id},p?`Plano eilutė ${id}`:'Nauja plano eilutė',`<div class="fg">${p?'':sel('ly','Metai',years(),v.year,'s3')}${sel('lg','Grupė',[...new Set([...GROUPS,...plan.map(p=>p.group)])],v.group,p?'':'s3')}<label>Pavadinimas<textarea class="f" id="ln" rows="2">${esc(v.name)}</textarea></label>${fld('lq','Kiekis',inp(v.qty),'s3',D)}${pc('lp',v,'Vnt. kaina')}<div class="sum" id="lsum"></div><label>Pastabos<textarea class="f" id="lno" rows="2">${esc(v.note)}</textarea></label></div>`,async()=>{
    const x={group:$('lg').value,name:$('ln').value.trim(),qty:num($('lq').value),...pcGet('lp'),note:$('lno').value.trim()};
    if(!x.name)return bad('Įrašykite pavadinimą.','ln');if(!(x.qty>=0)||x.qty==null)return bad('Kiekis turi būti skaičius.','lq');if(pcBad('lp','Kaina')===false)return false;if(x.price==null)return bad('Įrašykite kainą.','lp');
    if(p){if(!await guard('plan/'+id,cur.ver,v=>db.doc('plan/'+id).update(x,{ver:v}),()=>lineForm(id)))return false}else open.add(await newLine(+$('ly').value,x));toast(p?'Išsaugota':'Plano eilutė pridėta')},
  {path:p&&'plan/'+id,del:p&&canW?()=>{const its=of(id);ask(`Ištrinti eilutę ${id}?`,its.length?`Kartu bus ištrinta: ${lt(its.length,'prekė','prekės','prekių')}.`:'Eilutė neturi prekių.','Ištrinti',()=>act([...its.map(i=>['del','items/'+i.id]),['del','plan/'+id]],'Eilutė ištrinta',[['set','plan/'+id,bare(p)],...its.map(i=>['set','items/'+i.id,bare(i)])]))}:null});
  pcT('lp');const c=e=>{if(e)pcIn(e.target);const a=num($('lq').value),b=PC.lp.price,m=PC.lp.net;$('lsum').innerHTML=a>=0&&b>=0&&a!=null&&b!=null?`<strong class="num">Iš viso ${eu2(a*b)} su PVM</strong>${m!=null?`<div class="sm num">${eu2(a*m)} be PVM</div>`:''}`:'Įrašykite kiekį ir kainą.'};$('frm').oninput=c;c()}
function ask(t,b,ok,fn){show('ask',null,t,`<p>${esc(b)}</p>`,()=>{fn()},{ok});$('frm').oninput=null}
function yearForm(y){const v=yrs[y]||{};show('year',y,`${y} m. skirta suma`,`<div class="fg">${fld('ya','Skirta suma, €',inp(v.alloc),'',D)}<label>Pastabos, pavyzdžiui, sumos šaltinis<textarea class="f" id="yn" rows="2">${esc(v.note)}</textarea></label></div>`,async()=>{const a=num($('ya').value);if(Number.isNaN(a))return bad('Suma turi būti skaičius.','ya');const x={alloc:a,note:$('yn').value.trim()};if(!await guard('years/'+y,cur.ver,v=>db.doc('years/'+y).set(x,{ver:v}),()=>yearForm(y)))return false;toast('Išsaugota')},{path:'years/'+y});$('frm').oninput=null}
function copyForm(id){const p=plan.find(p=>p.id===id),n=of(id).length;
  show('copy',id,'Kopijuoti į kitus metus',`<p style="margin-bottom:14px">${esc(p.name)}</p><div class="fg">${sel('cy','Metai',years().filter(y=>y!==p.year),p.year+1)}<label>Kur kopijuoti<select class="f" id="ct"></select></label>${n?`<label class="chk"><input type="checkbox" id="cc" checked>Kopijuoti prekes su tiekėjais (${n})</label>`:''}</div>`,async()=>{
  const y=+$('cy').value,to=plan.find(p=>p.id===$('ct').value),its=$('cc')?.checked?of(id).sort(byO):[],o=Math.max(0,...items.map(i=>i.order||0));
  if(to&&!its.length)return bad('Kopijuojant į esamą eilutę reikia pažymėti prekes.','cc');
  const nid=to?.id||await newLine(y,bare(p));
  let k=0;for(const i of its)await db.collection('items').doc().set({...bare(i),planId:nid,status:'Planuojama',offers:(i.offers||[]).map(o=>o.ask?{...o,ask:'need',askedOn:'',askNote:''}:o),order:o+ ++k,kits:to&&i.kits>1&&i.kits===p.qty?to.qty:i.kits||1});
  open.add(nid);toast(`Nukopijuota į ${nid}`)},{ok:'Kopijuoti'});
  /* jei tais metais tokia eilutė jau yra, siūloma ji, kad biudžetas nepadvigubėtų */
  const c=e=>{if(e&&e.target.id!=='cy')return;const y=+$('cy').value,ps=plan.filter(q=>q.year===y).sort(byO),m=n&&ps.find(q=>q.name===p.name);
    $('ct').innerHTML=`<option value="">Nauja plano eilutė (${eur(p.qty*p.price)})</option>`+(n?ps.map(q=>`<option value="${esc(q.id)}" ${q===m?'selected':''}>Esama ${esc(q.id)} ${esc(q.name.slice(0,80))}</option>`).join(''):'')};
  $('frm').oninput=c;c()}

/* viena prekė kopijuojama į kelias plano eilutes, kiekvienoje – savo kiekis. Kopijos vėliau viena nuo kitos nepriklauso */
function copyItem(id){const it=items.find(i=>i.id===id),src=plan.find(p=>p.id===it.planId),nm=x=>x.trim().toLowerCase();let R=[{p:'',q:it.qty,k:it.kits||1}];
  const opts=planOpts().replace(`<option value="${esc(it.planId)}">`,`<option value="${esc(it.planId)}" disabled>`),nO=(it.offers||[]).length;
  const row=(r,n)=>`<fieldset data-n="${n}"><legend>Kopija ${n+1}</legend><label class="w2">Plano eilutė<select class="f" id="cp${n}">${opts}</select></label><div class="cpq"><label>Kiekis<input class="f" id="cq${n}" value="${inp(r.q)}" ${D} autocomplete="off"></label><label>Komplektų skaičius<input class="f" id="ck${n}" value="${inp(r.k)}" ${D} autocomplete="off"></label></div><div class="sm" id="cn${n}" style="grid-column:1/-1"></div>${R.length>1?`<button type="button" class="lk sm" data-rm="${n}" style="justify-self:start">Pašalinti šią kopiją</button>`:''}</fieldset>`;
  show('cpi',id,'Kopijuoti prekę į kitą plano eilutę',`<p>${esc(it.name)}</p><p class="sm mut" style="margin-bottom:14px">Dabar yra: ${esc(it.planId)} ${esc(src?.name||'')}</p><div class="fg"><div id="crs" class="crs"></div><div style="grid-column:span 6"><button type="button" class="b" id="cadd">Pridėti dar vieną eilutę</button></div>${nO?`<label class="chk"><input type="checkbox" id="cof" checked>Kopijuoti ir tiekėjus su kainomis (${nO})</label>`:''}</div>`,save,{ok:'Kopijuoti'});
  const read=()=>{R=R.map((r,n)=>({p:$('cp'+n).value,q:num($('cq'+n).value),k:num($('ck'+n).value)}))};
  const make=r=>{const same=plan.find(p=>p.id===r.p)?.year===src?.year,{id:_,...x}=it;return{...x,planId:r.p,qty:r.q,kits:r.k??1,status:'Planuojama',offers:!nO||!$('cof').checked?[]:(it.offers||[]).map(o=>o.ask&&!same?{...o,ask:'need',askedOn:'',askNote:''}:{...o})}};
  /* likutis skaičiuojamas įvertinus ir kitas šiame lange į tą pačią eilutę dedamas kopijas */
  const info=()=>R.forEach((r,n)=>{const e=$('cn'+n),p=plan.find(p=>p.id===r.p);if(!p||!(r.q>=0)||Number.isNaN(r.k)){e.textContent='';return}
    const l=L(p),t=tot(make(r)),sum=R.filter(x=>x.p===r.p&&x.q>=0&&!Number.isNaN(x.k)).reduce((a,x)=>a+tot(make(x)),0),left=l.pl-l.det-sum,dup=l.its.some(i=>nm(i.name)===nm(it.name))||R.filter(x=>x.p===r.p).length>1;
    e.innerHTML=`${t?`Suma ${eu2(t)} su PVM. `:''}<span class="${left<-.005?'bad':'mut'}">${left<-.005?`Viršys plano eilutę ${eu2(-left)}.`:`Eilutėje dar liks ${eu2(left)}.`}</span>${dup?'<div class="bad">Tokia prekė šioje eilutėje jau yra. Kopijuojant bus dar viena.</div>':''}`});
  const draw=()=>{$('crs').innerHTML=R.map(row).join('');R.forEach((r,n)=>$('cp'+n).value=r.p);info()};
  $('frm').oninput=e=>{const n=/^cp(\d+)$/.exec(e.target.id)?.[1];
    /* jei komplektų buvo tiek, kiek numatyta senoje eilutėje, siūlomas naujos eilutės kiekis */
    if(n!=null&&it.kits>1&&it.kits===src?.qty){const p=plan.find(p=>p.id===e.target.value);if(p)$('ck'+n).value=inp(p.qty)}
    read();info()};
  $('frm').onclick=e=>{const n=e.target.dataset?.rm;if(n!=null){read();R.splice(+n,1);draw()}};
  $('cadd').onclick=()=>{read();R.push({p:'',q:it.qty,k:it.kits||1});draw();$('cp'+(R.length-1)).focus()};draw();
  async function save(){read();for(let n=0;n<R.length;n++){const r=R[n];if(!r.p)return bad('Pasirinkite plano eilutę.','cp'+n);if(r.q==null||!(r.q>=0))return bad('Kiekis turi būti skaičius.','cq'+n);if(Number.isNaN(r.k))return bad('Komplektų skaičius turi būti skaičius.','ck'+n)}
    /* įrašytos kopijos iš lango išimamos, kad nutrūkus ryšiui ir bandant dar kartą nebūtų dublikatų */
    let o=Math.max(0,...items.map(i=>i.order||0));const w=[],to=[];
    try{while(R.length){const p='items/'+crypto.randomUUID();await put([['set',p,{...make(R[0]),order:++o}]]);w.push(['del',p]);to.push(R[0].p);open.add(R[0].p);R.shift()}}catch(e){draw();throw e}
    toast(to.length>1?`Nukopijuota į ${lt(to.length,'eilutę','eilutes','eilučių')}`:`Nukopijuota į ${to[0]}`,()=>act(w,'Kopijavimas atšauktas'))}}

/* ---------- eksportas ---------- */
const stamp=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
async function save(name,data){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);toast('Failas paruoštas')}
const askX=o=>[o.vendor||o.url||o.price!=null||o.ask?ASK[o.ask||'no']:null,o.askedOn||null,o.askNote||null,fname(o)||null],askC=k=>[`T${k} kainos užklausa`,`T${k} susisiekimo data`,`T${k} užklausos pastabos`,`T${k} prisegti failai`];
function csv(kind){const c=v=>{v=v==null?'':typeof v==='number'?String(Math.round(v*1e6)/1e6).replace('.',','):String(v);if(/^[=+@-]/.test(v)&&!/^-?[\d,]+$/.test(v))v="'"+v;return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};let r;
  const ps=plan.filter(p=>inY(p.year)).sort((a,b)=>a.year-b.year||byO(a,b));
  if(kind==='plan')r=[['ID','Metai','Grupė','Pavadinimas','Kiekis','Vnt. kaina be PVM','Vnt. kaina su PVM','Suplanuota su PVM','Detalizuota su PVM','Skirtumas','Būsena','Pastabos'],...ps.map(p=>{const l=L(p);return[p.id,p.year,p.group,p.name,p.qty,p.net,p.price,l.pl,l.det,l.pl-l.det,ST[l.st],p.note]})];
  else{const n=Math.max(3,...items.map(i=>i.offers?.length||0));r=[['Plano ID','Metai','Plano eilutė','Prekė','Kiekis','Komplektai','Vnt. kaina be PVM','Vnt. kaina su PVM','Suma be PVM','Suma su PVM',...Array.from({length:n},(_,k)=>[`Tiekėjas ${k+1}`,`T${k+1} vnt. kaina be PVM`,`T${k+1} vnt. kaina su PVM`,`T${k+1} suma su PVM`,`T${k+1} nuoroda`,...askC(k+1)]).flat(),'Geriausias','Statusas','Pastabos'],...ps.flatMap(p=>of(p.id).sort(byO).map(i=>[p.id,p.year,p.name,i.name,i.qty,i.kits||1,unitN(i),unit(i),unitN(i)==null?null:unitN(i)*cnt(i),unit(i)==null?null:tot(i),...Array.from({length:n},(_,k)=>{const o=i.offers?.[k]||{};return[o.vendor,o.net,o.price,o.price>0?o.price*cnt(i):null,o.url,...askX(o)]}).flat(),best(i)?.vendor,i.status,i.note]))]}
  save(`EMT_${kind==='plan'?'planas':'prekes'}_${year==='all'?'2027-2030':year}_${stamp()}.csv`,'\ufeff'+r.map(x=>x.map(c).join(';')).join('\r\n'))}
const lib=()=>window.ExcelJS?Promise.resolve():new Promise((r,j)=>{const s=document.createElement('script');s.src='lib/exceljs.min.js';s.onload=r;s.onerror=()=>{s.remove();j(Error('lib'))};document.head.append(s)});
const col=n=>{let s='';while(n){s=String.fromCharCode(65+(n-1)%26)+s;n=Math.floor((n-1)/26)}return s};
async function xlsx(ys){
  const W=new ExcelJS.Workbook(),E='#,##0.00 "€"',navy={type:'pattern',pattern:'solid',fgColor:{argb:'FF0A2540'}},tint={type:'pattern',pattern:'solid',fgColor:{argb:'FFE6F2FB'}},ln={style:'thin',color:{argb:'FFD0DBE6'}};
  const F=(formula,result)=>({formula,result:result??0});
  const sheet=(name,cols,title,sub,hd=3)=>{const s=W.addWorksheet(name,{views:[{state:'frozen',ySplit:hd,showGridLines:false}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:`${hd}:${hd}`}});cols.forEach((w,i)=>s.getColumn(i+1).width=w);s.getCell('A1').value=title;s.getCell('A1').font={name:'Arial',size:14,bold:true};s.getCell('A2').value=sub;s.getCell('A2').font={name:'Arial',size:9,italic:true};return s};
  const head=(s,r,h)=>{h.forEach((t,i)=>{const c=s.getCell(r,i+1);c.value=t;c.font={name:'Arial',size:10,bold:true,color:{argb:'FFFFFFFF'}};c.fill=navy;c.alignment={wrapText:true,vertical:'middle'}})};
  const row=(s,r,v,o={})=>v.forEach((x,i)=>{const c=s.getCell(r,i+1);c.value=x===undefined||x===''?null:x;c.font={name:'Arial',size:10,bold:!!o.b,...(x&&x.hyperlink?{color:{argb:'FF0563C1'},underline:true}:{})};c.border={bottom:ln};c.alignment={wrapText:(o.wrap||[]).includes(i+1),vertical:'top',indent:o.ind&&i===1?2:0};if((o.e||[]).includes(i+1))c.numFmt=E;if(o.fill)c.fill=o.fill});
  const ps=plan.filter(p=>ys.includes(p.year)).sort((a,b)=>a.year-b.year||byO(a,b)),its=ps.flatMap(p=>of(p.id).sort(byO).map(i=>({p,i})));
  const S=sheet('Suvestinė',[36,...ys.map(()=>17),18],'EMT projekto biudžetas – suvestinė',`Suformuota ${stamp()}. Visos sumos su PVM, skaičiuojamos iš lapų „Planas“ ir „Detalizacija“.`,4);
  const lp=3+Math.max(1,ps.length),li=3+Math.max(1,its.length),n2=o=>o.price==null?null:o.net??null;
  const P=sheet('Planas',[10,8,24,60,9,14,14,8,16,16,16,20,40],'Plano eilutės','Suplanuota, detalizuota ir skirtumas – su PVM. PVM stulpelis tuščias, kai tarifas nenurodytas.');
  head(P,3,['ID','Metai','Grupė','Pavadinimas','Kiekis','Vnt. kaina be PVM','Vnt. kaina su PVM','PVM, %','Suplanuota','Detalizuota','Skirtumas','Būsena','Pastabos']);
  ps.forEach((p,k)=>{const r=4+k,l=L(p);row(P,r,[p.id,p.year,p.group,p.name,p.qty,n2(p),p.price,p.vat,F(`E${r}*G${r}`,l.pl),F(`SUMIFS(Detalizacija!$L$4:$L$${li},Detalizacija!$A$4:$A$${li},A${r})`,l.det),F(`I${r}-J${r}`,l.pl-l.det),ST[l.st],p.note],{e:[6,7,9,10,11],wrap:[3,4,13]})});
  P.autoFilter={from:'A3',to:`M${lp}`};
  const n=Math.max(3,...its.map(x=>x.i.offers?.length||0)),W6=10,o0=13,b0=o0+n*W6;
  const T=sheet('Detalizacija',[10,8,38,40,9,12,10,14,14,8,15,15,...Array.from({length:n},()=>[28,13,13,8,14,12,19,13,30,30]).flat(),30,14,20,40,14],'Prekės, paslaugos ir tiekėjų pasiūlymai','Suma = kiekis × komplektų skaičius × vieneto kaina. Geriausias pasiūlymas – mažiausia vieneto kaina su PVM. Įrašo ID nekeiskite: pagal jį failas atpažįstamas importuojant.');
  head(T,3,['Plano ID','Metai','Plano eilutė','Prekė ar paslauga','Kiekis','Komplektų sk.','Kiekis iš viso','Vnt. kaina be PVM','Vnt. kaina su PVM','PVM, %','Suma be PVM','Suma su PVM',...Array.from({length:n},(_,k)=>[`Tiekėjas ${k+1}`,`T${k+1} vnt. kaina be PVM`,`T${k+1} vnt. kaina su PVM`,`T${k+1} PVM, %`,`T${k+1} suma su PVM`,`T${k+1} nuoroda`,...askC(k+1)]).flat(),'Geriausias pasiūlymas','Geriausia kaina su PVM','Statusas','Pastabos','Įrašo ID']);
  its.forEach(({p,i},k)=>{const r=4+k,b=best(i),g=i.price!=null,pc=Array.from({length:n},(_,j)=>col(o0+2+j*W6)+r),un=unitN(i);
    /* jei planuojamos kainos nėra, suma skaičiuojama iš geriausio pasiūlymo, o kainos langelis lieka tuščias */
    row(T,r,[p.id,p.year,p.name,i.name,i.qty,i.kits||1,F(`E${r}*F${r}`,cnt(i)),n2(i),i.price,g?i.vat:null,un==null?null:g?F(`G${r}*H${r}`,un*cnt(i)):r6(un*cnt(i)),g?F(`G${r}*I${r}`,tot(i)):b?F(`G${r}*MIN(${pc.join(',')})`,tot(i)):0,...Array.from({length:n},(_,j)=>{const o=i.offers?.[j]||{};return[o.vendor,n2(o),o.price,o.price==null?null:o.vat,o.price>0?F(`$G${r}*${pc[j]}`,o.price*cnt(i)):null,url(o.url)?{text:'Atidaryti',hyperlink:o.url}:null,...askX(o)]}).flat(),b?(b.vendor||`Tiekėjas ${b.n+1}`):null,b?F(`MIN(${pc.join(',')})`,b.price):null,i.status,i.note,i.id],{e:[8,9,11,12,...Array.from({length:n},(_,j)=>[o0+1+j*W6,o0+2+j*W6,o0+4+j*W6]).flat(),b0+1],wrap:[3,4,b0,b0+3,...Array.from({length:n},(_,j)=>[o0+j*W6,o0+8+j*W6,o0+9+j*W6]).flat()]});
    for(let j=0;j<n;j++)T.getCell(r,o0+6+j*W6).dataValidation={type:'list',allowBlank:true,formulae:[`"${Object.values(ASK).join(',')}"`]};
    if(b)for(let c=0;c<5;c++)T.getCell(r,o0+b.n*W6+c).fill=tint});
  T.autoFilter={from:'A3',to:`${col(b0+4)}${li}`};
  head(S,4,['Grupė',...ys.map(String),'Iš viso']);let r=5;const lc=col(ys.length+1),tc=ys.length+2,al=ys.map((_,k)=>k+2).concat(tc);
  const gs=[...new Set([...GROUPS,...ps.map(p=>p.group)])].filter(g=>ps.some(p=>p.group===g));
  const gv=(g,y)=>ps.filter(p=>(!g||p.group===g)&&p.year===y).reduce((s,p)=>s+L(p).pl,0),sm=f=>ys.reduce((s,y)=>s+f(y),0);
  for(const g of gs){row(S,r,[g,...ys.map(y=>F(`SUMIFS(Planas!$I$4:$I$${lp},Planas!$B$4:$B$${lp},${y},Planas!$C$4:$C$${lp},$A${r})`,gv(g,y))),F(`SUM(B${r}:${lc}${r})`,sm(y=>gv(g,y)))],{e:al,wrap:[1]});r++}
  const rs=r;row(S,r,['Suplanuota iš viso',...al.map((c,k)=>F(`SUM(${col(c)}5:${col(c)}${r-1})`,k<ys.length?gv('',ys[k]):sm(y=>gv('',y))))],{e:al,b:1,fill:tint});r++;
  const dv=y=>ps.filter(p=>p.year===y).reduce((s,p)=>s+L(p).det,0);
  row(S,r,['Detalizuota',...ys.map(y=>F(`SUMIFS(Planas!$J$4:$J$${lp},Planas!$B$4:$B$${lp},${y})`,dv(y))),F(`SUM(B${r}:${lc}${r})`,sm(dv))],{e:al});r++;
  const full=ys.every(y=>yrs[y]?.alloc!=null),ra=r;
  row(S,r,['Skirta suma',...ys.map(y=>yrs[y]?.alloc??'neįvesta'),full?F(`SUM(B${r}:${lc}${r})`,sm(y=>yrs[y].alloc)):'–'],{e:al});r++;
  row(S,r,['Numatomos išlaidos',...ys.map(y=>Math.round(Y(y).fc*100)/100),F(`SUM(B${r}:${lc}${r})`,sm(y=>Y(y).fc))],{e:al});r++;
  row(S,r,['Rezervas',...ys.map((y,k)=>yrs[y]?.alloc!=null?F(`${col(k+2)}${ra}-${col(k+2)}${r-1}`,Y(y).res):'–'),full?F(`${col(tc)}${ra}-${col(tc)}${r-1}`,sm(y=>Y(y).res)):'–'],{e:al,b:1,fill:tint});
  for(let q=5;q<=r;q++)for(const c of al)S.getCell(q,c).alignment={horizontal:'right'};
  S.getCell(r+2,1).value='Numatomos išlaidos: eilutėms, kurių detalizavimas baigtas, imama detalizuota suma, kitoms – didesnė iš suplanuotos ir detalizuotos sumos.';S.getCell(r+2,1).font={name:'Arial',size:9,italic:true};
  for(const y of ys){const s=sheet(String(y),[10,60,10,14,14,15,16,34,20,36],`${y} m. planas su detalizacija`,'Paryškintos plano eilutės, po jomis – jų prekės ir paslaugos. Suma be PVM rodoma, kai nurodytas PVM tarifas.');s.properties.outlineProperties={summaryBelow:false};head(s,3,['ID','Pavadinimas','Kiekis','Vnt. kaina be PVM','Vnt. kaina su PVM','Suma be PVM','Suma su PVM','Geriausias pasiūlymas','Būsena / statusas','Pastabos']);let q=4;const lr=[],dr=[];
    for(const p of ps.filter(p=>p.year===y)){const l=L(p),m=n2(p);lr.push('G'+q);row(s,q,[p.id,p.name,p.qty,m,p.price,m==null?null:F(`C${q}*D${q}`,m*p.qty),F(`C${q}*E${q}`,l.pl),null,ST[l.st],p.note],{e:[4,5,6,7],wrap:[2,10],b:1,fill:tint});q++;
      for(const i of l.its.sort(byO)){const b=best(i),un=unitN(i);dr.push('G'+q);row(s,q,[null,i.name,cnt(i),un,unit(i),un==null?null:F(`C${q}*D${q}`,un*cnt(i)),F(`C${q}*E${q}`,tot(i)),b?`${b.vendor||'Tiekėjas '+(b.n+1)}, ${eu2(b.price)} su PVM`:null,i.status,i.note],{e:[4,5,6,7],wrap:[2,8,10],ind:1});s.getRow(q).outlineLevel=1;q++}}
    q++;const t=Y(y),sf=a=>a.length?a.join('+'):'0';row(s,q,[null,'Suplanuota iš viso su PVM',null,null,null,null,F(sf(lr),t.pl)],{e:[7],b:1});q++;row(s,q,[null,'Detalizuota iš viso su PVM',null,null,null,null,F(sf(dr),t.det)],{e:[7],b:1})}
  return W.xlsx.writeBuffer()}
async function doX(k){$('expm').hidden=true;$('exp').setAttribute('aria-expanded','false');if(!(ready.plan&&ready.items&&ready.years))return toast('Duomenys dar kraunami.');
  if(k==='citems')return csv('items');if(k==='cplan')return csv('plan');
  if(k==='json')return save(`EMT_kopija_${stamp()}.json`,JSON.stringify({emt:1,at:new Date().toISOString(),records:db.dump()},null,1));if(k==='imp')return $('impf').click();if(k==='ximp')return $('ximpf').click();
  toast('Ruošiamas Excel failas…');try{await lib();const ys=k==='xall'?years():[+year],b=await xlsx(ys);await save(`EMT_biudzetas_${k==='xall'?'2027-2030':year}_${stamp()}.xlsx`,b)}catch(e){console.error(e);toast('Excel failo sukurti nepavyko. Patikrinkite ryšį ir bandykite dar kartą.')}}

/* ---------- įvykiai ---------- */
const setY=y=>{year=String(y);ls.set('year',year);draw()};
$('yrs').onclick=e=>{const b=e.target.closest('[data-y]');if(b)setY(year===b.dataset.y?'all':b.dataset.y)};
$('yf').onclick=e=>{const b=e.target.closest('[data-y]');if(b)setY(b.dataset.y)};
$('exp').onclick=()=>{const m=$('expm');m.hidden=!m.hidden;$('exp').setAttribute('aria-expanded',!m.hidden)};
$('expm').onclick=e=>{const b=e.target.closest('[data-x]');if(b)doX(b.dataset.x)};
addEventListener('click',e=>{if(!e.target.closest('#um'))$('usrm').hidden=true;if(!e.target.closest('#xm')){$('expm').hidden=true;$('exp').setAttribute('aria-expanded','false')}});
document.querySelector('main').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const id=b.dataset.id,p=plan.find(p=>p.id===id);
  ({item:()=>itemForm(id),file:()=>openF(items.find(i=>i.id===id).offers[b.dataset.n].files[b.dataset.m]),askq:()=>askForm(id),cpi:()=>copyItem(id),up:()=>step(id,true),dn:()=>step(id,false),newi:()=>itemForm(null,id),line:()=>lineForm(id),year:()=>yearForm(id),copy:()=>copyForm(id),
    tog:()=>{open.has(id)?open.delete(id):open.add(id);drawPlan();document.querySelectorAll('.w').forEach(e=>e.hidden=!canW);document.querySelector(`[data-a=tog][data-id="${CSS.escape(id)}"]`)?.focus()},
    done:()=>act([['update','plan/'+id,{done:!p.done}]],p.done?'Eilutė vėl detalizuojama':'Eilutės detalizavimas baigtas'),
    goto:()=>{for(const k of['q','pg','ps'])$(k).value='';open.add(id);location.hash='planas';setTimeout(()=>$('l-'+id)?.scrollIntoView({block:'center'}),120)},
    stage:()=>{const P=id in ST||id==='left';for(const k of P?['q','pg','ps']:['iq','is','io','ia'])$(k).value='';
      if(P)$('ps').value=id;else if(id==='buy'||id==='got')$('is').value=id==='buy'?'Pirkimas inicijuotas':'Įsigyta';else $(id in ASKF?'ia':'io').value=id;location.hash=P?'planas':'prekes'},
    cell:()=>{$('q').value=$('ps').value='';$('pg').value=id;year=b.dataset.yr;ls.set('year',year);location.hash='planas'}})[b.dataset.a]?.()});
document.querySelector('main').addEventListener('change',e=>{const id=e.target.dataset.st;if(id){const o=items.find(i=>i.id===id).status;act([['update','items/'+id,{status:e.target.value}]],'Statusas pakeistas',[['update','items/'+id,{status:o}]])}});
$('pg').innerHTML='<option value="">Visos grupės</option>'+GROUPS.map(g=>`<option>${g}</option>`).join('');
$('ps').innerHTML='<option value="">Visos būsenos</option>'+[...Object.entries(ST),['left','Liko detalizuoti']].map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
$('is').innerHTML='<option value="">Visi statusai</option>'+STAT.map(s=>`<option>${s}</option>`).join('');
$('ia').innerHTML='<option value="">Visos užklausos</option>'+Object.entries(ASKF).map(([k,t])=>`<option value="${k}">${t}</option>`).join('');
for(const k of['q','pg','ps','iq','is','io','ia','iso'])$(k).addEventListener('input',draw);
$('ordb').onclick=()=>{ordM=!ordM;draw()};$('addl').onclick=()=>lineForm();$('addi').onclick=()=>itemForm(null,'');
const route=()=>{const h=location.hash.slice(1);tab=['apzvalga','planas','prekes','istorija'].includes(h)||(h==='komanda'&&me?.role==='admin')?h:'apzvalga';draw();if(!on)return;if(tab==='istorija')drawHist();if(tab==='komanda')drawTeam()};
addEventListener('hashchange',()=>{if(!on&&api&&!$('auth').hidden&&!me)return drawAuth();ordM=false;route();scrollTo(0,0)});

/* ---------- istorija ir komanda ---------- */
const FN={name:'pavadinimas',qty:'kiekis',kits:'komplektai',net:'kaina be PVM',price:'kaina su PVM',vat:'PVM tarifas',ask:'reikia susisiekti',asked:'susisiekta',askedOn:'susisiekimo data',replied:'gautas atsakymas',status:'statusas',note:'pastabos',group:'grupė',planId:'plano eilutė',alloc:'skirta suma',done:'detalizavimas baigtas',offers:'tiekėjai',order:'vieta sąraše'};
const val=(k,v)=>v==null||v===''?'tuščia':v===true?'taip':v===false?'ne':k==='offers'?v.map(o=>(o.vendor||'be pavadinimo')+(o.price>0?' '+eu2(o.price)+' su PVM':'')+(o.ask?` (${[ASK[o.ask].toLowerCase(),o.askedOn,o.askNote].filter(Boolean).join(', ')})`:'')+(o.files?.length?` [failai: ${fname(o)}]`:'')).join(', ')||'tuščia':typeof v==='number'?(['price','net','alloc'].includes(k)?eu2(v):k==='vat'?v+' %':fq.format(v)):String(v);
const dif=h=>h.action!=='update'?'':Object.keys(FN).filter(k=>JSON.stringify(h.old?.[k]??null)!==JSON.stringify(h.new?.[k]??null)).map(k=>k==='order'?'pakeista vieta sąraše':`${FN[k]}: ${val(k,h.old?.[k])} → ${val(k,h.new?.[k])}`).join('; ');
let hs=[];
async function drawHist(more){const el=$('istorija');if(!more){hs=[];el.innerHTML='<p class="mut">Kraunama…</p>'}
  try{const a=await api.history(more?hs.at(-1)?.id:null);hs.push(...a);
    el.innerHTML=`<h2 style="margin-bottom:14px">Pakeitimų istorija</h2><ul class="hist">${hs.map(h=>{const d=h.new||h.old||{},t=h.coll==='years'?`${h.doc_id} m. skirta suma`:d.name||h.doc_id,ch=dif(h);return `<li><span><strong>${esc(t)}</strong> <span class="mut">${{insert:'pridėta',update:'pakeista',delete:'ištrinta'}[h.action]}</span></span><span class="sm mut">${esc(h.by_name||'nežinoma')}, ${esc(when(h.at))}</span>${ch?`<span class="ch sm mut">${esc(ch)}</span>`:''}${canW&&h.action==='delete'&&!db.meta(h.coll+'/'+h.doc_id)?`<span class="ch"><button class="lk sm" data-r="${h.id}">Atkurti</button></span>`:''}</li>`}).join('')||'<li class="mut">Pakeitimų dar nebuvo.</li>'}</ul>${a.length===100?'<p style="margin-top:14px"><button class="b" id="hmore">Rodyti senesnius</button></p>':''}`;
    if($('hmore'))$('hmore').onclick=()=>drawHist(true)}catch(e){console.error(e);el.innerHTML='<p class="empty">Istorijos įkelti nepavyko. Bandykite dar kartą.</p>'}}
$('istorija').onclick=async e=>{const b=e.target.closest('[data-r]');if(!b)return;const h=hs.find(h=>String(h.id)===b.dataset.r);b.disabled=true;
  if(h.coll==='items'&&!plan.some(p=>p.id===h.old.planId)){b.disabled=false;return toast('Pirmiausia atkurkite plano eilutę '+h.old.planId+'.')}
  await act([['set',h.coll+'/'+h.doc_id,h.old]],'Atkurta');drawHist()};
const ROLES=[['pending','Prieiga išjungta'],['viewer','Tik žiūri'],['editor','Pildo ir keičia'],['admin','Administratorius']];
const CAN=[['Mato biudžetą, istoriją, eksportuoja',1,1,1],['Pildo planą, prekes ir tiekėjus, trina ir atkuria',0,1,1],['Kuria paskyras, keičia roles, įkelia kopijas',0,0,1]];
const TE={bad_username:'Vartotojo vardas: 3–40 mažųjų lotyniškų raidžių, skaičių, taškų ar brūkšnelių.',bad_name:'Įrašykite vardą ir pavardę.',bad_password:'Slaptažodis turi būti 10–72 simbolių ir sunkiau atspėjamas.',taken:'Toks vartotojo vardas jau yra.',bad_code:'Neteisingas arba jau panaudotas kodas.',setup_done:'Administratorius jau sukurtas. Prisijunkite.',denied:'Tai gali tik administratorius.',self:'Savo paskyros taip keisti negalima.',not_found:'Tokios paskyros nebėra.'};
const teamE=e=>TE[e?.code]||'Nepavyko. Patikrinkite ryšį ir bandykite dar kartą.';
const genPw=()=>{const a='abcdefghjkmnpqrstuvwxyz23456789',r=crypto.getRandomValues(new Uint32Array(12));return[...r].map((x,i)=>(i&&i%4===0?'-':'')+a[x%a.length]).join('')};
let ms=[];
async function drawTeam(){const el=$('komanda');try{ms=await api.members();
  el.innerHTML=`<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center;margin-bottom:14px"><h2>Komanda</h2><button class="b p" data-t="new">Nauja paskyra</button></div>${ms.map(x=>{const I=x.user_id===me.user_id,id=esc(x.user_id);return `<div class="mem"><div><strong>${esc(x.name||x.username)}</strong>${I?' <span class="mut">(jūs)</span>':''}<div class="sm mut">${esc(x.username)}${x.must_change?' · dar nepasikeitė laikino slaptažodžio':''}</div>${I?'':`<div class="sm" style="display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:4px"><button class="lk sm" data-t="reset" data-id="${id}">Naujas slaptažodis</button><button class="lk sm bad" data-t="del" data-id="${id}">Ištrinti paskyrą</button></div>`}</div><select class="f" data-m="${id}" aria-label="Rolė: ${esc(x.name||x.username)}">${ROLES.map(([v,t])=>`<option value="${v}" ${v===x.role?'selected':''}>${t}</option>`).join('')}</select></div>`}).join('')}
  <h2 style="margin:34px 0 6px">Ką gali kiekviena rolė</h2><div class="scroll"><table><thead><tr><th></th>${ROLES.slice(1).map(r=>`<th>${r[1]}</th>`).join('')}</tr></thead><tbody>${CAN.map(c=>`<tr><td>${c[0]}</td>${c.slice(1).map(v=>`<td>${v?'Taip':'<span class="mut">Ne</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
  catch(e){console.error(e);el.innerHTML='<p class="empty">Komandos įkelti nepavyko. Bandykite dar kartą.</p>'}}
$('komanda').onchange=async e=>{const id=e.target.dataset.m;if(!id)return;try{await api.setRole(id,e.target.value);toast('Rolė pakeista');if(id===me.user_id)location.reload()}catch(x){toast(errT(x))}drawTeam()};
$('komanda').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;const m=ms.find(x=>x.user_id===b.dataset.id);({new:newMember,reset:()=>resetPw(m),del:()=>delMember(m)})[b.dataset.t]()};
/* prisijungimo duomenys rodomi vieną kartą, kad administratorius juos perduotų */
function handOver(name,user,pw){const t=`${location.origin+location.pathname}\nVartotojo vardas: ${user}\nLaikinas slaptažodis: ${pw}`;
  show('hand',null,'Perduokite prisijungimo duomenis',`<p style="margin-bottom:12px">${esc(name)} prisijungs šiais duomenimis ir iškart susikurs savo slaptažodį. Vėliau laikino slaptažodžio čia nebematysite.</p><pre class="note" style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:0">${esc(t)}</pre><p style="margin-top:12px"><button type="button" class="b" id="cpy">Kopijuoti</button></p>`,()=>{},{any:1,ok:'Baigta'});$('frm').oninput=null;$('cancel').hidden=true;
  $('cpy').onclick=()=>navigator.clipboard.writeText(t).then(()=>$('cpy').textContent='Nukopijuota',()=>$('cpy').textContent='Pažymėkite ir nukopijuokite tekstą')}
function newMember(){show('mem',null,'Nauja paskyra',`<div class="fg">${fld('mn','Vardas ir pavardė','')}${fld('mu','Vartotojo vardas','','s3','autocapitalize="none" spellcheck="false" placeholder="vardas.pavarde"')}<label class="s3">Rolė<select class="f" id="mr">${ROLES.slice(1).map(([v,t])=>`<option value="${v}" ${v==='editor'?'selected':''}>${t}</option>`).join('')}</select></label></div>`,async()=>{
    const name=$('mn').value.trim(),pw=genPw();try{const r=await api.team('create',{name,username:$('mu').value,role:$('mr').value,password:pw});drawTeam();setTimeout(()=>handOver(name,r.username,pw))}catch(e){return bad(teamE(e),e.code==='bad_name'?'mn':'mu')}},{ok:'Sukurti'});
  let own=false;$('frm').oninput=e=>{if(e.target.id==='mu')own=true;if(e.target.id==='mn'&&!own)$('mu').value=e.target.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'')};$('mn').focus()}
function resetPw(m){ask('Sukurti naują slaptažodį?',`${m.name||m.username} galės prisijungti tik nauju laikinu slaptažodžiu. Senasis nustos galioti.`,'Sukurti',async()=>{const pw=genPw();try{await api.team('reset',{user_id:m.user_id,password:pw});drawTeam();handOver(m.name||m.username,m.username,pw)}catch(e){toast(teamE(e))}})}
function delMember(m){ask('Ištrinti paskyrą?',`${m.name||m.username} nebegalės prisijungti. Šio žmogaus įrašai ir istorija liks. Paskyros atkurti negalima, bet galima sukurti naują.`,'Ištrinti',async()=>{try{await api.team('delete',{user_id:m.user_id});toast('Paskyra ištrinta')}catch(e){toast(teamE(e))}drawTeam()})}
/* ---------- Excel importas ---------- */
const chT=([k,a,b,c])=>k==='offer'?`${a}: ${b==null?'':(typeof b==='number'?eu2(b):b)+' → '}${c==null?'be kainos':typeof c==='number'?eu2(c)+' su PVM':c}`:k==='offers'?`tiekėjų: ${b}`:`${FN[k]||k}: ${a==null||a===''?'':val(k,a)+' → '}${val(k,b)}`;
$('ximpf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!/\.xlsx$/i.test(f.name))return toast('Pasirinkite .xlsx failą.');if(f.size>15e6)return toast('Failas per didelis (daugiau nei 15 MB).');
  toast('Skaitomas Excel failas…');let d,l;
  try{d=EMTImport.read(EMTImport.open(await f.arrayBuffer()));if(!d)return toast('Faile nėra lapų „Planas“ ar „Detalizacija“. Tinka iš šios aplikacijos atsisiųstas arba ankstesnis plano ir detalizacijos Excel.');l=EMTImport.diff(d,{plan,items,yrs},STAT,GROUPS)}
  catch(x){console.error(x);return toast('Failo perskaityti nepavyko. Atidarykite jį „Excel“ programoje, išsaugokite kaip .xlsx ir bandykite dar kartą.')}
  $('toast').hidden=true;impForm(f.name,l,d.skip)};
function impForm(fn,l,skip){
  const S=[['new','Nauji įrašai','Jų aplikacijoje nėra.',1],['dup','Galimi dublikatai','Panašu, kad tai jau yra aplikacijoje, todėl nepažymėta.',0],['fill','Papildymai','Užpildo tai, kas aplikacijoje tuščia: kainas, tiekėjus, PVM.',1],['over','Pakeis esamas reikšmes','Nepažymėta, kad netyčia neperrašytumėte naujesnių duomenų. Pažymėkite tik tai, kas teisinga Excel faile.',0]];
  const sec=S.map(([k,h,p,on])=>{const a=l.map((x,i)=>[x,i]).filter(([x])=>x.sec===k);return a.length?`<section class="is"><h3>${h} (${a.length})</h3><p class="sm mut">${p} <button type="button" class="lk sm" data-all="${k}">${on?'Nužymėti visus':'Pažymėti visus'}</button></p>${a.map(([x,i])=>`<label class="ir"><input type="checkbox" data-i="${i}" data-g="${k}" ${on?'checked':''}><span><strong>${esc(x.title)}</strong><span class="sm mut">${esc(x.ch.filter(c=>x.kind!=='new'||c[2]!=null).map(chT).join('; '))}${x.why?`<br>${esc(x.why)}`:''}</span></span></label>`).join('')}</section>`:''}).join('');
  const sk=skip.length?`<section class="is"><h3>Praleista (${skip.length})</h3><ul class="sm">${skip.slice(0,30).map(x=>`<li>${esc(x)}</li>`).join('')}${skip.length>30?`<li>ir dar ${skip.length-30}</li>`:''}</ul></section>`:'';
  if(!l.length){show('imp',null,'Skirtumų nerasta',`<p>Failo „${esc(fn)}“ duomenys sutampa su aplikacija, įrašyti nėra ko.</p>${sk}`,()=>{},{any:1,ok:'Gerai'});$('cancel').hidden=true;$('frm').oninput=null;return}
  show('imp',null,'Ką įkelti iš Excel?',`<p class="mut">Failas „${esc(fn)}“. Tušti langeliai nieko neištrina, o ko faile nėra, lieka aplikacijoje.</p>${sec}${sk}`,()=>impRun(l.filter((_,i)=>$('frm').querySelector(`[data-i="${i}"]`)?.checked)),{ok:'Įkelti'});
  const btn=$('frm').querySelector('.ft .p'),c=()=>{const n=$('frm').querySelectorAll('[data-i]:checked').length;btn.textContent=n?`Įkelti pažymėtus (${n})`:'Nieko nepažymėta';btn.disabled=!n};$('frm').oninput=c;c();
  $('frm').onclick=e=>{const g=e.target.dataset?.all;if(!g)return;const a=[...$('frm').querySelectorAll(`[data-g="${g}"]`)],on=!a.every(x=>x.checked);a.forEach(x=>x.checked=on);e.target.textContent=on?'Nužymėti visus':'Pažymėti visus';c()}}
async function impRun(l){const er=[],map={};let n=0,o=Math.max(0,...items.map(i=>i.order||0));const rank=x=>x.path.startsWith('plan/')?0:1,k=['new','fill','over'];
  l=l.slice().sort((a,b)=>rank(a)-rank(b)||k.indexOf(a.kind)-k.indexOf(b.kind));
  for(const x of l){$('err').hidden=false;$('err').className='mut';$('err').textContent=`Įkeliama: ${++n} iš ${l.length}`;try{
    const[c,id]=x.path.split('/');
    if(c==='plan'&&x.kind==='new'){try{await db.doc(x.path).create({...x.data,order:+id.slice(5)});map[id]=id}catch(e){if(e.code!=='exists')throw e;await db.load();map[id]=await newLine(x.data.year,x.data)}}
    else if(c==='items'&&x.kind==='new'){const p=map[x.data.planId]||x.data.planId;if(!map[x.data.planId]&&!plan.some(q=>q.id===p)){er.push(`${x.title}: neįkelta plano eilutė ${p}`);continue}await db.collection('items').doc().set({...x.data,planId:p,order:++o})}
    else if(c==='years')await db.doc(x.path).set({...x.data,note:yrs[id]?.note||'Iš Excel'});
    else await db.doc(x.path).update(x.data)}catch(e){console.error(e);er.push(`${x.title}: ${errT(e)}`)}}
  const ok=l.length-er.length;
  setTimeout(()=>{show('imp',null,er.length?'Įkelta ne viskas':'Įkelta',`<p>Įrašyta pakeitimų: ${ok}. Juos matysite skiltyje „Istorija“.</p>${er.length?`<ul class="sm bad">${er.slice(0,30).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}`,()=>{},{any:1,ok:'Gerai'});$('cancel').hidden=true;$('frm').oninput=null})}
$('impf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let a;
  try{a=JSON.parse(await f.text()).records.map(({coll,id,data})=>({coll,id,data}));if(!a.length||a.some(x=>!['plan','items','years'].includes(x.coll)||!/^[\w-]{1,80}$/.test(x.id)||typeof x.data!=='object'))throw 0}catch{return toast('Tai ne šios aplikacijos atsarginė kopija.')}
  const n=a.filter(x=>db.meta(x.coll+'/'+x.id)).length;
  ask('Įkelti atsarginę kopiją?',`Kopijoje yra ${lt(a.length,'įrašas','įrašai','įrašų')}. ${n?`Iš jų ${n} jau yra aplikacijoje ir bus perrašyti kopijos variantu.`:'Visi bus pridėti kaip nauji.'} Kiti įrašai nesikeis.`,'Įkelti',()=>{toast('Įkeliama…');db.restore(a).then(()=>toast('Kopija įkelta')).catch(x=>toast(errT(x)))})};

/* ---------- prisijungimas ---------- */
const msg=t=>{$('msg').textContent=t||'';$('msg').hidden=!t};
const authE=e=>({invalid_credentials:'Neteisingas vartotojo vardas arba slaptažodis.',weak_password:'Slaptažodis per silpnas. Sugalvokite ilgesnį.',same_password:'Naujas slaptažodis turi skirtis nuo dabartinio.',over_request_rate_limit:'Per daug bandymų. Palaukite kelias minutes.',rejected:'Serveris užklausą atmetė. Perkraukite puslapį ir bandykite dar kartą.'}[e?.code]||'Nepavyko pasiekti serverio. Bandykite dar kartą.');
const card=(h,p,f,btn,go,after='')=>{msg('');const el=$('auth');el.hidden=false;el.innerHTML=`<h2>${h}</h2><p class="mut">${p}</p><form id="af" novalidate>${f}<p class="bad" id="aerr" role="alert" hidden></p><button class="b p" id="ago">${btn}</button></form>${after}`;
  $('af').onsubmit=async e=>{e.preventDefault();$('ago').disabled=true;const er=t=>{if($('aerr')){$('aerr').textContent=t;$('aerr').hidden=false}};try{const t=await go();if(t)er(t)}catch(x){console.warn(x);er(TE[x?.code]||authE(x))}finally{if($('ago'))$('ago').disabled=false}}};
const pwI=(id,l,ac)=>`<label>${l}<input class="f" id="${id}" type="password" autocomplete="${ac}"></label>`,usI=`<label>Vartotojo vardas<input class="f" id="ae" autocomplete="username" autocapitalize="none" spellcheck="false"></label>`;
function drawAuth(){
  if(location.hash==='#pradzia')return card('Pirmasis administratorius','Šis langas veikia vieną kartą. Vėliau visas paskyras kursite skiltyje „Komanda“.',`<label>Vienkartinis kodas<input class="f" id="ac" autocomplete="off" spellcheck="false"></label><label>Vardas ir pavardė<input class="f" id="an" autocomplete="name"></label>${usI}${pwI('ap','Slaptažodis (bent 10 simbolių)','new-password')}`,'Sukurti',async()=>{const r=await api.team('setup',{code:$('ac').value.trim(),name:$('an').value,username:$('ae').value,password:$('ap').value});await api.signIn(r.username,$('ap').value);history.replaceState(null,'',location.pathname);await boot()});
  card('Prisijungimas','Biudžetas matomas tik komandos nariams. Paskyrą sukuria administratorius.',usI+pwI('ap','Slaptažodis','current-password'),'Prisijungti',async()=>{if(!$('ae').value.trim()||!$('ap').value)return'Įrašykite vartotojo vardą ir slaptažodį.';await api.signIn($('ae').value,$('ap').value);await boot()},'<p class="sm mut">Pamiršote slaptažodį? Naują suteiks administratorius.</p>')}
function drawFirstPw(){card('Susikurkite savo slaptažodį',`Sveiki, ${esc(me.name||me.username)}. Laikiną slaptažodį pakeiskite savo.`,pwI('ap','Naujas slaptažodis (bent 10 simbolių)','new-password')+pwI('ap2','Pakartokite','new-password'),'Išsaugoti',async()=>{const p=$('ap').value;if(p.length<10)return'Slaptažodis turi būti bent 10 simbolių.';if(p!==$('ap2').value)return'Slaptažodžiai nesutampa.';await api.password(p);await boot()})}
let wait=0;
function drawPending(){msg('');const el=$('auth');el.hidden=false;el.innerHTML=`<h2>Prieiga išjungta</h2><p>Jei prieigos reikia, kreipkitės į administratorių.</p><p style="margin-top:20px"><button class="b" id="pout">Atsijungti</button></p>`;$('pout').onclick=api.signOut}
function pwForm(){show('pw',null,'Keisti slaptažodį',`<div class="fg"><label>Naujas slaptažodis (bent 10 simbolių)<input class="f" id="np" type="password" autocomplete="new-password"></label></div>`,async()=>{const p=$('np').value;if(p.length<10)return bad('Slaptažodis turi būti bent 10 simbolių.','np');try{await api.password(p)}catch(e){return bad(authE(e),'np')}toast('Slaptažodis pakeistas')},{any:1});$('frm').oninput=null}
$('usr').onclick=()=>{$('usrm').hidden=!$('usrm').hidden;$('usr').setAttribute('aria-expanded',!$('usrm').hidden)};
$('usrm').onclick=e=>{const u=e.target.dataset.u;$('usrm').hidden=true;if(u==='pw')pwForm();if(u==='out')api.signOut()};
async function boot(){
  if(!api)return msg('Aplikacija dar neprijungta prie duomenų bazės: užpildykite config.js pagal README instrukciją.');
  try{
    if(!await api.session())return drawAuth();
    me=await api.me();if(!me||me.role==='pending')return drawPending();if(me.must_change)return drawFirstPw();
    if(on)return;on=true;
    db=api.db;canW=['editor','admin'].includes(me.role);$('auth').hidden=true;$('auth').innerHTML='';msg('Kraunami duomenys…');
    await db.load();
    for(const[c,fn]of[['plan',a=>plan=a],['items',a=>items=a.map(lift)],['years',a=>yrs=Object.fromEntries(a.map(y=>[y.id,y]))]])db.collection(c).onSnapshot(s=>{fn(s.docs.map(x=>({id:x.id,...x.data()})));ready[c]=1;later()});
    for(const i of['tabs','xm','um'])$(i).hidden=false;$('usr').textContent=me.name||me.username;$('tk').hidden=$('impb').hidden=me.role!=='admin';$('ximpb').hidden=!canW;
    msg(!plan.length&&me.role==='admin'?'Duomenų dar nėra. Spauskite „Failai“ ir pasirinkite „Įkelti Excel“ arba „Įkelti atsarginę kopiją“.':'');
    api.live();route();
  }catch(e){console.error(e);on=false;msg('Nepavyko pasiekti duomenų bazės. Bandoma dar kartą…');clearTimeout(wait);wait=setTimeout(boot,8000)}
}
boot();
}
