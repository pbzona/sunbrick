import './style.css';
import { Scene } from './scene';
import { PHASES,META,MAX,key,up,start,lookup,validation,lit,paths,accessible,report,type Block,type Pos,type Tool,type Facing,FACINGS,turn,landings,address,walkable,links } from './sim';
const icons:Record<string,string>={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',room:'<path d="m3 9 9-5 9 5v9l-9 5-9-5zM3 9l9 5 9-5m-9 5v9m-5-7v-4m10 5v-4"/>',stairs:'<path d="M3 20h18V4h-5v5h-4v5H8v5H3Z"/>',awning:'<path d="M4 9 7 4h10l3 5v3H4zm3 3v8m10-8v8M9 12l1-8m4 0 1 8"/>',inspect:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',remove:'<path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-4 3v7m2-7v7"/>',rotate:'<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6"/>',reset:'<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',home:'<path d="M3 11 12 4l9 7M6 10v10h12V10m-8 10v-6h4v6"/>',brick:'<path d="M3 6h18v12H3zM3 12h18M9 6v6m6 0v6"/>',check:'<path d="m5 12 4 4L19 6"/>',play:'<path d="m9 5 11 7-11 7z"/>',eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',layers:'<path d="m3 9 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',undo:'<path d="M5 7v6h6m-6 0 4-4a6 6 0 0 1 10 5v3"/>',chevron:'<path d="m9 5 7 7-7 7"/>'};
const icon=(k:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const tools:Tool[]=['inspect','room','stairs','awning','remove'];
const toolLabel={inspect:'Inspect',room:'Terrace room',stairs:'Stairs',awning:'Shade sail',remove:'Reclaim'};
const hotkey=['V','1','2','3','X'];
const $=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as E;
$('app').innerHTML=`
<header class="mast"><div class="brand"><span class="brandmark">${icon('sun')}</span><div><div class="wordmark">Sunbrick<span>.</span></div><div class="tag">A CLIFFSIDE COLONY</div></div></div><div class="ledger"><span>THE FIRST TERRACE</span><i></i><span id="day">DAY 01</span></div><div class="resources"><div class="brick">${icon('brick')} <b id="stock">6</b><span>BRICKS</span></div><button id="reset" class="icon-btn" title="Reset settlement" aria-label="Reset settlement">${icon('reset')}</button></div></header>
<main class="layout">
<section class="game" aria-label="Settlement view">
 <div id="stage" class="stage" data-phase="2">
  <div class="top-hud"><span class="section-num">SITE 01</span><strong>Ochre Shelf</strong></div>
  <div class="cam"><button id="left" title="Rotate left (Q)" aria-label="Rotate left">${icon('rotate')}</button><button id="right" title="Rotate right (E)" aria-label="Rotate right"><span class="flip">${icon('rotate')}</span></button><button id="zoom-in" title="Zoom in" aria-label="Zoom in">${icon('plus')}</button><button id="zoom-out" title="Zoom out" aria-label="Zoom out">${icon('minus')}</button><button id="home" title="Reset camera" aria-label="Reset camera">${icon('home')}</button></div>
  <span id="nursery-pin" class="pin nursery"><i></i> Nursery</span><span id="kiln-pin" class="pin kiln"><i></i> Sun kiln</span><span id="west-pin" class="bearing">W</span><span id="east-pin" class="bearing">E</span>
  <div id="webgl-error" class="webgl-error" hidden>This browser couldn't start WebGL. Try a browser with hardware acceleration enabled.</div>
  <div id="target-pin" class="target-pin" hidden></div>
  <div class="viewopts"><button id="overlay" title="Toggle sun overlay (H)">${icon('eye')} <span>Sun overlay</span></button><div class="layer">${icon('layers')}<select id="floor" aria-label="Build level"><option value="-1">Auto level</option>${Array.from({length:MAX+1},(_,i)=>`<option value="${i}">Level ${i}</option>`).join('')}</select></div></div>
 </div>
 <div class="builders"><div class="tools" role="toolbar" aria-label="Construction tools">${tools.map((t,i)=>`<button class="tool" data-tool="${t}" title="${toolLabel[t]} (${hotkey[i]})"><span class="tool-icon">${icon(t)}</span><span>${toolLabel[t]}${t==='room'||t==='stairs'||t==='awning'?`<small>${META[t].cost}</small>`:''}</span><kbd>${hotkey[i]}</kbd></button>`).join('')}<button id="undo" class="icon-btn" aria-label="Undo construction edit" title="Undo (Ctrl+Z)">${icon('undo')}</button></div><div class="workbench"><p id="hint" class="hint" aria-live="polite"></p><div class="work-actions"><button id="facing" class="work-btn" title="Rotate stairs (R / Shift+R)" hidden>${icon('rotate')} <span></span><kbd>R</kbd></button><button id="confirm-tile" class="work-btn confirm-tile" hidden>${icon('check')} <span>Place</span></button></div></div></div>
 <div class="bottomline"><span><b>VIEW</b> Drag to orbit <i>·</i> Scroll to zoom</span><span><b>SETTLERS</b> 6 geckos</span></div>
</section>
<aside class="panel">
 <div class="panel-head"><span class="eyebrow">FIELD NOTES / 01</span><h1>The first<br/>terrace</h1><p>Build up, not out. Give the hatchlings shade without stealing the sun from your kiln.</p></div>
 <div class="panel-body"><div class="panel-label">SETTLEMENT GOALS <span id="score">1 / 3</span></div><div id="goals" class="goals"></div>
 <details id="guidance"><summary>${icon('chevron')} Need a hint?</summary><p>The afternoon sun comes from the west. Try putting something tall just west of the nursery. Put a stair beside the upper room and point its arrow at the room. The foot of the stair needs a clear path to the gate.</p></details>
 <div class="sun-panel"><div class="panel-label">SUNLIGHT FORECAST <span id="sun-hour">16:00</span></div><div id="phases" class="phases">${PHASES.map((p,i)=>`<button data-phase="${i}" title="${p.hour}">${p.label}</button>`).join('')}</div><div id="forecast" class="forecast"></div></div>
 <button id="run" class="run">${icon('play')}<span>Run the day</span><small>→</small></button><p id="result" class="result" aria-live="polite">Forecasts are free. Run the day to test your build.</p></div>
</aside></main>`;
const query=new URLSearchParams(location.search), test=query.has('test'), STORE='sunbrick-save-v1';
let bs=start(), bricks=6, day=1, won=false, tool:Tool='inspect', phase=2, floor=-1, overlay=true, running=false;
let facing:Facing=0, pendingTap:Pos|null=null, targetPin:Pos|null=null;
let history:{bs:Block[];bricks:number}[]=[], hover:Pos|null=null, selected:Pos|null=null, scene:Scene|undefined, lastCursor:{x:number;y:number}|undefined;
if(!test)try{const s=JSON.parse(localStorage.getItem(STORE)??'null');if(s&&Array.isArray(s.bs)&&s.bs.some((b:Block)=>b.kind==='kiln')&&s.bs.some((b:Block)=>b.kind==='nursery')){bs=s.bs;bricks=s.bricks;day=s.day;won=!!s.won;}}catch{/* storage is optional */}
function save(){if(!test)try{localStorage.setItem(STORE,JSON.stringify({bs,bricks,day,won}));}catch{/* sandboxed or full */}}
const stage=$('stage');
function labels(){if(!scene)return;for(const kind of ['nursery','kiln'] as const){const b=bs.find(b=>b.kind===kind)!;const p=scene.project(b.x,b.y+1.24,b.z);const el=$(kind+'-pin');el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<15||p.x>scene.viewWidth-15||p.y<25||p.y>scene.viewHeight-25;}
 if(targetPin){const p=scene.project(targetPin.x,targetPin.y+.045,targetPin.z);const el=$('target-pin');el.style.left=p.x+'px';el.style.top=p.y+'px';}
 for(const [id,x] of [['west-pin',-.59],['east-pin',7.6]] as const){const p=scene.project(x,.04,4.65);const el=$(id);el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<15||p.x>scene.viewWidth-15||p.y<25||p.y>scene.viewHeight-25;}}
try{scene=new Scene(stage,labels);}catch(e){console.error(e);$('webgl-error').hidden=false;}
const msg=(text:string,state='')=>{$('result').textContent=text;$('result').dataset.state=state;};
function mark(ok:boolean,title:string,subs:string){return `<div class="goal ${ok?'met':''}"><div class="goal-icon">${ok?icon('check'):'<i></i>'}</div><div><strong>${title}</strong><small>${subs}</small></div></div>`;}
const outcome=(b:Block,build:Block[])=>phase===3?'Night':lit(build,b,phase)?'In sun':'In shade';
function refresh(rebuild=true){
 $('stock').textContent=String(bricks);$('day').textContent='DAY '+String(day).padStart(2,'0');$('stage').dataset.phase=String(phase);$('sun-hour').textContent=PHASES[phase].hour;
 const r=report(bs),n=r.cool,k=r.kiln[1]&&r.kiln[2],u=r.upper;
 $('score').textContent=`${Number(n)+Number(k)+Number(u)} / 3`;
 $('goals').innerHTML=mark(n,'Cool the nursery','Shade at 16:00')+mark(k,'Fire the kiln','Direct sun at 12:00 and 16:00')+mark(u,'Open an upper room','A room above ground, with a route from the gate');
 document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>{el.setAttribute('aria-pressed',String(el.dataset.tool===tool));el.disabled=running;});
 document.querySelectorAll<HTMLButtonElement>('.phases button').forEach(el=>{el.setAttribute('aria-pressed',String(Number(el.dataset.phase)===phase));el.disabled=running;});
 $('overlay').setAttribute('aria-pressed',String(overlay));($('undo') as HTMLButtonElement).disabled=running||!history.length;($('run') as HTMLButtonElement).disabled=running;($('reset') as HTMLButtonElement).disabled=running;
 $('run').querySelector('span')!.textContent=running?'Testing the build…':won?'Run another day':'Run the day';
 if(rebuild)scene?.rebuild(bs,phase,overlay,floor);
 updatePreview();
}
function updatePreview(){
 const why=hover?validation(bs,hover,tool,bricks,facing):'';
 const candidate=hover&&!why&&tool!=='inspect'?tool==='remove'?bs.filter(b=>key(b)!==key(hover!)):[...bs,{...hover,kind:tool,...(tool==='stairs'?{facing}:{})}]:bs;
 const rows=(['nursery','kiln'] as const).map(kind=>{
  const b=bs.find(b=>b.kind===kind)!,prev=outcome(b,bs),next=outcome(b,candidate);return `<div><span>${META[kind].name}</span><strong class="${next==='In sun'?'warm':next==='In shade'?'cool':''}">${prev===next?next:prev+' → '+next}</strong></div>`;
 });$('forecast').innerHTML=rows.join('');
 const now=report(bs), after=candidate===bs?now:report(candidate);
 const goals=[now.cool,now.kiln[1]&&now.kiln[2],now.upper], proposed=[after.cool,after.kiln[1]&&after.kiln[2],after.upper];
 $('goals').querySelectorAll('.goal').forEach((el,i)=>{
  const label=el.querySelector('.goal-preview');if(label)label.remove();
  el.classList.toggle('will-gain',!goals[i]&&proposed[i]);el.classList.toggle('will-lose',goals[i]&&!proposed[i]);
  if(goals[i]!==proposed[i]){const tag=document.createElement('span');tag.className='goal-preview';tag.textContent=proposed[i]?'On place':'Lost';el.append(tag);}
 });
 const b=lookup(bs,hover??selected??{x:-1,y:-1,z:-1}), level=hover?`${address(hover)} · L${hover.y} · `:'';
 let status:{low:boolean;high:boolean}|undefined;
 if(tool==='stairs'&&hover){
  const ends=landings(hover,facing);const next=why?bs:candidate;const route=paths(next);
  const upper=lookup(next,ends.high);
  // The upper exit can be a roof deck or an adjacent occupied room entrance.
  status={low:route.has(key(ends.low))&&links(next,hover).some(n=>key(n)===key(ends.low)),high:!!(upper?.kind==='room'||walkable(next,ends.high)&&links(next,up(hover)).some(n=>key(n)===key(ends.high)))};
 }
 if(tool==='inspect'){
  const route=b?paths(bs):null;
  $('hint').textContent=b?`${META[b.kind].name} · ${address(b)} · L${b.y}${b.kind==='stairs'?' · Uphill '+FACINGS[b.facing??0].label:''} · ${accessible(b,route!,bs)?'Reachable':'No path from the gate'}${b.kind==='nursery'||b.kind==='kiln'?' · '+outcome(b,bs):''}`:'Choose a tool. Build on a tile or on a flat rooftop.';
 } else if(why){$('hint').textContent=level+why;}
 else if(hover&&status){$('hint').textContent=level+(!status.low&&!status.high?'Neither landing connects yet.':!status.low?'Foot has no route to the gate.':!status.high?'Upper end has no landing yet.':'Both ends line up.');}
 else if(hover){$('hint').textContent=level+(tool==='remove'?'Reclaim and recover bricks.':`Place ${toolLabel[tool].toLowerCase()}.`);}
 else {$('hint').textContent=tool==='remove'?'Select a building to recover its bricks.':`${toolLabel[tool]} · ${META[tool].cost} bricks · Choose a tile or flat roof.`;}
 let g=hover;if(tool==='inspect'&&!hover)g=selected;
 const rotateButton=$<HTMLButtonElement>('facing');rotateButton.hidden=tool!=='stairs'||running;
 rotateButton.querySelector('span')!.textContent=`Uphill ${FACINGS[facing].mark}`;
 const confirm=$<HTMLButtonElement>('confirm-tile');confirm.hidden=!pendingTap||running||tool==='inspect';confirm.disabled=!!why;confirm.querySelector('span')!.textContent=tool==='remove'?'Reclaim':'Place';
 targetPin=hover&&tool!=='inspect'&&!running?hover:null;const pin=$('target-pin');pin.hidden=!targetPin;
 if(targetPin){pin.textContent=`${address(targetPin)} · L${targetPin.y}`;pin.dataset.invalid=String(!!why);labels();}
 scene?.preview(running||((tool==='inspect'||tool==='remove')&&g&&!lookup(bs,g))?null:g,tool,!why,facing,status);
}
function choose(t:Tool){if(running)return;tool=t;selected=null;pendingTap=null;hover=lastCursor&&scene?scene.pick(lastCursor.x,lastCursor.y,bs,tool,floor):null;refresh(false);}
function turnStairs(delta=1){if(running||tool!=='stairs')return;facing=turn(facing,delta);updatePreview();}
function apply(p:Pos){if(running)return;if(tool==='inspect'){selected=p;updatePreview();return;}if(validation(bs,p,tool,bricks,facing))return;
 history.push({bs:[...bs],bricks});
 if(tool==='remove'){const b=lookup(bs,p)!;bricks+=META[b.kind].cost;bs=bs.filter(x=>key(x)!==key(p));}
 else{bs=[...bs,{...p,kind:tool,...(tool==='stairs'?{facing}:{})}];bricks-=META[tool].cost;}
 save();hover=null;pendingTap=null;refresh();
}
function undo(){const h=!running&&history.pop();if(!h)return;bs=h.bs;bricks=h.bricks;hover=null;pendingTap=null;save();refresh();}
function rotate(d:number){scene?.orient(d);hover=pendingTap;updatePreview();}
function zoom(f:number){if(scene){scene.zoom=Math.max(.58,Math.min(2.35,scene.zoom*f));scene.cameraUpdate();hover=pendingTap;updatePreview();}}
function reset(){if(running||!window.confirm('Start over on Ochre Shelf? This resets the saved settlement.'))return;bs=start();bricks=6;day=1;won=false;history=[];phase=2;facing=0;floor=-1;($('floor') as HTMLSelectElement).value='-1';hover=null;selected=null;save();msg('Forecasts are free. Run the day to test your build.');choose('inspect');refresh();}
async function run(delay=test?10:670){
 if(running)return;running=true;hover=null;pendingTap=null;const r=report(bs);let fired=0;
 for(let i=0;i<4;i++){
  phase=i;refresh();
  if(i===0)msg('Dawn · The colony wakes.');
  if(i===1||i===2){const firedNow=r.kiln[i];if(firedNow){fired+=2;bricks+=2;$('stock').textContent=String(bricks);}msg(`${PHASES[i].label} · ${firedNow?'The kiln fires two bricks.':'The kiln stays cold.'}${i===2?(r.cool?' The hatchlings stay cool.':' The nursery overheats.') : ''}`);}
  if(i===3)msg('Dusk · The geckos settle in.');
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
 day++;history=[];running=false;phase=2;
 if(r.pass){const first=!won;won=true;msg(first?`Terrace complete! The hatchlings stayed cool, the kiln fired ${fired} bricks, and the upper room is open.`:`Another good day. The kiln fired ${fired} bricks.`,'win');}
 else{const misses=[!r.cool?'shade the nursery':null,!(r.kiln[1]&&r.kiln[2])?'keep the kiln in sun':null,!r.upper?'connect an upper room':null].filter(Boolean);msg(`Day complete · +${fired} bricks. Still to do: ${misses.join('; ')}.`,'retry');}
 save();refresh();
}
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>el.onclick=()=>choose(el.dataset.tool as Tool));
document.querySelectorAll<HTMLButtonElement>('.phases button').forEach(el=>el.onclick=()=>{phase=Number(el.dataset.phase);refresh();});
$('overlay').onclick=()=>{overlay=!overlay;refresh();}; $('floor').onchange=e=>{floor=Number((e.target as HTMLSelectElement).value);hover=null;pendingTap=null;refresh();};
$('left').onclick=()=>rotate(-Math.PI/4);$('right').onclick=()=>rotate(Math.PI/4);$('zoom-in').onclick=()=>zoom(1.2);$('zoom-out').onclick=()=>zoom(1/1.2);$('home').onclick=()=>{scene?.home();hover=pendingTap;updatePreview();}; $('facing').onclick=()=>turnStairs();$('confirm-tile').onclick=()=>{if(pendingTap)apply(pendingTap);};$('undo').onclick=undo;$('reset').onclick=reset;$('run').onclick=()=>{void run();};
window.addEventListener('keydown',e=>{if((e.target as HTMLElement)?.matches('input, select, textarea'))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return;}if(e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toUpperCase(),ti=hotkey.indexOf(k);if(ti>=0)choose(tools[ti]);if(k==='R')turnStairs(e.shiftKey?-1:1);if(k==='Q')rotate(-Math.PI/4);if(k==='E')rotate(Math.PI/4);if(k==='H'){overlay=!overlay;refresh();}if(k==='ESCAPE')choose('inspect');
});
if(scene){
 const canvas=scene.renderer.domElement;let drag:{id:number; x:number;y:number;initialX:number;initialY:number;moved:boolean;pan:boolean;orbitOnly:boolean}|null=null;
 const sample=(x:number,y:number)=>{lastCursor={x,y};if(!running){const next=scene!.pick(x,y,bs,tool,floor);if((next?key(next):'')!==(hover?key(hover):'')){hover=next;updatePreview();}}};
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.addEventListener('pointerdown',e=>{if(drag||e.button>2)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,initialX:e.clientX,initialY:e.clientY,moved:false,pan:e.shiftKey||e.button===1,orbitOnly:e.button!==0};canvas.setPointerCapture(e.pointerId);sample(e.clientX,e.clientY);});
 canvas.addEventListener('pointermove',e=>{const x=e.clientX,y=e.clientY;if(!drag){sample(x,y);return;}if(drag.id!==e.pointerId)return;
  if(!drag.moved&&Math.hypot(x-drag.initialX,y-drag.initialY)>5){drag.moved=true;hover=null;pendingTap=null;updatePreview();}
  if(drag.moved){const dx=x-drag.x,dy=y-drag.y;const s=scene!;
   if(drag.pan){const scale=.013/s.zoom;s.target.x-=Math.cos(s.az)*dx*scale+Math.sin(s.az)*dy*scale;s.target.z+=Math.sin(s.az)*dx*scale-Math.cos(s.az)*dy*scale;}
   else{s.az-=dx*.008;s.elevation=Math.max(.29,Math.min(1.28,s.elevation+dy*.007));}s.cameraUpdate();
  }drag.x=x;drag.y=y;
 });
 const finish=(e:PointerEvent,cancel=false)=>{if(!drag||drag.id!==e.pointerId)return;const click=!drag.moved&&!drag.pan&&!drag.orbitOnly&&!cancel;drag=null;if(click){sample(e.clientX,e.clientY);if(hover){
   if(e.pointerType==='touch'&&tool!=='inspect'&&(!pendingTap||key(pendingTap)!==key(hover))){pendingTap=hover;updatePreview();}
   else apply(hover);
  }else{pendingTap=null;updatePreview();}}};
 canvas.addEventListener('pointerup',e=>finish(e));canvas.addEventListener('pointercancel',e=>finish(e,true));canvas.addEventListener('pointerleave',()=>{if(!drag){lastCursor=undefined;hover=pendingTap;updatePreview();}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011));},{passive:false});
 let last=0;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function loop(t:number){if(t-last>29){scene!.draw(reduce?0:t/1000);last=t;}requestAnimationFrame(loop);}
 requestAnimationFrame(loop);
}
if(won)msg('Terrace complete. Keep building or run another day.','win');
refresh();
if(test)Object.assign(window,{sunbrick:{state:()=>({blocks:bs,bricks,day,won,phase,running,tool,facing,hover,pendingTap}),tile:(x:number,y:number,z:number)=>{const r=stage.getBoundingClientRect(),p=scene!.project(x,y,z);return {x:Math.round(r.x+p.x),y:Math.round(r.y+p.y)};}}});
