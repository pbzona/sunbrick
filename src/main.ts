import './style.css';
import { Scene } from './scene';
import { PHASES,META,MAX,key,up,start,lookup,validation,lit,paths,accessible,report,type Block,type Pos,type Tool,type Facing,FACINGS,turn,landings,address,walkable,links,isBuild,orientation,type Kind,colony } from './sim';
const icons:Record<string,string>={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',room:'<path d="m3 9 9-5 9 5v9l-9 5-9-5zM3 9l9 5 9-5m-9 5v9m-5-7v-4m10 5v-4"/>',stairs:'<path d="M3 20h18V4h-5v5h-4v5H8v5H3Z"/>',awning:'<path d="M4 9 7 4h10l3 5v3H4zm3 3v8m10-8v8M9 12l1-8m4 0 1 8"/>',inspect:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',remove:'<path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-4 3v7m2-7v7"/>',rotate:'<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6"/>',reset:'<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',home:'<path d="M3 11 12 4l9 7M6 10v10h12V10m-8 10v-6h4v6"/>',brick:'<path d="M3 6h18v12H3zM3 12h18M9 6v6m6 0v6"/>',check:'<path d="m5 12 4 4L19 6"/>',play:'<path d="m9 5 11 7-11 7z"/>',eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',layers:'<path d="m3 9 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',undo:'<path d="M5 7v6h6m-6 0 4-4a6 6 0 0 1 10 5v3"/>',chevron:'<path d="m9 5 7 7-7 7"/>'};
const icon=(k:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const tools:Tool[]=['room','stairs','awning','kiln','nursery','inspect','remove'];
const toolLabel={inspect:'Inspect',room:'Room',stairs:'Stairs',awning:'Shade sail',kiln:'Kiln',nursery:'Nursery',remove:'Reclaim'};
const hotkey=['1','2','3','4','5','V','X'];
icons.kiln='<path d="M5 20V9l7-5 7 5v11Zm4 0v-5a3 3 0 0 1 6 0v5"/>';icons.nursery='<path d="M4 20h16v-7L12 5 4 13Zm3-9 5-6 5 6m-5 1v5"/>';
const $=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as E;
$('app').innerHTML=`
<header class="mast"><div class="brand"><span class="brandmark">${icon('sun')}</span><div><div class="wordmark">Sunbrick<span>.</span></div><div class="tag">A CLIFFSIDE COLONY</div></div></div><div class="ledger"><span id="mode-name">COLONY</span><i></i><span id="day">DAY 01</span></div><div class="resources"><div class="brick">${icon('brick')} <b id="stock">6</b><span>BRICKS</span></div><button id="reset" class="icon-btn" title="Reset settlement" aria-label="Reset settlement">${icon('reset')}</button></div></header>
<main class="layout">
<section class="game" aria-label="Settlement view">
 <div class="modebar"><div class="mode-tabs" role="group" aria-label="Play mode"><button id="colony">Colony</button><button id="sandbox">Free Build</button><button id="challenge">Challenge</button></div><span id="mode-note">Unlimited bricks · No win condition</span></div>
 <div class="builders"><div class="tools" role="toolbar" aria-label="Construction tools">${tools.map((t,i)=>`<button class="tool" data-tool="${t}" title="${toolLabel[t]} (${hotkey[i]})"><span class="tool-icon">${icon(t)}</span><span>${toolLabel[t]}${isBuild(t)?`<small class="tool-cost">${META[t].cost}</small>`:''}</span><kbd>${hotkey[i]}</kbd></button>`).join('')}<button id="undo" class="icon-btn" aria-label="Undo construction edit" title="Undo (Ctrl+Z)">${icon('undo')}</button></div><div class="workbench"><p id="hint" class="hint" aria-live="polite"></p><div class="work-actions"><button id="facing" class="work-btn" title="Rotate building (R / Shift+R)" hidden>${icon('rotate')} <span></span><kbd>R</kbd></button></div></div></div>
 <div id="stage" class="stage" data-phase="2">
  <div class="top-hud"><span class="section-num">SITE 01</span><strong>Ochre Shelf</strong></div>
  <div class="cam"><button id="left" title="Rotate left (Q)" aria-label="Rotate left">${icon('rotate')}</button><button id="right" title="Rotate right (E)" aria-label="Rotate right"><span class="flip">${icon('rotate')}</span></button><button id="zoom-in" title="Zoom in" aria-label="Zoom in">${icon('plus')}</button><button id="zoom-out" title="Zoom out" aria-label="Zoom out">${icon('minus')}</button><button id="home" title="Reset camera" aria-label="Reset camera">${icon('home')}</button></div>
  <span id="nursery-pin" class="pin nursery"><i></i> Nursery</span><span id="kiln-pin" class="pin kiln"><i></i> Sun kiln</span><span id="west-pin" class="bearing">W</span><span id="east-pin" class="bearing">E</span>
  <div id="webgl-error" class="webgl-error" hidden>This browser couldn't start WebGL. Try a browser with hardware acceleration enabled.</div>
  <div id="target-pin" class="target-pin" hidden></div>
  <div id="build-alert" class="build-alert" role="status" hidden></div>
  <div id="tile-legend" class="tile-legend"><i></i> Open ground <i></i> Roof <i></i> Blocked</div>
  <div class="viewopts"><button id="overlay" title="Toggle sun overlay (H)">${icon('eye')} <span>Sun overlay</span></button><div class="layer">${icon('layers')}<select id="floor" aria-label="Build level"><option value="-1">Surface (ground &amp; roofs)</option>${Array.from({length:MAX+1},(_,i)=>`<option value="${i}">${i===0?'Ground only':'Level '+i}</option>`).join('')}</select></div></div>
 </div>
 <div class="bottomline"><span><b>VIEW</b> Drag to orbit <i>·</i> Scroll to zoom</span><span><b>SETTLERS</b> <span id="settler-count">6 geckos</span></span></div>
</section>
<aside class="panel">
 <div class="panel-head"><span class="eyebrow">FIELD NOTES / 01</span><h1 id="panel-title">Ochre Shelf</h1><p id="panel-intro">Build a cliffside town and watch how it changes with the sun.</p></div>
 <div class="panel-body"><div class="panel-label"><span id="goals-title">COLONY AT A GLANCE</span><span id="score"></span></div><div id="goals" class="goals"></div>
 <details id="guidance"><summary>${icon('chevron')} Need a hint?</summary><p>One solution: stack a room on the existing clay room directly west of the nursery. Put stairs on the ground immediately south of that stack and turn them to face north. Keep the kiln clear. The goals update as you build; run the day once all three are checked.</p></details>
 <details class="build-guide"><summary>${icon('chevron')} Building rules</summary><p>Click or tap a marked ground tile to build. In Surface mode, click a flat roof to stack. Choose Ground only to target ground behind tall buildings. A tile holds one piece; stairs and sails aren’t building supports. The settlement gate stays clear. Stairs need a clear foot and a roof or doorway at the top to carry traffic; other buildings can face any way.</p></details>
 <div class="sun-panel"><div class="panel-label">SUNLIGHT FORECAST <span id="sun-hour">16:00</span></div><div id="phases" class="phases">${PHASES.map((p,i)=>`<button data-phase="${i}" title="${p.hour}">${p.label}</button>`).join('')}</div><div id="forecast" class="forecast"></div></div>
 <button id="run" class="run">${icon('play')}<span>Run the day</span><small>→</small></button><p id="result" class="result" aria-live="polite">Forecasts are free. Run the day to test your build.</p></div>
</aside></main>`;
type Mode='colony'|'sandbox'|'challenge';
const modes=['colony','sandbox','challenge'] as const;
const query=new URLSearchParams(location.search), test=query.has('test'), STORE='sunbrick-save-v2', START_BRICKS=14;
type Save={bs:Block[];bricks:number;day:number;won:boolean;settlers:number};
const fresh=(m:Mode):Save=>({bs:start().map(b=>({...b,fixed:m==='challenge'})),bricks:m==='colony'?20:START_BRICKS,day:1,won:false,settlers:6});
const games:Record<Mode,Save>={colony:fresh('colony'),sandbox:fresh('sandbox'),challenge:fresh('challenge')};
let mode:Mode=query.get('mode')==='challenge'?'challenge':query.get('mode')==='sandbox'?'sandbox':'colony';
if(!test)try{
 const s=JSON.parse(localStorage.getItem(STORE)??'null');
 if(s){if(s.mode==='sandbox'||s.mode==='challenge'||s.mode==='colony')mode=s.mode;for(const m of modes){const g=s.games?.[m];if(g&&Array.isArray(g.bs)&&Number.isInteger(g.bricks)&&Number.isInteger(g.day))games[m]={...g,settlers:Number.isInteger(g.settlers)?g.settlers:6};}}
 else{const old=JSON.parse(localStorage.getItem('sunbrick-save-v1')??'null');if(Array.isArray(old?.bs)&&old.bs.some((b:Block)=>b.kind==='kiln')&&old.bs.some((b:Block)=>b.kind==='nursery'))games.challenge={bs:old.bs,bricks:(Number(old.bricks)||0)+START_BRICKS-6,day:Number(old.day)||1,won:!!old.won,settlers:6};}
}catch{/* storage is optional */}
let {bs,bricks,day,won,settlers}=games[mode];
let tool:Tool='room',phase=2,floor=-1,overlay=true,running=false;
const directions:Record<Kind,Facing>={room:2,stairs:0,awning:2,kiln:2,nursery:2};
let facing:Facing=2,targetPin:Pos|null=null,alertTimer:number|undefined;
let history:{bs:Block[];bricks:number}[]=[],hover:Pos|null=null,selected:Pos|null=null,scene:Scene|undefined,lastCursor:{x:number;y:number}|undefined;
const funds=()=>mode==='sandbox'?Infinity:bricks;
function save(){games[mode]={bs,bricks,day,won,settlers};if(!test)try{localStorage.setItem(STORE,JSON.stringify({mode,games}));}catch{/* sandboxed or full */}}
const stage=$('stage');
function labels(){if(!scene)return;for(const kind of ['nursery','kiln'] as const){const b=bs.find(b=>b.kind===kind),el=$(kind+'-pin');if(!b||floor>=0&&b.y>floor){el.hidden=true;continue;}const p=scene.project(b.x,b.y+1.24,b.z);el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<15||p.x>scene.viewWidth-15||p.y<25||p.y>scene.viewHeight-25;}
 if(targetPin){const p=scene.project(targetPin.x,targetPin.y+.045,targetPin.z);const el=$('target-pin');el.style.left=p.x+'px';el.style.top=p.y+'px';}
 for(const [id,x] of [['west-pin',-.59],['east-pin',7.6]] as const){const p=scene.project(x,.04,4.65);const el=$(id);el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<15||p.x>scene.viewWidth-15||p.y<25||p.y>scene.viewHeight-25;}}
try{scene=new Scene(stage,labels);}catch(e){console.error(e);$('webgl-error').hidden=false;}
const msg=(text:string,state='')=>{$('result').textContent=text;$('result').dataset.state=state;};
function mark(ok:boolean,title:string,subs:string){return `<div class="goal ${ok?'met':''}"><div class="goal-icon">${ok?icon('check'):'<i></i>'}</div><div><strong>${title}</strong><small>${subs}</small></div></div>`;}
const outcome=(b:Block,build:Block[])=>phase===3?'Night':lit(build,b,phase)?'In sun':'In shade';
function refresh(rebuild=true){
 $('stock').textContent=mode==='sandbox'?'∞':String(bricks);$('day').textContent='DAY '+String(day).padStart(2,'0');$('stage').dataset.phase=String(phase);$('sun-hour').textContent=PHASES[phase].hour;
 const r=report(bs),n=r.cool,k=r.kiln[1]&&r.kiln[2],u=r.upper;
 const sandbox=mode==='sandbox', growth=mode==='colony';
 $('settler-count').textContent=`${settlers} geckos`;scene?.population(settlers);
 $('mode-name').textContent=growth?'COLONY':sandbox?'FREE BUILD':'TERRACE CHALLENGE';
 $('mode-note').textContent=growth?'Grow at your own pace':sandbox?'Unlimited bricks':'Meet three goals';
 $('panel-title').textContent=mode==='challenge'?'The first terrace':'Ochre Shelf';
 $('panel-intro').textContent=growth?'Build homes. Shade nurseries to grow. Keep kilns in the sun to fire the bricks for your next terrace.':sandbox?'Build a cliffside town and watch how it changes with the sun.':'Build upward, cool the nursery, and keep the kiln in the sun.';
 $('goals-title').textContent=mode==='challenge'?'SETTLEMENT GOALS':'COLONY AT A GLANCE';
 $('guidance').hidden=mode!=='challenge';
 for(const m of modes){const el=$<HTMLButtonElement>(m);el.setAttribute('aria-pressed',String(mode===m));el.disabled=running;}
 $('score').textContent=mode!=='challenge'?'':`${Number(n)+Number(k)+Number(u)} / 3`;
 const rooms=bs.filter(b=>b.kind==='room').length, levels=bs.reduce((max,b)=>Math.max(max,b.y+1),0);
 const c=growth?colony(bs,settlers):null;
 $('goals').innerHTML=c?mark(c.capacity>settlers,`${settlers} geckos / ${c.capacity} beds`,c.capacity>settlers?'Room to grow':'Add a reachable room for 6 more beds')+mark(r.shaded>0,'Nursery growth',c.arrivals?`+${c.arrivals} settlers forecast tonight`:r.shaded?'No spare beds':'Shade a reachable nursery at 16:00')+mark(Math.max(...c.working)>0,'Brick production',`${(c.working[1]+c.working[2])*2} forecast from kilns · 4 delivered`):sandbox?mark(rooms>0,`${rooms} ${rooms===1?'room':'rooms'}`,`${levels} ${levels===1?'level':'levels'} built`)+mark(Math.max(...r.active)>0,'Kilns',`${Math.max(...r.active)} can fire in direct sun`)+mark(r.shaded>0,'Nurseries',`${r.shaded} shaded and reachable at 16:00`):mark(n,'Cool the nursery','Shade at 16:00')+mark(k,'Fire the kiln','Direct sun at 12:00 and 16:00')+mark(u,'Open an upper room','Reachable from the gate by stairs');
 document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>{el.setAttribute('aria-pressed',String(el.dataset.tool===tool));el.disabled=running;el.hidden=mode==='challenge'&&(el.dataset.tool==='kiln'||el.dataset.tool==='nursery');});
 document.querySelectorAll<HTMLElement>('.tool-cost').forEach(el=>el.hidden=sandbox);
 document.querySelectorAll<HTMLButtonElement>('.phases button').forEach(el=>{el.setAttribute('aria-pressed',String(Number(el.dataset.phase)===phase));el.disabled=running;});
 $('overlay').setAttribute('aria-pressed',String(overlay));($('undo') as HTMLButtonElement).disabled=running||!history.length;($('run') as HTMLButtonElement).disabled=running;($('reset') as HTMLButtonElement).disabled=running;
 $('run').querySelector('span')!.textContent=running?'Day in progress…':sandbox?'Watch a day':won?'Run another day':'Run the day';
 if(rebuild)scene?.rebuild(bs,phase,overlay,floor);
 updatePreview();
}
function updatePreview(){
 const why=hover?validation(bs,hover,tool,funds(),facing):'';
 const candidate=hover&&!why&&tool!=='inspect'?tool==='remove'?bs.filter(b=>key(b)!==key(hover!)):[...bs,{...hover,kind:tool,facing}]:bs;
 const rows=(['nursery','kiln'] as const).map(kind=>{
  const desc=(build:Block[])=>{const items=build.filter(b=>b.kind===kind);if(!items.length)return 'None built';if(items.length===1)return outcome(items[0],build);return phase===3?'Night':`${items.filter(b=>lit(build,b,phase)).length} of ${items.length} in sun`;};
  const prev=desc(bs),next=desc(candidate);return `<div><span>${META[kind].name}</span><strong class="${next==='In sun'?'warm':next==='In shade'?'cool':''}">${prev===next?next:prev+' → '+next}</strong></div>`;
 });$('forecast').innerHTML=rows.join('');
 const now=report(bs), after=candidate===bs?now:report(candidate);
 const goals=[now.cool,now.kiln[1]&&now.kiln[2],now.upper], proposed=[after.cool,after.kiln[1]&&after.kiln[2],after.upper];
 if(mode==='challenge')$('goals').querySelectorAll('.goal').forEach((el,i)=>{
  const label=el.querySelector('.goal-preview');if(label)label.remove();
  el.classList.toggle('will-gain',!goals[i]&&proposed[i]);el.classList.toggle('will-lose',goals[i]&&!proposed[i]);
  if(goals[i]!==proposed[i]){const tag=document.createElement('span');tag.className='goal-preview';tag.textContent=proposed[i]?'On place':'Lost';el.append(tag);}
 });
 if(mode==='colony'){
  const base=candidate===bs?null:colony(bs,settlers),next=candidate===bs?null:colony(candidate,settlers);
  $('goals').querySelectorAll('.goal').forEach((el,i)=>{
   el.querySelector('.goal-preview')?.remove();el.classList.remove('will-gain','will-lose');if(!base||!next)return;
   const delta=[next.capacity-base.capacity,next.arrivals-base.arrivals,2*(next.working[1]+next.working[2]-base.working[1]-base.working[2])][i];if(!delta)return;
   const tag=document.createElement('span');tag.className='goal-preview';tag.textContent=`${delta>0?'+':''}${delta} ${['beds','geckos','bricks'][i]}`;el.classList.add(delta>0?'will-gain':'will-lose');el.append(tag);
  });
 }
 const b=lookup(bs,hover??selected??{x:-1,y:-1,z:-1}), level=hover?`${address(hover)} · L${hover.y} · `:'';
 let status:{low:boolean;high:boolean}|undefined;
 if(tool==='stairs'&&hover){
  const ends=landings(hover,facing);const next=why?bs:candidate;const route=paths(next);
  const upper=lookup(next,ends.high);
  // The upper exit can be a roof deck or an adjacent occupied room entrance.
  status={low:route.has(key(ends.low))&&links(next,hover).some(n=>key(n)===key(ends.low)),high:!!((upper?.kind==='room'||upper?.kind==='kiln'||upper?.kind==='nursery')||walkable(next,ends.high)&&links(next,up(hover)).some(n=>key(n)===key(ends.high)))};
 }
 if(tool==='inspect'){
  const route=b?paths(bs):null;
  $('hint').textContent=b?`${META[b.kind].name} · ${address(b)} · L${b.y}${b.kind==='stairs'?' · Uphill '+FACINGS[b.facing??0].label:''} · ${accessible(b,route!,bs)?'Reachable':'No path from the gate'}${b.kind==='nursery'||b.kind==='kiln'?' · '+outcome(b,bs):''}`:'Choose a tool. Build on a tile or on a flat rooftop.';
 } else if(why){$('hint').textContent=level+why;}
 else if(hover&&status){$('hint').textContent=level+(!status.low&&!status.high?'Neither landing connects yet.':!status.low?'Foot has no route to the gate.':!status.high?'Upper end has no landing yet.':'Both ends line up.');}
 else if(hover){$('hint').textContent=level+(tool==='remove'?'Reclaim and recover bricks.':`Place ${toolLabel[tool].toLowerCase()}.`);}
 else {$('hint').textContent=tool==='remove'?'Select a building to recover its bricks.':`${toolLabel[tool]}${mode!=='sandbox'?` · ${META[tool].cost} bricks`:''} · Click or tap a marked tile or flat roof.`;}
 let g=hover;if(tool==='inspect'&&!hover)g=selected;
 const rotateButton=$<HTMLButtonElement>('facing'), picked=selected&&lookup(bs,selected);
 rotateButton.hidden=running||!(isBuild(tool)||tool==='inspect'&&picked);
 rotateButton.querySelector('span')!.textContent=tool==='stairs'?`Uphill ${FACINGS[facing].mark}`:tool==='inspect'&&picked?`Turn ${toolLabel[picked.kind]} · ${FACINGS[orientation(picked)].mark}`:`Face ${FACINGS[facing].mark}`;
 targetPin=hover&&isBuild(tool)&&!running?hover:null;const pin=$('target-pin');pin.hidden=!targetPin;
 if(targetPin){pin.textContent=`${address(targetPin)} · L${targetPin.y} · ${why?'Blocked':'Place here'}`;pin.dataset.invalid=String(!!why);labels();}
 $('tile-legend').hidden=running||!isBuild(tool);
 scene?.placementGrid(bs,running?'inspect':tool,funds(),floor,facing);
 scene?.preview(running||((tool==='inspect'||tool==='remove')&&g&&!lookup(bs,g))?null:g,tool,!why,facing,status);
}
function feedback(text='',bad=false){const el=$('build-alert');clearTimeout(alertTimer);el.textContent=text;el.hidden=!text;el.dataset.bad=String(bad);if(text)alertTimer=window.setTimeout(()=>el.hidden=true,bad?4400:1650);}
function choose(t:Tool){if(running||mode==='challenge'&&(t==='nursery'||t==='kiln'))return;tool=t;selected=null;feedback();if(isBuild(t))facing=directions[t];hover=lastCursor&&scene?scene.pick(lastCursor.x,lastCursor.y,bs,tool,floor):null;refresh(false);}
function turnBuilding(delta=1){
 if(running)return;
 if(isBuild(tool)){facing=turn(facing,delta);directions[tool]=facing;updatePreview();return;}
 const b=tool==='inspect'&&selected&&lookup(bs,selected);if(!b)return;
 const f=turn(orientation(b),delta),rest=bs.filter(x=>x!==b);
 if(b.kind==='stairs'){const why=validation(rest,b,'stairs',Infinity,f);if(why){feedback(why,true);return;}}
 history.push({bs:[...bs],bricks});bs=bs.map(x=>x===b?{...x,facing:f}:x);save();refresh();feedback(`${META[b.kind].name} now faces ${FACINGS[f].label.toLowerCase()}.`);
}
function apply(p:Pos){
 if(running)return;if(tool==='inspect'){selected=p;updatePreview();return;}
 const why=validation(bs,p,tool,funds(),facing);if(why){feedback(why,true);return;}
 history.push({bs:[...bs],bricks});
 if(tool==='remove'){const b=lookup(bs,p)!;if(mode!=='sandbox')bricks+=META[b.kind].cost;bs=bs.filter(x=>key(x)!==key(p));feedback(`${META[b.kind].name} reclaimed.`);}
 else{bs=[...bs,{...p,kind:tool,facing}];if(mode!=='sandbox')bricks-=META[tool].cost;feedback(`${META[tool].name} placed · ${address(p)}, level ${p.y}`);}
 save();hover=null;refresh();
}
function undo(){const h=!running&&history.pop();if(!h)return;bs=h.bs;bricks=h.bricks;hover=null;save();refresh();}
function rotate(d:number){scene?.orient(d);hover=null;updatePreview();}
function zoom(f:number){if(scene){scene.zoom=Math.max(.58,Math.min(2.35,scene.zoom*f));scene.cameraUpdate();hover=null;updatePreview();}}
function enter(m:Mode){
 mode=m;({bs,bricks,day,won,settlers}=games[m]);history=[];phase=2;floor=-1;($('floor') as HTMLSelectElement).value='-1';hover=null;selected=null;lastCursor=undefined;
 choose('room');save();refresh();msg(mode==='sandbox'?'Choose a marked tile to start building.':mode==='colony'?'Try a room for more beds, then find afternoon shade for a nursery.':'Run a day to earn bricks and check your three goals.');
}
function reset(){if(running||!window.confirm(`Reset this ${mode==='sandbox'?'Free Build':mode==='colony'?'Colony':'Challenge'} settlement? Your other settlements are kept.`))return;games[mode]=fresh(mode);enter(mode);}
async function run(delay=test?10:670){
 if(running)return;running=true;hover=null;feedback();const r=report(bs),c=mode==='colony'?colony(bs,settlers):null,delivery=mode==='colony'?4:mode==='challenge'?2:0;let fired=0;
 for(let i=0;i<4;i++){
  phase=i;refresh();
  if(i===0)msg('Dawn · The colony wakes.');
  if(i===1||i===2){const now=(c?.working[i]??r.active[i])*2;fired+=now;if(mode!=='sandbox'){bricks+=now;$('stock').textContent=String(bricks);}msg(`${PHASES[i].label} · ${now?`${now} bricks fired.`:'No kiln firing.'}${i===2?` Shaded nurseries: ${r.shaded}.`:''}`);}
  if(i===3)msg('Dusk · The geckos settle in.');
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
 day++;running=false;phase=2;
 if(mode==='sandbox'){msg(`Day complete · ${fired} bricks fired and ${r.shaded} shaded ${r.shaded===1?'nursery':'nurseries'}. Keep building.`);}
 else if(c){bricks+=delivery;settlers+=c.arrivals;msg(`Day complete · +${fired+delivery} bricks (${fired} fired, ${delivery} delivered)${c.arrivals?` · ${c.arrivals} geckos joined the colony.`:'.'}`,c.arrivals?'win':'');}
 else{bricks+=delivery;if(r.pass){const first=!won;won=true;msg(first?`Terrace complete! Nursery shaded, upper room open, and ${fired} bricks fired.`:`Another good day · ${fired} bricks fired and 2 delivered.`,'win');}
 else{const misses=[!r.cool?'shade the nursery':null,!(r.kiln[1]&&r.kiln[2])?'keep the kiln in sun':null,!r.upper?'connect an upper room':null].filter(Boolean);msg(`Day complete · +${fired+2} bricks (${fired} fired, 2 delivered). Still to do: ${misses.join('; ')}.`,'retry');}}
 // Keep construction undo independent of production; carry the day’s earnings through prior snapshots.
 if(mode!=='sandbox')for(const item of history)item.bricks+=fired+delivery;
 save();refresh();
}
for(const m of modes)$(m).onclick=()=>{if(running||m===mode)return;save();enter(m);};
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>el.onclick=()=>choose(el.dataset.tool as Tool));
document.querySelectorAll<HTMLButtonElement>('.phases button').forEach(el=>el.onclick=()=>{phase=Number(el.dataset.phase);refresh();});
$('overlay').onclick=()=>{overlay=!overlay;refresh();}; $('floor').onchange=e=>{floor=Number((e.target as HTMLSelectElement).value);hover=null;refresh();};
$('left').onclick=()=>rotate(-Math.PI/4);$('right').onclick=()=>rotate(Math.PI/4);$('zoom-in').onclick=()=>zoom(1.2);$('zoom-out').onclick=()=>zoom(1/1.2);$('home').onclick=()=>{scene?.home();hover=null;updatePreview();}; $('facing').onclick=()=>turnBuilding();$('undo').onclick=undo;$('reset').onclick=reset;$('run').onclick=()=>{void run();};
window.addEventListener('keydown',e=>{if((e.target as HTMLElement)?.matches('input, select, textarea'))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return;}if(e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toUpperCase(),ti=hotkey.indexOf(k);if(ti>=0)choose(tools[ti]);if(k==='R')turnBuilding(e.shiftKey?-1:1);if(k==='Q')rotate(-Math.PI/4);if(k==='E')rotate(Math.PI/4);if(k==='H'){overlay=!overlay;refresh();}if(k==='ESCAPE')choose('inspect');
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
 const finish=(e:PointerEvent,cancel=false)=>{if(!drag||drag.id!==e.pointerId)return;const click=!drag.moved&&!drag.pan&&!drag.orbitOnly&&!cancel;drag=null;if(click){sample(e.clientX,e.clientY);if(hover)apply(hover);else if(isBuild(tool)&&!running)feedback('Choose a marked tile inside the build grid.',true);}};
 canvas.addEventListener('pointerup',e=>finish(e));canvas.addEventListener('pointercancel',e=>finish(e,true));canvas.addEventListener('pointerleave',()=>{if(!drag){lastCursor=undefined;hover=null;updatePreview();}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011));},{passive:false});
 let last=0;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function loop(t:number){if(t-last>29){scene!.draw(reduce?0:t/1000);last=t;}requestAnimationFrame(loop);}
 requestAnimationFrame(loop);
}
if(won&&mode==='challenge')msg('Terrace complete. Keep building or run another day.','win');else if(mode==='sandbox')msg('Choose a marked tile to start building.');else if(mode==='colony')msg('Try a room for more beds, then find afternoon shade for a nursery.');
refresh();
if(test)Object.assign(window,{sunbrick:{state:()=>({blocks:bs,bricks,day,won,phase,running,tool,facing,hover,mode,settlers}),tile:(x:number,y:number,z:number)=>{const r=stage.getBoundingClientRect(),p=scene!.project(x,y,z);return {x:Math.round(r.x+p.x),y:Math.round(r.y+p.y)};}}});
