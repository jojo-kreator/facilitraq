const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>iso(new Date());
const parse=s=>new Date(s+'T12:00:00');
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const addMonths=(s,n)=>{const d=parse(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d)};
const fmt=s=>s?parse(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
const naira=n=>n?'₦'+Number(n).toLocaleString('en-NG'):'—';
const days=s=>Math.round((parse(s)-parse(today()))/864e5);

const COLS=['spaces','items','tasks','faults','vendors','audits'];
const S={setup:{org:'',centres:[],spaces:[]},spaces:{},items:{},tasks:{},faults:{},vendors:{},audits:{},profiles:[]};
let sb=null,me=null,mode='loading',centre='all',audit=null,q={text:'',space:'',status:'',recent:false};
const isAdmin=()=>me?.role==='admin';
const FREQ={'7d':'Weekly','1m':'Monthly','3m':'Every 3 months','6m':'Every 6 months','12m':'Yearly'};
const nextAfter=(d,f)=>f.endsWith('d')?addDays(d,parseInt(f)):addMonths(d,parseInt(f));
const STATUS={'In use':'ok','Faulty':'warn','Under repair':'warn','Missing':'bad','Retired':'mute'};
const STAGES=['Reported','Assigned','In progress','Fixed','Verified'];
const TRADES=['Electrician','Plumber','AC technician','Generator technician','Carpenter','Roofer','Sound engineer','Painter','Welder','Mason','Cleaning','Pest control','Fire safety','Other'];

const list=c=>Object.entries(S[c]).map(([id,d])=>({id,...d}));
const inC=x=>centre==='all'||x.centreId===centre;
const centreOf=id=>S.setup.centres.find(c=>c.id===id)||{name:'—',code:'XXX'};
const spaceOf=id=>S.setup.spaces.find(s=>s.id===id)||{name:'—',code:'XXX'};
const place=x=>x.spaceId?centreOf(x.centreId).name+' · '+spaceOf(x.spaceId).name:centreOf(x.centreId).name;
const vendorName=id=>S.vendors[id]?.name||'No vendor';

function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;(dlg.open?dlg:document.body).appendChild(t);clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,3500)}
function failed(e){console.error(e);toast(e?.code==='42501'?'Not saved. You do not have permission.':e?.code==='23505'?'Not saved. That code or tag is already in use.':'Not saved. Check your internet connection and try again.')}
const syncSpaces=()=>S.setup.spaces=list('spaces').sort((a,b)=>a.name.localeCompare(b.name));
async function put(col,id,data){
  data=clone(data);delete data.id;
  if(mode==='live'){
    const{error}=await sb.from('records').upsert({id,col,centre_id:data.centreId||null,data});
    if(error){failed(error);return false}
  }
  S[col][id]=data;if(col==='spaces')syncSpaces();render();return true;
}
async function del(col,id){
  if(mode==='live'){
    const{data,error}=await sb.from('records').delete().eq('id',id).select('id');
    if(error||!data.length){failed(error||{code:'42501'});return false}
  }
  delete S[col][id];render();return true;
}
const logged=(item,text)=>({...item,log:[{at:today(),text},...(item.log||[])].slice(0,60)});

const tagPrefix=(centreId,spaceId,type)=>{
  const part=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  return [part(S.setup.org)||'ORG',centreOf(centreId).code,spaceOf(spaceId).code,part(type).slice(0,3)||'ITM'].join('-')+'-';
};
const localNo=pre=>list('items').flatMap(i=>[i.tag,...(i.oldTags||[])]).filter(t=>t.startsWith(pre)).reduce((m,t)=>Math.max(m,parseInt(t.slice(pre.length))||0),0)+1;
async function newTags(centreId,spaceId,type,qty){
  const pre=tagPrefix(centreId,spaceId,type);let first=localNo(pre);
  if(mode==='live'){const{data,error}=await sb.rpc('next_tags',{p_centre:centreId,p_prefix:pre,p_qty:qty});if(error){failed(error);return null}first=data}
  return [...Array(qty)].map((_,k)=>pre+String(first+k).padStart(3,'0'));
}
const findTag=text=>{const up=String(text).toUpperCase();return list('items').find(i=>[i.tag,...(i.oldTags||[])].some(t=>up===t||up.split(/\s+/).includes(t)))};

/* ---------- labels ---------- */
function drawLabel(cv,it){
  cv.width=840;cv.height=360;const g=cv.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,840,360);g.fillStyle='#121a3d';g.fillRect(0,0,840,64);g.fillStyle='#f0b13a';g.fillRect(0,64,840,8);
  const text=(t,x,y,font,color,w)=>{g.font=font;g.fillStyle=color;g.fillText(t,x,y,w)};
  text((S.setup.org+' '+centreOf(it.centreId).name).toUpperCase(),24,43,'700 28px Figtree,sans-serif','#fff',790);
  if(window.qrcode){
    if(qrcode.stringToBytesFuncs?.['UTF-8'])qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];
    const qr=qrcode(0,'M');qr.addData([it.tag,it.name,place(it),'Property of '+S.setup.org].join('\n'));qr.make();
    const n=qr.getModuleCount(),m=Math.floor(240/n);g.fillStyle='#000';
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))g.fillRect(30+c*m,96+r*m,m,m);
  }
  text(it.name,300,150,'700 40px Figtree,sans-serif','#141b34',515);
  text(spaceOf(it.spaceId).name,300,198,'500 32px Figtree,sans-serif','#404a6b',515);
  text(it.tag,300,270,'600 34px "IBM Plex Mono",monospace','#141b34',515);
  text('Do not move without permission',300,320,'400 24px Figtree,sans-serif','#5a6482',515);
}
async function saveFile(filename,data){
  const cap=window.Capacitor;
  if(cap?.isNativePlatform?.()){  // phone app: write the file, then let the person save or send it
    try{
      const blob=data instanceof Blob?data:new Blob([data],{type:'text/csv;charset=utf-8'});
      const base64=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(blob)});
      const{uri}=await cap.Plugins.Filesystem.writeFile({path:filename,data:base64,directory:'CACHE'});
      await cap.Plugins.Share.share({title:filename,files:[uri]});
    }catch(e){if(!/cancel/i.test(e?.message))toast('Could not share the file. Try again.')}
    return;
  }
  const a=document.createElement('a'),url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:'text/csv;charset=utf-8'}));
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const toBlob=cv=>new Promise(r=>cv.toBlob(r,'image/png'));
async function labelSheet(items){
  if(!items.length)return toast('No items to print.');
  const part=items.slice(0,60),sheet=document.createElement('canvas'),one=document.createElement('canvas');
  sheet.width=1740;sheet.height=Math.ceil(part.length/2)*380+20;const g=sheet.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,sheet.width,sheet.height);
  part.forEach((it,i)=>{drawLabel(one,it);const x=20+(i%2)*860,y=20+Math.floor(i/2)*380;g.drawImage(one,x,y);g.strokeStyle='#999';g.strokeRect(x,y,840,360)});
  if(items.length>60)toast('First 60 labels included. Filter by space for the rest.');
  await saveFile('tag labels.png',await toBlob(sheet));
}
function exportCSV(items){
  const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const rows=[['Tag','Item','Category','Centre','Space','Status','Date bought','Cost','Expected life (years)','Supplier','Receipt no','Serial no']]
    .concat(items.map(i=>[i.tag,i.name,i.type,centreOf(i.centreId).name,spaceOf(i.spaceId).name,i.status,i.bought,i.cost,i.life,i.supplier,i.receipt,i.serial]));
  saveFile('facility register '+today()+'.csv','﻿'+rows.map(r=>r.map(cell).join(',')).join('\r\n'));
}

/* ---------- views ---------- */
const PAGES={today:'Today',register:'Register',audit:'Roll call',ppm:'PPM planner',faults:'Faults',missing:'Missing',lifespan:'Lifespan',vendors:'Vendors',places:'Spaces',admin:'Admin'};
const page=()=>{const h=location.hash.slice(1);return PAGES[h]&&(h!=='admin'||isAdmin())?h:'today'};
const lifeInfo=i=>{if(!i.bought||!i.life)return null;const used=(-days(i.bought))/365.25,pct=Math.max(0,used/i.life);return{pct,used,end:addMonths(i.bought,Math.round(i.life*12)),cls:pct>=1?'bad':pct>=.8?'warn':'ok'}};
const dueText=t=>{const d=days(t.next);return d<0?`<span class="pill bad">${-d} day${d===-1?'':'s'} late</span>`:d===0?'<span class="pill warn">Due today</span>':`<span class="pill ${d<=14?'warn':'ok'}">In ${d} day${d===1?'':'s'}</span>`};
const tagBtn=i=>`<button class="tag" data-act="item" data-id="${esc(i.id)}">${esc(i.tag)}</button>`;
const empty=m=>`<p class="mute">${m}</p>`;
const head=(t,sub,btns='')=>`<div class="row between"><div><h1>${t}</h1><div class="mute">${sub}</div></div><div class="row">${btns}
${!isAdmin()?`<span class="pill">${esc(S.setup.centres[0]?.name)}</span>`:`<select id="centre" data-chg="centre" aria-label="Centre"><option value="all">All centres</option>${S.setup.centres.map(c=>`<option value="${esc(c.id)}" ${c.id===centre?'selected':''}>${esc(c.name)}</option>`).join('')}</select>`}</div></div>`;
const taskLine=t=>`<div class="line"><div><b>${esc(t.title)}</b><div class="mute">${esc(place(t))} · ${FREQ[t.every]} · ${esc(vendorName(t.vendorId))} · due ${fmt(t.next)}</div></div><div class="row">${dueText(t)}<button class="sm" data-act="done" data-id="${esc(t.id)}">Mark done</button><button class="sm" data-act="task" data-id="${esc(t.id)}">Edit</button></div></div>`;

const V={
today(){
  const items=list('items').filter(inC),tasks=list('tasks').filter(inC).sort((a,b)=>a.next.localeCompare(b.next));
  const due=tasks.filter(t=>days(t.next)<=14),faults=list('faults').filter(f=>inC(f)&&f.stage!=='Verified');
  const miss=items.filter(i=>i.status==='Missing'),old=items.filter(i=>i.status!=='Retired'&&lifeInfo(i)?.pct>=.8);
  const stat=(n,l,h,c)=>`<a class="card stat" href="#${h}"><strong class="${n?c:''}">${n}</strong>${l}</a>`;
  const spaces=S.setup.spaces.filter(inC).map(s=>{const l=expected(s.id),ok=l.filter(i=>i.status==='In use').length;return{...s,n:l.length,pct:l.length?Math.round(ok/l.length*100):null}});
  const live=items.filter(i=>i.status!=='Retired'),health=live.length?Math.round(live.filter(i=>i.status==='In use').length/live.length*100):0;
  const ring=(p,size)=>`<span class="ring" style="--p:${p??0};--s:${size}px;--c:${p===null?'var(--line)':p>=90?'#2fc493':p>=60?'var(--brass)':'#ff6b77'}"><span>${p===null?'—':p+'%'}</span></span>`;
  const hero=`<section class="hero">${ring(live.length?health:null,118)}<div><h2>${live.length?health+'% of your items are in good order':'Register your first items'}</h2><p>${tasks.filter(t=>days(t.next)<0).length} overdue maintenance job(s), ${faults.filter(f=>f.priority==='High').length} high-priority fault(s)</p><div class="row"><a class="btn brass" href="#audit">Start a roll call</a><button class="ghost" data-act="fault">Report a fault</button><button class="ghost" data-act="add">Add items</button></div></div></section>`;
  const tiles=`<h2>Your spaces</h2><div class="tiles">${spaces.map(s=>`<button class="card tile" data-act="open" data-id="${esc(s.id)}">${ring(s.pct,58)}<span><b>${esc(s.name)}</b><span class="mute">${esc(centreOf(s.centreId).name)} · ${s.n} item(s)</span></span></button>`).join('')}</div>`;
  return head('Today',new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})+' · '+items.filter(i=>i.status!=='Retired').length+' tagged items')+
  hero+`<div class="stats">${stat(due.length,'Maintenance due in 14 days','ppm','warn')}${stat(faults.length,'Open faults','faults','warn')}${stat(miss.length,'Missing items','missing','bad')}${stat(old.length,'Near or past lifespan','lifespan','warn')}</div>
  <div class="grid"><section class="card"><h2>Maintenance coming up</h2>${due.slice(0,6).map(taskLine).join('')||empty('Nothing due in the next 14 days.')}</section>
  <section class="card"><h2>Open faults</h2>${faults.slice(0,6).map(f=>`<div class="line"><div><b>${esc(f.title)}</b><div class="mute">${esc(place(f))} · ${esc(f.priority)} priority</div></div><button class="sm" data-act="fault" data-id="${esc(f.id)}">${esc(f.stage)}</button></div>`).join('')||empty('No open faults.')}</section></div>`+tiles;
},
register(){
  const spaces=S.setup.spaces.filter(s=>centre==='all'||s.centreId===centre);
  return head('Register','Every item, where it belongs and what has happened to it',`<button class="pri" data-act="add">Add items</button>`)+
  `<div class="card col"><div class="row"><input id="search" data-in="search" placeholder="Search name or tag" value="${esc(q.text)}" aria-label="Search">
  <select id="fsp" data-chg="space" aria-label="Space"><option value="">All spaces</option>${spaces.map(s=>`<option value="${esc(s.id)}" ${q.space===s.id?'selected':''}>${esc(centreOf(s.centreId).name+' · '+s.name)}</option>`).join('')}</select>
  <select id="fst" data-chg="status" aria-label="Status"><option value="">All statuses</option>${Object.keys(STATUS).map(s=>`<option ${q.status===s?'selected':''}>${s}</option>`).join('')}</select>
  <label class="row"><input type="checkbox" id="frec" data-chg="recent" ${q.recent?'checked':''}> Bought in last 90 days</label></div>
  <div class="row"><button class="sm" data-act="sheet">Download labels for this list</button><button class="sm" data-act="csv">Export to spreadsheet (CSV)</button><button class="sm" data-act="camera">Scan with camera</button><label class="btn sm">Find by photo of QR<input type="file" accept="image/*" data-chg="photo" hidden></label></div>
  <div class="scroll" id="rows">${rows()}</div></div>`;
},
audit(){
  if(!audit){
    const spaces=S.setup.spaces.filter(inC);
    const past=list('audits').filter(inC).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
    return head('Roll call','Check a space against its register. Anything not seen can be flagged missing.')+
    `<div class="grid"><section class="card"><h2>Choose a space</h2>${spaces.map(s=>`<div class="line"><div><b>${esc(s.name)}</b><div class="mute">${esc(centreOf(s.centreId).name)} · ${expected(s.id).length} items expected</div></div><button class="sm pri" data-act="start" data-id="${esc(s.id)}">Start roll call</button></div>`).join('')||empty('Add a space first.')}</section>
    <section class="card"><h2>Past roll calls</h2>${past.map(a=>`<div class="line"><div><b>${esc(spaceOf(a.spaceId).name)}</b><div class="mute">${fmt(a.date)} · ${esc(centreOf(a.centreId).name)}</div></div><span><span class="ok">${a.found} seen</span> · <span class="${a.notSeen?'bad':'mute'}">${a.notSeen} not seen</span> · ${a.strays} from elsewhere</span></div>`).join('')||empty('No roll calls yet.')}</section></div>`;
  }
  const exp=expected(audit.spaceId),seen=exp.filter(i=>audit.found.has(i.id)).length,strays=[...audit.found].map(id=>S.items[id]&&{id,...S.items[id]}).filter(i=>i&&i.spaceId!==audit.spaceId);
  return head('Roll call: '+esc(spaceOf(audit.spaceId).name),`${seen} of ${exp.length} seen`,`<button data-act="stop">Cancel</button>`)+
  `<div class="card col"><div class="bar ok"><i style="width:${exp.length?seen/exp.length*100:0}%"></i></div>
  <form data-form="scan" class="row"><input id="scan" placeholder="Scan with a handheld scanner, or type a tag" autocomplete="off" style="flex:1 1 220px" aria-label="Tag"><button class="pri">Check in</button><button type="button" data-act="camera">Scan with camera</button><label class="btn">Photo of QR<input type="file" accept="image/*" data-chg="photo" hidden></label></form>
  ${strays.length?`<div class="banner"><b>Belongs somewhere else</b>${strays.map(i=>`<div>${esc(i.tag)} · ${esc(i.name)} should be in ${esc(place(i))}</div>`).join('')}</div>`:''}
  <div>${exp.map(i=>`<label class="line"><div><b>${esc(i.name)}</b> <span class="mute">${esc(i.tag)}</span></div><input type="checkbox" id="t-${esc(i.id)}" data-chg="tick" data-id="${esc(i.id)}" ${audit.found.has(i.id)?'checked':''} aria-label="Seen"></label>`).join('')||empty('No items are registered to this space.')}</div>
  <label class="row"><input type="checkbox" id="flag" data-chg="flag" ${audit.flag?'checked':''}> Flag the ${exp.length-seen} unseen item(s) as missing</label>
  <div><button class="pri" data-act="finish">Finish and save</button></div></div>`;
},
ppm(){
  const tasks=list('tasks').filter(inC).sort((a,b)=>a.next.localeCompare(b.next));
  const start=new Date();start.setDate(1);
  const months=[...Array(12)].map((_,i)=>new Date(start.getFullYear(),start.getMonth()+i,1));
  const key=s=>s.slice(0,7),mk=d=>iso(d).slice(0,7);
  const hits=t=>{const set=new Set();let d=t.next;const end=mk(months[11]);for(let n=0;n<60&&key(d)<=end;n++){set.add(key(d));d=nextAfter(d,t.every)}return set};
  return head('PPM planner','Planned preventive maintenance for the next 12 months',`<button class="pri" data-act="task">Add schedule</button>`)+
  `<div class="card"><div class="scroll"><div class="year"><div class="n"><b>Job</b></div>${months.map(m=>`<div><b>${m.toLocaleDateString('en-GB',{month:'short'})}</b></div>`).join('')}
  ${tasks.map(t=>{const h=hits(t);return `<div class="n">${esc(t.title)}<div class="mute">${esc(centreOf(t.centreId).name)}</div></div>`+months.map((m,i)=>`<div>${i===0&&days(t.next)<0?'<span class="dot late" title="Overdue"></span>':h.has(mk(m))?'<span class="dot" title="Planned"></span>':''}</div>`).join('')}).join('')}</div></div></div>
  <section class="card"><h2>Schedules</h2>${tasks.map(taskLine).join('')||empty('Add your first schedule, such as AC servicing or generator service.')}</section>`;
},
faults(){
  const f=list('faults').filter(inC);
  return head('Faults','Follow each fault from report to verified repair',`<button class="pri" data-act="fault">Report fault</button>`)+
  `<div class="board">${STAGES.map(s=>{const l=f.filter(x=>x.stage===s);return `<div class="lane"><h3>${s} <span class="mute">${l.length}</span></h3>${l.map(x=>`<div class="card col" style="padding:11px"><b>${esc(x.title)}</b><span class="mute">${esc(place(x))}<br>${esc(vendorName(x.vendorId))} · ${fmt(x.date)}</span><div class="row between"><span class="pill ${x.priority==='High'?'bad':x.priority==='Medium'?'warn':'mute'}">${esc(x.priority)}</span><button class="sm" data-act="fault" data-id="${esc(x.id)}">Update</button></div></div>`).join('')}</div>`}).join('')}</div>`;
},
missing(){
  const m=list('items').filter(i=>inC(i)&&i.status==='Missing');
  return head('Missing','Items flagged during roll calls or by a manager')+`<section class="card">${m.map(i=>`<div class="line"><div>${tagBtn(i)} <b>${esc(i.name)}</b><div class="mute">Belongs to ${esc(place(i))} · flagged ${fmt(i.missingSince)} · ${naira(i.cost)}</div></div><button class="sm" data-act="found" data-id="${esc(i.id)}">Mark found</button></div>`).join('')||empty('No missing items.')}</section>`;
},
lifespan(){
  const all=list('items').filter(i=>inC(i)&&i.status!=='Retired'&&lifeInfo(i)).sort((a,b)=>lifeInfo(b).pct-lifeInfo(a).pct);
  const y=new Date().getFullYear(),plan=[y,y+1,y+2].map((yr,n)=>{const l=all.filter(i=>{const e=+lifeInfo(i).end.slice(0,4);return n===0?e<=yr:e===yr});return{yr,n:l.length,cost:l.reduce((s,i)=>s+(+i.cost||0),0)}});
  return head('Lifespan','Plan replacements before equipment fails')+
  `<div class="grid">${plan.map((p,n)=>`<div class="card"><div class="mute">${n===0?'Due by end of '+p.yr:'Due in '+p.yr}</div><h2>${naira(p.cost)==='—'?'₦0':naira(p.cost)}</h2><div class="mute">${p.n} item(s), at original purchase price</div></div>`).join('')}</div>
  <section class="card">${all.map(i=>{const l=lifeInfo(i);return `<div class="line"><div>${tagBtn(i)} <b>${esc(i.name)}</b><div class="mute">Bought ${fmt(i.bought)} · expected until ${fmt(l.end)}</div></div><div class="${l.cls}" style="flex:0 1 220px;min-width:140px"><div class="bar"><i style="width:${Math.min(100,l.pct*100)}%"></i></div><small>${Math.round(l.pct*100)}% of ${esc(i.life)} years used</small></div></div>`}).join('')||empty('Add a purchase date and expected life to items to track them here.')}</section>`;
},
vendors(){
  const v=list('vendors').filter(x=>!x.centreId||inC(x)).sort((a,b)=>a.trade.localeCompare(b.trade));
  return head('Vendors','Who to call, by trade',`<button class="pri" data-act="vendor">Add vendor</button>`)+
  `<div class="grid">${v.map(x=>{const d=String(x.phone).replace(/\D/g,''),wa=d.startsWith('0')?'234'+d.slice(1):d;return `<div class="card col"><span><span class="pill">${esc(x.trade)}</span> <span class="mute">${x.centreId?esc(centreOf(x.centreId).name):'All centres'}</span></span><h2>${esc(x.name)}</h2><b style="user-select:all;font-family:var(--mono)">${esc(x.phone)}</b>${x.notes?`<span class="mute">${esc(x.notes)}</span>`:''}<div class="row"><button class="sm" data-act="copy" data-id="${esc(x.id)}">Copy number</button><a class="btn sm" href="tel:${esc(d)}">Call</a><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${esc(wa)}">WhatsApp</a>${isAdmin()||x.centreId?`<button class="sm" data-act="vendor" data-id="${esc(x.id)}">Edit</button>`:''}</div></div>`}).join('')||empty('Add your plumber, electrician, AC technician and others.')}</div>`;
},
places(){
  const cs=S.setup.centres.filter(c=>centre==='all'||c.id===centre);
  return head('Spaces','Halls, classes and rooms. Their short codes are built into every tag')+
  `<div class="grid">${cs.map(c=>`<section class="card"><div class="row between"><h2>${esc(c.name)} <span class="mute">${esc(c.code)}</span></h2><button class="sm" data-act="spaceAdd" data-id="${esc(c.id)}">Add space</button></div>${S.setup.spaces.filter(s=>s.centreId===c.id).map(s=>`<div class="line"><div><b>${esc(s.name)}</b> <span class="mute">${esc(s.code)}</span></div><span class="mute">${list('items').filter(i=>i.spaceId===s.id).length} items</span></div>`).join('')||empty('No spaces yet.')}</section>`).join('')||empty('An administrator needs to add a centre first.')}</div>`;
},
admin(){
  const n=(c,col,test)=>list(col).filter(x=>x.centreId===c&&test(x)).length;
  return `<div class="row between"><div><h1>Admin</h1><div class="mute">All centres and the people who manage them</div></div><div class="row"><button data-act="orgEdit">Church code: ${esc(S.setup.org)}</button><button class="pri" data-act="centreAdd">Add centre</button></div></div>
  <section class="card"><h2>Centres</h2><div class="scroll"><table><thead><tr><th>Centre</th><th>Items</th><th>Open faults</th><th>Missing</th><th>Overdue PPM</th></tr></thead><tbody>${S.setup.centres.map(c=>`<tr><td><button class="sm" data-act="viewCentre" data-id="${esc(c.id)}">${esc(c.name)}</button></td><td>${n(c.id,'items',i=>i.status!=='Retired')}</td><td>${n(c.id,'faults',f=>f.stage!=='Verified')}</td><td>${n(c.id,'items',i=>i.status==='Missing')}</td><td>${n(c.id,'tasks',t=>days(t.next)<0)}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="card"><h2>People</h2><p class="mute">Create each login in Supabase (Authentication, then Users), then choose their centre here. A manager with no centre sees nothing.</p>${S.profiles.map(p=>`<div class="line"><div><b>${esc(p.email)}</b>${p.id===me.id?' <span class="mute">(you)</span>':''}</div><div class="row"><select id="r-${esc(p.id)}" data-chg="role" data-id="${esc(p.id)}" aria-label="Role" ${p.id===me.id?'disabled':''}><option value="manager">Facility manager</option><option value="admin" ${p.role==='admin'?'selected':''}>Administrator</option></select><select id="c-${esc(p.id)}" data-chg="assign" data-id="${esc(p.id)}" aria-label="Centre" ${p.role==='admin'?'disabled':''}><option value="">${p.role==='admin'?'All centres':'No centre'}</option>${S.setup.centres.map(c=>`<option value="${esc(c.id)}" ${p.role!=='admin'&&p.centre_id===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div></div>`).join('')}</section>`;
}};
const expected=sid=>list('items').filter(i=>i.spaceId===sid&&i.status!=='Retired');
const filtered=()=>list('items').filter(i=>inC(i)&&(!q.space||i.spaceId===q.space)&&(!q.status||i.status===q.status)&&(!q.recent||(i.bought&&days(i.bought)>=-90))&&(i.name+' '+i.tag+' '+i.type).toLowerCase().includes(q.text.toLowerCase())).sort((a,b)=>a.tag.localeCompare(b.tag));
function rows(){const l=filtered();return l.length?`<table><thead><tr><th>Tag</th><th>Item</th><th>Belongs to</th><th>Bought</th><th>Status</th></tr></thead><tbody>${l.slice(0,300).map(i=>`<tr><td>${tagBtn(i)}</td><td><b>${esc(i.name)}</b><div class="mute">${esc(i.type)}</div></td><td>${esc(place(i))}</td><td>${fmt(i.bought)}</td><td><span class="pill ${STATUS[i.status]}">${esc(i.status)}</span></td></tr>`).join('')}</tbody></table>${l.length>300?empty('Showing 300 of '+l.length+'. Search to narrow.'):''}`:empty('No items match.')}

function render(){
  if(mode==='loading')return;
  if(centre!=='all'&&!S.setup.centres.some(c=>c.id===centre))centre='all';
  const p=page(),f=document.activeElement,fid=f&&$('#view').contains(f)?f.id:'',val=f?.value;
  const counts={faults:list('faults').filter(x=>inC(x)&&x.stage!=='Verified').length,missing:list('items').filter(x=>inC(x)&&x.status==='Missing').length,ppm:list('tasks').filter(x=>inC(x)&&days(x.next)<0).length};
  $('#nav').innerHTML=`<div class="brand"><i></i>FaciliTraq</div>`+Object.entries(PAGES).filter(([k])=>k!=='admin'||isAdmin()).map(([k,v])=>`<a href="#${k}" ${k===p?'aria-current="page"':''}>${v}${counts[k]?`<b>${counts[k]}</b>`:''}</a>`).join('')+(mode==='live'?'<button data-act="password">Change password</button><button data-act="signout">Sign out</button>':'');
  const banner=mode==='sample'?`<div class="banner"><b>Demo with made-up data.</b> Nothing is saved. Add your Supabase details to config.js to start real records.</div>`:'';
  $('#view').innerHTML=banner+V[p]();
  if(fid){const el=document.getElementById(fid);if(el){el.focus();if(fid==='scan')el.value=val||''}}
}

/* ---------- dialogs ---------- */
const dlg=$('#dlg');let submit=null;
const field=(label,name,val='',attrs='')=>`<label class="f">${label}<input name="${name}" id="d-${name}" value="${esc(val)}" ${attrs}></label>`;
const pick=(label,name,opts,val)=>`<label class="f">${label}<select name="${name}" id="d-${name}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(val)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const spaceOpts=()=>S.setup.spaces.map(s=>[s.id,centreOf(s.centreId).name+' · '+s.name]);
const vendorOpts=()=>[['','No vendor'],...list('vendors').map(v=>[v.id,v.name+' ('+v.trade+')'])];
function open(title,body,onSave,extra=''){
  submit=onSave;
  dlg.innerHTML=`<form data-form="dlg" class="col"><div class="row between"><h2>${title}</h2><button type="button" data-act="close">Close</button></div>${body}<div class="row">${onSave?'<button class="pri">Save</button>':''}${extra}</div></form>`;
  if(!dlg.open)dlg.showModal();
}
const close=()=>{dlg.close();submit=null};
const removeBtn=(col,id)=>`<button type="button" data-act="remove" data-col="${col}" data-id="${esc(id)}">Delete</button>`;

function itemForm(id){
  const i=id?S.items[id]:{status:'In use',bought:today(),spaceId:q.space};
  if(!S.setup.spaces.length)return toast('Add a space under Spaces first.');
  open(id?'Edit item':'Add items',`<div class="fields">${field('Item name','name',i.name,'required maxlength="60" placeholder="Plastic chair"')}${field('Category (used in the tag)','type',i.type,'required maxlength="30" placeholder="Chair"')}${pick('Belongs to','spaceId',spaceOpts(),i.spaceId)}${id?'':field('How many','qty',1,'type="number" min="1" max="100" required')}${pick('Status','status',Object.keys(STATUS).map(s=>[s,s]),i.status)}${field('Date bought','bought',i.bought,'type="date"')}${field('Cost each (₦)','cost',i.cost,'type="number" min="0"')}${field('Expected life (years)','life',i.life,'type="number" min="0" step="0.5"')}${field('Supplier','supplier',i.supplier)}${field('Receipt number','receipt',i.receipt)}${field('Serial or model number','serial',i.serial)}</div>`,
  async d=>{
    const qty=Math.min(100,+d.qty||1);delete d.qty;d.centreId=S.setup.spaces.find(s=>s.id===d.spaceId).centreId;
    if(d.status==='Missing')d.missingSince=i.missingSince||today();
    if(id){
      let n={...S.items[id],...d};
      if(d.spaceId!==S.items[id].spaceId){const old=n.tag;const t=await newTags(d.centreId,d.spaceId,d.type,1);if(!t)return;n.oldTags=[...(n.oldTags||[]),old];n.tag=t[0];n=logged(n,'Moved to '+place(n)+'. New tag replaces '+old);toast('New tag issued. Print a new label.')}
      else n=logged(n,'Details updated');
      if(await put('items',id,n))itemView(id);
    }else{
      close();const made=await newTags(d.centreId,d.spaceId,d.type,qty);if(!made)return;
      for(let k=0;k<qty;k++){if(!await put('items',uid(),logged({...d,tag:made[k]},'Registered')))return;if(qty>5)toast(`Saving ${k+1} of ${qty}`)}
      toast(qty+' item(s) registered, from '+made[0]);
    }
  });
}
function itemView(id){
  const i=S.items[id];if(!i)return close();const l=lifeInfo(i);
  open(esc(i.name),`<canvas class="label" id="lab"></canvas><div><span class="pill ${STATUS[i.status]}">${esc(i.status)}</span> ${esc(place(i))}</div>
  <div class="mute">Bought ${fmt(i.bought)} · ${naira(i.cost)} · ${esc(i.supplier||'No supplier recorded')}${l?` · replace around ${fmt(l.end)}`:''}${i.serial?' · Serial '+esc(i.serial):''}</div>
  <div><h3>History</h3>${(i.log||[]).map(e=>`<div class="line"><div>${esc(e.text)}</div><span class="mute">${fmt(e.at)}</span></div>`).join('')||empty('No history yet.')}</div>`,null,
  `<button type="button" class="pri" data-act="dlLabel" data-id="${esc(id)}">Download label</button><button type="button" data-act="edit" data-id="${esc(id)}">Edit or move</button><button type="button" data-act="fault" data-item="${esc(id)}">Report fault</button><button type="button" data-act="${i.status==='Missing'?'found':'lost'}" data-id="${esc(id)}">${i.status==='Missing'?'Mark found':'Flag missing'}</button>${isAdmin()?removeBtn('items',id):''}`);
  drawLabel($('#lab'),{id,...i});
}
function faultForm(id,itemId){
  const f=id?S.faults[id]:{stage:'Reported',priority:'Medium',itemId:itemId||'',spaceId:itemId?S.items[itemId].spaceId:''};
  if(!S.setup.spaces.length)return toast('Add a space first.');
  open(id?'Update fault':'Report fault',`${field('What is wrong?','title',f.title,'required maxlength="100"')}<div class="fields">${pick('Item (optional)','itemId',[['','Not a tagged item'],...list('items').map(i=>[i.id,i.tag+' '+i.name])],f.itemId)}${pick('Space (if no item)','spaceId',spaceOpts(),f.spaceId)}${pick('Priority','priority',['Low','Medium','High'].map(x=>[x,x]),f.priority)}${pick('Progress','stage',STAGES.map(x=>[x,x]),f.stage)}${pick('Vendor','vendorId',vendorOpts(),f.vendorId)}${field('Repair cost (₦)','cost',f.cost,'type="number" min="0"')}</div>${field('Add a progress note','note')}${(f.notes||[]).map(n=>`<div class="mute">${fmt(n.at)}: ${esc(n.text)}</div>`).join('')}`,
  async d=>{
    const note=d.note;delete d.note;if(d.itemId)d.spaceId=S.items[d.itemId].spaceId;d.centreId=S.setup.spaces.find(s=>s.id===d.spaceId).centreId;
    const moved=d.stage!==f.stage||!id;
    const n={...f,...d,date:f.date||today(),notes:[...(f.notes||[])]};
    if(moved)n.notes.unshift({at:today(),text:'Marked '+d.stage});if(note)n.notes.unshift({at:today(),text:note});
    const key=id||uid();close();if(!await put('faults',key,n))return;
    const it=S.items[d.itemId];
    if(it&&moved&&!['Missing','Retired'].includes(it.status)){
      const others=list('faults').some(x=>x.id!==key&&x.itemId===d.itemId&&x.stage!=='Verified');
      const status=d.stage==='Verified'&&!others?'In use':d.stage==='In progress'?'Under repair':d.stage==='Fixed'?it.status:'Faulty';
      await put('items',d.itemId,logged({...it,status},`Fault "${d.title}": ${d.stage}`));
    }
    toast('Fault saved');
  },id?removeBtn('faults',id):'');
}
function taskForm(id){
  const t=id?S.tasks[id]:{every:'3m',next:today()};
  if(!S.setup.spaces.length)return toast('Add a space first.');
  const ideas=['AC servicing','Generator servicing','Fire extinguisher check','Roof and gutter inspection','Electrical safety check','Water pump and tank service','Sound system check','Fumigation'];
  open(id?'Edit schedule':'Add maintenance schedule',`${field('Job','title',t.title,'required list="ideas" maxlength="80"')}<datalist id="ideas">${ideas.map(x=>`<option value="${x}">`).join('')}</datalist><div class="fields">${pick('Where','spaceId',spaceOpts(),t.spaceId)}${pick('How often','every',Object.entries(FREQ),t.every)}${field('Next due','next',t.next,'type="date" required')}${pick('Vendor','vendorId',vendorOpts(),t.vendorId)}</div><div class="mute">Set how often from the maker's manual or your technician's advice.</div>${(t.history||[]).map(h=>`<div class="mute">Done ${fmt(h)}</div>`).join('')}`,
  async d=>{d.centreId=S.setup.spaces.find(s=>s.id===d.spaceId).centreId;close();if(await put('tasks',id||uid(),{...t,...d}))toast('Schedule saved')},id?removeBtn('tasks',id):'');
}
function vendorForm(id){
  const v=id?S.vendors[id]:{trade:TRADES[0],centreId:centre==='all'?'':centre};
  if(!isAdmin()&&!id)v.centreId=me.centre_id;
  open(id?'Edit vendor':'Add vendor',`<div class="fields">${field('Name or company','name',v.name,'required')}${pick('Trade','trade',TRADES.map(x=>[x,x]),v.trade)}${field('Phone number','phone',v.phone,'required type="tel"')}${field('Notes','notes',v.notes)}${isAdmin()?pick('Available to','centreId',[['','All centres'],...S.setup.centres.map(c=>[c.id,c.name])],v.centreId||''):''}</div>`,
  async d=>{if(!isAdmin())d.centreId=me.centre_id;close();if(await put('vendors',id||uid(),d))toast('Vendor saved')},id?removeBtn('vendors',id):'');
}
const code=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
function centreForm(){
  open('Add centre',`<div class="fields">${field('Centre name','name','','required placeholder="Yaba"')}${field('Short code','code','','required maxlength="6" placeholder="YAB"')}</div>`,
  async d=>{const c=code(d.code);if(!c||S.setup.centres.some(x=>x.code===c))return toast('Use a code no other centre has.');
    let row={id:uid(),name:d.name,code:c};
    if(mode==='live'){const{data,error}=await sb.from('centres').insert({name:d.name,code:c}).select().single();if(error)return failed(error);row=data}
    S.setup.centres.push(row);close();render();toast('Centre added')});
}
function spaceForm(cid){
  open('Add space',`<div class="fields">${field('Space name','name','','required placeholder="Children’s Church 10–12"')}${field('Short code','code','','required maxlength="6" placeholder="C1012"')}</div>`,
  async d=>{const c=code(d.code);if(!c||S.setup.spaces.some(x=>x.centreId===cid&&x.code===c))return toast('Use a code no other space in this centre has.');close();await put('spaces',uid(),{centreId:cid,name:d.name,code:c})});
}
function orgForm(){
  open('Church code',`${field('Short code used at the start of new tags','org',S.setup.org,'required maxlength="6"')}`,
  async d=>{const org=code(d.org);if(!org)return toast('Use letters or numbers.');if(mode==='live'){const{error}=await sb.from('settings').update({org}).eq('id',1);if(error)return failed(error)}S.setup.org=org;close();render()});
}
function passwordForm(){
  open('Change password',`${field('New password (at least 8 characters)','password','','type="password" required minlength="8" autocomplete="new-password"')}`,
  async d=>{const{error}=await sb.auth.updateUser({password:d.password});if(error)return toast(error.message);close();toast('Password changed')});
}
async function setProfile(id,change){
  if(mode==='live'){const{data,error}=await sb.from('profiles').update(change).eq('id',id).select('id');if(error||!data.length)return failed(error||{code:'42501'})}
  Object.assign(S.profiles.find(p=>p.id===id),change);render();toast('Saved');
}

let stream=null;
function stopCamera(){stream?.getTracks().forEach(t=>t.stop());stream=null}
dlg.addEventListener('close',()=>{stopCamera();document.body.appendChild($('#toast'))});
async function cameraScan(){
  if(!window.jsQR||!navigator.mediaDevices?.getUserMedia)return toast('Camera scanning is not available here. Type the tag.');
  open('Scan QR labels','<video id="video" playsinline muted></video><div class="mute">Hold the label steady inside the picture.</div>',null);
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})}catch(e){return toast('Allow camera access, then try again.')}
  const video=$('#video');if(!video||!dlg.open)return stopCamera();
  video.srcObject=stream;await video.play();
  const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});let last='';
  const tick=()=>{
    if(!stream)return;
    if(video.videoWidth){
      c.width=video.videoWidth;c.height=video.videoHeight;g.drawImage(video,0,0);
      const r=jsQR(g.getImageData(0,0,c.width,c.height).data,c.width,c.height);
      if(r&&r.data!==last){last=r.data;const it=findTag(r.data);
        if(!it)toast('That label is not in your records.');
        else if(page()==='audit'&&audit)checkIn(r.data);
        else{stopCamera();itemView(it.id);return}}
    }
    setTimeout(tick,200);
  };
  tick();
}

/* ---------- events ---------- */
function checkIn(text){
  const it=findTag(text);if(!it){if(/^[A-Z0-9]+(-[A-Z0-9]+){3,}$/i.test(text.trim()))toast('No item has that tag.');return false}
  if(page()==='audit'&&audit){audit.found.add(it.id);render();toast(it.spaceId===audit.spaceId?'Seen: '+it.name:'Belongs to '+place(it))}else itemView(it.id);
  return true;
}
function readPhoto(file){
  if(!file)return;if(!window.jsQR)return toast('Photo reading is unavailable. Type the tag.');
  const img=new Image(),url=URL.createObjectURL(file);
  img.onload=()=>{const k=Math.min(1,1400/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;const g=c.getContext('2d');g.drawImage(img,0,0,c.width,c.height);const r=jsQR(g.getImageData(0,0,c.width,c.height).data,c.width,c.height);URL.revokeObjectURL(url);if(!r||!checkIn(r.data))toast('No known tag found. Take a closer, sharper photo.')};
  img.onerror=()=>toast('That photo could not be opened.');img.src=url;
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const{act,id}=b.dataset;
  if(act==='close')close();
  else if(act==='camera')cameraScan();
  else if(act==='orgEdit')orgForm();
  else if(act==='password')passwordForm();
  else if(act==='signout'){await sb.auth.signOut();location.reload()}
  else if(act==='viewCentre'){centre=id;location.hash='today'}
  else if(act==='open'){q={text:'',space:id,status:'',recent:false};location.hash='register'}
  else if(act==='add')itemForm();
  else if(act==='item')itemView(id);
  else if(act==='edit')itemForm(id);
  else if(act==='fault')faultForm(id,b.dataset.item);
  else if(act==='task')taskForm(id);
  else if(act==='vendor')vendorForm(id);
  else if(act==='centreAdd')centreForm();
  else if(act==='spaceAdd')spaceForm(id);
  else if(act==='sheet')labelSheet(filtered());
  else if(act==='csv')exportCSV(filtered());
  else if(act==='dlLabel'){const c=$('#lab');saveFile(S.items[id].tag+'.png',await toBlob(c))}
  else if(act==='copy'){const n=S.vendors[id].phone;try{await navigator.clipboard.writeText(n);toast('Number copied')}catch(x){toast('Press and hold the number to copy it.')}}
  else if(act==='lost'||act==='found'){
    const lost=act==='lost';await put('items',id,logged({...S.items[id],status:lost?'Missing':'In use',missingSince:lost?today():''},lost?'Flagged missing':'Found'));
    if(dlg.open)itemView(id);toast(lost?'Flagged missing':'Marked found');
  }
  else if(act==='done'){const t=S.tasks[id];if(await put('tasks',id,{...t,history:[today(),...(t.history||[])].slice(0,24),next:nextAfter(today(),t.every)}))toast('Done. Next due '+fmt(nextAfter(today(),t.every)))}
  else if(act==='remove'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Press again to delete';return}const col=b.dataset.col;close();if(await del(col,id))toast('Deleted')}
  else if(act==='start'){const s=spaceOf(id);audit={spaceId:id,centreId:s.centreId,found:new Set(),flag:false};render()}
  else if(act==='stop'){audit=null;render()}
  else if(act==='finish'){
    const a=audit,exp=expected(a.spaceId),seen=exp.filter(i=>a.found.has(i.id)),not=exp.filter(i=>!a.found.has(i.id));
    const strays=[...a.found].filter(x=>S.items[x]&&S.items[x].spaceId!==a.spaceId);audit=null;
    await put('audits',uid(),{date:today(),spaceId:a.spaceId,centreId:a.centreId,found:seen.length,notSeen:not.length,strays:strays.length});
    if(a.flag)for(const i of not)if(i.status!=='Missing')await put('items',i.id,logged({...S.items[i.id],status:'Missing',missingSince:today()},'Not seen at roll call'));
    for(const x of [...a.found]){const it=S.items[x];if(!it)continue;const stray=strays.includes(x);if(stray||it.status==='Missing')await put('items',x,logged({...it,status:it.status==='Missing'?'In use':it.status,missingSince:''},'Seen in '+spaceOf(a.spaceId).name+' at roll call'))}
    render();toast('Roll call saved');
  }
});
document.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target.dataset.form;
  if(f==='scan'){const i=$('#scan'),v=i.value;i.value='';if(v.trim())checkIn(v.trim())}
  else if(f==='dlg'&&submit)submit(Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()])));
});
document.addEventListener('input',e=>{if(e.target.dataset.in==='search'){q.text=e.target.value;$('#rows').innerHTML=rows()}});
document.addEventListener('change',e=>{
  const t=e.target,c=t.dataset.chg;if(!c)return;
  if(c==='centre'){centre=t.value;q.space='';audit=null;try{localStorage.setItem('centre',centre)}catch(x){}}
  else if(c==='space')q.space=t.value;else if(c==='status')q.status=t.value;else if(c==='recent')q.recent=t.checked;
  else if(c==='role'){setProfile(t.dataset.id,{role:t.value,...(t.value==='admin'?{centre_id:null}:{})});return}
  else if(c==='assign'){setProfile(t.dataset.id,{centre_id:t.value||null});return}
  else if(c==='photo'){readPhoto(t.files[0]);t.value='';return}
  else if(c==='tick'){t.checked?audit.found.add(t.dataset.id):audit.found.delete(t.dataset.id)}
  else if(c==='flag')audit.flag=t.checked;
  render();
});
addEventListener('hashchange',()=>{render();scrollTo(0,0)});

/* ---------- sample + start ---------- */
function sample(){
  const t=today(),ago=m=>addMonths(t,-m);
  S.setup={org:'TCN',centres:[{id:'y',name:'Yaba',code:'YAB'},{id:'i',name:'Sample Centre 2',code:'SC2'}],spaces:[{id:'a',centreId:'y',name:'Main Auditorium',code:'AUD'},{id:'c',centreId:'y',name:'Children’s Church 10–12',code:'C1012'},{id:'g',centreId:'y',name:'Generator House',code:'GEN'},{id:'b',centreId:'i',name:'Main Auditorium',code:'AUD'}]};
  for(const c of COLS)S[c]={};
  for(const x of S.setup.spaces)S.spaces[x.id]={name:x.name,code:x.code,centreId:x.centreId};
  const add=(id,name,type,spaceId,m,cost,life,status='In use')=>{const centreId=spaceOf(spaceId).centreId;S.items[id]={name,type,spaceId,centreId,status,bought:ago(m),cost,life,tag:tagPrefix(centreId,spaceId,type)+String(localNo(tagPrefix(centreId,spaceId,type))).padStart(3,'0'),supplier:'Sample supplier',missingSince:status==='Missing'?addDays(t,-6):'',log:[{at:ago(m),text:'Registered'}]}};
  add('1','Children’s chair','Chair','c',14,12000,5);add('2','Children’s chair','Chair','c',14,12000,5);add('3','Children’s chair','Chair','c',14,12000,5,'Missing');
  add('4','Split AC unit 2HP','AC','a',80,650000,8,'Faulty');add('5','Digital mixer','Mixer','a',30,1800000,7);add('6','Projector','Projector','a',46,900000,4);
  add('7','Diesel generator','Generator','g',65,14500000,10);add('8','Fire extinguisher','Extinguisher','g',2,45000,5);add('9','Standing fan','Fan','b',20,55000,4);
  S.vendors={v1:{name:'Sample AC Services',trade:'AC technician',phone:'0800 000 0001'},v2:{name:'Sample Electricals',trade:'Electrician',phone:'0800 000 0002'},v3:{name:'Sample Plumbing',trade:'Plumber',phone:'0800 000 0003'},v4:{name:'Sample Roofing',trade:'Roofer',phone:'0800 000 0004'},v5:{name:'Sample Woodworks',trade:'Carpenter',phone:'0800 000 0005'}};
  S.tasks={t1:{title:'Generator servicing',spaceId:'g',centreId:'y',every:'1m',next:addDays(t,-3),vendorId:'v2'},t2:{title:'AC servicing',spaceId:'a',centreId:'y',every:'3m',next:addDays(t,9),vendorId:'v1'},t3:{title:'Roof and gutter inspection',spaceId:'a',centreId:'y',every:'6m',next:addDays(t,75),vendorId:'v4'}};
  S.faults={f1:{title:'AC not cooling',itemId:'4',spaceId:'a',centreId:'y',priority:'High',stage:'Assigned',vendorId:'v1',date:addDays(t,-2),notes:[]},f2:{title:'Leaking tap in washroom',spaceId:'c',centreId:'y',priority:'Medium',stage:'Reported',vendorId:'',date:t,notes:[]}};
}

/* ---------- sign in and loading ---------- */
function shell(html){$('#app').hidden=true;const g=$('#gate');g.hidden=false;g.innerHTML=`<div class="login"><div class="card col"><h1>FaciliTraq</h1>${html}</div></div>`}
function showApp(){$('#gate').hidden=true;$('#app').hidden=false;render()}
function loginScreen(){
  shell(`<p class="mute">Sign in to your centre's facility records.</p><form data-form="login" class="col"><label class="f">Email<input name="email" type="email" required autocomplete="username"></label><label class="f">Password<input name="password" type="password" required autocomplete="current-password"></label><button class="pri">Sign in</button><div class="bad" id="loginError" role="alert"></div></form><p class="mute">No account, or forgot your password? Ask your administrator.</p>`);
}
document.addEventListener('submit',async e=>{
  if(e.target.dataset.form!=='login')return;
  const f=new FormData(e.target);
  const{error}=await sb.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});
  if(error){$('#loginError').textContent=error.message;return}
  start();
});
async function allRows(table){
  const out=[];
  for(let from=0;;from+=1000){
    const{data,error}=await sb.from(table).select('*').order('id').range(from,from+999);
    if(error)throw error;
    out.push(...data);if(data.length<1000)return out;
  }
}
let lastSeen='',loading=false;
async function refresh(){
  if(loading)return;loading=true;
  try{
    const[profiles,centres,settings,records]=await Promise.all(['profiles','centres','settings','records'].map(allRows));
    const stamp=JSON.stringify([profiles,centres,settings,records.map(r=>[r.id,r.updated_at])]);
    const mine=profiles.find(p=>p.id===me.id);
    if(!mine||(mine.role!=='admin'&&!mine.centre_id)){
      lastSeen='';shell(`<p>Your account is ready, but no centre has been assigned to it yet. Ask your administrator, then try again.</p><button class="pri" data-act="retry">Try again</button><button data-act="signout">Sign out</button>`);return;
    }
    if(stamp===lastSeen&&!$('#app').hidden)return;
    lastSeen=stamp;me=mine;
    S.profiles=profiles.sort((a,b)=>String(a.email).localeCompare(b.email));
    S.setup={org:settings[0]?.org||'ORG',centres:centres.sort((a,b)=>a.name.localeCompare(b.name)),spaces:[]};
    for(const c of COLS)S[c]={};
    for(const r of records)if(S[r.col])S[r.col][r.id]=r.data;
    syncSpaces();
    if(!isAdmin())centre=me.centre_id;
    showApp();
  }catch(e){
    console.error(e);
    if($('#app').hidden)shell(`<p>Your records could not be loaded. Check your internet connection.</p><button class="pri" data-act="retry">Try again</button><button data-act="signout">Sign out</button>`);
    else toast('Could not refresh. You may be offline.');
  }finally{loading=false}
}
document.addEventListener('click',e=>{if(e.target.closest('[data-act="retry"]'))refresh()});
async function start(){
  const cfg=window.STEWARD_CONFIG||{};
  if(!cfg.url||!cfg.key){mode='sample';sample();me={id:'demo',role:'admin'};S.profiles=[{id:'demo',email:'admin@example.com',role:'admin'},{id:'m1',email:'manager@example.com',role:'manager',centre_id:'y'}];showApp();return}
  if(!window.supabase)return shell('<p>The app could not finish loading. Check your internet connection and reload.</p>');
  sb=sb||window.supabase.createClient(cfg.url,cfg.key);
  const{data}=await sb.auth.getSession();
  if(!data.session)return loginScreen();
  me={id:data.session.user.id};mode='live';
  shell('<p class="mute">Loading your records…</p>');
  await refresh();
}
const quiet=()=>mode==='live'&&me&&document.visibilityState==='visible'&&!dlg.open&&!audit&&!$('#app').hidden&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
setInterval(()=>{if(quiet())refresh()},60000);
document.addEventListener('visibilitychange',()=>{if(quiet())refresh()});
start();
