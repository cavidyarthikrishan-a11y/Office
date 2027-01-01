const menu=document.querySelector('#menu'),nav=document.querySelector('#nav');
menu.onclick=()=>{let on=nav.classList.toggle('open');menu.setAttribute('aria-expanded',on);menu.textContent=on?'Close':'Menu'};
document.onkeydown=e=>{if(e.key==='Escape'&&nav.classList.contains('open'))menu.click()};
const search=document.querySelector('.feed .search, main .search');
function show(){
 const key=location.hash.slice(1);
 if(!search){
 const legacy={team:'team',firm:'firm',practice:'practice',query:'contact',library:'insights',articles:'insights',posts:'insights','case-law':'insights',updates:'insights'};
 if(/\/(?:index\.html)?$/.test(location.pathname)&&Object.hasOwn(legacy,key))location.replace(legacy[key]+'.html'+(legacy[key]==='insights'?'#'+key:''));
 return;
 }
 const active=['articles','posts','case-law','updates'].includes(key)?key:'articles';
 document.querySelectorAll('.tabs a').forEach(a=>{const selected=a.hash==='#'+active;a.classList.toggle('active',selected);if(selected)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
 document.querySelectorAll('.feed .grid').forEach(g=>g.hidden=g.id!==active);
 const items=[...document.getElementById(active).querySelectorAll('.publication-card')];
 items.forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(search.value.trim().toLowerCase()));
 document.querySelector('#empty').hidden=!items.length||items.some(el=>!el.hidden);
}
if(search)search.oninput=show;
window.onhashchange=()=>{if(search)search.value='';show()};
show();

const $=s=>document.querySelector(s)
const articlePath=p=>'article-'+p.id+'-'+(p.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'publication')+'.html';
const readingTime=p=>Math.max(1,Math.ceil(p.body.trim().split(/\s+/).length/220))+' min read';
const fmt=d=>new Date(d).toLocaleDateString('en-IN',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Kolkata'})
async function request(url,opts){const r=await fetch(url,opts);if(!r.ok){let detail;try{detail=(await r.json()).error}catch{}throw Error(detail||'Unable to complete the request.');}return r.json()}
if(search||$('#featured')||$('#title'))request('publications.json').then(rows=>{
 rows.sort((a,b)=>b.date.localeCompare(a.date))
 if($('#title')){
 const id=location.pathname.match(/article-([0-9a-f-]{36})-/)?.[1]||new URLSearchParams(location.search).get('id');const p=rows.find(x=>x.id===id)
 $('#title').textContent=p?.title||'This publication is unavailable.'
 if(p){document.title=p.title+' | Vidyarthi & Company';$('#date').textContent='CA Krishan Kant Vidyarthi · '+fmt(p.date)+' · '+readingTime(p);$('.prose').textContent=p.body;const related=rows.filter(x=>x.id!==p.id&&x.category===p.category).slice(0,3);$('#related').replaceChildren(...related.map(x=>{const a=document.createElement('a');a.href=articlePath(x);a.textContent=x.title;return a}));$('#related').hidden=!related.length}
 return}
 for(const p of rows.reverse()){
 const target=search?document.getElementById(p.category):$('#featured')
 target.querySelector(':scope > p')?.remove()
 const a=document.createElement('article');a.className='publication-card';a.dataset.category=p.category;
 const spec={articles:['Articles','M6 3h9l4 4v14H6zM15 3v5h4M9 12h7m-7 4h7'],posts:['Posts','M4 4h16v13H9l-5 4zM8 9h8m-8 4h5'],'case-law':['Case law','m10 4 5 5-3 3-5-5zM15 9l6 6m-13 5h13M4 8l5 5'],updates:['Updates','M6 16V9a6 6 0 0 1 12 0v7l2 2H4zM10 21h4']}[p.category]||['Articles','M6 3h9l4 4v14H6z'];
 a.innerHTML='<div class="category-strip"><svg class="category-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+spec[1]+'"/></svg><span>'+spec[0]+'</span></div><div class="publication-body"><small></small><h3></h3><p></p><span class="law-tag"></span><p class="law-note">Read with the law as applicable on the date of publication.</p><a class="publication-link">Read publication</a></div>';
 a.querySelector('small').textContent=fmt(p.date)+' · Vidyarthi & Company · '+readingTime(p);a.querySelector('h3').textContent=p.title;a.querySelector('.publication-body>p').textContent=p.body.slice(0,150)+(p.body.length>150?'…':'');const law=typeof p.law==='string'&&!p.law.includes('[')?p.law.trim():'';a.querySelector('.law-tag').textContent=law;a.querySelector('.law-tag').hidden=!law;a.querySelector('.law-note').hidden=!law;a.querySelector('.publication-link').href=articlePath(p);target.prepend(a)
 if(!search&&target.children.length>3)target.lastElementChild.remove()
 }
 if(search)show()
}).catch(()=>{if($('#title'))$('#title').textContent=$('#title').textContent==='Loading publication…'?'Unable to load the article. Please refresh.':$('#title').textContent})
const navWidth=matchMedia('(min-width:1251px)')
navWidth.addEventListener('change',()=>{if(nav.classList.contains('open'))menu.click()})
const drops=[...document.querySelectorAll('#nav details')]
const hoverCapable=matchMedia('(hover: hover) and (pointer: fine)')
for(const drop of drops){
 let closeTimer=null,hoverOpenedAt=0
 const clearClose=()=>{if(closeTimer){clearTimeout(closeTimer);closeTimer=null}}
 drop.addEventListener('toggle',()=>{if(drop.open)for(const other of drops)if(other!==drop)other.open=false})
 drop.addEventListener('pointerenter',e=>{
  if(e.pointerType!=='mouse'||!navWidth.matches||!hoverCapable.matches)return
  clearClose()
  if(!drop.open){hoverOpenedAt=performance.now();drop.open=true}
 })
 drop.addEventListener('pointerleave',e=>{
  if(e.pointerType!=='mouse'||!navWidth.matches||!hoverCapable.matches)return
  clearClose()
  closeTimer=setTimeout(()=>{drop.open=false;closeTimer=null},200)
 })
 drop.querySelector('summary')?.addEventListener('click',e=>{
  if(navWidth.matches&&hoverCapable.matches&&drop.open&&performance.now()-hoverOpenedAt<450){
   e.preventDefault();hoverOpenedAt=0
  }
 })
 drop.addEventListener('focusout',e=>{
  if(navWidth.matches&&drop.open&&e.relatedTarget&&!drop.contains(e.relatedTarget))drop.open=false
 })
}
document.addEventListener('click',e=>{for(const d of drops)if(!d.contains(e.target))d.open=false})
document.addEventListener('keydown',e=>{if(e.key==='Escape')for(const d of drops)d.open=false})
function openArea(){const target=document.getElementById(location.hash.slice(1));if(target?.matches('details')){target.open=true;target.scrollIntoView({block:'center'})}}
window.addEventListener('hashchange',openArea);openArea()

const enquiry=$('#enquiry');
if(enquiry){
 const country=$('#country'),filter=$('#country-search'),phone=$('#phone'),dial=$('#dial-code');
 const names=new Intl.DisplayNames(['en'],{type:'region'}),regions=Object.keys(phoneMetadata).map(code=>({code,name:names.of(code)})).sort((a,b)=>a.name.localeCompare(b.name));
 function populate(){const selected=country.value,needle=filter.value.toLowerCase().trim();country.replaceChildren(new Option('Select country',''),...regions.filter(r=>r.code===selected||!needle||(r.name+' '+r.code+' +'+phoneMetadata[r.code][0]).toLowerCase().includes(needle)).map(r=>new Option(r.name+' (+'+phoneMetadata[r.code][0]+')',r.code)));country.value=selected}
 function verify(){const row=phoneMetadata[country.value];dial.textContent=row?'+'+row[0]:'Code';phone.setCustomValidity(phone.value.trim()&&!normalizePhone(country.value,phone.value)?'Enter a valid phone number for the selected country. Leave blank if you prefer email.':'')}
 populate();filter.addEventListener('input',populate);country.addEventListener('change',verify);phone.addEventListener('input',verify);
 enquiry.onsubmit=e=>{e.preventDefault();verify();if(!enquiry.reportValidity())return;const fd=new FormData(enquiry);if(fd.get('website'))return;const subject='Website enquiry: '+fd.get('topic'),body=['Name: '+fd.get('name'),'Reply email: '+fd.get('email'),'Country: '+country.selectedOptions[0].textContent,'Phone: '+(normalizePhone(country.value,phone.value)||'Not provided'),'',''+fd.get('question')].join('\n');enquiry.querySelector('output').textContent='Your email application should open a draft. Review it before sending; nothing was submitted to the website.';location.href='mailto:finance@vidyarthiandcompany.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}
}
$('#back-top')?.addEventListener('click',()=>{window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});document.querySelector('.skip-link')?.focus({preventScroll:true})});
$('#faq-search')?.addEventListener('input',e=>{let visible=0;for(const x of document.querySelectorAll('.faq')){x.hidden=!x.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase());visible+=!x.hidden}$('#faq-empty').hidden=!!visible});
$('#calendar-filter')?.addEventListener('change',e=>{for(const x of document.querySelectorAll('.calendar-card'))x.hidden=!!e.target.value&&e.target.value!=='all'&&x.dataset.category!==e.target.value});
if($('#tool-filters')&&document.querySelector('#tool-list [data-category]')){const cat=$('#tool-category'),q=$('#tool-search'),items=[...document.querySelectorAll('#tool-list [data-category]')];cat.replaceChildren(new Option('All categories',''),...[...new Set(items.map(x=>x.dataset.category))].map(x=>new Option(x,x)));const f=()=>{let count=0;for(const x of items){x.hidden=(!!cat.value&&x.dataset.category!==cat.value)||!x.textContent.toLowerCase().includes(q.value.trim().toLowerCase());count+=!x.hidden}$('#tool-empty').hidden=!!count};q.oninput=cat.onchange=f}else if($('#tool-filters')){$('#tool-filters').hidden=true}
$('#print-article')?.addEventListener('click',()=>window.print());
$('#share-article')?.addEventListener('click',async()=>{try{if(navigator.share)await navigator.share({title:document.title,url:location.href});else{await navigator.clipboard.writeText(location.href);$('#share-status').textContent='Link copied.'}}catch{$('#share-status').textContent='Copy the URL from your address bar.'}});

// Progressive visual enhancement: content is visible without JavaScript.
(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 // Observe leaf cards/items only (avoid nested section + heading + card double-transforms)
 const targets='.feature-card,.publication-card,.resource-card,.office-card,.fact-item,.faq,.calendar-card,.due-item,.tool,.banner-icon';
 const seen=new WeakSet(),observed=new WeakSet();
 function draw(icon){if(!icon||reduced.matches)return;for(const shape of icon.querySelectorAll('path,rect,circle,line,polyline,polygon'))shape.setAttribute('pathLength','1');icon.classList.add('icon-drawing');setTimeout(()=>icon.classList.remove('icon-drawing'),950)}
 if('IntersectionObserver' in window){
  const obs=new IntersectionObserver(entries=>{for(const {target,isIntersecting,boundingClientRect} of entries){
   if(!isIntersecting)continue;obs.unobserve(target);seen.add(target);
   if(reduced.matches)continue;
   if(target.matches('.banner-icon')){draw(target);continue}
   // Skip elements already comfortably inside the viewport to prevent initial flash/jump
   if(boundingClientRect.top>=0&&boundingClientRect.top<window.innerHeight*0.85)continue;
   if(target.matches('.feature-card,.publication-card,.fact-item,.due-item,.resource-card,.office-card')){
    const siblings=[...target.parentElement.children].filter(e=>e.matches('.feature-card,.publication-card,.fact-item,.due-item,.resource-card,.office-card'));
    target.style.setProperty('--stagger',Math.min(siblings.indexOf(target)%4,3)*45+'ms')
   }
   target.classList.add('motion-arriving');target.dataset.motionSeen='true';
   const clear=()=>{target.classList.remove('motion-arriving');target.style.removeProperty('--stagger')};target.addEventListener('animationend',clear,{once:true});setTimeout(clear,700);
   draw(target.querySelector('.area-icon'))
  }},{threshold:.05,rootMargin:'0px 0px -8px 0px'});
  const watch=node=>{if(!(node instanceof Element))return;for(const x of [...(node.matches(targets)?[node]:[]),...node.querySelectorAll(targets)])if(!seen.has(x)&&!observed.has(x)){observed.add(x);obs.observe(x)}};
  watch(document.querySelector('main'));
  if('MutationObserver' in window)new MutationObserver(records=>{for(const record of records)for(const el of record.addedNodes)watch(el)}).observe(document.querySelector('main'),{childList:true,subtree:true});
 }
 const bar=document.createElement('div');bar.className='page-progress';bar.setAttribute('aria-hidden','true');const fill=document.createElement('span');bar.append(fill);document.body.prepend(bar);
 const header=document.querySelector('header'),back=document.querySelector('#back-top'),photo=document.querySelector('.mast .banner-photo');
 let pending=false,isScrolled=false,backShown=false,lastDrift=-1,lastProg=-1;
 function render(){
  pending=false;
  const y=Math.max(0,window.scrollY),max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
  const prog=Math.round(Math.min(1,y/max)*1000)/1000;
  if(prog!==lastProg){lastProg=prog;fill.style.setProperty('--page-progress',String(prog));}
  // Hysteresis prevents rapid toggling near the threshold
  const nextScrolled=isScrolled?y>20:y>45;
  if(nextScrolled!==isScrolled){isScrolled=nextScrolled;if(header)header.classList.toggle('scrolled',isScrolled);}
  const nextBack=backShown?y>420:y>480;
  if(nextBack!==backShown){backShown=nextBack;if(back)back.hidden=!backShown;}
  if(photo){
   const drift=reduced.matches?0:Math.round(Math.min(24,y*.055)*10)/10;
   if(drift!==lastDrift){lastDrift=drift;photo.style.setProperty('--photo-drift',drift+'px');}
  }
 }
 const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(render)}};
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('resize',schedule,{passive:true});
 reduced.addEventListener('change',()=>{if(reduced.matches)document.querySelectorAll('.motion-arriving,.icon-drawing').forEach(el=>el.classList.remove('motion-arriving','icon-drawing'));lastDrift=-1;schedule()});
 render();
})();
document.querySelectorAll('.map-load').forEach(button=>button.addEventListener('click',()=>{
 const frame=document.createElement('iframe');frame.src=button.dataset.map;frame.title=button.closest('.office-card').querySelector('h3').textContent+' — Google Maps';frame.loading='lazy';frame.referrerPolicy='no-referrer-when-downgrade';button.closest('.office-map').replaceChildren(frame);
}));

// Owner-editable factual fields. Leave unknown values empty until verified.
const firmDetails = {
 frn: '034904C', membership: '470237', phone: '', memberSince: '', articleship: '',
 bcom: '', intermediate: '', highSchool: '', calendarReviewed: ''
};
for(const element of document.querySelectorAll('[data-firm-field]')){
 const key=element.dataset.firmField,value=firmDetails[key]?.trim();
 if(!value)continue;
 const target=element.querySelector('[data-firm-value]');
 if(!target)continue;
 if(key==='phone'){
  const number=value.replace(/[^+0-9]/g,'');
  if(!/^\+?[0-9]{7,15}$/.test(number))continue;
  target.href='tel:'+number;
 }
 target.textContent=value;element.hidden=false;
}
if(firmDetails.calendarReviewed.trim())document.querySelectorAll('[data-firm-review]').forEach(e=>e.textContent=firmDetails.calendarReviewed);
