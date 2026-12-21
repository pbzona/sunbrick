import './style.css';
import { Scene,height } from './scene';
import { isPanKey,keyboardPan } from './camera';
import { traceCells,trailCheck } from './trails';
import { W,H,MAX,PHASES,META,FACINGS,address,key,up,isBuild,lookup,turn,landings,lit,walkable, type Block,type Kind,type Facing,type Pos,type Tool } from './sim';
import { newWorld,addSite,remove,unsupported,tick,day,phase,clock,stock,nextCold,isCold,buildingStatus,reach,foodDays,paintTrail,trailsOf,type World,type Good } from './economy';
const icons:Record<string,string>={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',room:'<path d="m3 9 9-5 9 5v9l-9 5-9-5zM3 9l9 5 9-5m-9 5v9"/>',stairs:'<path d="M3 20h18V4h-5v5h-4v5H8v5H3Z"/>',awning:'<path d="M4 9 7 4h10l3 5v3H4zm3 3v8m10-8v8M9 12l1-8m4 0 1 8"/>',inspect:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',remove:'<path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-4 3v7m2-7v7"/>',rotate:'<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6"/>',reset:'<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',home:'<path d="M3 11 12 4l9 7M6 10v10h12V10m-8 10v-6h4v6"/>',brick:'<path d="M3 6h18v12H3zM3 12h18M9 6v6m6 0v6"/>',play:'<path d="m9 5 11 7-11 7z"/>',eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',layers:'<path d="m3 9 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',chevron:'<path d="m9 5 7 7-7 7"/>',kiln:'<path d="M5 20V9l7-5 7 5v11Zm4 0v-5a3 3 0 0 1 6 0v5"/>',nursery:'<path d="M4 20h16v-7L12 5 4 13Zm3-9 5-6 5 6m-5 1v5"/>',rack:'<path d="M3 7h18v10H3zm0 4h18M3 14h18M6 17v4m12-4v4"/>',depot:'<path d="M3 9l9-5 9 5v11H3zm4 11v-8h10v8m-10-4h10"/>',farm:'<path d="M5 20h14M12 20v-9M12 12C5 12 4 8 4 5c5 0 8 3 8 7Zm0 3c0-5 4-7 8-7 0 4-3 7-8 7Z"/>',heat:'<path d="M3 19h18M5 16h14M8 13c-3-3 3-4 0-8m4 8c-3-3 3-4 0-8m4 8c-3-3 3-4 0-8"/>',deck:'<path d="M3 8h18v4H3zm3 4v8m12-8v8M3 20h18"/>',pause:'<path d="M9 5v14m6-14v14"/>'};
const icon=(k:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const $=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as E;
icons.path='<path d="M5 21V11c0-4 3-7 7-7h7M10 21V11c0-1.1.9-2 2-2h7M19 4h2m-2 5h2"/>';
const tools:Tool[]=['path','room','stairs','deck','rack','kiln','depot','farm','heat','awning','nursery','inspect','remove'];
const names:Record<Tool,string>={path:'Path',room:'Room',stairs:'Stairs',deck:'Deck',rack:'Drying rack',kiln:'Kiln',depot:'Storehouse',farm:'Food plot',heat:'Sun wall',awning:'Shade sail',nursery:'Nursery',inspect:'Inspect',remove:'Reclaim',pit:'Clay bank',brush:'Brushwood'};
const keys:Partial<Record<Tool,string>>={path:'P',room:'1',stairs:'2',deck:'3',rack:'4',kiln:'5',depot:'6',farm:'7',heat:'8',awning:'9',nursery:'0',inspect:'V',remove:'X'};
const nameGood:Record<Good,string>={brick:'Bricks',clay:'Clay',fuel:'Brushwood',food:'Food',green:'Dried bricks'};
const tip:Partial<Record<Tool,string>>={path:'Drag to lay free paths. Geckos prefer faster routes.',room:'Six beds when reachable.',stairs:'Connect the foot to a path and the top to a roof or door.',deck:'A walkable support for the next floor.',rack:'Sun dries molded clay faster.',kiln:'Fires four bricks from dry clay and brushwood.',depot:'Stores local goods and supplies new construction.',farm:'Workers harvest food and carry it to a storehouse.',heat:'Stores solar warmth for homes next to it.',awning:'Casts shade without blocking the path below.',nursery:'Afternoon shade lets the colony welcome one more gecko per day.',inspect:'Pick a building or construction plan to see its status.',remove:'Cancel a plan or salvage part of a building.'};
$('app').innerHTML=`
<header class="mast"><div class="brand"><span class="brandmark">${icon('sun')}</span><div><div class="wordmark">Sunbrick<span>.</span></div><div class="tag">A CLIFFSIDE COLONY</div></div></div><div class="ledger"><span id="day">DAY 01</span><i></i><span id="time">07:00</span></div><div class="resources wallet">${(['brick','food','clay','fuel'] as const).map(g=>`<div class="resource-chip ${g}" title="${nameGood[g]} across the colony, excluding goods in transit"><b id="stock-${g}">0</b><span>${nameGood[g]}</span></div>`).join('')}<button id="reset" class="icon-btn" title="Reset settlement" aria-label="Reset settlement">${icon('reset')}</button></div></header>
<main class="layout"><section class="game" aria-label="Settlement view">
 <div class="timebar"><div class="speeds" role="group" aria-label="Simulation speed"><button data-speed="0" aria-label="Pause (Space)">${icon('pause')}</button><button data-speed="1">1×</button><button data-speed="2">2×</button><button data-speed="4">4×</button></div><span id="weather-chip" class="weather-chip"></span><span class="local-time" id="mobile-time"></span></div>
 <div class="builders"><div class="tools" role="toolbar" aria-label="Construction tools">${tools.map(t=>`<button class="tool" data-tool="${t}" title="${names[t]} (${keys[t]})"><span class="tool-icon">${icon(t)}</span><span>${names[t]}${isBuild(t)?`<small>${META[t].cost}</small>`:''}</span></button>`).join('')}</div><div class="workbench"><p id="hint" class="hint" aria-live="polite"></p><div class="work-actions"><div id="path-mode" class="path-mode" role="group" aria-label="Path brush" hidden><button data-brush="lay">Lay</button><button data-brush="erase">Erase</button></div><button id="facing" class="work-btn" title="Rotate placement preview (R / Shift+R)" hidden>${icon('rotate')} <span></span><kbd>R</kbd></button></div></div></div>
 <div id="stage" class="stage" data-phase="0">
  <div class="top-hud"><span class="section-num">CANYON SETTLEMENT</span><strong>Ochre Shelf</strong></div>
  <div class="cam"><button id="left" title="Orbit left (Q)" aria-label="Orbit left">${icon('rotate')}</button><button id="right" title="Orbit right (E)" aria-label="Orbit right"><span class="flip">${icon('rotate')}</span></button><button id="zoom-in" aria-label="Zoom in">${icon('plus')}</button><button id="zoom-out" aria-label="Zoom out">${icon('minus')}</button><button id="home" aria-label="Reset camera">${icon('home')}</button></div>
  <div id="map-pins" class="map-pins"></div><div id="target-pin" class="target-pin" hidden></div><div id="build-alert" class="build-alert" role="status" hidden></div>
  <div id="webgl-error" class="webgl-error" hidden>This browser couldn't start WebGL. Try a browser with hardware acceleration enabled.</div>
  <div class="viewopts"><button id="overlay" title="Toggle sun map (H)">${icon('eye')} Sun map</button><div class="layer">${icon('layers')}<select id="floor" aria-label="Build level"><option value="-1">Surface</option>${Array.from({length:MAX+1},(_,i)=>`<option value="${i}">${i===0?'Ground only':'Level '+i}</option>`).join('')}</select></div></div>
  <div id="tile-legend" class="tile-legend" hidden><i></i> Open ground <i></i> Roof <i></i> Blocked</div>
 </div>
 <div class="bottomline"><span><b>VIEW</b> <span class="keyboard-hint">WASD pan / Shift faster <i>·</i> </span>Drag to orbit <i>·</i> Scroll to zoom</span><span><b>SETTLERS</b> <span id="settler-count">6 geckos</span></span></div>
 </section><aside class="panel">
 <div class="panel-head"><span class="eyebrow">COLONY LOG / OCHRE SHELF</span><h1>From clay<br>to town</h1><p id="notice" role="status"></p></div>
 <div class="panel-body">
  <div class="panel-label">BRICKWORKS <span id="lifetime"></span></div><div id="chain" class="chain"></div>
  <div class="panel-label inset-label">SETTLEMENT <span id="housing"></span></div><div class="forecast metrics"><div><span>Food in store</span><strong id="food-days"></strong></div><div><span>Warm beds at night</span><strong id="warmth"></strong></div><div><span>Construction plans</span><strong id="plans"></strong></div></div>
  <div class="panel-label inset-label">INSPECT <span id="inspected-tile"></span></div><div id="inspector" class="inspector"></div><button id="priority" class="work-btn" hidden></button>
  <div class="sun-panel"><div class="panel-label">SUN MAP <span id="forecast-mode"></span></div><div id="phases" class="phases live-phases"><button data-phase="-1">Live</button>${PHASES.map((p,i)=>`<button data-phase="${i}">${p.label}</button>`).join('')}</div><p class="micro">Preview changes the light on the map, not the colony clock.</p></div>
  <details class="build-guide"><summary>${icon('chevron')} How the town works</summary><p>Queue buildings on empty ground or a flat roof; geckos haul bricks and build them. Select Inspect and click a plan to prioritize it. A rack can dry in shade, but it is slower. Kilns burn brushwood and can fire after dark. Use stairs for roof traffic. Sun walls beside rooms hold warmth for cold nights. Deliveries are automatic; there are no free daily bricks.</p></details>
 </div></aside></main>`;
const test=new URLSearchParams(location.search).has('test'),STORE='sunbrick-economy-v1';
let world=newWorld();
if(!test)try{const saved=JSON.parse(localStorage.getItem(STORE)??'null') as World|null;if(saved&&Array.isArray(saved.blocks)&&Array.isArray(saved.agents)&&saved.facilities&&saved.sites&&Number.isFinite(saved.time)&&saved.blocks.some(b=>b.kind==='depot'&&b.fixed))world=saved;}catch{/* optional storage */}
let speed=test?0:1, beforePause=1, tool:Tool='inspect',facing:Facing=2,floor=-1,previewPhase=-1,overlay=false;
const orientations:Partial<Record<Kind,Facing>>={stairs:0};
let hover:Pos|null=null,selected:Pos|null=null,scene:Scene|undefined,cursor:{x:number,y:number}|undefined,shownPhase=-2,shownBlocks:Block[]|null=null,lastSave=0,refreshAt=0;
let timer:number|undefined;
const stage=$('stage');
let erasePath=false,stroke:Map<string,Pos>|null=null,strokeLast:Pos|null=null;
const visualPhase=()=>previewPhase<0?phase(world):previewPhase;
function save(){if(!test)try{localStorage.setItem(STORE,JSON.stringify(world));}catch{/* optional storage */}}
function flash(text='',bad=false){const el=$('build-alert');clearTimeout(timer);el.textContent=text;el.hidden=!text;el.dataset.bad=String(bad);if(text)timer=window.setTimeout(()=>el.hidden=true,bad?4200:2000);}
let pinned:{b:Block;el:HTMLElement}[]=[];
function rebuildPins(){
 const kinds:Kind[]=['pit','brush','rack','kiln','depot'];const ids=new Set<string>();
 const list=kinds.flatMap(k=>world.blocks.filter(b=>b.kind===k&&!b.site).slice(0,1)).concat(world.blocks.filter(b=>b.site&&world.sites[key(b)]?.priority).slice(0,3));
 $('map-pins').replaceChildren();pinned=[];
 for(const b of list){const id=key(b);if(ids.has(id))continue;ids.add(id);const el=document.createElement('span');el.className=`pin map-pin ${b.kind}`;const dot=document.createElement('i');el.append(dot,document.createTextNode(b.site?`Priority · ${names[b.kind]}`:names[b.kind]));$('map-pins').append(el);pinned.push({b,el});}
}
function labels(){if(!scene)return;
 for(const {b,el} of pinned){const p=scene.project(b.x,b.y+(b.site?.62:height(b.kind)+.22),b.z);el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<25||p.x>scene.viewWidth-25||p.y<53||p.y>scene.viewHeight-24||floor>=0&&b.y>floor;}
 if(hover&&(isBuild(tool)||tool==='path')){const p=scene.project(hover.x,hover.y+.025,hover.z);const el=$('target-pin');el.style.left=p.x+'px';el.style.top=p.y+'px';}
}
try{scene=new Scene(stage,labels);}catch(e){console.error(e);$('webgl-error').hidden=false;}
function redraw(force=false){
 const p=visualPhase(),changed=shownBlocks!==world.blocks;
 if(force||changed||p!==shownPhase){shownPhase=p;shownBlocks=world.blocks;stage.dataset.phase=String(p);scene?.rebuild(world.blocks,p,overlay||previewPhase>=0,floor);if(changed||force)rebuildPins();}
 scene?.population(world.agents.length);scene?.renderTrails(trailsOf(world),floor);
}
const chainKinds=['pit','rack','kiln','depot'] as const;
$('chain').innerHTML=chainKinds.map(k=>`<div class="chain-row ${k}"><span class="chain-icon">${icon(k==='pit'?'brick':k)}</span><div><strong>${names[k]}</strong><small id="chain-${k}"></small></div><b id="chain-count-${k}"></b></div>`).join('');
function updateHUD(){
 const s=stock(world),cut=nextCold(world);
 for(const g of ['brick','food','clay','fuel'] as const)$('stock-'+g).textContent=String(s[g]);
 $('day').textContent=`DAY ${String(day(world)).padStart(2,'0')}`;$('time').textContent=clock(world);$('mobile-time').textContent=`D${day(world)} · ${clock(world)}`;
 $('weather-chip').textContent=isCold(world)?'Cold spell in progress':`Cold spell in ${cut} ${cut===1?'day':'days'}`;$('weather-chip').dataset.cold=String(isCold(world));
 $('settler-count').textContent=`${world.agents.length} geckos`;$('lifetime').textContent=`${world.produced} fired`;
 $('notice').textContent=world.notice;$('food-days').textContent=`${foodDays(world).toFixed(1)} days`;
 $('warmth').textContent=`${world.warm} of ${world.agents.length} (last night)`;$('plans').textContent=String(Object.keys(world.sites).length);
 const beds=world.blocks.filter(b=>b.kind==='room'&&!b.site&&reach(world,b)).length*6;$('housing').textContent=`${world.agents.length} / ${beds} beds`;
 for(const k of chainKinds){const buildings=world.blocks.filter(b=>b.kind===k&&!b.site),b=buildings[0];$('chain-'+k).textContent=b?buildingStatus(world,b):'Not built';$('chain-count-'+k).textContent=buildings.length>1?`×${buildings.length}`:'';}
 document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.speed)===speed)));
 document.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.phase)===previewPhase)));
 $('forecast-mode').textContent=previewPhase<0?'LIVE':`${PHASES[previewPhase].hour} PREVIEW`;
 $('overlay').setAttribute('aria-pressed',String(overlay||previewPhase>=0));
 const chosen=selected&&lookup(world.blocks,selected),trail=selected&&trailsOf(world)[key(selected)];
 $('inspected-tile').textContent=selected&&(chosen||trail)?`${address(selected)} · L${selected.y}`:'';
 if(chosen){
  const f=world.facilities[key(chosen)],jobs=world.agents.filter(a=>a.job&&(a.job.type==='work'?a.job.at===key(chosen):[a.job.from,a.job.to].includes(key(chosen))));
  $('inspector').innerHTML=`<strong>${META[chosen.kind].name}${chosen.site?' plan':''}</strong><p>${buildingStatus(world,chosen)}</p>${f?`<small>${Object.entries(f.stock).filter(([,n])=>n>0).map(([g,n])=>`${n} ${nameGood[g as Good].toLowerCase()}`).join(' · ')}</small>`:''}<small>${jobs.length?`${jobs.length} ${jobs.length===1?'gecko assigned':'geckos assigned'}`:''}</small>`;
 }else if(trail)$('inspector').innerHTML='<strong>Settlement path</strong><p>Geckos travel faster along connected path tiles. Use Path → Erase to remove it.</p>';
 else $('inspector').textContent='Select Inspect, then click a building, path, or plan to see its status.';
 const site=chosen&&world.sites[key(chosen)];$('priority').hidden=!site;if(site)$('priority').textContent=site.priority?'Remove build priority':'Prioritize construction';
}
function placement(){
 const trailMap=trailsOf(world);const why=hover?(tool==='path'?(erasePath?(trailMap[key(hover)]?'':'No path on this tile.'):trailCheck(world.blocks,hover)):unsupported(world,hover,tool,facing)):'';
 let target=hover;if(tool==='inspect')target=hover??selected;
 const stair=tool==='stairs'&&hover?landings(hover,facing):null;
 const ends=stair?{low:walkable(world.blocks,stair.low),high:walkable(world.blocks,stair.high)||!!lookup(world.blocks,stair.high)}:undefined;
 const b=target&&lookup(world.blocks,target);
 const pin=$('target-pin');pin.hidden=!hover||(!isBuild(tool)&&tool!=='path')||!!stroke;
 if(!pin.hidden&&hover){pin.textContent=`${address(hover)} · L${hover.y} · ${why?'Blocked':tool==='path'?(erasePath?'Erase':'Path'):'Plan'}`;pin.dataset.invalid=String(!!why);labels();}
 $('tile-legend').hidden=!isBuild(tool);
 if(why&&tool!=='inspect')$('hint').textContent=why;
 else if(tool==='path')$('hint').textContent=erasePath?'Click or drag to erase paths. Buildings stay in place.':'Click or drag to lay free paths. Shift-drag pans the camera.';
 else if(tool==='inspect'&&target&&trailMap[key(target)]&&!b)$('hint').textContent='Settlement path · faster hauling and walking.';
 else if(tool==='inspect'&&b)$('hint').textContent=`${META[b.kind].name} · ${buildingStatus(world,b)}`;
 else if(hover&&isBuild(tool)){
  const shade=tool==='rack'?` · ${lit(world.blocks,hover,visualPhase(),.28)?'In direct sun':'No direct sun'} at ${PHASES[visualPhase()].label.toLowerCase()}`:'';
  $('hint').textContent=`${names[tool]} · ${META[tool].cost} bricks to deliver${shade}${ends?` · ${ends.high?'Upper end lines up':'No upper landing yet'}`:''}`;
 }else $('hint').textContent=isBuild(tool)?`${names[tool]} · ${META[tool].cost} bricks · ${tip[tool]}`:tip[tool]??'';
 $('path-mode').hidden=tool!=='path';
 document.querySelectorAll<HTMLButtonElement>('[data-brush]').forEach(el=>el.setAttribute('aria-pressed',String((el.dataset.brush==='erase')===erasePath)));
 const turnBtn=$('facing');turnBtn.hidden=!isBuild(tool);
 turnBtn.querySelector('span')!.textContent=`${tool==='stairs'?'Uphill':'Face'} ${FACINGS[facing].mark}`;
 scene?.placementGrid(world.blocks,tool,Infinity,floor,facing);
 scene?.preview(tool==='path'||!isBuild(tool)&&!b?null:target,tool,!why,facing,ends);
 scene?.previewTrail(tool==='path'?(stroke?[...stroke.values()]:hover?[hover]:[]):[],erasePath,trailMap);
}
function choose(t:Tool){tool=t;stroke=null;strokeLast=null;hover=cursor&&scene?scene.pick(cursor.x,cursor.y,world.blocks,tool,floor):null;
 if(isBuild(t)){selected=null;facing=orientations[t]??2;}
 document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tool===tool)));placement();updateHUD();}
function changeFacing(delta=1){
 if(!isBuild(tool))return;
 facing=turn(facing,delta);orientations[tool]=facing;placement();
}
function applyPath(tiles:Pos[]){
 const result=paintTrail(world,tiles,erasePath);
 if(result.count){save();redraw();}
 if(result.blocked&&!result.count){flash(tiles.length===1?trailCheck(world.blocks,tiles[0]):'Blocked tiles skipped. Use a ground or roof level that is clear.',true);}
 else if(result.count){flash(`${result.count} path ${result.count===1?'tile':'tiles'} ${erasePath?'erased':'laid'}${result.blocked?` · ${result.blocked} blocked`:''}.`);}
 placement();
}
function extendPath(p:Pos){
 if(!stroke)return;
 const previous=strokeLast??p;
 for(const n of traceCells(previous,p))stroke.set(key(n),n);
 strokeLast=p;hover=p;placement();
}
function apply(p:Pos){
 if(tool==='inspect'){selected=lookup(world.blocks,p)||trailsOf(world)[key(p)]?p:null;updateHUD();placement();return;}
 if(tool==='path'){applyPath([p]);return;}
 const error=tool==='remove'?remove(world,p):addSite(world,p,tool,facing);
 if(error){flash(error,true);return;}
 flash(tool==='remove'?'Plan cancelled or materials salvaged.':`${META[tool].name} planned · workers will deliver ${META[tool].cost} bricks.`);
 if(tool==='remove'&&selected&&key(selected)===key(p))selected=null;
 hover=null;save();redraw();updateHUD();placement();
}
function setSpeed(value:number){if(value)beforePause=value;speed=value;updateHUD();save();}
function orbit(delta:number){scene?.orient(delta);hover=null;placement();}
function zoom(f:number){if(!scene)return;scene.zoom=Math.min(2.8,Math.max(.58,scene.zoom*f));scene.cameraUpdate();hover=null;placement();}
$('priority').onclick=()=>{if(!selected)return;const s=world.sites[key(selected)];if(!s)return;s.priority=!s.priority;save();rebuildPins();updateHUD();};
$('reset').onclick=()=>{if(!window.confirm('Start a fresh colony on Ochre Shelf? This replaces the current settlement.'))return;world=newWorld();selected=null;hover=null;previewPhase=-1;floor=-1;$<HTMLSelectElement>('floor').value='-1';setSpeed(1);redraw(true);choose('inspect');};
document.querySelectorAll<HTMLButtonElement>('[data-brush]').forEach(el=>el.onclick=()=>{erasePath=el.dataset.brush==='erase';placement();});
$('facing').onclick=()=>changeFacing();$('left').onclick=()=>orbit(-Math.PI/4);$('right').onclick=()=>orbit(Math.PI/4);$('zoom-in').onclick=()=>zoom(1.23);$('zoom-out').onclick=()=>zoom(1/1.23);$('home').onclick=()=>{scene?.home();hover=null;placement();};
$('overlay').onclick=()=>{if(previewPhase>=0){previewPhase=-1;overlay=false;}else overlay=!overlay;redraw(true);updateHUD();placement();};
$('floor').onchange=e=>{floor=Number((e.target as HTMLSelectElement).value);hover=null;redraw(true);placement();};
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(el=>el.onclick=()=>setSpeed(Number(el.dataset.speed)));
document.querySelectorAll<HTMLButtonElement>('.phases [data-phase]').forEach(el=>el.onclick=()=>{previewPhase=Number(el.dataset.phase);redraw(true);updateHUD();placement();});
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>el.onclick=()=>choose(el.dataset.tool as Tool));
const heldPan=new Set<string>();let pointerHeld=false,fastPan=false,panAt:number|null=null;
const clearPan=()=>{heldPan.clear();fastPan=false;panAt=null;};
const textControl=(target:EventTarget|null)=>target instanceof HTMLElement&&!!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]');
window.addEventListener('keyup',e=>{heldPan.delete(e.code);fastPan=e.shiftKey;if(!heldPan.size)panAt=null;});
window.addEventListener('blur',clearPan);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPan();});
document.addEventListener('focusin',e=>{if(textControl(e.target))clearPan();});
window.addEventListener('keydown',e=>{
 if(textControl(e.target)||e.altKey||e.ctrlKey||e.metaKey)return;
 fastPan=e.shiftKey;
 if(isPanKey(e.code)){e.preventDefault();if(!heldPan.size)panAt=performance.now();heldPan.add(e.code);return;}
 const k=e.key.toUpperCase();
 if(k===' '){e.preventDefault();setSpeed(speed?0:beforePause);return;}
 if(e.repeat)return;const t=tools.find(t=>keys[t]===k);if(t)choose(t);
 if(k==='R')changeFacing(e.shiftKey?-1:1);if(k==='Q')orbit(-Math.PI/4);if(k==='E')orbit(Math.PI/4);if(k==='H')$('overlay').click();if(k==='ESCAPE')choose('inspect');});
window.addEventListener('pagehide',save);
if(scene){
 const canvas=scene.renderer.domElement;let drag:{id:number;x:number;y:number;ox:number;oy:number;move:boolean;pan:boolean;click:boolean;paint:boolean}|null=null;
 const sample=(x:number,y:number)=>{cursor={x,y};const next=scene!.pick(x,y,world.blocks,tool,floor);if((next?key(next):'')!==(hover?key(hover):'')){hover=next;placement();}};
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.addEventListener('pointerdown',e=>{
  if(drag||e.button>2)return;
  const pan=e.shiftKey||e.button===1,paint=tool==='path'&&e.button===0&&!pan;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,move:false,pan,click:e.button===0,paint};pointerHeld=true;canvas.setPointerCapture(e.pointerId);sample(e.clientX,e.clientY);
  if(paint){stroke=new Map();strokeLast=null;if(hover)extendPath(hover);}
 });
 canvas.addEventListener('pointermove',e=>{const x=e.clientX,y=e.clientY;if(!drag){sample(x,y);return;}if(drag.id!==e.pointerId)return;
  if(drag.paint){
   cursor={x,y};const p=scene!.pick(x,y,world.blocks,'path',strokeLast?.y??floor);
   if(p&&(!strokeLast||key(p)!==key(strokeLast)))extendPath(p);
   return;
  }
  if(!drag.move&&Math.hypot(x-drag.ox,y-drag.oy)>5){drag.move=true;hover=null;placement();}
  if(drag.move){const dx=x-drag.x,dy=y-drag.y,s=scene!;if(drag.pan){const q=.016/s.zoom;s.target.x-=Math.cos(s.az)*dx*q+Math.sin(s.az)*dy*q;s.target.z+=Math.sin(s.az)*dx*q-Math.cos(s.az)*dy*q;}else{s.az-=dx*.008;s.elevation=Math.max(.29,Math.min(1.27,s.elevation+dy*.007));}s.cameraUpdate();}
  drag.x=x;drag.y=y;
 });
 const finish=(e:PointerEvent,cancel=false)=>{
  if(!drag||drag.id!==e.pointerId)return;
  const click=!drag.move&&drag.click&&!drag.pan&&!cancel,paint=drag.paint;drag=null;pointerHeld=false;
  if(paint){
   if(!cancel&&stroke){const p=scene!.pick(e.clientX,e.clientY,world.blocks,'path',strokeLast?.y??floor);if(p)extendPath(p);}
   const tiles=stroke?[...stroke.values()]:[];stroke=null;strokeLast=null;
   if(!cancel&&tiles.length)applyPath(tiles);else placement();return;
  }
  if(click){sample(e.clientX,e.clientY);if(hover)apply(hover);else if(isBuild(tool))flash('Choose a marked tile inside the grid.',true);}
 };
 canvas.addEventListener('pointerup',e=>finish(e));canvas.addEventListener('pointercancel',e=>finish(e,true));canvas.addEventListener('lostpointercapture',e=>finish(e,true));canvas.addEventListener('pointerleave',()=>{if(!drag){cursor=undefined;hover=null;placement();}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011));},{passive:false});
}
redraw(true);choose('inspect');
let previous=0,lastDraw=0,acc=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function loop(t:number){
 const dt=previous?Math.min(.1,(t-previous)/1000):0;previous=t;
 // The colony caps catch-up time; camera movement is driven by elapsed hold time instead.
 const panSeconds=panAt===null?0:Math.max(0,(t-panAt)/1000);
 if(panAt!==null)panAt=Math.max(panAt,t);
 if(scene&&heldPan.size&&!pointerHeld){
  const delta=keyboardPan(heldPan,scene.az,scene.zoom,panSeconds,fastPan);
  if(delta){
   scene.target.x+=delta.x;scene.target.z+=delta.z;scene.cameraUpdate();
   if(cursor){const next=scene.pick(cursor.x,cursor.y,world.blocks,tool,floor);
    if((next?key(next):'')!==(hover?key(hover):'')){hover=next;placement();}
   }
  }
 }
 if(speed){acc+=dt*speed;let n=0;while(acc>=.125&&n++<6){tick(world,.125);acc-=.125;}}
 if(shownBlocks!==world.blocks||shownPhase!==visualPhase()){if(cursor&&scene&&!stroke)hover=scene.pick(cursor.x,cursor.y,world.blocks,tool,floor);redraw();placement();}
 if(t-refreshAt>220){updateHUD();refreshAt=t;}
 if(t-lastSave>5000){save();lastSave=t;}
 if(scene&&t-lastDraw>28){scene.draw(reduced?0:t/1000,world,speed?acc:0,!!speed&&!reduced);lastDraw=t;}
 requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if(test)Object.assign(window,{sunbrick:{state:()=>({world,tool,facing,speed,selected}),camera:()=>scene?{x:scene.target.x,z:scene.target.z,az:scene.az,zoom:scene.zoom}:null,advance:(seconds:number)=>{for(let i=0;i<Math.round(seconds*8);i++)tick(world,.125);redraw(true);updateHUD();placement();},tile:(x:number,y:number,z:number)=>{const r=stage.getBoundingClientRect(),p=scene!.project(x,y,z);return {x:Math.round(r.x+p.x),y:Math.round(r.y+p.y)};}}});
