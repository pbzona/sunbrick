import './style.css';
import { Scene } from './scene';
import { PHASES,META,MAX,key,up,start,lookup,validation,lit,paths,accessible,report,type Block,type Pos,type Tool } from './sim';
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
  <div class="viewopts"><button id="overlay" title="Toggle sun overlay (H)">${icon('eye')} <span>Sun overlay</span></button><div class="layer">${icon('layers')}<select id="floor" aria-label="Build level"><option value="-1">Auto level</option>${Array.from({length:MAX+1},(_,i)=>`<option value="${i}">Level ${i}</option>`).join('')}</select></div></div>
 </div>
 <div class="builders"><div class="tools" role="toolbar" aria-label="Construction tools">${tools.map((t,i)=>`<button class="tool" data-tool="${t}" title="${toolLabel[t]} (${hotkey[i]})"><span class="tool-icon">${icon(t)}</span><span>${toolLabel[t]}${t==='room'||t==='stairs'||t==='awning'?`<small>${META[t].cost}</small>`:''}</span><kbd>${hotkey[i]}</kbd></button>`).join('')}<button id="undo" class="icon-btn" aria-label="Undo construction edit" title="Undo (Ctrl+Z)">${icon('undo')}</button></div><p id="hint" class="hint" aria-live="polite"></p></div>
 <div class="bottomline"><span><b>VIEW</b> Drag to orbit <i>·</i> Scroll to zoom</span><span><b>SETTLERS</b> 6 geckos</span></div>
</section>
<aside class="panel">
 <div class="panel-head"><span class="eyebrow">FIELD NOTES / 01</span><h1>The first<br/>terrace</h1><p>Build up, not out. Give the hatchlings shade without stealing the sun from your kiln.</p></div>
 <div class="panel-body"><div class="panel-label">SETTLEMENT GOALS <span id="score">1 / 3</span></div><div id="goals" class="goals"></div>
 <details id="guidance"><summary>${icon('chevron')} Need a hint?</summary><p>The afternoon sun comes from the west. Try putting something tall just west of the nursery. Connect the upper level to a ground-level stair so the geckos can use it.</p></details>
 <div class="sun-panel"><div class="panel-label">SUNLIGHT FORECAST <span id="sun-hour">16:00</span></div><div id="phases" class="phases">${PHASES.map((p,i)=>`<button data-phase="${i}" title="${p.hour}">${p.label}</button>`).join('')}</div><div id="forecast" class="forecast"></div></div>
 <button id="run" class="run">${icon('play')}<span>Run the day</span><small>→</small></button><p id="result" class="result" aria-live="polite">Forecasts are free. Run the day to test your build.</p></div>
</aside></main>`;
const query=new URLSearchParams(location.search), test=query.has('test'), STORE='sunbrick-save-v1';
let bs=start(), bricks=6, day=1, won=false, tool:Tool='inspect', phase=2, floor=-1, overlay=true, running=false;
let history:{bs:Block[];bricks:number}[]=[], hover:Pos|null=null, selected:Pos|null=null, scene:Scene|undefined, lastCursor:{x:number;y:number}|undefined;
if(!test)try{const s=JSON.parse(localStorage.getItem(STORE)??'null');if(s&&Array.isArray(s.bs)&&s.bs.some((b:Block)=>b.kind==='kiln')&&s.bs.some((b:Block)=>b.kind==='nursery')){bs=s.bs;bricks=s.bricks;day=s.day;won=!!s.won;}}catch{/* storage is optional */}
function save(){if(!test)try{localStorage.setItem(STORE,JSON.stringify({bs,bricks,day,won}));}catch{/* sandboxed or full */}}
const stage=$('stage');
function labels(){if(!scene)return;for(const kind of ['nursery','kiln'] as const){const b=bs.find(b=>b.kind===kind)!;const p=scene.project(b.x,b.y+1.24,b.z);const el=$(kind+'-pin');el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<15||p.x>scene.viewWidth-15||p.y<25||p.y>scene.viewHeight-25;}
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
 const why=hover?validation(bs,hover,tool,bricks):'';
 const candidate=hover&&!why&&tool!=='inspect'?tool==='remove'?bs.filter(b=>key(b)!==key(hover!)):[...bs,{...hover,kind:tool}]:bs;
 const rows=(['nursery','kiln'] as const).map(kind=>{
  const b=bs.find(b=>b.kind===kind)!,prev=outcome(b,bs),next=outcome(b,candidate);return `<div><span>${META[kind].name}</span><strong class="${next==='In sun'?'warm':next==='In shade'?'cool':''}">${prev===next?next:prev+' → '+next}</strong></div>`;
 });$('forecast').innerHTML=rows.join('');
 const b=lookup(bs,hover??selected??{x:-1,y:-1,z:-1}), level=hover?`Level ${hover.y} · `:'';
 if(tool==='inspect'){
  const route=b?paths(bs):null;
  $('hint').textContent=b?`${META[b.kind].name} · Level ${b.y} · ${accessible(b,route!)?'Reachable':'No path from the gate'}${b.kind==='nursery'||b.kind==='kiln'?' · '+outcome(b,bs):''}`:'Select a building tool to start. Click a tile or a rooftop.';
 } else if(why){$('hint').textContent=level+why;}
 else if(hover){$('hint').textContent=level+(tool==='remove'?'Click to reclaim and recover bricks.':`Click to place ${toolLabel[tool].toLowerCase()}.`);}
 else {$('hint').textContent=tool==='remove'?'Select a building to recover its bricks.':`${toolLabel[tool]} · ${META[tool].cost} bricks · Find a tile or flat roof.`;}
 let g=hover;if(tool==='inspect'&&!hover)g=selected;
 scene?.preview(running||((tool==='inspect'||tool==='remove')&&g&&!lookup(bs,g))?null:g,tool,!why);
}
function choose(t:Tool){if(running)return;tool=t;selected=null;hover=lastCursor&&scene?scene.pick(lastCursor.x,lastCursor.y,bs,tool,floor):null;refresh(false);}
function apply(p:Pos){if(running)return;if(tool==='inspect'){selected=p;updatePreview();return;}if(validation(bs,p,tool,bricks))return;
 history.push({bs:[...bs],bricks});
 if(tool==='remove'){const b=lookup(bs,p)!;bricks+=META[b.kind].cost;bs=bs.filter(x=>key(x)!==key(p));}
 else{bs=[...bs,{...p,kind:tool}];bricks-=META[tool].cost;}
 save();hover=null;refresh();
}
function undo(){const h=!running&&history.pop();if(!h)return;bs=h.bs;bricks=h.bricks;hover=null;save();refresh();}
function rotate(d:number){scene?.orient(d);hover=null;updatePreview();}
function zoom(f:number){if(scene){scene.zoom=Math.max(.58,Math.min(2.35,scene.zoom*f));scene.cameraUpdate();hover=null;updatePreview();}}
function reset(){if(running||!window.confirm('Start over on Ochre Shelf? This resets the saved settlement.'))return;bs=start();bricks=6;day=1;won=false;history=[];phase=2;floor=-1;($('floor') as HTMLSelectElement).value='-1';hover=null;selected=null;save();msg('Forecasts are free. Run the day to test your build.');choose('inspect');refresh();}
async function run(delay=test?10:670){
 if(running)return;running=true;hover=null;const r=report(bs);let fired=0;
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
$('overlay').onclick=()=>{overlay=!overlay;refresh();}; $('floor').onchange=e=>{floor=Number((e.target as HTMLSelectElement).value);hover=null;refresh();};
$('left').onclick=()=>rotate(-Math.PI/4);$('right').onclick=()=>rotate(Math.PI/4);$('zoom-in').onclick=()=>zoom(1.2);$('zoom-out').onclick=()=>zoom(1/1.2);$('home').onclick=()=>{scene?.home();hover=null;updatePreview();}; $('undo').onclick=undo;$('reset').onclick=reset;$('run').onclick=()=>{void run();};
window.addEventListener('keydown',e=>{if((e.target as HTMLElement)?.matches('input, select, textarea'))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return;}if(e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toUpperCase(),ti=hotkey.indexOf(k);if(ti>=0)choose(tools[ti]);if(k==='Q')rotate(-Math.PI/4);if(k==='E')rotate(Math.PI/4);if(k==='H'){overlay=!overlay;refresh();}if(k==='ESCAPE')choose('inspect');
});
if(scene){
 const canvas=scene.renderer.domElement;let drag:{id:number; x:number;y:number;initialX:number;initialY:number;moved:boolean;pan:boolean;orbitOnly:boolean}|null=null;
 const sample=(x:number,y:number)=>{lastCursor={x,y};if(!running){const next=scene!.pick(x,y,bs,tool,floor);if((next?key(next):'')!==(hover?key(hover):'')){hover=next;updatePreview();}}};
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.addEventListener('pointerdown',e=>{if(drag||e.button>2)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,initialX:e.clientX,initialY:e.clientY,moved:false,pan:e.shiftKey||e.button===1,orbitOnly:e.button!==0};canvas.setPointerCapture(e.pointerId);sample(e.clientX,e.clientY);});
 canvas.addEventListener('pointermove',e=>{const x=e.clientX,y=e.clientY;if(!drag){sample(x,y);return;}if(drag.id!==e.pointerId)return;
  if(!drag.moved&&Math.hypot(x-drag.initialX,y-drag.initialY)>5){drag.moved=true;hover=null;updatePreview();}
  if(drag.moved){const dx=x-drag.x,dy=y-drag.y;const s=scene!;
   if(drag.pan){const scale=.013/s.zoom;s.target.x-=Math.cos(s.az)*dx*scale+Math.sin(s.az)*dy*scale;s.target.z+=Math.sin(s.az)*dx*scale-Math.cos(s.az)*dy*scale;}
   else{s.az-=dx*.008;s.elevation=Math.max(.29,Math.min(1.28,s.elevation+dy*.007));}s.cameraUpdate();
  }drag.x=x;drag.y=y;
 });
 const finish=(e:PointerEvent,cancel=false)=>{if(!drag||drag.id!==e.pointerId)return;const click=!drag.moved&&!drag.pan&&!drag.orbitOnly&&!cancel;drag=null;if(click){sample(e.clientX,e.clientY);if(hover)apply(hover);}};
 canvas.addEventListener('pointerup',e=>finish(e));canvas.addEventListener('pointercancel',e=>finish(e,true));canvas.addEventListener('pointerleave',()=>{if(!drag){lastCursor=undefined;hover=null;updatePreview();}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011));},{passive:false});
 let last=0;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function loop(t:number){if(t-last>29){scene!.draw(reduce?0:t/1000);last=t;}requestAnimationFrame(loop);}
 requestAnimationFrame(loop);
}
if(won)msg('Terrace complete. Keep building or run another day.','win');
refresh();
if(test)Object.assign(window,{sunbrick:{state:()=>({blocks:bs,bricks,day,won,phase,running,tool}),tile:(x:number,y:number,z:number)=>{const r=stage.getBoundingClientRect(),p=scene!.project(x,y,z);return {x:Math.round(r.x+p.x),y:Math.round(r.y+p.y)};}}});
