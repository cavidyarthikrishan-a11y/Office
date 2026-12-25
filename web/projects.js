(()=>{
const f=document.querySelector('#project'),el=id=>document.getElementById(id),status=el('message'),keys=['name','category','description','platform','version','instructions']
let selected={},dirty=false,rows=[]
function edit(p={}){
 if(dirty&&!confirm('Discard unsaved edits?'))return
 f.reset();selected=p;dirty=false
 keys.forEach(k=>{if(p[k])f.elements.namedItem(k).value=p[k]})
 el('package').textContent=p.object?'Package attached. Leave the file blank to keep it.':'Attach a ZIP before publishing.'
 el('takeDown').hidden=el('liveTool').hidden=!p.live
 if(p.live)el('liveTool').href='tools.html?tool='+p.live.slug
 status.textContent='';f.elements.namedItem('name').focus()
}
function render(){
 el('saved').replaceChildren(...rows.map(p=>{const b=document.createElement('button');b.textContent=(p.live?'Published · ':'Draft · ')+p.name;b.onclick=()=>edit(p);return b}))
}
el('newTool').onclick=()=>edit()
f.oninput=()=>{dirty=true;status.textContent='Unsaved changes'}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
f.onsubmit=async e=>{
 e.preventDefault()
 const data=new FormData(f),action=e.submitter?.value||'save'
 if(data.get('zip').size>52428800){status.textContent='Maximum file size is 50 MB.';return}
 if(action==='withdraw'&&!confirm('Remove the download and keep its draft?'))return
 data.set('id',selected.id||'');data.set('rev',selected.rev||0);data.set('action',action)
 const controls=document.querySelectorAll('.workspace button, input, textarea, select')
 controls.forEach(b=>b.disabled=true);status.textContent='Saving…'
 try{const res=await fetch('/projects',{method:'POST',body:data}),p=await res.json()
 if(!res.ok)throw Error(p.error)
 rows=[p,...rows.filter(x=>x.id!==p.id)];dirty=false;edit(p);render()
 status.textContent={publish:'Published to Free Professional Utilities.',save:'Draft saved.',withdraw:'Download removed. Draft retained.'}[action]
 }catch(err){status.textContent=err.message}finally{controls.forEach(b=>b.disabled=false)}
}
fetch('/projects').then(r=>r.json()).then(data=>{if(!Array.isArray(data))throw Error();rows=data;render()}).catch(()=>status.textContent='Unable to load saved tools. Reload this page.')
})()
