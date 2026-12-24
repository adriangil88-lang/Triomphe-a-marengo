
(function(){
'use strict';
const D=window.TAMDATA, Game=window.TAMGame, {AI}=window.TAMAI, OPP=Game.OPP, SN=Game.SIDE_NAME, TIMES=Game.TIMES;
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const el=(n,a,p)=>{const e=document.createElementNS(NS,n);for(const k in a||{})e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e;};
const TN={I:'Infantería',C:'Caballería',A:'Artillería'};
/* v12: localStorage + IndexedDB mirror (iOS may purge one but rarely both) */
const idb={db:null,open(){return new Promise(res=>{try{const r=indexedDB.open('tam-mirror',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{idb.db=r.result;res(idb.db)};r.onerror=()=>res(null);}catch(e){res(null);}});},
  put(k,v){try{if(!idb.db)return;const tx=idb.db.transaction('kv','readwrite');if(v==null)tx.objectStore('kv').delete(k);else tx.objectStore('kv').put(v,k);}catch(e){}},
  all(){return new Promise(res=>{try{if(!idb.db)return res({});const o={},tx=idb.db.transaction('kv','readonly'),rq=tx.objectStore('kv').openCursor();rq.onsuccess=()=>{const c=rq.result;if(c){o[c.key]=c.value;c.continue();}else res(o);};rq.onerror=()=>res({});}catch(e){res({});}});}};
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}idb.put(k,v);}};
function backupData(){const o={app:'tam',v:1,t:Date.now(),data:{}};try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.indexOf('tam.')===0)o.data[k]=localStorage.getItem(k);}}catch(e){}return o;}
function backupExport(){try{const b=new Blob([JSON.stringify(backupData())],{type:'application/json'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download='marengo-copia-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('Copia de seguridad generada',3000);}catch(e){toast('No se pudo generar la copia: '+e.message,4000);}}
function backupImport(){const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{try{const f=i.files[0];if(!f)return;const o=JSON.parse(await f.text());if(!o||o.app!=='tam'||!o.data)throw new Error('Archivo no válido');let n=0;for(const k in o.data){if(k.indexOf('tam.')!==0)continue;store.set(k,o.data[k]);n++;}toast(n+' datos restaurados. Recargando…',2000);setTimeout(()=>location.reload(),900);}catch(e){toast('No se pudo importar: '+e.message,4500);}};i.click();}
(async()=>{try{await idb.open();
  const miss=!store.get('tam.tuto')&&!store.get('tam.slots')&&!store.get('tam.P2')&&!store.get('tam.save')&&!store.get('tam.cfg');
  const all=await idb.all();
  if(miss&&Object.keys(all).length&&!sessionStorage.getItem('tam.rest')){try{sessionStorage.setItem('tam.rest','1');}catch(e){}for(const k in all)try{localStorage.setItem(k,all[k]);}catch(e){}location.reload();return;}
  if(!miss){for(const k of ['tam.cfg','tam.tuto','tam.P2','tam.save','tam.slots']){const v=store.get(k);if(v!=null&&all[k]!==v)idb.put(k,v);}}
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
}catch(e){}})();
let v3=null,is3=false,showEast=false,g=null,H='A',ai=null,sel=[],mode='idle',focus=null,dests=[],qd=[],busy=false,undoStack=[],view={x:0,y:0,k:0.15},limpioOn=false,lastEv=null;
const cfg=Object.assign({tema:'',vel:'1',niv:'medium',vista:'3d',cal:'auto',nombres:false,avisos:true,revelar:false,solo:false,rv:'1',cam:true,aprende:true,conf:false,autotrain:false},(()=>{try{return JSON.parse(store.get('tam.cfg')||'{}')}catch(e){return{}}})());
if(!['easy','medium','hard'].includes(cfg.niv))cfg.niv='medium';
function lz3d(){/* v12: three.js + 3D view are parsed only when the 3D view is first needed */
  if(window.THREE&&window.TAM3D)return true;
  try{const run=(id,pre)=>{const t=document.getElementById(id);if(!t)return;const e=document.createElement('script');e.text=(pre||'')+t.textContent;document.head.appendChild(e);e.remove();};
    if(!window.THREE)run('lz-three');if(!window.TAM3D)run('lz-view3d');if(!window.TAMA3)run('lz-a3','window.TAMA3=');return !!(window.THREE&&window.TAM3D);}catch(e){console.error(e);return false;}}
function platDetect(){const coarse=matchMedia('(pointer:coarse)').matches,mn=Math.min(screen.width||innerWidth,screen.height||innerHeight);return coarse&&mn<600?'phone':coarse?'tablet':'pc';}
const PLAT=platDetect();document.documentElement.setAttribute('data-plat',PLAT);
function saveCfg(){store.set('tam.cfg',JSON.stringify(cfg));}
function applyTheme(){if(cfg.tema)document.documentElement.setAttribute('data-theme',cfg.tema);else document.documentElement.removeAttribute('data-theme');}

/* ---------- toasts / tip ---------- */
function toast(t,ms){const c=$('toasts');const d=document.createElement('div');d.className='toast';d.textContent=t;c.appendChild(d);while(c.children.length>3)c.removeChild(c.firstChild);setTimeout(()=>{d.classList.add('out');setTimeout(()=>d.remove(),450);},ms||2400);}
function tip(html,x,y){const t=$('tip');if(!html){t.hidden=true;return;}t.innerHTML=html;t.hidden=false;t.style.left=Math.min(innerWidth-270,x+14)+'px';t.style.top=(y+14)+'px';}

/* ---------- board ---------- */
const svg=$('svg');let gView,gLoc,gHi,gPc,gLb;
function buildBoard(){
  svg.innerHTML='';gView=el('g',{},svg);
  el('image',{x:0,y:0,width:D.w,height:D.h,href:'data:image/jpeg;base64,'+window.TAMBOARD},gView);
  gLoc=el('g',{},gView);gHi=el('g',{},gView);gLb=el('g',{'pointer-events':'none'},gView);gPc=el('g',{id:'gPc'},gView);gTr=el('g',{id:'gTr','pointer-events':'none'},gView);
  for(const l of D.locales){
    el('polygon',{points:l.poly.map(q=>q.join(',')).join(' '),fill:'rgba(0,0,0,0)','data-loc':l.id},gLoc);
    const t=el('text',{x:l.ax,y:l.ay-(l.r||40)*0.9,'text-anchor':'middle',class:'lbl'},gLb);t.textContent=l.id;
  }
  fit();
}
function applyView(){gView.setAttribute('transform',`translate(${view.x},${view.y}) scale(${view.k})`);if(gTr&&trails.length)drawTrails2d();gLb.style.display=(cfg.nombres||view.k>0.3)?'':'none';}
function fit(){if(is3&&v3)return orient(false);const r=svg.getBoundingClientRect();if(!r.width)return;const k=Math.min(r.width/D.w,r.height/D.h);view.k=k;view.x=(r.width-D.w*k)/2;view.y=(r.height-D.h*k)/2;applyView();}
function zoomAt(f,cx,cy){if(is3&&v3)return v3.zoom(f);const r=svg.getBoundingClientRect();cx=cx==null?r.width/2:cx;cy=cy==null?r.height/2:cy;const nk=Math.max(0.08,Math.min(2.2,view.k*f));const real=nk/view.k;view.x=cx-(cx-view.x)*real;view.y=cy-(cy-view.y)*real;view.k=nk;applyView();}
let anim=0;
function centerOn(x,y,k,ms){if(is3&&v3)return v3.centerOn(x,y,k,ms);const r=svg.getBoundingClientRect();const nk=k||Math.max(view.k,0.5);const tx=r.width/2-x*nk,ty=r.height/2-y*nk;const s0={x:view.x,y:view.y,k:view.k},t0=performance.now();const id=++anim;
  const step=t=>{if(id!==anim)return;const u=Math.min(1,(t-t0)/(ms||380)),e=1-Math.pow(1-u,3);view.x=s0.x+(tx-s0.x)*e;view.y=s0.y+(ty-s0.y)*e;view.k=s0.k+(nk-s0.k)*e;applyView();if(u<1)requestAnimationFrame(step);};requestAnimationFrame(step);}
(function(){const ptrs=new Map();let start=null,moved=false,pinch=null,lastObjTap=0;
svg.addEventListener('pointerdown',e=>{anim++;svg.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});if(ptrs.size===1){start={x:e.clientX,y:e.clientY,vx:view.x,vy:view.y};moved=false;}if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),k:view.k,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,vx:view.x,vy:view.y};moved=true;}});
svg.addEventListener('pointermove',e=>{
 if(!ptrs.has(e.pointerId)){if(e.pointerType==='mouse')hover(e);return;}
 ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});const r=svg.getBoundingClientRect();
 if(ptrs.size===2&&pinch){const [a,b]=[...ptrs.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);const nk=Math.max(0.08,Math.min(2.2,pinch.k*d/pinch.d));const cx=(a.x+b.x)/2-r.left,cy=(a.y+b.y)/2-r.top;const pcx=pinch.cx-r.left,pcy=pinch.cy-r.top;const real=nk/pinch.k;view.k=nk;view.x=cx-(pcx-pinch.vx)*real;view.y=cy-(pcy-pinch.vy)*real;applyView();return;}
 if(ptrs.size===1&&start){const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.hypot(dx,dy)>6)moved=true;if(moved){view.x=start.vx+dx;view.y=start.vy+dy;applyView();}}});
const up=e=>{const was=ptrs.has(e.pointerId);ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;if(was&&ptrs.size===1){const q=[...ptrs.values()][0];start={x:q.x,y:q.y,vx:view.x,vy:view.y};moved=true;}if(was&&ptrs.size===0&&start&&!moved){const tt=document.elementFromPoint(e.clientX,e.clientY);lastObjTap=tt&&tt.closest&&tt.closest('[data-pid],[data-loc]')?performance.now():0;onTap(tt);}if(ptrs.size===0)start=null;};
svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;if(ptrs.size===1){const q=[...ptrs.values()][0];start={x:q.x,y:q.y,vx:view.x,vy:view.y};moved=true;}if(!ptrs.size)start=null;});
svg.addEventListener('dblclick',e=>{const ht=document.elementFromPoint(e.clientX,e.clientY);if((ht&&ht.closest&&ht.closest('[data-pid],[data-loc]'))||(lastObjTap&&performance.now()-lastObjTap<700))return;const r=svg.getBoundingClientRect();zoomAt(1.8,e.clientX-r.left,e.clientY-r.top);});
svg.addEventListener('pointerleave',()=>tip(null));
svg.addEventListener('wheel',e=>{e.preventDefault();const r=svg.getBoundingClientRect();zoomAt(e.deltaY<0?1.2:1/1.2,e.clientX-r.left,e.clientY-r.top);},{passive:false});
})();
window.addEventListener('resize',()=>{if(gView)applyView();});
function hover3(h,x,y){if(!g||!h)return tip(null);if(h.kind==='piece'){const p=g.P(h.id);if(p&&!p.dead){const mine=p.side===H||reveal()||p.rev;tip(`<b>${SN[p.side]}</b> · ${mine?TN[p.t]+' '+p.s+'/'+p.max:'pieza oculta'}${p.side==='F'&&!p.org&&mine?' · desorganizada':''}`,x,y);return;}}if(h.kind==='loc'){const l=g.d.loc[h.id];tip(`Locale ${h.id} · capacidad ${l.cap}${l.east?' · este de la línea':''}`,x,y);return;}tip(null);}
function hover(e){if(!g)return;const t=document.elementFromPoint(e.clientX,e.clientY);const pe=t&&t.closest&&t.closest('[data-pid]');if(pe){const p=g.P(+pe.getAttribute('data-pid'));if(p&&!p.dead){const mine=p.side===H||reveal()||p.rev;tip(`<b>${SN[p.side]}</b> · ${mine?TN[p.t]+' '+p.s+'/'+p.max:'pieza oculta'}${p.side==='F'&&!p.org&&mine?' · desorganizada':''}<br>Locale ${p.loc}${p.pos?' · aprox. '+p.pos:' · reserva'}`,e.clientX,e.clientY);return;}}
 const le=t&&t.closest&&t.closest('[data-loc]');if(le){const id=+le.getAttribute('data-loc');const l=g.d.loc[id];tip(`Locale ${id} · capacidad ${l.cap}${l.east?' · este de la línea':''}`,e.clientX,e.clientY);}else tip(null);}

/* ---------- pieces ---------- */
const PW=62,PH=44;
function slotPos(loc,pos,idx,n){
  const l=g.d.loc[loc];
  if(pos==null){const row=Math.floor(idx/3),col=idx%3;const inRow=Math.min(3,n-row*3);return{x:l.ax+(col-(inRow-1)/2)*(PW+4),y:l.ay+8+row*(PH+4)};}
  const a=g.d.app[pos];const s=a.a===loc?1:-1;const off=66;
  return{x:a.x+a.nx*s*off,y:a.y+a.ny*s*off};
}
function seen(p){return p.side===H||reveal()||p.rev;}
const SPR=window.TAMSPR,SC=1.35;
function dims(side){return side==='F'?{w:112*SC,h:19*SC}:{w:19*SC,h:112*SC};}
function sprKey(p,vis){const pre=p.side==='F'?'FR':'AU';if(!vis)return pre+'back';const k={I:'INF',C:'CAV',A:'ART'}[p.t];return pre+k+Math.min(p.s,p.t==='I'?3:p.t==='C'?2:1);}
function layout(loc,pos,ps){
  const n=ps.length,side=ps[0].side,d=dims(side);
  if(pos==null){const l=g.d.loc[loc];const cols=side==='F'?(n<=2?1:n<=6?2:3):Math.min(n,8);const cw=d.w+6,ch=d.h+4,rows=Math.ceil(n/cols);
    return ps.map((p,i)=>{const r=Math.floor(i/cols),c=i%cols;const inRow=Math.min(cols,n-r*cols);return{x:l.ax+(c-(inRow-1)/2)*cw,y:l.ay+(r-(rows-1)/2)*ch};});}
  const a=g.d.app[pos];const s=a.a===loc?1:-1;const off=66;const tx=-a.ny,ty=a.nx;const ext=Math.abs(tx)*d.w+Math.abs(ty)*d.h+4;
  return ps.map((p,i)=>{const c=(i-(n-1)/2)*ext;return{x:a.x+a.nx*s*off+tx*c,y:a.y+a.ny*s*off+ty*c};});
}
function drawPieces(){drawPieces2d();if(is3&&v3)v3.update();}
function drawPieces2d(){
  gPc.innerHTML='';const groups={};const newPts={},anims=[],slide=slideDur();
  for(const p of g.onMap()){const k=p.loc+'|'+(p.pos==null?'':p.pos);(groups[k]=groups[k]||[]).push(p);}
  for(const k in groups){
    const ps=groups[k].sort((a,b)=>a.id-b.id);const [loc,pos]=k.split('|');const pts=layout(+loc,pos===''?null:pos,ps);
    ps.forEach((p,i)=>{
      const pt=pts[i],vis=seen(p),d=dims(p.side);
      const old=lastPts[p.id];const grp=el('g',{'data-pid':p.id,class:'pc'+p.side,style:'cursor:pointer',opacity:g.T&&g.T.acted[p.id]&&p.side===g.T.side?.6:1},gPc);newPts[p.id]={x:pt.x,y:pt.y};
      if(slide>0&&old&&(Math.abs(old.x-pt.x)>2||Math.abs(old.y-pt.y)>2)){grp.style.transform=`translate(${old.x}px,${old.y}px)`;anims.push([grp,pt]);}else grp.style.transform=`translate(${pt.x}px,${pt.y}px)`;
      if(trShow&&!limpioOn&&hlPid.has(p.id)){el('rect',{x:-d.w/2-6,y:-d.h/2-6,width:d.w+12,height:d.h+12,rx:6,fill:'none',stroke:p.side==='A'?'#ff5a4d':'#4db3ff','stroke-width':5,'stroke-dasharray':'12 6'},grp);}
      el('rect',{x:-d.w/2-8,y:-d.h/2-8,width:d.w+16,height:d.h+16,fill:'rgba(0,0,0,0.001)'},grp);
      el('rect',{x:-d.w/2-2,y:-d.h/2-2,width:d.w+4,height:d.h+4,rx:3,fill:'#000','fill-opacity':.35},grp);
      el('image',{x:-d.w/2,y:-d.h/2,width:d.w,height:d.h,href:SPR[sprKey(p,vis)],preserveAspectRatio:'none'},grp);
      if(sel.includes(p.id))el('rect',{x:-d.w/2-5,y:-d.h/2-5,width:d.w+10,height:d.h+10,rx:5,fill:'none',stroke:'#ffd34d','stroke-width':5},grp);
      if(p.side==='F'&&!p.org&&vis){const dw=44;el('image',{x:-d.w/2-4,y:-dw/2,width:dw,height:dw,href:SPR.dis},grp);}
      if(p.bomb&&p.side===H)el('image',{x:d.w/2-24,y:-d.h/2-14,width:28,height:28,href:SPR.i_bomb},grp);
    });
  }
  finishSlide(newPts,anims,slide);
}
function drawHi(){drawHi2d();if(is3&&v3)v3.update();}
function drawHi2d(){
  gHi.innerHTML='';drawTrails2d();coachPulse();
  for(const d of dests){let x,y;if(d.pos!=null){const pt=slotPos(d.loc,d.pos,0,1);x=pt.x;y=pt.y;}else{const l=g.d.loc[d.loc];x=l.ax;y=l.ay;}
    el('circle',{cx:x,cy:y,r:d.pos!=null?34:(g.d.loc[d.loc].r||40)+14,fill:'#e0a21b','fill-opacity':.8,stroke:'#fff','stroke-width':5,class:'dest','data-dest':d.idx},gHi);}
  if(mode!=='dest')for(const d of qd){let x,y;if(d.pos!=null){const pt=slotPos(d.loc,d.pos,0,1);x=pt.x;y=pt.y;}else{const l=g.d.loc[d.loc];x=l.ax;y=l.ay;}
    const atk=d.tag[0]==='⚔';el('circle',{cx:x,cy:y,r:d.pos!=null?30:(g.d.loc[d.loc].r||40)+10,fill:atk?'#d9423a':'#e0a21b','fill-opacity':.55,stroke:'#fff','stroke-width':5,'stroke-dasharray':atk?'12 6':'none',class:'dest qd','data-dest':d.idx},gHi);
    const t=el('text',{x:x,y:y+9,'text-anchor':'middle',class:'lbl','font-size':46,'stroke-width':6,'pointer-events':'none'},gHi);t.textContent=d.tag;}
  if(showEast)for(const l of D.locales)if(l.east)el('polygon',{points:l.poly.map(q=>q.join(',')).join(' '),fill:'rgba(255,215,0,.16)',stroke:'#e0a21b','stroke-width':3,'stroke-dasharray':'14 8','pointer-events':'none'},gHi);
  if(focus!=null){const l=g.d.loc[focus];el('polygon',{points:l.poly.map(q=>q.join(',')).join(' '),fill:'rgba(255,211,77,.14)',stroke:'#ffd34d','stroke-width':5,'pointer-events':'none'},gHi);
    const cnt=[g.at(focus,undefined,'A').length,g.at(focus,undefined,'F').length];const t=el('text',{x:l.ax,y:l.ay+(l.r||40)+34,'text-anchor':'middle',class:'lbl','font-size':26,'pointer-events':'none'},gHi);t.textContent=`${Math.max(...cnt)}/${l.cap}`;
    if(view.k>0.22)for(const a of g.d.adj[focus]){
      const ap=g.d.app[a.key],pt=slotPos(focus,a.key),en=g.occ(a.to,OPP(H)),fr=g.occ(a.to,H);
      const col=en?'rgba(217,60,50,.75)':fr?'rgba(60,140,220,.6)':'rgba(255,255,255,.5)';
      el('circle',{cx:pt.x,cy:pt.y,r:ap.wide?26:18,fill:col,stroke:'#fff','stroke-width':ap.wide?6:3,'stroke-dasharray':'6 4','pointer-events':'none'},gHi);
      const tt=el('text',{x:pt.x,y:pt.y+6,'text-anchor':'middle',class:'lbl','font-size':16,'stroke-width':3,'pointer-events':'none'},gHi);tt.textContent=a.key;
      if(en){const l2=g.d.loc[a.to];el('polygon',{points:l2.poly.map(q=>q.join(',')).join(' '),fill:'rgba(217,60,50,.18)',stroke:'#d9423a','stroke-width':4,'pointer-events':'none'},gHi);}
    }}
}

/* ---------- panels ---------- */
function blk(p){const v=seen(p);return `<span class="blk ${v?p.side:'hid '+p.side} ${p.side==='F'&&!p.org&&v?'dis':''}">${v?p.t+p.s:'?'}</span>`;}
function chip(p,extra){return `<span class="chip2 ${sel.includes(p.id)?'on':''} ${p.side===H?'':'dim'} ${g.T.acted[p.id]&&p.side===g.T.side?'used':''}" data-pid="${p.id}">${blk(p)}${extra||''}</span>`;}
function bar(){
  const T=g.T,b=$('barra');b.hidden=false;
  b.className=T.side+(T.side===H&&!busy&&!g.s.over?' yo':'');
  const pips=[0,1,2].map(i=>`<span class="pip ${i<T.cmds?'':'off'}"></span>`).join('');
  $('bchip').innerHTML=`<b>${TIMES[Math.min(g.s.round,15)]}</b> · Turno ${SN[T.side]} <span class="pips" title="Órdenes restantes">${pips}</span> <span class="lmor">· Moral ${g.morale('A')}–${g.morale('F')}</span>`;
  let m;
  if(g.s.over)m=g.s.over.why;
  else if(online&&T.side!==H)m=online.lost?'Conexión perdida. <button class="sec" style="min-height:30px;padding:2px 10px" onclick="TAM.olReconnect()">Reconectar</button>':'Turno de tu rival ('+SN[T.side]+')…';
  else if(busy&&T.side!==H)m='<span class="spin"></span>La IA ('+SN[T.side]+') está jugando…';
  else if(busy)m='<span class="spin"></span>Resolviendo…';
  else if(mode==='dest')m='Elige el destino en el mapa o en la lista.';
  else if(sel.length)m='Elige una acción para la selección.';
  else m=`Tu turno (${SN[H]}): quedan ${T.cmds} orden(es). Toca una pieza o un locale.`;
  $('msg').innerHTML=m;
  $('bfin').disabled=busy||g.s.over||T.side!==H;$('bundo').disabled=busy||!undoStack.length||T.side!==H;$('bundo').textContent=(undoLock&&!undoStack.length)?'↶ Bloqueado':'↶ Deshacer';$('bundo').title=undoLock?'Deshacer: solo hasta el punto en que el rival respondió con decisiones aleatorias (U)':'Deshacer (U)';$('brep').disabled=busy||!lastAI||lastAI.frames.length<2;$('bundo').hidden=!!online;$('brep').hidden=!!online;hudMeasure();
}
function side(s){
  const c=Object.values(g.s.com[s]).reduce((a,b)=>a+b,0);let prog=0;for(const r in g.s.track[s])if(+r>g.s.round||(+r===g.s.round&&g.s.side!==s))prog+=g.s.track[s][r];
  const onmap=g.onMap(s),res=g.live().filter(p=>p.side===s&&p.loc==null);
  const n=(s===H)?`${onmap.reduce((a,p)=>a+p.s,0)} bloques-fuerza`:`${onmap.length} piezas`;
  return `<div class="jug ${s} ${g.T.side===s?'act':''}"><b><img src="${SPR['f_'+s]}" alt="">${SN[s]}${s===H?' (tú)':' (IA)'}</b><span class="n">${g.morale(s)}</span> moral<br>libre ${g.s.unc[s]} · comprom. ${c}<br>programada ${prog}<br>${onmap.length} en mapa · ${res.length} fuera<br><span class="small">${n}</span></div>`;
}
function panels(){
  $('jugs').innerHTML=side('A')+side('F');
  const tr=$('track');tr.innerHTML='';
  const marks={5:'Tortona',10:'Novi',11:'Sale',1:'Art. Aus.'};
  for(let i=0;i<16;i++){const e=document.createElement('i');e.className=i===g.s.round?'now':(i<g.s.round?'past':'');e.innerHTML=TIMES[i].replace(':00 ','').replace('AM','a').replace('PM','p')+(marks[i]?`<u>${marks[i]}</u>`:'');tr.appendChild(e);}
  $('trinfo').textContent=`Fin de la batalla a las 9 PM (ronda 15). Austria gana por 3+ piezas al este de la línea o por desmoralización.`;
  const my=g.live().filter(p=>p.side===H&&p.hold);
  $('refs').innerHTML=my.length?my.map(p=>{const hs=Game.HOLD[p.hold],can=g.s.round>=hs.round;return `<span class="chip2 ${sel.includes(p.id)?'on':''} ${can?'':'dim'}" data-pid="${p.id}">${blk(p)} <span class="small">${hs.name}</span></span>`;}).join(''):'Ninguno.';
  const z=$('zona');
  if(focus==null)z.textContent='Pulsa un locale del mapa.';
  else{const l=g.d.loc[focus];const here=g.at(focus);const res=here.filter(p=>p.pos==null),ap={};here.filter(p=>p.pos!=null).forEach(p=>(ap[p.pos]=ap[p.pos]||[]).push(p));
    let h=`<b>Locale ${focus}</b> · capacidad ${l.cap}${l.east?' · al este de la línea de objetivo':''}<br>`;
    h+=`Reserva: ${res.length?res.map(p=>chip(p)).join(''):'vacía'}`;
    for(const k in ap)h+=`<br>Aprox. ${k}${g.d.app[k].wide?' (ancha)':' (estrecha)'}: ${ap[k].map(p=>chip(p)).join('')}`;
    z.innerHTML=h;}
  z.querySelectorAll('[data-pid]').forEach(e=>e.onclick=()=>dtap('p'+e.dataset.pid)?showCard(+e.dataset.pid):pickPiece(+e.dataset.pid));
  $('refs').querySelectorAll('[data-pid]').forEach(e=>e.onclick=()=>dtap('p'+e.dataset.pid)?showCard(+e.dataset.pid):pickPiece(+e.dataset.pid));
}
function actionsPanel(){
  const A=$('acciones');curActs=[];
  if(g.s.over){A.innerHTML=`<div><b>${g.s.over.why}</b></div><div class="fila"><button class="hi" onclick="TAM.nueva()">Nueva partida</button></div>`;return;}
  if(busy||g.T.side!==H){A.innerHTML='<div class="hint">Espera…</div>';return;}
  if(mode==='dest')return;
  let h='';
  if(sel.length){const ps=sel.map(i=>g.P(i));h+=`<div class="hint">Seleccionadas: ${ps.map(p=>blk(p)).join(' ')} ${ps[0].loc!=null?`· locale ${ps[0].loc}${ps[0].pos?' · aprox. '+ps[0].pos:' · reserva'}`:'· refuerzo'}</div><div id="acts" class="acc"></div>`;}
  else h+='<div class="hint">Selecciona 1–3 piezas del mismo sitio para ver sus acciones. Las marchas por carretera principal son gratis.</div>';
  const err=g.canEndTurn();if(err)h+=`<div class="hint" style="color:var(--gb)">${err}</div>`;
  A.innerHTML=h;
  if(sel.length)buildActions();
  refreshLand();
}
function render(){if(!g)return;sheetMeasure();quickBuild();setTimeout(coachRender,0);if(g.s.over&&!learned&&!replaying){learned=true;aprende();if(cfg.autotrain&&!online&&!training)setTimeout(()=>{toast('La IA entrena 45 s en segundo plano…',2500);entrena(45000,true);},2500);}drawPieces();drawHi();bar();panels();actionsPanel();logView();}
function logView(){
  const b=$('log');if(!b||$('diario').hidden)return;b.className=cfg.solo?'solo':'';b.innerHTML='';let last=-1;
  for(const l of g.s.log){if(l.n!==last){last=l.n;const d=document.createElement('div');d.className='sep';d.textContent=`${TIMES[Math.min(l.r,15)]} — ${SN[l.side]}`;b.appendChild(d);}const d=document.createElement('div');d.className=l.side+(/^(Continuación|Limpieza|Líderes|Resultado|Ataque bloqueado|El atacante|Defensa|Contraataque)/.test(l.t)?' sub':'');d.textContent=l.t;b.appendChild(d);}
  b.scrollTop=b.scrollHeight;
}

/* ---------- selection & actions ---------- */
function pickPiece(id){
  const p=g.P(id);if(!p||p.dead)return;
  if(g.T.side!==H||busy){focus=p.loc;render();return;}
  if(p.side!==H){focus=p.loc;sel=[];dests=[];mode='idle';render();return;}
  const first=sel.length?g.P(sel[0]):null;
  if(first&&first.loc===p.loc&&first.pos===p.pos&&p.loc!=null){const i=sel.indexOf(id);if(i>=0)sel.splice(i,1);else if(sel.length<3)sel.push(id);}else sel=[id];
  focus=p.loc;mode='idle';dests=[];if(isPort()&&sheetTab!=='acc')sheetTabSet('acc');sfx('select');render();autoView(p.loc);
}
function autoView(loc){if(loc!=null&&view.k<0.3){const l=g.d.loc[loc];centerOn(l.ax,l.ay,0.5);}}
function onTap3(h){
  if(!g||!h)return;
  if(h.kind==='piece'&&dtap('p'+h.id))return showCard(h.id);
  if(h.kind==='loc'&&!curD().some(x=>x.loc===h.id&&x.pos==null)&&dtap('l'+h.id))return showLoc(h.id);
  if(busy)return;
  if(h.kind==='dest'&&curD().length){const d=curD()[h.id];if(d)return d.run();}
  if(h.kind==='piece')return pickPiece(h.id);
  if(h.kind==='loc'){const id=h.id;{const d=curD().find(x=>x.loc===id&&x.pos==null);if(d)return d.run();}focus=id;sel=[];dests=[];mode='idle';render();}
}
function onTap(t){
  if(!g)return;
  const pe=t&&t.closest&&t.closest('[data-pid]'),de=t&&t.closest&&t.closest('[data-dest]'),le=t&&t.closest&&t.closest('[data-loc]');
  if(!de&&pe&&dtap('p'+pe.getAttribute('data-pid')))return showCard(+pe.getAttribute('data-pid'));
  if(!de&&!pe&&le&&!curD().some(x=>x.loc===+le.getAttribute('data-loc')&&x.pos==null)&&dtap('l'+le.getAttribute('data-loc')))return showLoc(+le.getAttribute('data-loc'));
  if(busy)return;
  if(de&&curD().length){const d=curD()[+de.getAttribute('data-dest')];if(d)return d.run();}
  if(pe)return pickPiece(+pe.getAttribute('data-pid'));
  if(le){const id=+le.getAttribute('data-loc');{const d=curD().find(x=>x.loc===id&&x.pos==null);if(d)return d.run();}focus=id;sel=[];dests=[];mode='idle';render();autoView(id);}
}
function snap(){if(online)return;undoStack.push(JSON.stringify(g.s));if(undoStack.length>40)undoStack.shift();}
function undo(){if(busy||!undoStack.length||g.T.side!==H)return;g.s=JSON.parse(undoStack.pop());sel=[];dests=[];mode='idle';render();save();toast('Acción deshecha');}
async function run(fn){
  if(busy)return;busy=true;snap();render();const r0=ai?(ai.nRand||0):0;let okRun=true;const lg0=g.s.log.length;
  try{const r=await fn();if(r&&r.ok===false){okRun=false;undoStack.pop();toast(r.err||'No permitido');}}
  catch(e){okRun=false;console.error(e);undoStack.pop();toast('Error: '+e.message);}
  if(okRun&&ai&&(ai.nRand||0)>r0){undoStack=[];undoLock=true;toast('El rival ha respondido con decisiones aleatorias: ya no se pueden deshacer tus acciones anteriores de este turno.',5500);}
  if(okRun)window.__coachDid=true;
  if(okRun)try{await combatShow(lg0);}catch(e){console.error(e);}
  busy=false;sel=sel.filter(i=>{const p=g.P(i);return !p.dead&&p.loc!=null&&!g.T.acted[i];});dests=[];mode='idle';save();render();
}
function buildActions(){
  const box=$('acts');if(!box||!sel.length)return;const ids=sel.slice(),ps=ids.map(i=>g.P(i));
  const add=(label,fn,cls,ic)=>{curActs.push({label,fn});const b=document.createElement('button');b.innerHTML=(ic?`<img src="${SPR[ic]}" alt="">`:'')+label;if(cls)b.className=cls;b.onclick=fn;box.appendChild(b);};
  if(ps[0].loc==null){const paths=g.roadPaths(ids[0]);if(ps.length===1&&paths.length)add('Entrar por carretera',()=>chooseRoad(ids[0]),'hi','i_road');else box.innerHTML='<span class="hint">Aún no puede entrar (o la entrada está bloqueada).</span>';return;}
  if(g.offRoadDests(ids).length)add('Marcha campo a través',()=>chooseOff(ids),'','i_off');
  if(ps.length===1){if(g.roadPaths(ids[0]).length||g.roadContOptions(ids[0]).length)add('Marcha por carretera',()=>chooseRoad(ids[0]),'','i_road');}
  const mo=g.maneuverOptions(ids);if(mo.length)add('Ataque de maniobra',()=>chooseMan(ids,mo),'hi','i_man');
  if(ps[0].pos!=null){const as=g.assaultOptions(ids);if(as)add('Asalto',()=>cfmThen('Asalto',()=>run(()=>g.assault(as.key,as.loc))),'hi','i_asl');}
  if(ps.length===1&&ps[0].t==='A'){if(g.bombCanComplete(ids[0]))add('Completar bombardeo',()=>cfmThen('Completar bombardeo',()=>run(()=>g.bombComplete(ids[0]))),'hi','i_bomb');else if(ps[0].bomb)add('Cancelar bombardeo',()=>cfmThen('Cancelar bombardeo',()=>run(async()=>g.bombCancel(ids[0]))));else if(g.bombOptions(ids[0]))add('Declarar bombardeo (2 turnos)',()=>cfmThen('Declarar bombardeo (se completa dos turnos después)',()=>run(async()=>g.bombDeclare(ids[0]))),'','i_bomb');}
  if(H==='F'&&ps.some(p=>!p.org)&&g.T.cmds>0){const lim=g.organizeLimit(ids);add(`Organizar (${Math.min(lim,ps.filter(p=>!p.org).length)})`,()=>cfmThen('Organizar '+Math.min(lim,ps.filter(p=>!p.org).length)+' pieza(s)',()=>run(async()=>g.organize(ps.filter(p=>!p.org).slice(0,lim).map(p=>p.id)))));}
  if(!box.children.length)box.innerHTML='<span class="hint">Sin acciones disponibles para esta selección.</span>';
}
function setDests(list,title){
  mode='dest';dests=list.map((d,i)=>{const r0=d.run;return Object.assign(d,{idx:i,run:()=>cfmThen(strip(d.label),r0)});});
  $('acciones').innerHTML=`<div class="hint">${title}</div><div id="dl" class="acc"></div><div class="fila"><button class="sec" id="dc">Cancelar</button></div>`;
  const dl=$('dl');dests.forEach(d=>{const b=document.createElement('button');b.innerHTML=d.label;b.onclick=d.run;dl.appendChild(b);});
  $('dc').onclick=()=>{mode='idle';dests=[];render();};
  drawHi();bar();refreshLand();
}
function offList(ids){return g.offRoadDests(ids).map(d=>({loc:d.loc,pos:d.pos,cost:d.cost,kind:'off',label:d.pos?`Bloquear aprox. ${d.pos} (${d.loc}) · coste ${d.cost}`:`Locale ${d.loc} · coste ${d.cost}`,run:()=>run(()=>g.offRoadMarch(ids,d))}));}
function manList(ids,mo){return mo.map(m=>({loc:m.Ld,pos:null,cost:1,kind:'atk',label:`Atacar ${m.Ld} por aprox. ${m.key} · coste 1`,run:()=>run(()=>g.maneuverAttack(ids,m.key))}));}
function chooseOff(ids){setDests(offList(ids),'Marcha campo a través: elige destino');}
function chooseMan(ids,mo){setDests(manList(ids,mo),'Ataque de maniobra: elige objetivo');}
function roadList(pid){
  const best={};for(const r of g.roadPaths(pid)){const k=r.dest+'|'+(r.lastIsAttack?'A':'M')+'|'+(r.atk?r.atk.join():'')+'|n'+(r.nAtk||0)+(r.pont?'|P':'');if(!best[k]||r.steps.length<best[k].steps.length)best[k]=r;}
  const L=[];
  for(const k in best){const r=best[k];
    if(r.atk){for(const ak of r.atk)L.push({loc:r.dest,pos:null,cost:r.cost,kind:'atk',label:`⚔ Atacar ${r.dest} (aprox. ${ak})${r.nAtk>1?' tras '+(r.nAtk-1)+' ataque(s) previo(s) en el camino':''} · coste ${r.cost}`,run:()=>run(()=>g.roadMarch(pid,r.steps,ak))});}
    else L.push({loc:r.dest,pos:null,cost:r.pont?0:r.cost,kind:'road',label:r.pont?`Puente de pontones → locale ${r.dest} (gratis, termina ahí)`:`Locale ${r.dest} · ${r.steps.filter(s=>s!=='W').length} tramo(s)${r.nAtk?' · ⚔ '+r.nAtk+' ataque(s) en el camino':''} · coste ${r.cost}`,run:()=>run(()=>g.roadMarch(pid,r.steps))});}
  for(const o of g.roadContOptions(pid)){const p=g.P(pid);L.push({loc:p.loc,pos:o.key,cost:o.main?0:1,kind:'road',label:`Caballería a aprox. ${o.key} (${o.main?'carretera principal, gratis':'coste 1'})`,run:()=>run(()=>g.roadContMarch(pid,o.key))});}
  return L;
}
function chooseRoad(pid){setDests(roadList(pid),'Marcha por carretera: elige destino');}
/* ---------- quick destinations (lit on selection) ---------- */
function curD(){return mode==='dest'?dests:qd;}
function quickBuild(){
  qd=[];if(!sel.length||busy||!g||g.T.side!==H||g.s.over||mode==='dest'||replaying)return;
  const ids=sel.slice(),p0=g.P(ids[0]);if(!p0||p0.dead)return;let L=[];
  try{
    if(p0.loc==null){if(ids.length===1&&g.roadPaths(ids[0]).length)L=roadList(ids[0]);}
    else{if(g.offRoadDests(ids).length)L=L.concat(offList(ids));if(ids.length===1&&(g.roadPaths(ids[0]).length||g.roadContOptions(ids[0]).length))L=L.concat(roadList(ids[0]));const mo=g.maneuverOptions(ids);if(mo.length)L=L.concat(manList(ids,mo));}
  }catch(e){console.error(e);L=[];}
  const grp={};for(const o of L){const k=o.loc+'|'+(o.pos==null?'':o.pos);(grp[k]=grp[k]||{loc:o.loc,pos:o.pos,opts:[]}).opts.push(o);}
  qd=Object.values(grp).map((q,i)=>{const mc=Math.min(...q.opts.map(o=>o.cost));const atk=q.opts.some(o=>o.kind==='atk');q.idx=i;q.quick=true;q.tag=(atk?'⚔':'')+mc;q.label=q.opts.map(o=>o.label).join(' / ');
    q.run=()=>{if(q.opts.length===1)return cfmThen(strip(q.opts[0].label),q.opts[0].run);return quickChoose(q);};return q;});
}
function quickChoose(q){
  return modal((t,c,done)=>{t.innerHTML=`Locale ${q.loc}${q.pos!=null?' · aprox. '+q.pos:''}: ¿qué hacer?`;c.innerHTML='';
    q.opts.forEach(o=>{const row=document.createElement('div');row.className='fila qrow';row.innerHTML=`<span>${o.label}</span>`;const b=document.createElement('button');b.className='hi';b.textContent='Elegir';b.onclick=()=>{done();cfmThen(strip(o.label),o.run);};row.appendChild(b);c.appendChild(row);});
    const x=document.createElement('div');x.className='fila';x.innerHTML='<button class="sec">Cancelar</button>';x.firstChild.onclick=()=>done();c.appendChild(x);});
}

/* ---------- decisions ---------- */
function modal(build){return new Promise(res=>{const c=$('mopc');c.innerHTML='';$('mtit').innerHTML='';$('modal').hidden=false;build($('mtit'),c,v=>{$('modal').hidden=true;modalKeys=null;res(v);});});}
let modalKeys=null;
const human={async decide(req){
  const d=req.data||{};if(d.loc!=null&&g.d.loc[d.loc]){const l=g.d.loc[d.loc];centerOn(l.ax,l.ay,Math.max(view.k,0.45));}
  const o=req.options||[];
  const label=x=>x.pid!=null?`${blk(g.P(x.pid))} <span class="hint">${seen(g.P(x.pid))?TN[g.P(x.pid).t]:'?'} #${x.pid}</span>`:x.label;
  switch(req.type){
    case 'defResponse': case 'defLeaders': case 'counter': return modal((t,c,done)=>{const max=req.max||1,min=req.min||0;let on=[];t.innerHTML=req.title;
      c.innerHTML='<div id="o"></div><div class="fila"><button class="hi" id="ok">Confirmar</button></div>';const o2=$('o');
      const draw=()=>{o2.innerHTML='';o.forEach(x=>{const s=document.createElement('span');s.className='chip2'+(on.includes(x.id)?' on':'');s.innerHTML=label(x);s.onclick=()=>{const i=on.indexOf(x.id);if(i>=0)on.splice(i,1);else if(on.length<max)on.push(x.id);draw();};o2.appendChild(s);});$('ok').disabled=on.length<min;};
      draw();$('ok').onclick=()=>done(on);});
    case 'atkPieces': return modal((t,c,done)=>{let on=[],ld=[];const maxL=d.wide?2:1;
      t.innerHTML=req.title+`<div class="hint">Elige piezas (máx. 3) y marca ★ las líderes (${maxL}, mismo tipo).${d.dLead&&d.dLead.length?' Líderes enemigos: '+d.dLead.map(i=>blk(g.P(i))).join(''):''}</div>`;
      c.innerHTML='<div id="o"></div><div id="o2"></div><div class="fila"><button class="hi" id="ok">Atacar</button></div>';
      const draw=()=>{const a=$('o');a.innerHTML='';o.forEach(x=>{const s=document.createElement('span');s.className='chip2'+(on.includes(x.id)?' on':'');s.innerHTML=label(x);s.onclick=()=>{const i=on.indexOf(x.id);if(i>=0){on.splice(i,1);ld=ld.filter(z=>z!==x.id);}else if(on.length<3)on.push(x.id);draw();};a.appendChild(s);});
        const b=$('o2');b.innerHTML='';on.forEach(id=>{const x=o.find(z=>z.id===id);if(!x.canLead)return;const s=document.createElement('span');s.className='chip2'+(ld.includes(id)?' on':'');s.innerHTML='★ '+label(x);s.onclick=()=>{const i=ld.indexOf(id);if(i>=0)ld.splice(i,1);else{if(ld.length>=maxL)ld.shift();ld.push(id);}draw();};b.appendChild(s);});
        $('ok').disabled=!on.length||!ld.length;};
      draw();$('ok').onclick=()=>done({pieces:on,leaders:ld});});
    case 'continuation': return modal((t,c,done)=>{const plan={};d.cavs.forEach(id=>plan[id]=null);t.innerHTML=req.title+'<div class="hint">Cada caballería puede avanzar gratis a bloquear una aproximación; separar destinos cuesta órdenes.</div>';
      c.innerHTML='<div id="o"></div><div class="fila"><button class="hi" id="ok">Confirmar</button><button class="sec" id="no">Quedarse</button></div>';
      const draw=()=>{const a=$('o');a.innerHTML='';d.cavs.forEach(id=>{const p=g.P(id);const r=document.createElement('div');r.className='fila';r.innerHTML=`<span>${blk(p)}</span>`;[null].concat(d.targets).forEach(k=>{const b=document.createElement('button');b.className=plan[id]===k?'hi':'sec';b.textContent=k==null?'Se queda':'→ '+k;b.onclick=()=>{plan[id]=k;draw();if(k!=null){const ap=g.d.app[k];if(ap)centerOn(ap.x,ap.y,Math.max(view.k,0.45));}};r.appendChild(b);});a.appendChild(r);});};
      draw();$('ok').onclick=()=>done(plan);$('no').onclick=()=>done(null);});
    default: return modal((t,c,done)=>{t.innerHTML=req.title;const acts=[];o.forEach((x,i)=>{const b=document.createElement('button');b.className='sec';b.innerHTML=`<kbd>${i+1}</kbd> `+label(x);b.onclick=()=>done(x.id);c.appendChild(b);acts.push(()=>done(x.id));});modalKeys=acts;});
  }
}};

/* ---------- overlays ---------- */
/* ventanas arrastrables: se agarran por el título (h2) o el fondo de la tarjeta; se mantienen dentro de la pantalla y se recentran al volver a abrirse */
(function(){
  const clampMove=(c,dx,dy)=>{const r=c.getBoundingClientRect(),W=innerWidth,H=innerHeight;const cx=(parseFloat(c.dataset.dx)||0),cy=(parseFloat(c.dataset.dy)||0);
    let nx=dx,ny=dy;const left=r.left-cx+nx,top=r.top-cy+ny;
    if(left<0)nx-=left;if(top<0)ny-=top;if(left+r.width>W)nx-=left+r.width-W;if(top+r.height>H)ny-=top+r.height-H;return[nx,ny];};
  let drag=null;
  document.addEventListener('pointerdown',e=>{const t=e.target;if(!t.closest)return;const c=t.closest('.ov .card');if(!c||t.closest('button,input,select,textarea,a,label,canvas,#pdfscroll')||!(t.closest('.ov .card>:first-child')||t.closest('.ov .card h2')))return;
    drag={c,x:e.clientX,y:e.clientY,ox:parseFloat(c.dataset.dx)||0,oy:parseFloat(c.dataset.dy)||0,id:e.pointerId};try{c.setPointerCapture(e.pointerId);}catch(_){}},true);
  document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const c=drag.c;const[nx,ny]=clampMove(c,drag.ox+e.clientX-drag.x,drag.oy+e.clientY-drag.y);
    c.dataset.dx=nx;c.dataset.dy=ny;c.style.transform='translate('+nx+'px,'+ny+'px)';},true);
  const fin=e=>{if(drag&&e.pointerId===drag.id)drag=null;};document.addEventListener('pointerup',fin,true);document.addEventListener('pointercancel',fin,true);
  new MutationObserver(ms=>{for(const m of ms){const o=m.target;if(o.classList&&o.classList.contains('ov')&&!o.hidden){const c=o.querySelector('.card');if(c){c.style.transform='';c.dataset.dx=0;c.dataset.dy=0;}}}}).observe(document.body,{attributes:true,attributeFilter:['hidden'],subtree:true});
})();
function showOv(id,on){$(id).hidden=on===false;}
const TUTO=[
 ['Objetivo','Austria (blanco) intenta romper el cerco de Alessandria y llevar 3 o más piezas al este de la línea de objetivo antes de las 9 PM. Francia (azul) quiere impedirlo o dejar sin moral al enemigo. Las piezas enemigas están boca abajo hasta que se revelan en combate.'],
 ['Tu turno','Tienes 3 órdenes. Toca una pieza (o hasta 3 del mismo sitio) y el panel «Tu turno» muestra sus acciones. Marchas por carretera principal y marchas defensivas son gratis.'],
 ['Aproximaciones','Cada locale tiene una reserva y posiciones de aproximación hacia sus vecinos. Bloquear una aproximación ancha exige 2 piezas, una estrecha 1. Los ataques se resuelven con un bloqueador contra el atacante.'],
 ['Combate','Ataque de maniobra: se decide por bloqueo. Asalto: eliges líderes, contraataque y artillería; se comparan fuerzas y se reducen piezas. Cada reducción cuesta moral al perdedor.'],
 ['Moral y fin','Si tu moral llega a 0 pierdes en el acto. Las fichas comprometidas se pierden si el enemigo ocupa el locale. A las 9 PM se cuenta la línea de objetivo.']];
TUTO[1][1]+=' Toca dos veces seguidas una pieza para verla en grande, o un locale para ver todas las unidades que hay en él.';
let tutoI=0;
function tuto(on){if(on===false){showOv('tuto',false);store.set('tam.tuto','1');return;}tutoI=0;showOv('tuto');tutoDraw();}
function tutoDraw(){const [t,p]=TUTO[tutoI];$('tuto-c').innerHTML=`<h3>${t}</h3><p>${p}</p>`;$('tuto-p').innerHTML=TUTO.map((_,i)=>`<i class="${i===tutoI?'on':''}"></i>`).join('');$('tuto-a').disabled=tutoI===0;$('tuto-n').textContent=tutoI===TUTO.length-1?'Empezar':'Siguiente';}
function tutoPaso(d){tutoI+=d;if(tutoI>=TUTO.length)return tuto(false);tutoDraw();}
function reglas(on){if(on===false)return showOv('reglas',false);$('reglas-c').innerHTML=`<details open><summary>Turno</summary><p>3 órdenes por turno: marcha campo a través (1; gratis si es defensiva), marcha por carretera (gratis solo por carretera principal), ataque de maniobra (1), asalto (1), organizar (Francia). Bombardeo: se declara y se completa dos turnos después, sin coste.</p></details>
<details><summary>Aproximaciones y capacidad</summary><p>Ancha: 2 bloqueadores; estrecha: 1. Cada locale tiene capacidad por bando. Los terrenos que obstruyen a la caballería impiden que lidere el combate.</p></details>
<details><summary>Combate</summary><p>Maniobra: si hay bloqueo suficiente gana el defensor y compromete moral; si no, la defensa se retira. Asalto: líderes (1 en estrecha, 1–2 en ancha), contraataque, artillería; ataque − penalización − defensa − contraataque &gt; 0 gana el atacante.</p></details>
<details><summary>Retiradas</summary><p>Las piezas retiradas pasan a locales vecinos con capacidad libre. Francia no retrocede al oeste ni Austria al este salvo que no haya otra opción. Austria compromete moral por cada pieza que se retira.</p></details>
<details><summary>Francia desorganizada</summary><p>Las piezas francesas iniciales empiezan desorganizadas: no atacan ni salen de su locale hasta organizarse. A las 6 AM Francia no puede bloquear aproximaciones.</p></details>
<details><summary>Moral y victoria</summary><p>Moral = fichas libres + comprometidas. Cero = derrota decisiva. A las 9 PM, Austria gana con 3+ piezas al este de la línea de objetivo.</p></details>`;showOv('reglas');}
function ajustes(on){if(on===false)return showOv('ajustes',false);setxBuild();setxExtra();setxSync();$('aj-tema').value=cfg.tema;$('aj-vel').value=cfg.vel;$('aj-niv').value=cfg.niv;$('aj-rv').value=cfg.rv;$('aj-cam').checked=cfg.cam;$('aj-aprende').checked=cfg.aprende;$('aj-vista').value=cfg.vista;$('aj-cal').value=cfg.cal;$('plat').textContent='Dispositivo detectado: '+({phone:'móvil (táctil)',tablet:'tableta (táctil)',pc:'PC (ratón y teclado)'})[PLAT]+(v3?' · render '+Math.round(v3.quality().pr*100)/100+'× píxeles':'');$('aj-nombres').checked=cfg.nombres;$('aj-avisos').checked=cfg.avisos;$('aj-revelar').checked=cfg.revelar;$('aj-solo').checked=cfg.solo;$('aj-conf').checked=!!cfg.conf;{const P=loadW();$('tinfo').textContent=P&&P.gen?('IA entrenada: '+P.gen+' partidas de autojuego'):'IA sin entrenar';}showOv('ajustes');}
function bindCfg(){
  const m=[['aj-tema','tema'],['aj-vel','vel'],['aj-niv','niv'],['aj-vista','vista'],['aj-cal','cal'],['aj-rv','rv']];m.forEach(([i,k])=>$(i).onchange=e=>{cfg[k]=e.target.value;saveCfg();applyTheme();if(k==='niv'&&ai)ai.setLevel(cfg.niv);if(k==='vista')set3D(cfg.vista==='3d');if(k==='cal'&&v3)v3.setQuality(cfg.cal);});
  [['aj-cam','cam'],['aj-aprende','aprende'],['aj-nombres','nombres'],['aj-avisos','avisos'],['aj-revelar','revelar'],['aj-solo','solo'],['aj-conf','conf'],['aj-autotrain','autotrain']].forEach(([i,k])=>$(i).onchange=e=>{cfg[k]=e.target.checked;saveCfg();if(g){applyView();render();}});
}
function diario(on){const d=$('diario');d.hidden=on===undefined?!d.hidden:!on;logView();}
function limpio(){limpioOn=!limpioOn;svg.classList.toggle('limpio',limpioOn);if(v3)v3.setLimpio(limpioOn);drawHi();$('blimpio').setAttribute('aria-pressed',limpioOn);$('limpioMsg').hidden=!limpioOn;}

/* ---------- saves ---------- */
function snapshot(){return {s:g.s,H,t:Date.now()};}
function save(){if(!g)return;if(online){if(online.role==='host')store.set('tam.online',JSON.stringify({hs:online.hostSide,seed:online.seed,s:g.s,t:Date.now()}));return;}store.set('tam.save',JSON.stringify(snapshot()));}
function slots(){try{return JSON.parse(store.get('tam.slots')||'[]')}catch(e){return[]}}
function partidas(on){if(on===false)return showOv('partidas',false);pgList();showOv('partidas');$('pg-nueva').style.display=g?'':'none';}
function pgList(){const L=slots(),c=$('pg-lista');c.innerHTML=L.length?'':'<p class="small">No hay partidas guardadas.</p>';L.forEach((s,i)=>{const d=document.createElement('div');d.className='fila';d.innerHTML=`<b>${s.name}</b><span class="small">${SN[s.H]} · ${TIMES[Math.min(s.s.round,15)]} · ${new Date(s.t).toLocaleString()}</span>`;const b1=document.createElement('button');b1.textContent='Cargar';b1.onclick=()=>{cargar(s);showOv('partidas',false);};const b2=document.createElement('button');b2.className='sec';b2.textContent='Borrar';b2.onclick=()=>{L.splice(i,1);store.set('tam.slots',JSON.stringify(L));pgList();};d.append(b1,b2);c.appendChild(d);});}
function guardaRanura(){if(!g||online){toast('Las partidas online no se pueden guardar.');return;}const L=slots();const n=$('pg-nombre').value.trim()||`Partida ${L.length+1}`;L.unshift(Object.assign(snapshot(),{name:n}));store.set('tam.slots',JSON.stringify(L.slice(0,12)));$('pg-nombre').value='';pgList();toast('Partida guardada');}
function enc(o){const j=JSON.stringify(Object.assign({},o,{s:Object.assign({},o.s,{log:o.s.log.slice(-200)})}));return 'TAM1:'+btoa(unescape(encodeURIComponent(j)));}
function copiaCodigo(){if(!g)return;const code=enc(snapshot());const ta=$('pg-codigo');ta.value=code;ta.select();let ok=false;try{navigator.clipboard.writeText(code).then(()=>$('pg-msg').textContent='Código copiado.',()=>$('pg-msg').textContent='Selecciona y copia el texto.');ok=true;}catch(e){}if(!ok)$('pg-msg').textContent='Selecciona y copia el texto.';}
function importaCodigo(){try{const t=$('pg-codigo').value.trim().replace(/^TAM1:/,'');const o=JSON.parse(decodeURIComponent(escape(atob(t))));if(!o.s||!o.H)throw 0;cargar(o);showOv('partidas',false);}catch(e){$('pg-msg').textContent='Código no válido.';}}
function cargar(o){olClose();H=o.H;g=new Game(D,JSON.parse(JSON.stringify(o.s)),{});undoStack=[];attach();showApp(true);fit();set3D(cfg.vista==='3d');save();startFlow();}
function nueva(){showOv('ajustes',false);titleScreen();}

/* ---------- flow ---------- */
function loadW(){try{const s=store.get('tam.P2');if(s){const o=JSON.parse(s);if(o&&o.v===3)return o;}}catch(e){}return window.TAMPRE||null;}
function attach(){
  learned=false;rec=null;lastAI=null;undoLock=false;showStrip(false);g.d_all=D;
  g.ctl={};
  if(online){ai=null;g.hideFor='*';g.ctl[H]=human;if(online.role==='host')g.ctl[OPP(H)]=remoteCtl;}
  else{ai=new AI(OPP(H),loadW(),{level:cfg.niv,learn:true});g.hideFor=OPP(H);g.ctl[H]=human;g.ctl[OPP(H)]=ai;}
  trails=[];hlPid=new Set();trStep=0;trTurn=-1;lastPts={};trPrev=snapOf(g.s);fxPrev=snapOf(g.s);gFx=null;
  g.onEvent=e=>{
    if(e.type==='move'||e.type==='morale'||e.type==='turn')trackChange();
    if(e.type==='move'||e.type==='morale'){fxCheck();const nw=Date.now();if(e.type==='move'&&nw-lastMv>180){lastMv=nw;sfx('move');}}
    if(e.type==='over'){sfx(g.s.over&&g.s.over.winner===H?'win':'lose');}
    if(e.type==='move'||e.type==='morale'){if(rec)snapFrame();drawPieces();drawHi();bar();panels();logView();}
    if(online&&online.role==='host'&&(e.type==='move'||e.type==='morale'||e.type==='turn'||e.type==='over'))sendState();};
  buildBoard();sel=[];focus=null;mode='idle';dests=[];limpioOn=false;if(v3)v3.setLimpio(false);svg.classList.remove('limpio');$('limpioMsg').hidden=true;$('blimpio').setAttribute('aria-pressed','false');
}
async function startFlow(){
  render();
  if(online)return;
  while(g&&!g.s.over){
    if(g.T.side!==H){await banner(g.T.side);await aiTurn();if(g.s.over)break;const r=await g.endTurn();if(rec){snapFrame();lastAI=rec;rec=null;}save();render();if(!r.ok)break;if(g.T.side===H&&!g.s.over)banner(H,1300);continue;}
    return;
  }
  render();
}
async function aiTurn(){
  busy=true;paused=false;
  rec={side:g.T.side,round:g.s.round,frames:[],prev:null,prevLoc:null,msig:'',ln:g.s.log.length};snapFrame(true);
  showStrip('live');render();await new Promise(r=>setTimeout(r,60));
  let first=true,cmark=g.s.log.length;
  try{await ai.playTurn(g,async(d,c)=>{
    if(!first)await wait(dur(750));first=false;
    drawPieces();bar();panels();logView();
    const txt=`${SN[g.T.side]}: ${d}`.replace(/Aus \([^)]*\)#\d+|Fra \([^)]*\)#\d+/g,'una pieza');
    $('rcap').textContent=txt;
    if(cfg.avisos)toast(txt,Math.max(1200,dur(1800)));
    const L=c?candLocs(c):[];
    if(L.length){focus=L[L.length-1];drawHi();camTo(L,dur(420));await wait(dur(560));}else await wait(dur(200));
    {const m0=cmark;cmark=g.s.log.length;if(!replaying)await combatShow(m0);}
  });}catch(e){console.error(e);}
  try{if(!replaying)await combatShow(cmark);}catch(e){console.error(e);}
  await wait(dur(650));
  showStrip(false);busy=false;
}
function fin(){
  if(!g||busy||g.s.over||g.T.side!==H)return;
  const err=g.canEndTurn();if(err){toast(err,3500);return;}
  cfmThen('Terminar el turno'+(g.T.cmds?` (te quedan ${g.T.cmds} orden(es) sin usar)`:''),fin0,true);
}
async function fin0(){
  if(busy||g.s.over||g.T.side!==H)return;
  const err=g.canEndTurn();if(err){toast(err,3500);return;}
  if(!cfg.coachDone){cfg.coachDone=true;saveCfg();}
  busy=true;sel=[];dests=[];mode='idle';render();
  try{const r=await g.endTurn();if(!r.ok){toast(r.err);busy=false;render();return;}}catch(e){console.error(e);}
  busy=false;undoStack=[];undoLock=false;save();render();
  if(!g.s.over)await startFlow();
}
function empezar(side,seed){olClose();H=side;g=Game.create(D,{seed:seed||((Math.random()*1e9)|0)},{});undoStack=[];attach();showApp(true);fit();set3D(cfg.vista==='3d');save();startFlow();if(!store.get('tam.tuto'))tuto(true);}
function titleScreen(){olClose();g=null;showApp(false);$('cont').hidden=true;inicioLista();}
$('ir').onclick=()=>empezar($('bando').value,+$('semilla').value||0);
$('irc').onclick=()=>{try{cargar(JSON.parse(store.get('tam.save')));}catch(e){toast('No se pudo cargar');}};

/* ---------- self-play training: see panel below ---------- */
function reiniciaIA(){try{localStorage.removeItem('tam.P2');}catch(e){}$('tinfo').textContent='IA restablecida a los valores de fábrica.';if(ai)ai.P=window.TAMAI.loadParams(window.TAMPRE);trainInfo();}

/* ---------- slide animation, rival-action highlights, zoom cards ---------- */
let lastPts={},gTr=null,trails=[],trStep=0,trTurn=-1,trPrev=null,hlPid=new Set(),trShow=true;
const reveal=()=>cfg.revelar&&!online;
const strip=s=>String(s).replace(/<[^>]*>/g,'');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
function slideDur(){if(+cfg.vel<0.1||reducedMotion())return 0;return replaying?rdur(520):Math.max(140,Math.min(800,460*(+cfg.vel)/speed()));}
function finishSlide(np,an,ms){lastPts=np;if(!an.length)return;gPc.getBoundingClientRect();for(const [e,pt] of an){e.style.transition=`transform ${ms}ms ease-in-out`;e.style.transform=`translate(${pt.x}px,${pt.y}px)`;}}
function snapOf(s){return s.pieces.map(p=>({loc:p.loc,pos:p.pos,s:p.s,dead:!!p.dead,side:p.side,id:p.id}));}
function ptOf(loc,pos){const l=g.d.loc[loc];if(!l)return null;if(pos==null)return{x:l.ax,y:l.ay};const a=g.d.app[pos];if(!a)return{x:l.ax,y:l.ay};const s=a.a===loc?1:-1;return{x:a.x+a.nx*s*66,y:a.y+a.ny*s*66};}
function trailDiff(a,b){
  const out=[];if(!a||!b)return out;const seenK=new Set();
  for(let i=0;i<b.length;i++){const x=a[i],y=b[i];if(!x||!y)continue;
    if(y.dead&&!x.dead){if(x.loc!=null){const q=ptOf(x.loc,x.pos);if(q)out.push({k:'dead',x1:q.x,y1:q.y,side:y.side,id:y.id,loc:x.loc});}continue;}
    if(y.dead)continue;
    if(y.loc!=null&&(x.loc!==y.loc||x.pos!==y.pos)){
      const q1=ptOf(y.loc,y.pos);if(!q1)continue;const q0=x.loc!=null?ptOf(x.loc,x.pos):null;
      const key=[q0&&Math.round(q0.x),q0&&Math.round(q0.y),Math.round(q1.x),Math.round(q1.y)].join();
      if(seenK.has(key)){out.push({k:'mv2',id:y.id,side:y.side});continue;}seenK.add(key);
      out.push({k:'move',x0:q0&&q0.x,y0:q0&&q0.y,x1:q1.x,y1:q1.y,side:y.side,id:y.id,loc:y.loc,from:x.loc});
    }else if(y.loc!=null&&y.s<x.s){const q=ptOf(y.loc,y.pos);if(q)out.push({k:'hit',x1:q.x,y1:q.y,side:y.side,id:y.id,d:x.s-y.s,loc:y.loc});}
  }
  return out;
}
const cleanLbl=t=>{t=(t||'').replace(/(Aus|Fra) \([^)]*\)#\d+/g,'una pieza').replace(/^(Austria|Francia)[:,]?\s*/,'').replace(/\s+/g,' ');const k=t.search(/ una pieza| \(|→|: /);if(k>6)t=t.slice(0,k);t=t.charAt(0).toUpperCase()+t.slice(1);return t.length>32?t.slice(0,31)+'…':t;};
function trailAdd(ent,label){
  if(!ent.length)return;const st=++trStep;let first=true;
  for(const e of ent){hlPid.add(e.id);if(e.k==='mv2')continue;e.step=st;if(first&&e.k==='move'){e.label=cleanLbl(label);first=false;}trails.push(e);}
  if(trails.length>60)trails.splice(0,trails.length-60);
}
function trackChange(){
  if(!g||!g.s.pieces)return;const cur=snapOf(g.s);
  if(g.s.turnNo!==trTurn){trTurn=g.s.turnNo;if(g.T&&g.T.side!==H){trails=[];hlPid=new Set();}}
  if(trPrev&&g.T&&g.T.side!==H&&!replaying){const lg=g.s.log,lb=lg.length?lg[lg.length-1].t:'';trailAdd(trailDiff(trPrev,cur),lb);}
  trPrev=cur;
}
function drawTrails2d(){
  if(!gTr)return;gTr.innerHTML='';if(!trShow||limpioOn||!trails.length||!g)return;
  const u=Math.min(7,Math.max(1.2,1/Math.max(view.k,0.1)));const C=cfg.daltonico?{A:'#ffa31a',F:'#5aa0ff'}:{A:'#ff5a4d',F:'#4db3ff'};const last=trStep;const locs={};
  for(const t of trails)if(t.loc!=null&&t.k==='move')locs[t.loc]=t.side;
  for(const id in locs){const l=g.d.loc[id];if(l)el('polygon',{points:l.poly.map(q=>q.join(',')).join(' '),fill:C[locs[id]],'fill-opacity':.13,stroke:C[locs[id]],'stroke-width':3*u,'stroke-opacity':.6,'stroke-dasharray':`${10*u} ${6*u}`},gTr);}
  const txt=(x,y,s,sz)=>{const t=el('text',{x,y,'text-anchor':'middle',class:'lbl'},gTr);t.style.fontSize=sz*u+'px';t.style.strokeWidth=4*u+'px';t.textContent=s;return t;};
  for(const t of trails){
    const c=C[t.side]||'#ffd34d',cur=t.step===last,op=cur?1:0.62;
    if(t.k==='move'){
      if(t.x0!=null&&(Math.abs(t.x0-t.x1)>3||Math.abs(t.y0-t.y1)>3)){
        const dx=t.x1-t.x0,dy=t.y1-t.y0,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,hx=t.x1-ux*12*u,hy=t.y1-uy*12*u;
        el('line',{x1:t.x0,y1:t.y0,x2:hx,y2:hy,stroke:'#fff','stroke-width':7*u,'stroke-linecap':'round',opacity:op*.9},gTr);
        el('line',{x1:t.x0,y1:t.y0,x2:hx,y2:hy,stroke:c,'stroke-width':4*u,'stroke-linecap':'round','stroke-dasharray':`${12*u} ${7*u}`,opacity:op},gTr);
        const nx=-uy,ny=ux,s=11*u;
        el('polygon',{points:`${t.x1},${t.y1} ${hx+nx*s},${hy+ny*s} ${hx-nx*s},${hy-ny*s}`,fill:c,stroke:'#fff','stroke-width':2*u,opacity:op},gTr);
        el('circle',{cx:t.x0,cy:t.y0,r:5*u,fill:c,stroke:'#fff','stroke-width':2*u,opacity:op},gTr);
      }
      const r=el('circle',{cx:t.x1,cy:t.y1,r:15*u,fill:'none',stroke:c,'stroke-width':3*u,opacity:op},gTr);if(cur)r.setAttribute('class','trpulse');
      if(t.label)txt(t.x1,t.y1-22*u,t.label,13).setAttribute('opacity',op);
    }else if(t.k==='hit'){
      el('circle',{cx:t.x1,cy:t.y1,r:14*u,fill:'#d9322a',stroke:'#fff','stroke-width':2.5*u,opacity:op},gTr);txt(t.x1,t.y1+5*u,'−'+t.d,15);
    }else if(t.k==='dead'){
      el('circle',{cx:t.x1,cy:t.y1,r:15*u,fill:'#1a1a1a','fill-opacity':.85,stroke:'#fff','stroke-width':2.5*u,opacity:op},gTr);txt(t.x1,t.y1+6*u,'✕',17);
    }
  }
}
function trToggle(){trShow=!trShow;$('btrail').setAttribute('aria-pressed',trShow);toast(trShow?'Jugadas del rival resaltadas':'Resaltado de jugadas del rival desactivado',1500);drawPieces();drawHi();}

/* double tap: piece card + locale breakdown */
let lastTap={t:0,key:''},zcT=0;
function dtap(key){const now=performance.now();const d=lastTap.key===key&&now-lastTap.t<380;lastTap=d?{t:0,key:''}:{t:now,key};return d;}
function sprBox(p){const v=seen(p);const src=SPR[sprKey(p,v)];return p.side==='A'?`<span style="display:inline-flex;width:106px;height:26px;align-items:center;justify-content:center"><img src="${src}" alt="" style="width:16px;height:96px;flex:none;transform:rotate(90deg)"></span>`:`<img src="${src}" alt="" style="width:106px;height:auto">`;}
function pInfo(p){const v=seen(p);return `<b>${SN[p.side]}</b> · ${v?`${TN[p.t]} ${p.s}/${p.max}`:'pieza oculta'}${p.side==='F'&&!p.org&&v?' · desorganizada':''}${p.bomb&&p.side===H?' · bombardeo declarado':''}<br>${p.loc!=null?`Locale ${p.loc}${p.pos?' · aproximación '+p.pos:' · reserva'}`:'Todavía fuera del mapa (refuerzo)'}`;}
function canPick(p){return g&&!busy&&!g.s.over&&g.T.side===H&&p.side===H&&p.loc!=null;}
function showCard(id){
  const p=g.P(id);if(!p||p.dead)return;const v=seen(p),src=SPR[sprKey(p,v)];
  $('zc-t').textContent=v?`${TN[p.t]} ${SN[p.side]}`:`Pieza de ${SN[p.side]}`;
  $('zc-img').innerHTML=p.side==='A'?`<img src="${src}" alt="" style="height:min(58vh,420px);width:auto;max-width:90%;image-rendering:auto">`:`<img src="${src}" alt="" style="width:min(88vw,520px);height:auto;max-width:100%">`;
  $('zc-i').innerHTML=pInfo(p);$('zc-b').innerHTML='';
  if(canPick(p)){const b=document.createElement('button');b.className='hi';b.textContent='Elegir esta pieza';b.onclick=()=>{zcClose();pickPiece(id);};$('zc-b').appendChild(b);}
  const c=document.createElement('button');c.className='sec';c.textContent='Cerrar';c.onclick=zcClose;$('zc-b').appendChild(c);
  zcT=performance.now();$('zcard').hidden=false;
}
function zcClose(){$('zcard').hidden=true;}
function zcBack(e){if(e.target===e.currentTarget&&performance.now()-zcT>450)zcClose();}
function showLoc(id){
  const l=g.d.loc[id];if(!l)return;const here=g.at(id).filter(p=>!p.dead);const res=here.filter(p=>p.pos==null),ap={};here.filter(p=>p.pos!=null).forEach(p=>(ap[p.pos]=ap[p.pos]||[]).push(p));
  $('zl-t').innerHTML=`Locale ${id} <span class="small">· capacidad ${l.cap}${l.east?' · al este de la línea de objetivo':''}</span>`;
  const c=$('zl-c');c.innerHTML='';
  const grp=(title,ps)=>{const h=document.createElement('div');h.className='zl-h';h.textContent=title;c.appendChild(h);
    if(!ps.length){const e=document.createElement('div');e.className='small';e.textContent='Vacía';c.appendChild(e);return;}
    ps.sort((a,b)=>a.id-b.id).forEach(p=>{const row=document.createElement('div');row.className='zl-r';
      row.innerHTML=`<span class="zl-s">${sprBox(p)}</span><span class="zl-t">${pInfo(p).split('<br>')[0]}</span>`;
      const z=document.createElement('button');z.className='sec';z.textContent='🔍';z.title='Ver en grande';z.onclick=()=>showCard(p.id);row.appendChild(z);
      if(canPick(p)){const b=document.createElement('button');b.className='hi';b.textContent='Elegir';b.onclick=()=>{zlClose();pickPiece(p.id);};row.appendChild(b);}
      c.appendChild(row);});};
  grp('Reserva del locale',res);
  for(const k in ap)grp(`Aproximación ${k} (${g.d.app[k].wide?'ancha':'estrecha'})`,ap[k]);
  if(!here.length){const e=document.createElement('p');e.className='small';e.textContent='No hay ninguna unidad en este locale.';c.appendChild(e);}
  focus=id;drawHi();panels();
  zcT=performance.now();$('zloc').hidden=false;
}
function zlClose(){$('zloc').hidden=true;}
function zlBack(e){if(e.target===e.currentTarget&&performance.now()-zcT>450)zlClose();}

/* ---------- confirm my actions ---------- */
function describeSel(){if(!sel.length)return '';const ps=sel.map(i=>g.P(i));return ps.map(p=>blk(p)).join(' ')+(ps[0].loc!=null?` · locale ${ps[0].loc}${ps[0].pos?' (aprox. '+ps[0].pos+')':''}`:'');}
function cfmThen(desc,fn,noSel){
  if(!cfg.conf||!g)return fn();
  const who=noSel?'':describeSel();
  modal((t,c,done)=>{t.innerHTML='Confirmar acción';c.innerHTML=`${who?`<div class="cf-w">${who}</div>`:''}<div class="cf-d"><b>${esc(desc)}</b></div><div class="fila"><button class="hi" id="cfok">Confirmar</button><button class="sec" id="cfno">Cancelar</button></div>`;$('cfok').onclick=()=>done(true);$('cfno').onclick=()=>done(false);$('cfok').focus();}).then(ok=>{if(ok)fn();});
}




/* ---------- v12: sound, haptics, hit effects, turn banner ---------- */
let ac=null,lastMv=0;
function audio(){if(ac!==null)return ac;try{ac=new (window.AudioContext||window.webkitAudioContext)();}catch(e){ac=false;}return ac;}
document.addEventListener('pointerdown',()=>{if(cfg.sound===false)return;const a=audio();if(a&&a.state==='suspended')a.resume();},{capture:true,passive:true});
function tone(f,t0,d,type,vol,f2){const a=ac,t=a.currentTime+t0,o=a.createOscillator(),gn=a.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(0.0001,t);gn.gain.exponentialRampToValueAtTime(vol,t+0.01);gn.gain.exponentialRampToValueAtTime(0.0001,t+d);o.connect(gn);gn.connect(a.destination);o.start(t);o.stop(t+d+0.03);}
function noise(t0,d,vol,fc){const a=ac,t=a.currentTime+t0,n=Math.max(1,Math.floor(a.sampleRate*d)),b=a.createBuffer(1,n,a.sampleRate),ch=b.getChannelData(0);for(let i=0;i<n;i++)ch[i]=(Math.random()*2-1)*(1-i/n);const src=a.createBufferSource();src.buffer=b;const f=a.createBiquadFilter();f.type='bandpass';f.frequency.value=fc;const gn=a.createGain();gn.gain.value=vol;src.connect(f);f.connect(gn);gn.connect(a.destination);src.start(t);}
const SFXD={select:()=>tone(720,0,.06,'triangle',.12),move:()=>{noise(0,.12,.12,320);tone(150,0,.1,'sine',.14,90);},hit:()=>{noise(0,.18,.32,900);tone(120,0,.15,'square',.1,60);},dead:()=>{noise(0,.38,.32,500);tone(240,0,.4,'sawtooth',.09,50);},turn:()=>{tone(523,0,.15,'sine',.15);tone(784,.14,.24,'sine',.15);},win:()=>[523,659,784,1047].forEach((f,i)=>tone(f,i*.13,.3,'triangle',.16)),lose:()=>[392,330,262,196].forEach((f,i)=>tone(f,i*.18,.34,'triangle',.14)),err:()=>tone(180,0,.16,'square',.1)};
function sfx(n){if(cfg.sound===false)return;const a=audio();if(!a||a.state!=='running')return;try{SFXD[n]();}catch(e){}}
function buzz(p){if(cfg.vib===false)return;try{if(navigator.vibrate)navigator.vibrate(p);}catch(e){}}
function reducedMotion(){try{return cfg.rmot||window.matchMedia('(prefers-reduced-motion:reduce)').matches;}catch(e){return false;}}
let fxPrev=null,gFx=null;
function fxCheck(){
  if(!g||!g.s.pieces)return;const cur=snapOf(g.s);const prev=fxPrev;fxPrev=cur;if(!prev||replaying)return;
  let hit=0,dead=0;const items=[];
  for(let i=0;i<cur.length;i++){const a=prev[i],b=cur[i];if(!a||!b)continue;
    if(b.dead&&!a.dead){dead++;if(a.loc!=null)items.push({k:'dead',loc:a.loc,pos:a.pos,d:a.s,side:b.side});}
    else if(!b.dead&&b.s<a.s&&b.loc!=null){hit++;items.push({k:'hit',loc:b.loc,pos:b.pos,d:a.s-b.s,side:b.side});}}
  if(!items.length)return;
  sfx(dead?'dead':'hit');buzz(dead?[40,40,80]:30);
  if(!reducedMotion()){const f=$('flash');if(f){f.classList.remove('on');void f.offsetWidth;f.classList.add('on');}}
  if(is3||reducedMotion())return;
  if(!gFx){gFx=el('g',{id:'gFx','pointer-events':'none'},gView);}
  for(const it of items.slice(0,8)){const q=ptOf(it.loc,it.pos);if(!q)continue;
    const c=el('circle',{cx:q.x,cy:q.y,r:60,fill:'none',stroke:it.k==='dead'?'#111':'#d9322a','stroke-width':10,class:'fxring'},gFx);
    const t=el('text',{x:q.x,y:q.y-30,'text-anchor':'middle',class:'lbl fxtxt','font-size':44},gFx);t.textContent=it.k==='dead'?'✕':'−'+it.d;
    setTimeout(()=>{c.remove();t.remove();},1100);}
}
let bannerT=0;
function banner(side,ms){
  const b=$('banner');if(!b||!g)return Promise.resolve();
  const mine=side===H;b.className=side;b.innerHTML=(mine?'Tu turno':'Turno de la IA')+'<small>'+SN[side]+' · '+TIMES[Math.min(g.s.round,15)]+'</small>';
  void b.offsetWidth;b.classList.add('on');sfx('turn');clearTimeout(bannerT);bannerT=setTimeout(()=>b.classList.remove('on'),ms||1100);
  const pause=(+cfg.vel<0.1||reducedMotion())?0:Math.min(900,(ms||1100)-200);return pause?new Promise(r=>setTimeout(r,pause)):Promise.resolve();
}


/* ---------- v12: accessibility settings ---------- */
function applyA11y(){
  const r=document.documentElement;r.classList.toggle('cb',!!cfg.daltonico);r.classList.toggle('rm',reducedMotion());
  r.style.setProperty('--ui',({g:1.15,x:1.3})[cfg.txt]||1);
  if(g){try{drawHi();drawPieces();if(is3&&v3)v3.update(true);}catch(e){}}
  setTimeout(()=>{hudMeasure();sheetMeasure();},60);
}
function a11yLabels(){document.querySelectorAll('button[title]:not([aria-label])').forEach(b=>b.setAttribute('aria-label',b.getAttribute('title')));const m=$('msg');if(m){m.setAttribute('aria-live','polite');m.setAttribute('role','status');}const t=$('toasts');if(t){t.setAttribute('aria-live','polite');t.setAttribute('role','status');}}
function a11yBuild(){if($('ajx-txt'))return;const anchor=$('aj-conf').closest('.fila');
  const d=document.createElement('div');d.className='fila';d.innerHTML='Tamaño del texto de los paneles: <select id="ajx-txt"><option value="">Normal</option><option value="g">Grande</option><option value="x">Muy grande</option></select>';anchor.parentNode.insertBefore(d,anchor.nextSibling);
  $('ajx-txt').onchange=e=>{cfg.txt=e.target.value;saveCfg();applyA11y();};}


/* ---------- v12: guided first game (coach) ---------- */
function coachStep(){
  if(cfg.coach===false||cfg.coachDone||!g||g.s.over||online||busy||g.T.side!==H||replaying)return null;
  if(document.querySelector('.ov:not([hidden])')&&!$('inicio').hidden)return null;
  for(const id of ['modal','ajustes','partidas','reglas','tuto','zcard','zloc','train','online','docs'])if($(id)&&!$(id).hidden)return null;
  if(!$('inicio').hidden)return null;
  const T=g.T,mine=g.live().filter(p=>p.side===H);
  if(mode==='dest')return{n:3,t:'Toca el círculo iluminado del mapa donde quieres ir (el número es su coste en órdenes), o elígelo en la lista.'};
  if(sel.length)return{n:2,t:'Elige qué hacer: toca un destino iluminado en el mapa (el número es su coste en órdenes; ⚔ significa ataque) o usa los botones de acción.'};
  if(window.__coachDid)return{n:4,t:'Bien. Los puntos naranjas de arriba son tus órdenes restantes. Cuando no quieras hacer más, pulsa «Terminar turno».'};
  const onMap=mine.some(p=>p.loc!=null);
  return{n:1,t:onMap?'Empieza tocando una de tus piezas para seleccionarla (las que parpadean).':'Empieza entrando un refuerzo: toca una de tus piezas pendientes (pestaña Refuerzos) para seleccionarla.'};
}
function coachRender(){
  const c=$('coach');if(!c)return;const st=coachStep();window.__coachN=st?st.n:0;
  if(!st){c.hidden=true;return;}
  c.hidden=false;c.innerHTML=`<div><b>Guía · paso ${st.n} de 4</b>${st.t}</div><button class="sec" onclick="TAM.coachOff()" aria-label="Ocultar la guía">Saltar</button>`;
}
function coachOff(){cfg.coach=false;cfg.coachDone=true;saveCfg();coachRender();drawHi();}
function coachPulse(){
  if(coachStep()===null||window.__coachN!==1||is3)return;
  for(const p of g.live().filter(p=>p.side===H&&p.loc!=null&&!g.T.acted[p.id]&&(H!=='F'||p.org)).slice(0,10)){const q=ptOf(p.loc,p.pos);if(!q)continue;
    const l=g.d.loc[p.loc];el('circle',{cx:l.ax,cy:l.ay,r:(l.r||40)+22,fill:'none',stroke:'#e0a21b','stroke-width':9,class:'coachpulse','pointer-events':'none'},gHi);}
}

/* ---------- v12: extra settings (injected) + combat panel ---------- */
const SETX=[['combat','combat','Panel de resolución de combates (paso a paso, con tabla)',true],['sound','sound','Sonidos',true],['vib','vib','Vibración (solo en dispositivos que la permiten; iPhone no)',true],['daltonico','daltonico','Colores para daltonismo (naranja/azul y marcas ▲ ●)',false],['rmot','rmot','Reducir el movimiento (sin deslizamientos, destellos ni animaciones)',false],['coach','coach','Guía de la primera partida (consejos paso a paso)',true]];
function setxBuild(){const box=$('ajustes').querySelector('.card');const anchor=$('aj-conf').closest('.fila');
  SETX.forEach(([id,k,lab,def])=>{if($('ajx-'+id))return;if(cfg[k]===undefined)cfg[k]=def;const d=document.createElement('div');d.className='fila';d.innerHTML=`<label><input type="checkbox" id="ajx-${id}"> ${lab}</label>`;anchor.parentNode.insertBefore(d,anchor.nextSibling);
    $('ajx-'+id).onchange=e=>{cfg[k]=e.target.checked;saveCfg();if(k==='rmot'||k==='daltonico')applyA11y();if(k==='coach'){if(cfg.coach)cfg.coachDone=false;saveCfg();coachRender();}};});}
function setxExtra(){if($('ajx-backup'))return;const box=$('ajustes').querySelector('.card');const d=document.createElement('div');d.id='ajx-backup';d.innerHTML='<h2 style="margin-top:12px">Datos y copia de seguridad</h2><div class="fila"><button class="sec" onclick="TAM.backupExport()">⬇ Exportar copia</button><button class="sec" onclick="TAM.backupImport()">⬆ Importar copia</button></div><p class="small">Partidas, ajustes y lo aprendido por la IA se guardan en este dispositivo. En iPhone/iPad, Safari puede borrar los datos de webs poco usadas: añade la página a la pantalla de inicio y exporta una copia de vez en cuando.</p>';const anchor=box.querySelector('.fila:last-of-type');box.insertBefore(d,box.querySelector('h2.hide-touch')||anchor);}
function setxSync(){SETX.forEach(([id,k])=>{const e=$('ajx-'+id);if(e)e.checked=!!cfg[k];});a11yBuild();$('ajx-txt').value=cfg.txt||'';}
const COMB_OPEN=/ataque de maniobra:|declara asalto desde/;
function combatGroups(from){
  const L=g.s.log.slice(from).map(l=>l.t),out=[];let cur=null;
  for(const t of L){if(COMB_OPEN.test(t)){cur={open:t,lines:[]};out.push(cur);continue;}
    if(cur){if(/declara bombardeo|completa el bombardeo|recibe \d+ ficha|^Limpieza/.test(t)){cur=null;continue;}cur.lines.push(t);}}
  return out;
}
function combatHtml(gr){
  const asalto=/declara asalto/.test(gr.open);let h=`<div class="cb-head">${esc(gr.open.replace(/\.$/,''))}</div><ol class="cb">`;
  let table='';
  for(const t of gr.lines){
    const m=t.match(/^Resultado del asalto: (.+?) − penalización (.+?) − defensa (.+?) − contraataque (.+?) = (.+?) → (.+)\.$/);
    if(m){table=`<table class="cbt"><tr><th>Ataque</th><td>${esc(m[1])}</td></tr><tr><th>Penalización</th><td>− ${esc(m[2])}</td></tr><tr><th>Defensa</th><td>− ${esc(m[3])}</td></tr><tr><th>Contraataque</th><td>− ${esc(m[4])}</td></tr><tr class="res"><th>Resultado</th><td>${esc(m[5])}</td></tr></table><div class="cb-v ${/atacante/.test(m[6])?'att':'def'}">${esc(m[6][0].toUpperCase()+m[6].slice(1))}</div>`;continue;}
    const cls=/gana el atacante|El atacante gana/.test(t)?'att':/Gana la defensa|bloqueado/.test(t)?'def':/reducci|elimin|retir|moral/i.test(t)?'loss':'';
    h+=`<li class="${cls}">${esc(t)}</li>`;}
  h+='</ol>'+table;
  if(!asalto&&!gr.lines.length)h+='<div class="hint">Sin más incidencias.</div>';
  return h;
}
async function combatShow(from){
  if(!g||cfg.combat===false||replaying||online||from==null)return;
  const gs=combatGroups(from);
  for(const gr of gs){
    if(!gr.lines.length)continue;
    const h2=$('modal').querySelector('h2');h2.textContent='Resultado del combate';
    await modal((t,c,done)=>{t.innerHTML='⚔ '+(/asalto/.test(gr.open)?'Asalto':'Ataque de maniobra');c.innerHTML=combatHtml(gr)+'<div class="fila"><button class="hi" id="cb-ok">OK</button></div>';const ok=$('cb-ok');ok.onclick=()=>done();setTimeout(()=>ok.focus(),50);});
    h2.textContent='Decisión tuya';
  }
}

/* ---------- portrait phone: sheet + menu ---------- */
let sheetTab='acc';
function isPort(){return document.documentElement.classList.contains('port');}
function sheetTabSet(t){sheetTab=t;const c=$('sheet');c.dataset.tab=t;c.classList.remove('min');$('stmin').textContent='⌄';document.querySelectorAll('#sheettabs [data-t]').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===t));sheetMeasure();}
function sheetMin(){const c=$('sheet');c.classList.toggle('min');$('stmin').textContent=c.classList.contains('min')?'⌃':'⌄';sheetMeasure();}
function sheetMeasure(){setTimeout(()=>{const c=$('sheet');document.documentElement.style.setProperty('--sheetpx',(Math.ceil(c.getBoundingClientRect().height)||120)+'px');},30);}
function hudMeasure(){const b=$('barra');if(!b.hidden&&isPort())document.documentElement.style.setProperty('--hud',Math.ceil(b.getBoundingClientRect().height)+'px');}
function menuItems(){
  const mine=g&&!busy&&g.T.side===H&&!g.s.over,out=[];
  if(!online)out.push(['↶ Deshacer',()=>undo(),!(mine&&undoStack.length)]);
  if(!online)out.push(['🎬 Repetir el turno del rival',()=>replay(),!(lastAI&&lastAI.frames.length>1&&!busy)]);
  if(online)out.push(['🔄 Reconectar (nuevo código)',()=>olReconnect()]);
  out.push('-');
  out.push(['📄 Documentos (reglas y ayudas)',()=>docs(true)]);out.push(['💾 Partidas',()=>partidas(true)]);out.push(['📜 Diario de acciones',()=>diario()]);out.push(['❓ Reglas y tutorial',()=>reglas(true)]);
  out.push('-');
  out.push([(trShow?'✔ ':'')+'Resaltar jugadas del rival',()=>trToggle()]);out.push([(limpioOn?'✔ ':'')+'Ocultar fichas del mapa',()=>limpio()]);
  out.push(['🧠 Entrenar la IA',()=>trainPanel(true)]);out.push(['⚙ Ajustes y copia de seguridad',()=>ajustes()]);
  return out;
}
function menu(on){
  const m=$('menu');if(on===false||(on===undefined&&!m.hidden)){m.hidden=true;return;}
  m.innerHTML='';menuItems().forEach(it=>{if(it==='-'){m.appendChild(document.createElement('hr'));return;}const b=document.createElement('button');b.textContent=it[0];if(it[2])b.disabled=true;b.onclick=()=>{m.hidden=true;it[1]();};m.appendChild(b);});
  m.hidden=false;
}
document.addEventListener('pointerdown',e=>{const m=$('menu');if(!m.hidden&&!m.contains(e.target)&&e.target.id!=='bmenu')m.hidden=true;},true);

/* ---------- landscape phone: map full screen + action dropdown ---------- */
let curActs=[];
function applyOri(){
  const land=window.matchMedia('(orientation:landscape)').matches&&window.innerHeight<=520;
  const port=!land&&window.matchMedia('(orientation:portrait)').matches&&window.innerWidth<=700&&window.matchMedia('(pointer:coarse)').matches;
  const root=document.documentElement,was=root.classList.contains('land'),wasP=root.classList.contains('port');root.classList.toggle('land',land);root.classList.toggle('port',port);
  if(g&&(was!==land||wasP!==port)){setTimeout(()=>{hudMeasure();sheetMeasure();if(is3&&v3){v3.resize();orient(false);}else fit();},150);}
  hudMeasure();sheetMeasure();refreshLand();
}
function refreshLand(){
  if(!document.documentElement.classList.contains('land')||!g)return;
  const a=$('accsel'),d=$('destsel');const mine=!busy&&g.T.side===H&&!g.s.over;
  if(mode==='dest'&&dests.length){a.hidden=true;d.hidden=false;d.innerHTML='<option value="">Elige destino…</option>'+dests.map((x,i)=>`<option value="${i}">${esc(strip(x.label))}</option>`).join('')+'<option value="x">✕ Cancelar</option>';d.value='';return;}
  d.hidden=true;a.hidden=false;
  let h=`<option value="">${mine?(sel.length?'Acción para la selección…':'Toca una pieza y elige aquí…'):(g.s.over?'Partida terminada':'Esperando al rival…')}</option>`;
  if(mine){curActs.forEach((x,i)=>h+=`<option value="a${i}">${esc(strip(x.label))}</option>`);h+='<option value="fin">▸ Terminar turno</option>';if(!online&&undoStack.length)h+='<option value="undo">↶ Deshacer</option>';}
  h+='<optgroup label="Más">';if(!online&&lastAI&&lastAI.frames.length>1&&!busy)h+='<option value="rep">🎬 Repetir turno rival</option>';
  h+='<option value="trl">Resaltar jugadas del rival (sí/no)</option><option value="lim">Mostrar/ocultar fichas</option><option value="doc">📄 Documentos</option><option value="par">💾 Partidas</option><option value="dia">Diario</option><option value="aju">⚙ Ajustes</option></optgroup>';
  a.innerHTML=h;a.value='';
}
function landPick(v){
  $('accsel').value='';if(!v)return;
  if(v[0]==='a'&&/^a\d+$/.test(v)){const x=curActs[+v.slice(1)];if(x)x.fn();return;}
  ({fin,undo,rep:replay,trl:trToggle,lim:limpio,doc:()=>docs(true),par:()=>partidas(true),dia:()=>diario(),aju:()=>ajustes()})[v]?.();
}
function landDest(v){
  $('destsel').value='';if(!v)return;
  if(v==='x'){mode='idle';dests=[];render();return;}
  const d=dests[+v];if(d)d.run();
}

/* ---------- start screen with saved games ---------- */
function ago(t){const m=Math.round((Date.now()-t)/60000);if(m<1)return 'ahora mismo';if(m<60)return `hace ${m} min`;if(m<1440)return `hace ${Math.round(m/60)} h`;return new Date(t).toLocaleDateString();}
function showApp(on){$('inicio').hidden=on;$('app').hidden=!on;document.body.classList.toggle('ingame',on);if(!on)$('barra').hidden=true;}
function inicioLista(){
  const c=$('inicio-g');c.innerHTML='';const items=[];let au=null;try{au=JSON.parse(store.get('tam.save')||'null');}catch(e){}
  if(au&&au.s&&au.s.pieces&&!au.s.over)items.push({name:'Partida automática (la última)',o:au,auto:true});
  slots().forEach((s,i)=>items.push({name:s.name,o:s,i}));
  if(!items.length)return;
  const h=document.createElement('h2');h.textContent='Partidas guardadas';h.style.marginTop='14px';c.appendChild(h);
  const box=document.createElement('div');box.className='svlist';c.appendChild(box);
  items.forEach(it=>{const o=it.o;const d=document.createElement('div');d.className='svrow';
    d.innerHTML=`<span class="svt"><b>${esc(it.name)}</b><br><span class="small">${SN[o.H]} · ${TIMES[Math.min(o.s.round,15)]} · ${ago(o.t)}</span></span>`;
    const b1=document.createElement('button');b1.textContent=it.auto?'Continuar':'Cargar';b1.onclick=()=>{try{cargar(o);}catch(e){toast('No se pudo cargar');}};
    const b2=document.createElement('button');b2.className='sec';b2.textContent=it.auto?'Descartar':'Borrar';
    b2.onclick=()=>{if(it.auto){try{localStorage.removeItem('tam.save');}catch(e){}}else{const L=slots();L.splice(it.i,1);store.set('tam.slots',JSON.stringify(L));}inicioLista();};
    d.append(b1,b2);box.appendChild(d);});
}

/* ---------- AI self-play training panel ---------- */
let training=false,trainStopFlag=false;
function trainPanel(on){if(on===false)return showOv('train',false);$('aj-autotrain').checked=!!cfg.autotrain;trainInfo();showOv('train');}
function trainInfo(extra){const P=loadW();$('tr-info').textContent=(extra?extra+' · ':'')+(P&&P.gen?`La IA lleva ${P.gen} partidas de autoentrenamiento.`:'La IA aún no tiene entrenamiento propio.');}
async function entrena(ms,quiet){
  if(training)return;if(g&&!g.s.over&&!quiet){toast('Termina o abandona la partida antes de entrenar.',3000);return;}
  training=true;trainStopFlag=false;$('tr-go').disabled=true;$('tr-stop').disabled=false;
  const params=window.TAMAI.loadParams(loadW());const st={b:{A:0,F:0}};const t0=Date.now();let n=0,wa=0,wf=0;
  try{
    while(!trainStopFlag&&(!ms||Date.now()-t0<ms)){
      const r=await window.TAMAI.trainStep(D,params,st,(Math.random()*1e9)|0,{lr:0.04,mix:true,maxCand:26});n++;if(r.winner==='A')wa++;else wf++;
      if(n%3===0)store.set('tam.P2',JSON.stringify(params));
      const el_=(Date.now()-t0)/1000;$('tr-fill').style.width=ms?Math.min(100,(Date.now()-t0)/ms*100)+'%':'100%';
      $('tr-info').textContent=`Entrenando… ${n} partidas en esta sesión (Austria ${wa} · Francia ${wf}) · ${Math.round(el_)} s · total acumulado ${params.gen}`;
      await new Promise(r=>setTimeout(r,8));
    }
  }catch(e){console.error(e);}
  store.set('tam.P2',JSON.stringify(params));training=false;$('tr-go').disabled=false;$('tr-stop').disabled=true;$('tr-fill').style.width='0';
  if(ai)ai.P=window.TAMAI.loadParams(params);
  trainInfo(`Terminado: ${n} partidas (Austria ${wa} · Francia ${wf})`);if(quiet)toast('La IA ha terminado de entrenar en segundo plano.',2500);
}
function trainGo(){entrena(+$('tr-dur').value);}
function trainStop(){trainStopFlag=true;}

/* ---------- online: WebRTC, no game server (copy/paste connection codes) ---------- */
let online=null;
const RTC_CFG={iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]};
const RPCS=['offRoadMarch','roadMarch','roadContMarch','maneuverAttack','assault','bombComplete','bombCancel','bombDeclare','organize','endTurn'];
const remoteCtl={decide(req){return new Promise(res=>{const id=++online.rid;online.pend.set(id,res);online.reqs.set(id,req);sendState();osend({t:'dec',id,req});});}};
async function zip(str){
  if(!window.CompressionStream)return 'R'+btoa(unescape(encodeURIComponent(str)));
  const cs=new CompressionStream('deflate-raw');const w=cs.writable.getWriter();w.write(new TextEncoder().encode(str));w.close();
  const buf=new Uint8Array(await new Response(cs.readable).arrayBuffer());let b='';buf.forEach(x=>b+=String.fromCharCode(x));return 'Z'+btoa(b);
}
async function unzip(code){
  code=code.replace(/\s+/g,'');const k=code[0],b=atob(code.slice(1));if(k==='R')return decodeURIComponent(escape(b));
  const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
  const ds=new DecompressionStream('deflate-raw');const w=ds.writable.getWriter();w.write(u).catch(()=>{});w.close().catch(()=>{});return new TextDecoder().decode(await new Response(ds.readable).arrayBuffer());
}
function iceDone(pc){return new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const f=()=>{if(pc.iceGatheringState==='complete'){pc.removeEventListener('icegatheringstatechange',f);res();}};pc.addEventListener('icegatheringstatechange',f);setTimeout(res,7000);});}
function olMsg(t){$('ol-msg').textContent=t;}
function olPanel(on){if(on===false)return showOv('online',false);olDecorate();olResBtn();$('ol-choose').hidden=false;$('ol-host').hidden=true;$('ol-guest').hidden=true;olMsg('');showOv('online');}
function olElige(r){$('ol-choose').hidden=true;$('ol-host').hidden=r!=='host';$('ol-guest').hidden=r!=='guest';}
function olCopia(id){const t=$(id);t.focus();t.select();try{navigator.clipboard.writeText(t.value).then(()=>olMsg('Código copiado.'),()=>olMsg('Selecciona el texto y cópialo.'));}catch(e){olMsg('Selecciona el texto y cópialo.');}}
let olKeep=null;
function olNew(role){olClose();const pc=new RTCPeerConnection(RTC_CFG);online={role,pc,ch:null,pend:new Map(),reqs:new Map(),answering:new Set(),buf:{},rid:0,cid:0,lost:false};if(olKeep){Object.assign(online,{hostSide:olKeep.hostSide,seed:olKeep.seed,pend:olKeep.pend,reqs:olKeep.reqs,rid:olKeep.rid,resume:true});olKeep=null;}pc.onconnectionstatechange=()=>{if(online&&online.pc===pc&&['failed','disconnected','closed'].includes(pc.connectionState))olLost();};return pc;}

function olReconnect(){
  if(!online)return;const p=online;olKeep={role:p.role,hostSide:p.hostSide,seed:p.seed,pend:p.pend,reqs:p.reqs||new Map(),rid:p.rid};
  showOv('online');$('ol-choose').hidden=true;$('ol-host').hidden=p.role!=='host';$('ol-guest').hidden=p.role!=='guest';olDecorate();
  if(p.role==='host'){$('ol-in').value='';olHost();}else{$('ol-in2').value='';$('ol-out2').value='';olMsg('Pega el nuevo código de tu rival.');}
}
function olResumeSaved(){
  let o=null;try{o=JSON.parse(store.get('tam.online')||'null');}catch(e){}if(!o||!o.s){olMsg('No hay partida online guardada.');return;}
  olKeep={role:'host',hostSide:o.hs,seed:o.seed,pend:new Map(),reqs:new Map(),rid:0};olNew('host');online.prep=true;
  H=o.hs;g=new Game(D,JSON.parse(JSON.stringify(o.s)),{});undoStack=[];attach();showApp(true);fit();set3D(cfg.vista==='3d');render();
  $('ol-choose').hidden=true;$('ol-host').hidden=false;$('ol-guest').hidden=true;olDecorate();$('ol-in').value='';olHost();
}
function olShare(id){const t=$(id).value;if(!t)return;if(navigator.share){navigator.share({title:'Triomphe à Marengo',text:t}).catch(()=>{});}else olCopia(id);}
function olPega(id){try{navigator.clipboard.readText().then(t=>{$(id).value=t.trim();olMsg('Pegado.');if(id==='ol-in2'&&/TAMO:/.test(t))olGuest();},()=>olMsg('Tu navegador no deja pegar con el botón: mantén pulsado dentro del cuadro y elige Pegar.'));}catch(e){olMsg('Mantén pulsado dentro del cuadro y elige Pegar.');}}
function olDecorate(){
  if($('ol-link'))return;
  const after=(el0,html,id)=>{const d=document.createElement('div');d.className='fila';if(id)d.id=id;d.innerHTML=html;el0.parentNode.insertBefore(d,el0.nextSibling);return d;};
  const shb=id=>navigator.share?`<button class="sec" onclick="TAM.olShare('${id}')">Compartir…</button>`:'';
  const r1=$('ol-out').nextElementSibling;
  if(shb('ol-out'))after(r1,shb('ol-out'));
  const lr=after(r1,'<input id="ol-link" readonly placeholder="Enlace de invitación" style="flex:1;min-width:0"><button class="sec" onclick="TAM.olCopia(\'ol-link\')">Copiar enlace</button>'+shb('ol-link'),'ol-linkrow');lr.hidden=true;
  after($('ol-in'),'<button class="sec" onclick="TAM.olPega(\'ol-in\')">📋 Pegar</button>');
  after($('ol-in2'),'<button class="sec" onclick="TAM.olPega(\'ol-in2\')">📋 Pegar y generar respuesta</button>');
  const r2=$('ol-out2').nextElementSibling;if(shb('ol-out2'))after(r2,shb('ol-out2'));
}
function olResBtn(){if(store.get('tam.online')&&!$('ol-res')){const b=document.createElement('button');b.id='ol-res';b.className='sec';b.textContent='↺ Reanudar mi última partida online';b.onclick=()=>olResumeSaved();$('ol-choose').appendChild(b);}}
function olBootHash(){const h=location.hash||'';if(h.indexOf('#TAMO:')!==0)return;const code=h.slice(1);try{history.replaceState(null,'',location.href.split('#')[0]);}catch(e){}
  showOv('online');olDecorate();$('ol-choose').hidden=true;$('ol-host').hidden=true;$('ol-guest').hidden=false;$('ol-in2').value=code;olGuest();}

function olLost(){if(!online||online.lost)return;online.lost=true;toast('Se ha perdido la conexión con tu rival.',6000);if(g)bar();}
function olClose(){if(online){try{online.ch&&online.ch.close();online.pc.close();}catch(e){}}online=null;}
async function olHost(){
  try{olMsg('Generando código…');$('ol-out').value='';$('ol-link').value='';let pc;if(online&&online.prep&&online.role==='host'){pc=online.pc;online.prep=false;}else pc=olNew('host');if(!online.resume){online.hostSide=$('ol-side').value;online.seed=(Math.random()*1e9)|0;}
    setupCh(pc.createDataChannel('tam'));const o=await pc.createOffer();await pc.setLocalDescription(o);await iceDone(pc);
    const code='TAMO:'+await zip(JSON.stringify({d:pc.localDescription,side:online.hostSide,seed:online.seed}));$('ol-out').value=code;
    const lk=/^https?:/.test(location.protocol)?location.href.split('#')[0]+'#'+code:'';$('ol-link').value=lk;$('ol-linkrow').hidden=!lk;
    olMsg('Código listo: envíaselo a tu rival y pega aquí su respuesta.');
  }catch(e){olMsg('Error: '+e.message);}
}
async function olConecta(){try{const o=JSON.parse(await unzip($('ol-in').value.trim().replace(/^TAMO:/,'')));await online.pc.setRemoteDescription(o.d);olMsg('Conectando…');}catch(e){olMsg('Código no válido: '+e.message);}}
async function olGuest(){
  try{const o=JSON.parse(await unzip($('ol-in2').value.trim().replace(/^TAMO:/,'')));const pc=olNew('guest');online.hostSide=o.side;online.seed=o.seed;
    pc.ondatachannel=e=>setupCh(e.channel);await pc.setRemoteDescription(o.d);const a=await pc.createAnswer();await pc.setLocalDescription(a);await iceDone(pc);
    $('ol-out2').value='TAMO:'+await zip(JSON.stringify({d:pc.localDescription}));olMsg('Respuesta lista: envíasela a tu rival. La partida empezará sola al conectar.');
  }catch(e){olMsg('Error: '+e.message);}
}
function setupCh(ch){
  online.ch=ch;
  ch.onopen=()=>{showOv('online',false);if(online.role==='host'){if(online.resume&&g){sendState(true);for(const [id,rq] of online.reqs)osend({t:'dec',id,req:rq});toast('Reconectado.',2500);render();}else olStartHost();}else toast(online.resume?'Reconectado. Recibiendo la partida…':'Conectado. Esperando a que empiece la partida…',3000);};
  ch.onclose=()=>{if(online&&online.ch===ch)olLost();};
  ch.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}
    if(m.t==='chunk'){const b=(online.buf[m.id]=online.buf[m.id]||[]);b[m.i]=m.d;if(b.filter(x=>x!=null).length===m.n){delete online.buf[m.id];try{onmsg(JSON.parse(b.join('')));}catch(x){console.error(x);}}return;}
    onmsg(m);};
}
function osend(o){
  if(!online||!online.ch||online.ch.readyState!=='open')return;const j=JSON.stringify(o);
  if(j.length<14000){online.ch.send(j);return;}const id=++online.cid,n=Math.ceil(j.length/12000);
  for(let i=0;i<n;i++)online.ch.send(JSON.stringify({t:'chunk',id,i,n,d:j.slice(i*12000,(i+1)*12000)}));
}
const slim=()=>{const o=Object.assign({},g.s,{log:g.s.log.slice(-80)});
  /* the guest never receives type/strength of the host's unrevealed pieces (queries verified equal on redacted state) */
  if(online&&online.role==='host')o.pieces=g.s.pieces.map(p=>(p.side===online.hostSide&&!p.rev&&!p.dead)?Object.assign({},p,{t:'?',s:1,max:1}):p);
  return o;};
function sendState(init){if(online&&online.role==='host'&&g)osend({t:init?'init':'state',hs:online.hostSide,s:slim()});}
function orpc(fn,args){return new Promise(res=>{const id=++online.rid;online.pend.set(id,res);osend({t:'rpc',id,fn,args});});}
function olStartHost(){
  H=online.hostSide;g=Game.create(D,{seed:online.seed},{});undoStack=[];attach();showApp(true);fit();set3D(cfg.vista==='3d');startFlow();sendState(true);
  toast(`Partida online: tú juegas con ${SN[H]}.`,4000);
}
function olApply(s){
  const keep=g.s.log;g.s=s;
  if(!s.log||s.log.length<keep.length){/* tail only */}
  trackChange();sel=sel.filter(i=>{const p=g.P(i);return p&&!p.dead&&p.loc!=null&&!(g.T.acted&&g.T.acted[i])&&p.side===H;});
  if(mode==='dest'&&g.T.side!==H){mode='idle';dests=[];}
  render();
}
async function onmsg(m){
  if(!online)return;
  if(m.t==='init'&&online.role==='guest'){
    for(const [,f] of online.pend)try{f({ok:false,err:'Conexión restablecida: repite la acción'});}catch(e){}online.pend.clear();
    H=OPP(m.hs);g=new Game(D,m.s,{});undoStack=[];for(const f of RPCS)g[f]=(...a)=>orpc(f,a);attach();showApp(true);fit();set3D(cfg.vista==='3d');render();toast(`Partida online: tú juegas con ${SN[H]}.`,4000);
  }else if(m.t==='state'&&online.role==='guest'&&g){olApply(m.s);}
  else if(m.t==='dec'){if(online.answering.has(m.id))return;online.answering.add(m.id);let v=null;try{v=await human.decide(m.req);}catch(e){console.error(e);}online.answering.delete(m.id);osend({t:'decr',id:m.id,v:v===undefined?null:v});}
  else if(m.t==='decr'||m.t==='rpcr'){const f=online.pend.get(m.id);online.pend.delete(m.id);if(online.reqs)online.reqs.delete(m.id);if(f)f(m.t==='decr'?m.v:m.res);}
  else if(m.t==='rpc'&&online.role==='host'&&g){
    let res;
    if(!RPCS.includes(m.fn)||g.s.over||g.T.side!==OPP(H))res={ok:false,err:'No es tu turno'};
    else{try{res=await g[m.fn](...m.args);}catch(e){console.error(e);res={ok:false,err:String(e.message||e)};}}
    sendState();osend({t:'rpcr',id:m.id,res:res===undefined?{ok:true}:res});save();render();
  }
}


a11yLabels();applyA11y();
setTimeout(olBootHash,500);
{const sp=document.getElementById('splash');if(sp){sp.style.opacity='0';setTimeout(()=>sp.remove(),350);}}
/* ---------- keyboard ---------- */
document.addEventListener('keydown',e=>{
  const k=e.key;
  if(!$('docs').hidden){
    if(k==='Escape'){docs(false);return;}
    if(e.target.id==='dq'){if(k==='Enter'){e.preventDefault();if(dqLast!==dqNorm())dbuscar();else dsig(e.shiftKey?-1:1);}return;}
    if(/INPUT|SELECT/.test(e.target.tagName||''))return;
    if(k==='ArrowRight'||k==='PageDown')dpag(1);else if(k==='ArrowLeft'||k==='PageUp')dpag(-1);else if(k==='+'||k==='=')dzoom(1);else if(k==='-')dzoom(-1);
    return;
  }
  if(/INPUT|TEXTAREA|SELECT/.test((e.target.tagName||'')))return;
  if(!$('modal').hidden){if(/^[1-9]$/.test(k)&&modalKeys&&modalKeys[+k-1])modalKeys[+k-1]();return;}
  if(k==='Escape'){if(!$('menu').hidden){menu(false);return;}if(replaying){rstop();return;}let c=false;['ajustes','partidas','reglas','tuto','zcard','zloc','train','online'].forEach(i=>{if(!$(i).hidden){$(i).hidden=true;c=true;}});if(!$('diario').hidden){diario(false);c=true;}if(!c&&g){sel=[];dests=[];mode='idle';render();}return;}
  if(k==='d'||k==='D'){docs(true);return;}
  if(!g)return;
  if(k==='r'||k==='R'){replay();return;}
  if(k==='u'||k==='U')undo();else if(k==='+'||k==='=')zoomAt(1.3);else if(k==='-')zoomAt(1/1.3);else if(k==='0'||k==='f'||k==='F')fit();
  else if(k==='a'||k==='A')ajustes();else if(k==='h'||k==='H')reglas(true);else if(k==='s'||k==='S')partidas(true);else if(k==='l'||k==='L')diario();else if(k==='m'||k==='M')limpio();else if(k==='t'||k==='T')trToggle();else if(k==='o'||k==='O')east();else if(k==='3')vista3d();else if(is3&&(k==='['||k==='q'||k==='Q'))cam('rot',-20);else if(is3&&(k===']'||k==='e'||k==='E'))cam('rot',20);else if(k==='Enter')fin();
});

function ensure3D(){
  if(v3)return v3;if(!lz3d())return v3;
  const A3=window.TAMA3||{};
  try{
  v3=window.TAM3D.create({host:$('mapwrap'),D,board:'data:image/jpeg;base64,'+window.TAMBOARD,SPR,felt:A3.felt,tokA:A3.tokA,tokF:A3.tokF,TIMES,quality:cfg.cal,
    stepGeo:A3.step?A3.step.map(window.TAM3D.objGeometry):null,clockGeo:A3.clock?window.TAM3D.objGeometry(A3.clock):null,
    getGame:()=>g,getH:()=>H,getSel:()=>sel,getDests:()=>curD(),getFocus:()=>focus,getEast:()=>showEast,getLabels:()=>cfg.nombres,OPP,getTrails:()=>({show:trShow&&!limpioOn,items:trails,last:trStep}),getCB:()=>!!cfg.daltonico,getHl:()=>(trShow&&!limpioOn)?hlPid:null,
    dims,layout,slotPos,seen,sprKey,onTap:onTap3,onHover:hover3,onDowngrade:q=>toast('Calidad 3D ajustada para mantener la fluidez',2500)});
  }catch(e){console.error(e);v3=null;}
  return v3;
}
function set3D(on){
  if(on&&!ensure3D())on=false;is3=on;cfg.vista=on?'3d':'2d';saveCfg();
  svg.style.display=on?'none':'';$('c3dctl').hidden=!on;$('b3d').setAttribute('aria-pressed',on);$('mapwrap').classList.toggle('m3d',on);
  if(v3)v3.setVisible(on);if(on&&g){v3.setLimpio(limpioOn);v3.update(true);setTimeout(()=>{v3.resize();orient(true);},50);}else if(g)fit();
}
function orient(instant){if(!is3||!v3)return;const r=$('mapwrap').getBoundingClientRect();const portrait=r.height>r.width*1.05;if(document.documentElement.classList.contains('land')){v3.fill(instant);return;}v3.setYaw(portrait?(H==='A'?-90:90):0,instant);}
window.addEventListener('orientationchange',()=>setTimeout(()=>orient(false),300));
function vista3d(){set3D(!is3);}
function cam(a,v){if(!is3||!v3)return;if(a==='rot')v3.rotate(v);else if(a==='tilt')v3.tilt(v);else v3.preset(a==='obl'?'obl':a);}
function east(){showEast=!showEast;$('beast').setAttribute('aria-pressed',showEast);drawHi();toast(showEast?'Locales al este de la línea de objetivo resaltados':'Línea de objetivo oculta',1600);}

/* ---------- recording + replay of the rival's turn, camera guidance ---------- */
let rec=null,lastAI=null,replaying=false,abortRep=false,paused=false,learned=false,undoLock=false;
const speed=()=>(+cfg.rv)||1;
const dur=ms=>ms*(+cfg.vel)/speed();      // live AI turn (respects the AI-speed setting)
const rdur=ms=>ms/speed();                 // replay
async function wait(ms){let left=ms;while(left>0){if(abortRep)return;await new Promise(r=>setTimeout(r,50));if(!paused)left-=50;}}
function snapFrame(first){
  const s=g.s,ps=s.pieces,sig=ps.map(p=>[p.loc,p.pos,p.s,p.dead?1:0,p.hold,p.org?1:0,p.rev?1:0].join('|')),ms=JSON.stringify([s.track,s.com]);
  const changed=new Set();
  if(rec.prev)ps.forEach((p,i)=>{if(sig[i]!==rec.prev[i]){if(p.loc!=null)changed.add(p.loc);const o=rec.prevLoc[i];if(o!=null)changed.add(o);}});
  const lines=s.log.slice(rec.ln).map(l=>l.t);
  const same=rec.prev&&!changed.size&&ms===rec.msig&&sig.every((x,i)=>x===rec.prev[i]);
  rec.ln=s.log.length;
  if(!first&&same&&!lines.length)return;
  if(!first&&same&&rec.frames.length){const f=rec.frames[rec.frames.length-1];f.lines=f.lines.concat(lines);return;}
  rec.frames.push({s:JSON.stringify(Object.assign({},s,{log:[]})),lines,locs:[...changed]});
  rec.prev=sig;rec.prevLoc=ps.map(p=>p.loc);rec.msig=ms;
}
function candLocs(c){
  const L=[],P=i=>g.P(i),ad=ids=>(ids||[]).forEach(i=>{const p=P(i);if(p&&p.loc!=null)L.push(p.loc);});
  ad(c.ids);if(c.id!=null)ad([c.id]);
  if(c.k==='off'&&c.d)L.push(c.d.loc);
  if(c.k==='man'||c.k==='rc'||c.k==='asl'){const a=g.d.app[c.key];if(a)L.push(a.a,a.b);}
  if(c.k==='asl'&&c.loc!=null)L.push(c.loc);
  if(c.k==='road'&&c.steps){const s=c.steps[c.steps.length-1];if(s&&s.to!=null)L.push(s.to);}
  return L.filter(x=>x!=null);
}
function camTo(locs,ms){
  if(!cfg.cam||!locs||!locs.length)return;
  const pts=[...new Set(locs)].map(l=>g.d.loc[l]).filter(Boolean);if(!pts.length)return;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(l=>{x0=Math.min(x0,l.ax);x1=Math.max(x1,l.ax);y0=Math.min(y0,l.ay);y1=Math.max(y1,l.ay);});
  const r=$('mapwrap').getBoundingClientRect();const w=Math.max(300,x1-x0+340),h=Math.max(300,y1-y0+340);
  const k=Math.max(0.3,Math.min(0.9,Math.min(r.width/w,r.height/h)));
  centerOn((x0+x1)/2,(y0+y1)/2,k,Math.max(250,ms||420));
}
function showStrip(mode){
  const s=$('rstrip');if(!mode){s.hidden=true;paused=false;return;}
  s.hidden=false;$('rstop').hidden=mode!=='rep';$('rpause').textContent=paused?'▶':'⏸';$('rv1').setAttribute('aria-pressed',speed()===1);$('rv2').setAttribute('aria-pressed',speed()===0.5);
}
function rv(v){cfg.rv=v;saveCfg();$('aj-rv').value=v;if(!$('rstrip').hidden)showStrip(replaying?'rep':'live');}
function rpause(){paused=!paused;$('rpause').textContent=paused?'▶':'⏸';}
function rstop(){abortRep=true;}
async function replay(){
  if(replaying)return;
  if(busy){toast('Espera a que termine la acción en curso.');return;}
  if(!lastAI||lastAI.frames.length<2){toast('Todavía no hay un turno del rival que repetir.');return;}
  const orig=g.s,origLog=orig.log,keep={focus},trSave=[trails,hlPid,trStep];trails=[];hlPid=new Set();let prevSnap=null;
  replaying=true;busy=true;abortRep=false;paused=false;sel=[];dests=[];mode='idle';showStrip('rep');bar();
  try{
    const fr=lastAI.frames;
    for(let i=0;i<fr.length&&!abortRep;i++){
      const f=fr[i];g.s=Object.assign(JSON.parse(f.s),{log:origLog});{const cs=snapOf(g.s);if(prevSnap)trailAdd(trailDiff(prevSnap,cs),f.lines.length?f.lines[f.lines.length-1]:'');prevSnap=cs;}
      focus=f.locs.length?f.locs[f.locs.length-1]:null;drawPieces();drawHi();
      $('rcap').textContent=`${TIMES[Math.min(lastAI.round,15)]} · ${SN[lastAI.side]}${f.lines.length?' — '+f.lines.join(' · '):' — situación al empezar el turno'}`;
      if(f.locs.length)camTo(f.locs,rdur(420));
      await wait(f.locs.length?rdur(1300):rdur(700));
    }
  }catch(e){console.error(e);}
  finally{g.s=orig;[trails,hlPid,trStep]=trSave;replaying=false;abortRep=false;busy=false;showStrip(false);focus=keep.focus;render();}
}
function aprende(){
  try{
    if(!cfg.aprende||!ai||!g||!g.s.over)return;
    const side=ai.side,w=g.s.over.winner,md=g.morale('A')-g.morale('F');
    const eastA=g.onMap('A').filter(p=>g.d.loc[p.loc]&&g.d.loc[p.loc].east).length;
    const R=(w===side?1:-1)+0.03*(side==='A'?md:-md)+0.12*(side==='A'?1:-1)*Math.min(3,eastA)/3;
    if(ai.trace&&ai.trace.length){window.TAMAI.reinforce(ai.P,ai.trace,R,0.02);ai.P.gen=(ai.P.gen||0)+1;store.set('tam.P2',JSON.stringify(ai.P));toast('La IA ha aprendido de esta partida.',3500);}
    ai.trace=[];
  }catch(e){console.error(e);}
}

/* ---------- documents viewer (PDF.js, fully offline) ---------- */
let pdfLib=null,pdfList=null,pdfDoc=null,pdfId=null,pdfPage=1,pdfZ=1,pdfTok=0,dRes=[],dCur=-1,dqLast='';
const ZS=[0.6,0.8,1,1.25,1.5,2,2.5,3];
/* accent/ligature-insensitive text with a map back to original offsets (LaTeX PDFs store ü as ¨u) */
function normMap(s){let o='',m=[];for(let i=0;i<s.length;i++){let n=/[¨´`ˆ˜¸¯˘˙˚˝˛ˇ]/.test(s[i])?'':s[i].normalize('NFKD').replace(/[\u0300-\u036f]/g,'');n=n.toLowerCase();for(const ch of n){o+=ch;m.push(i);}}return{s:o,m};}
const norm=s=>normMap(s).s;
const dqNorm=()=>norm($('dq').value.replace(/\s+/g,' ').trim());
function pdfData(){if(!pdfList)pdfList=JSON.parse($('pdfdata').textContent);return pdfList;}
function pdfEnsure(){
  if(pdfLib)return pdfLib;
  const s=document.createElement('script');s.textContent=$('pdfjslib').textContent;document.head.appendChild(s);
  pdfLib=window.pdfjsLib;pdfLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([$('pdfworker').textContent],{type:'text/javascript'}));return pdfLib;
}
function docs(on){if(on!==false&&document.readyState==='loading'){toast('Cargando documentos…',1500);window.addEventListener('load',()=>docs(true),{once:true});return;}
  if(on===false){$('docs').hidden=true;return;}
  const L=pdfData(),sel=$('dsel');
  if(!sel.options.length){L.forEach(d=>{const o=document.createElement('option');o.value=d.id;o.textContent=d.t;sel.appendChild(o);});
    sel.onchange=()=>{pdfOpen(sel.value,1);if($('dq').value.trim()&&!$('dall').checked)dbuscar();};
    $('dq').addEventListener('input',()=>{clearTimeout(dTimer);dTimer=setTimeout(dbuscar,380);});
    $('dall').onchange=()=>{if($('dq').value.trim())dbuscar();};}
  $('docs').hidden=false;
  if(!pdfDoc)pdfOpen(sel.value||L[0].id,1);
}
let dTimer=0;
async function pdfOpen(id,page,hl,nth){
  const L=pdfData(),d=L.find(x=>x.id===id);if(!d)return;const tok=++pdfTok;
  $('dsel').value=id;$('pdfmsg').hidden=false;$('pdfmsg').textContent='Cargando…';$('pdfpage').hidden=true;
  try{
    const lib=pdfEnsure();
    if(pdfId!==id||!pdfDoc){
      if(pdfDoc){try{pdfDoc.destroy();}catch(e){}pdfDoc=null;}
      const bin=atob(d.b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const doc=await lib.getDocument({data:u,isEvalSupported:false}).promise;if(tok!==pdfTok){doc.destroy();return;}pdfDoc=doc;pdfId=id;
    }
    pdfPage=Math.max(1,Math.min(page||1,pdfDoc.numPages));
    await pdfShow(hl,nth,tok);
  }catch(e){console.error(e);$('pdfmsg').hidden=false;$('pdfmsg').textContent='No se pudo mostrar el documento: '+e.message;}
}
let showTok=0,showQ=Promise.resolve();
function pdfShow(hl,nth,tok){const my=++showTok;const run=showQ.then(()=>my===showTok?pdfShow1(hl,nth,tok):undefined);showQ=run.catch(()=>{});return run;}
async function pdfShow1(hl,nth,tok){
  tok=tok||pdfTok;if(!pdfDoc)return;
  const page=await pdfDoc.getPage(pdfPage);if(tok!==pdfTok)return;
  const box=$('pdfscroll'),avail=Math.max(200,box.clientWidth-16),b=page.getViewport({scale:1});
  const scale=avail/b.width*pdfZ,vp=page.getViewport({scale});
  let dpr=Math.min(window.devicePixelRatio||1,3);while(vp.width*vp.height*dpr*dpr>14e6&&dpr>1)dpr-=0.25;
  const cv=$('pdfcv');cv.width=Math.floor(vp.width*dpr);cv.height=Math.floor(vp.height*dpr);cv.style.width=vp.width+'px';cv.style.height=vp.height+'px';
  const tl=$('pdftext');tl.innerHTML='';tl.style.setProperty('--scale-factor',vp.scale);tl.style.width=vp.width+'px';tl.style.height=vp.height+'px';
  $('pdfmsg').hidden=true;$('pdfpage').hidden=false;
  await page.render({canvasContext:cv.getContext('2d'),viewport:vp,transform:dpr!==1?[dpr,0,0,dpr,0,0]:null}).promise;if(tok!==pdfTok)return;
  const tc=await page.getTextContent();const divs=[];
  await pdfLib.renderTextLayer({textContentSource:tc,container:tl,viewport:vp,textDivs:divs}).promise;if(tok!==pdfTok)return;
  const q=hl!==undefined?hl:dqLast,H=$('pdfhl');H.innerHTML='';H.style.width=vp.width+'px';H.style.height=vp.height+'px';
  $('dpg').textContent=`${pdfPage} / ${pdfDoc.numPages}`;$('dzm').textContent=Math.round(pdfZ*100)+'%';
  const rs=q?hlRects(tc,vp,q):[];
  rs.forEach(r=>{const e=document.createElement('i');e.style.cssText=`left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;H.appendChild(e);});
  const ms=[...H.children];
  if(ms.length){const m=ms[Math.min(nth||0,ms.length-1)];m.classList.add('cur');const bx=box.getBoundingClientRect(),mr=m.getBoundingClientRect();box.scrollTop+=mr.top-bx.top-bx.height/2;box.scrollLeft+=mr.left-bx.left-bx.width/2;}
  else box.scrollTop=0;
}
function hlRects(tc,vp,q){
  const out=[],U=pdfLib.Util;
  const scan=terms=>{for(const it of tc.items){if(!it.str)continue;const nm=normMap(it.str),n=nm.s;let np=0;
    while(true){let bi=-1,bl=0;for(const t of terms){const i=n.indexOf(t,np);if(i>=0&&(bi<0||i<bi)){bi=i;bl=t.length;}}if(bi<0)break;np=bi+bl;
      const a=nm.m[bi],z=nm.m[bi+bl-1]+1,L=it.str.length,tx=U.transform(vp.transform,it.transform),fh=Math.hypot(tx[2],tx[3]),w=it.width*vp.scale;
      if(Math.abs(tx[1])>0.01*Math.abs(tx[0]))continue;
      out.push({x:tx[4]+w*a/L,y:tx[5]-fh*0.82,w:Math.max(3,w*(z-a)/L),h:fh*1.05});}}};
  scan([q]);if(!out.length){const w=q.split(' ').filter(x=>x.length>2);if(w.length>1)scan(w);}
  return out;
}
function hlDivs(divs,q){
  const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const mark=terms=>{let any=false;for(const d of divs){const s=d.textContent;if(!s)continue;const nm=normMap(s),n=nm.s;let out='',pos=0,np=0,hit=false;
      while(true){let bi=-1,bl=0;for(const t of terms){const i=n.indexOf(t,np);if(i>=0&&(bi<0||i<bi)){bi=i;bl=t.length;}}if(bi<0)break;const a=nm.m[bi],z=nm.m[bi+bl-1]+1;out+=esc(s.slice(pos,a))+'<mark>'+esc(s.slice(a,z))+'</mark>';pos=z;np=bi+bl;hit=true;}
      if(hit){d.innerHTML=out+esc(s.slice(pos));any=true;}}return any;};
  if(!mark([q])){const w=q.split(' ').filter(x=>x.length>2);if(w.length>1)mark(w);}
}
function dpag(d){if(!pdfDoc)return;const p=pdfPage+d;if(p<1||p>pdfDoc.numPages)return;pdfPage=p;pdfShow(dqLast||undefined).catch(e=>console.error(e));$('pdfscroll').scrollTop=0;}
function dzoom(d){if(d===0)pdfZ=1;else{let i=ZS.findIndex(z=>Math.abs(z-pdfZ)<.01);if(i<0)i=2;pdfZ=ZS[Math.max(0,Math.min(ZS.length-1,i+d))];}pdfShow(dqLast||undefined).catch(e=>console.error(e));}
function dbuscar(){
  const raw=$('dq').value.replace(/\s+/g,' ').trim(),q=norm(raw);dqLast=q;const R=$('dres');dRes=[];dCur=-1;
  if(!q){R.hidden=true;$('dcnt').textContent='';if(pdfDoc)pdfShow('').catch(e=>console.error(e));return;}
  const L=pdfData(),scope=$('dall').checked?L:L.filter(x=>x.id===($('dsel').value||pdfId));
  for(const d of scope)d.pages.forEach((tx,pi)=>{const s=tx.replace(/\s+/g,' '),nm=normMap(s),n=nm.s;let pos=0,k=0;while(dRes.length<400){const i=n.indexOf(q,pos);if(i<0)break;const a=nm.m[i],z=nm.m[i+q.length-1]+1;dRes.push({doc:d.id,t:d.t,page:pi+1,nth:k++,sn:[s.slice(Math.max(0,a-45),a),s.slice(a,z),s.slice(z,z+60)]});pos=i+Math.max(1,q.length);}});
  const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  R.hidden=false;R.innerHTML=dRes.length?'':'<div>Sin resultados.</div>';
  dRes.forEach((r,i)=>{const e=document.createElement('div');e.innerHTML=`<small>${esc(r.t)} · pág. ${r.page}</small>…${esc(r.sn[0])}<mark>${esc(r.sn[1])}</mark>${esc(r.sn[2])}…`;e.onclick=()=>{dir(i);if(window.innerWidth<700)R.hidden=true;};R.appendChild(e);});
  $('dcnt').textContent=dRes.length?`${dRes.length}${dRes.length>=400?'+':''} resultado(s)`:'0 resultados';
  if(dRes.length)dir(0);else if(pdfDoc)pdfShow(q).catch(e=>console.error(e));
}
function dir(i){
  if(!dRes.length)return;dCur=(i+dRes.length)%dRes.length;const r=dRes[dCur];
  [...$('dres').children].forEach((c,j)=>c.classList.toggle('on',j===dCur));
  const el=$('dres').children[dCur];if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});
  $('dcnt').textContent=`${dCur+1} / ${dRes.length}`;
  pdfOpen(r.doc,r.page,dqLast,r.nth);
}
function dlista(){if(dRes.length)$('dres').hidden=!$('dres').hidden;}
function dsig(d){if(!dRes.length){dbuscar();return;}dir(dCur+d);}

window.TAM={dlista,replay,rv,rpause,rstop,docs,dpag,dzoom,dbuscar,dsig,vista3d,cam,reiniciaIA,east,fin,undo,partidas,ajustes,tuto,tutoPaso,reglas,diario,limpio,fit,zoom:f=>zoomAt(f),guardaRanura,copiaCodigo,importaCodigo,nueva,entrena:()=>trainPanel(true),trToggle,zcClose,zcBack,zlClose,zlBack,trainPanel,trainGo,trainStop,olPanel,olElige,olHost,olConecta,olGuest,olCopia,landPick,landDest,coachOff,applyA11y,olReconnect,olResumeSaved,olShare,olPega,backupExport,backupImport,quick:()=>qd,combatTest:n=>{combatShow(n)},menu,sheetTab:sheetTabSet,sheetMin};
window.__tam={pickPiece,trackChange,get lastPts(){return lastPts},get online(){return online},get trails(){return trails},get hlPid(){return hlPid},showCard,showLoc,cfmThen,sendState,applyOri,get cfg(){return cfg},get g(){return g},get v3(){return v3},get ai(){return ai},get lastAI(){return lastAI},get undoStack(){return undoStack},get undoLock(){return undoLock},human,run,onTap3};
applyTheme();bindCfg();titleScreen();
$('accsel').onchange=e=>landPick(e.target.value);$('destsel').onchange=e=>landDest(e.target.value);
window.addEventListener('resize',applyOri);window.addEventListener('orientationchange',()=>setTimeout(applyOri,250));applyOri();
$('ayuda-plat').textContent=({phone:'En el móvil: arrastra con un dedo para mover el tablero, pellizca para acercar, gira con dos dedos y toca una pieza para ver sus acciones. Los botones de abajo inclinan la cámara 3D.',tablet:'En la tableta: arrastra con un dedo para mover el tablero, pellizca para acercar, gira con dos dedos y toca una pieza para ver sus acciones. Los botones de abajo inclinan la cámara 3D.',pc:'En el PC: arrastra con el botón izquierdo para mover, rueda para acercar, botón derecho (o Mayús + arrastrar) para orbitar en 3D, clic en una pieza para ver sus acciones. Teclas: 3 cambia 2D/3D, Q/E giran la cámara.'})[PLAT];
})();
