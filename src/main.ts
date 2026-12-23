import './style.css';
import { Scene,height } from './scene';
import { isPanKey,keyboardPan } from './camera';
import { DesertAudio } from './audio';
import { tracePathLine,trailCheck } from './trails';
import { W,H,MIN,MAX,MAPS,getMapDef,SURFACE,PHASES,META,FACINGS,address,blockBounds,blockSize,blockSolarProfile,centeredAnchor,elevation,key,up,isBuild,lookup,turn,landings,lit,walkable,hasDirectionalEntrance,entranceTile,bridgeSpanSupport,MAX_CANTILEVER,previewAqueductFlow,IRRIGATION_RANGE,AQUEDUCT_IRRIGATION_RANGE,isIrrigatedTile,isRiverFertile,COOLING_RANGE,isCooledTile,GATHER_RANGE,gatherPostTargets,SUN_SENSITIVE_KINDS,solarSensorFor,autoOrientTool, type Block,type Kind,type Facing,type MapDef,type MapId,type Pos,type Tool } from './sim';
import { newWorld,restartColony,isColonyLost,addSite,addSiteRow,aqueductFacingsForPath,traceRow,DRAGGABLE_BUILD_KINDS,applyUndo,applyRedo,remove,unsupported,tick,simRateForSpeed,day,phase,clock,stock,stored,waterStored,waterCapacity,waterDays,weatherForecast,weatherKindLabel,weatherSeverityLabel,activeWeatherEffects,effectiveStreamFlow,ambientTemp,tempBand,weatherTempRange,formatTemp,formatTempRange,droughtReserveWarning,drinkingWaterWarning,colonyShortageWarning,shortageCauseLabel,geckoShortage,geckoWorkFactor,geckoNeedSummary,colonyWellBeing,blankCanvasMilestones,inspectGecko,diagnoseWorkplace,buildingStatus,intakeSummary,cisternSummary,formatMaterialCost,fmtQty,INTAKE_CAPACITY,CISTERN_CAPACITY,CISTERN_SUN_SENSOR,ROLES,MAX_POP,TECHS,DEPOT_GOODS,isHousing,bedsForBlock,depotAccepts,depotTarget,setDepotFilter,setDepotTarget,setDedicatedHaulers,hasTech,requiredTechFor,isToolUnlocked,canUnlockTech,unlockTech,roleCounts,setRoleCap,setFacilityPaused,setFacilityPriority,isControllableWorkplace,pathConnected,reach,foodDays,paintTrail,trailsOf,serializeWorld,deserializeWorld,type World,type Good,type DepotGood,type Role,type TechId,type TempUnit,type EditRecord } from './economy';
const icons:Record<string,string>={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',room:'<path d="m3 9 9-5 9 5v9l-9 5-9-5zM3 9l9 5 9-5m-9 5v9"/>',stairs:'<path d="M3 20v-4h5v-4h5V8h5V4h3v16Z"/>',awning:'<path d="M4 9 7 4h10l3 5v3H4zm3 3v8m10-8v8M9 12l1-8m4 0 1 8"/>',inspect:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',remove:'<path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-4 3v7m2-7v7"/>',rotate:'<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6"/>',reset:'<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',home:'<path d="M3 11 12 4l9 7M6 10v10h12V10m-8 10v-6h4v6"/>',brick:'<path d="m2 10 12-6 8 4v6l-12 6-8-4zm0 0 8 4 12-6m-12 6v6"/>',play:'<path d="m9 5 11 7-11 7z"/>',eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',layers:'<path d="m3 9 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',chevron:'<path d="m9 5 7 7-7 7"/>',kiln:'<path d="M5 20V9l7-5 7 5v11Zm4 0v-5a3 3 0 0 1 6 0v5"/>',nursery:'<path d="M4 20h16v-7L12 5 4 13Zm3-9 5-6 5 6m-5 1v5"/>',rack:'<path d="M3 7h18v10H3zm0 4h18M3 14h18M6 17v4m12-4v4"/>',depot:'<path d="M3 9l9-5 9 5v11H3zm4 11v-8h10v8m-10-4h10"/>',farm:'<path d="M5 20h14M12 20v-9M12 12C5 12 4 8 4 5c5 0 8 3 8 7Zm0 3c0-5 4-7 8-7 0 4-3 7-8 7Z"/>',heat:'<path d="M3 19h18M5 16h14M8 13c-3-3 3-4 0-8m4 8c-3-3 3-4 0-8m4 8c-3-3 3-4 0-8"/>',deck:'<path d="M3 8h18v4H3zm3 4v8m12-8v8M3 20h18"/>',intake:'<path d="M3 14h18l-2 6H5zM6 14V6m-3 1 16-4m-3 1v5m-3 0h6l-1 5h-4z"/>',cistern:'<path d="M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0Zm1 1.5V18c0 4 16 4 16 0V7.5M4 12q8 4 16 0m-8 2v4"/>',water:'<path d="M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM9 14a3 3 0 0 0 3 3"/>',pause:'<path d="M9 5v14m6-14v14"/>'};
const icon=(k:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const $=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as E;
icons.path='<path d="M5 21V11c0-4 3-7 7-7h7M10 21V11c0-1.1.9-2 2-2h7M19 4h2m-2 5h2"/>';
const tools:Tool[]=['path','room','hall','courtyard','windcatcher','stairs','deck','pillar','bridge','rack','kiln','glazer','charburner','mirror','windmill','shaft','mill','pump','depot','study','farm','orchard','woodpost','brush','intake','cistern','aqueduct','heat','awning','nursery','inspect','remove'];
const names:Record<Tool,string>={path:'Path',room:'Room',hall:'Terrace hall',courtyard:'Courtyard villa',windcatcher:'Windcatcher',stairs:'Stairs',deck:'Deck',pillar:'Pillar',bridge:'Bridge deck',rack:'Drying yard',kiln:'Kiln',glazer:'Glaze kiln',charburner:'Charcoal clamp',mirror:'Solar concentrator',windmill:'Windmill',shaft:'Drive shaft',mill:'Brick press',pump:'Water pump',depot:'Storehouse',study:'Survey study',farm:'Food plot',orchard:'Orchard',woodpost:'Brushwood post',brush:'Plant scrub',intake:'Stream intake',cistern:'Cistern',aqueduct:'Aqueduct',heat:'Sun wall',awning:'Shade sail',nursery:'Nursery',inspect:'Inspect',remove:'Reclaim',pit:'Clay bank'};
const keys:Partial<Record<Tool,string>>={path:'P',room:'1',hall:'B',stairs:'2',deck:'3',pillar:'L',bridge:'K',rack:'4',kiln:'5',glazer:'G',charburner:'M',mirror:'O',windmill:'N',shaft:'J',mill:'F',pump:'Y',depot:'6',study:'T',farm:'7',orchard:'Z',intake:'I',cistern:'C',aqueduct:'U',heat:'8',awning:'9',nursery:'0',inspect:'V',remove:'X'};
const nameGood:Record<Good,string>={brick:'Sunbricks',glazed:'Glazed',clay:'Clay',fuel:'Brushwood',charcoal:'Charcoal',food:'Food',water:'Water',green:'Dry clay'};
const tip:Partial<Record<Tool,string>>={path:'Click or drag a straight line or 90° bend (R flips corner, Esc/Right-click cancels). Geckos walk 1.5× faster on paved paths.',room:'Six beds when reachable (built from raw clay).',hall:'Two-tile, two-story housing hall with 14 beds and a high flat roof.',courtyard:'3×3 passively cooled courtyard villa with 18 beds and a stackable flat roof.',windcatcher:`Soaring 3-story passive cooling tower. Cools homes within ${COOLING_RANGE} tiles (±2 levels) during heatwaves.`,stairs:'Connect a lower tile to an upper terrace, roof, or door.',deck:'A walkable support for the next floor.',pillar:'Load-bearing stone column supporting elevated bridges and decks.',bridge:`Cantilevers up to ${MAX_CANTILEVER} tiles from a pillar, cliff, or roof. Accepts paths and stairs above while staying open underneath.`,rack:'Free sunlit 2-tile yard that sun-dries raw clay into kiln-ready dry clay (2.2× faster in direct sun).',kiln:'2×2 two-story brick kiln (built from raw clay). Fires 4 dry clay into Sunbricks using solar heat (0 fuel), charcoal, or brushwood.',glazer:'2×2 two-story ceramic kiln. Fires glazed tiles from Sunbricks, clay, and heat.',charburner:'Converts 2 brushwood into 2 hotter-burning charcoal (fires kilns in 4.5s vs 7.0s).',mirror:'Researched solar array. Focuses direct sunlight into kilns within 2 tiles for zero-fuel daytime firing.',windmill:'Towering 2×2 three-story wind tower generating 6+ mechanical torque (more on higher cliffs/roofs).',shaft:'Transmits mechanical torque horizontally or vertically between windmills and machines.',mill:'Powered 2×1 press (4 torque). Rapidly presses 4 raw clay into kiln-ready dry clay without sun drying.',pump:'Tall 2-story water pump (3 torque). Lifts finite water up to +3 levels from a lower intake or cistern into a higher aqueduct.',depot:'2×2 storehouse (160 capacity) storing goods and supplying construction.',study:'2×2 two-story observatory and drafting house. Staff earn knowledge to unlock technologies.',farm:'Sow desert crops directly into soil for free (grows naturally along fertile riverbanks), or build a rooftop garden (2 clay).',orchard:'Researched 2×2 terraced orchard. Needs canyon soil (not roofs), grows slower, and yields 12 food.',intake:'Draws finite water from the canyon stream along the lowest south bank.',cistern:'Stores up to 24 drinking water when reachable from the gate.',aqueduct:'Moves water by gravity along supports from higher cisterns to lower tanks or food plots.',heat:'Stores solar warmth for homes next to it.',awning:'Casts shade without blocking the path below.',nursery:'Afternoon shade lets the colony hatch new geckos when housing and supplies are ready.',inspect:'Pick a building or construction plan to see its status.',remove:'Cancel a plan or salvage part of a building.'};
 tip.brush='Plant sustainable desert scrub for brushwood fuel on natural canyon ground (grows faster near water).';
 tip.woodpost=`Free collector flag. Harvests all desert scrub within ${GATHER_RANGE} tiles (+50% faster brushwood) and stacks bundles for haulers.`;
 icons.woodpost='<path d="M6 20V4m0 2h10l-2 3 2 3H6"/><path d="M10 20h10M12 16h6M13 13h4"/>';
const categories=[{id:'routes',name:'Routes',icon:'path',tools:['path','stairs','deck','pillar','bridge']},{id:'homes',name:'Homes',icon:'room',tools:['room','hall','courtyard','windcatcher','heat','awning','nursery']},{id:'works',name:'Works',icon:'kiln',tools:['rack','kiln','glazer','charburner','mirror','windmill','shaft','mill','depot','study']},{id:'food',name:'Supply',icon:'farm',tools:['farm','orchard','woodpost','brush','intake','cistern','aqueduct','pump']}] as const;
type Category=typeof categories[number]['id'];
const categoryOf=(tool:Tool)=>categories.find(c=>(c.tools as readonly Tool[]).includes(tool));
const goodIcons={green:'rack',brick:'brick',glazed:'glazed',food:'farm',water:'water',clay:'clay',fuel:'wood'} as const;
icons.clay='<path d="m3 18 2-7 5-6 7 3 4 10z"/><path d="m7 15 3-4 3 3"/>';
icons.wood='<path d="M5 21 18 4M9 16l-5-5m9 0 1-8m-3 11 9-3"/>';
icons.people='<circle cx="12" cy="7" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>';
icons.ledger='<path d="M3 4h16a2 2 0 0 1 2 2v14H5a2 2 0 0 1-2-2zm4 0v16m3-11h7m-7 4h7"/>';
icons.research='<circle cx="12" cy="12" r="8.5"/><path d="M12 1.5V5m0 14v3.5M1.5 12H5m14 0h3.5M12 6l1.6 4.4L18 12l-4.4 1.6L12 18l-1.6-4.4L6 12l4.4-1.6Z"/>';
icons.study='<path d="M3 8h18v3H3zM5 11v10h14V11M9 21v-4a3 3 0 0 1 6 0v4M5 8l7-6 7 6M12 5v3"/>';
icons.glazer='<path d="M4 9h16v12H4zm4 12v-4a4 4 0 0 1 8 0v4M3 4h18v5H3zm5 0v5m8-5v5m-4 0L9.5 6.5 12 4l2.5 2.5Z"/>';
icons.glazed='<path d="M12 3 22 9 12 15 2 9zm0 4 3.5 2-3.5 2-3.5-2zM2 13l10 6 10-6"/>';
icons.menu='<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>';
icons.close='<path d="m6 6 12 12M18 6 6 18"/>';
icons.soundOn='<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>';
icons.soundOff='<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 5 6m0-6-5 6"/>';
icons.brush='<path d="M12 20v-9m0 0-5-5m5 5 5-5M7 13l-3-2m13 2 3-2M7 20h10"/>';
icons.courtyard='<path d="M3 4h18v16H3zM3 8h18M7 20v-4a2 2 0 0 1 4 0v4m4-8v3m3-3v3M8 4v4m8-4v4"/>';
icons.windcatcher='<path d="M4 21h16M7 21v-9h10v9M5 12h14M6 12V5h12v7M4 5l15-3 1 3H4Zm6 3v2m4-2v2m-4 5 4 4m0-4-4 4"/>';
icons.orchard='<path d="M12 19v-6l-3-3m3 4 3-3m-7 4a5 5 0 0 1-1-9 5.5 5.5 0 0 1 10 0 5 5 0 0 1-1 9M5 19h14M3 22h18"/><circle cx="12" cy="7" r="1"/>';
icons.pump='<circle cx="8" cy="13" r="5.5"/><path d="M2 21h16M5 18v3m6-3v3M8 10v6m-3-3h6m5 8V6a2 2 0 0 1 2-2h3v4h-2m-5 8h2"/>';
icons.windmill='<path d="M9 14 8 22h8l-1-8M12 10 5 5l3-3 4 8 5-7 3 3-8 4 7 5-3 3-4-8-5 7-3-3Z"/><circle cx="12" cy="10" r="1.5"/>';
icons.shaft='<path d="M2 10h4m12 0h4M2 14h4m12 0h4M6 6h3v12H6zm9 0h3v12h-3zM9 10h6m-6 4h6M4 20h16"/>';
icons.mill='<path d="M3 20h18M5 20V8h14v12M3 8V5h18v3zM12 8v4m-4 0h8v3H8zm1 8v-2h6v2"/>';
icons.charburner='<path d="M2 20h20M4 20v-4a8 9 0 0 1 16 0v4M9 7V4h6v3M8 4h8M5 13h14M7 17h2m2 0h2m2 0h2"/>';
icons.mirror='<path d="M3 13 16 7l5 4-13 6zm4-2 5 4m0-6 5 4m-5 3v5m-5 0h10M6 3v3M3 5l1 2m5-3L8 6"/>';
icons.aqueduct='<path d="M2 5q2.5-2 5 0t5 0 5 0 5 0M2 8h20v3H2zm2 3v9m16-9v9M4 15a4 4 0 0 1 8 0v5m0-5a4 4 0 0 1 8 0"/>';
icons.hall='<path d="M2 4h20M3 4v16h18V4M2 12h20M6 12V9a3 3 0 0 1 6 0v3m0-3a3 3 0 0 1 6 0v3M6 20v-3a2 2 0 0 1 4 0v3m4-5v2m3-2v2"/>';
icons.pillar='<path d="M4 3h16v3H4zm2 3 2 3h8l2-3M9 9v9m3-9v9m3-9v9M6 21v-3h12v3z"/>';
icons.bridge='<path d="M2 7h20v4H2zm2 4v7h2a6 6 0 0 1 12 0h2v-7M7 7v4m5-4v4m5-4v4"/>';
const mapPreviewSvg=(def:MapDef)=>{
 const tones=['#967152','#aa805b','#bf9268','#cfa278','#c88f64','#bc7c53','#ab6944'];
 const cells:string[]=[],step=2,gw=Math.ceil(W/step),gh=Math.ceil(H/step);
 for(let gz=0;gz<gh;gz++)for(let gx=0;gx<gw;gx++){
  const x=Math.min(W-1,gx*step),z=Math.min(H-1,gz*step);
  const wet=def.river(x,z)||def.river(Math.min(W-1,x+1),z)||def.river(x,Math.min(H-1,z+1));
  const fill=wet?'#3f8791':tones[Math.max(0,Math.min(tones.length-1,def.elevation(x,z)-MIN))];
  cells.push(`<rect x="${gx*3}" y="${gz*3}" width="3" height="3" fill="${fill}"/>`);
 }
 cells.push(`<rect x="${Math.floor(def.hub.x/step)*3}" y="${Math.floor(def.hub.z/step)*3}" width="4" height="4" fill="#f5efe6" stroke="#2c2926" stroke-width=".8"/>`);
 return `<svg class="map-thumb" viewBox="0 0 ${gw*3} ${gh*3}" aria-hidden="true">${cells.join('')}</svg>`;
};
const sizeTag=(t:Kind)=>{const [w,h,d]=blockSize(t);return w===1&&h===1&&d===1?'':h>1?`${w}×${d} · ${h}F`:`${w}×${d}`;};
const trayCost=(t:Kind)=>{const c=t==='brush'||t==='rack'||t==='woodpost'?'Free':t==='farm'?'Free / 2 clay':formatMaterialCost(t),s=sizeTag(t);return s?`${s} · ${c}`:c;};
const toolButton=(t:Tool)=>`<button class="tool" type="button" data-tool="${t}" title="${names[t]} (${keys[t]})"><span class="tool-icon">${icon(t)}</span><span>${names[t]}</span>${isBuild(t)?`<small title="${trayCost(t)}">${trayCost(t)}</small>`:''}</button>`;
$('app').innerHTML=`
<main class="workshop" aria-label="Sunbrick colony">
 <div id="stage" class="stage" data-phase="0" aria-label="Sunbrick settlement">
  <div id="map-pins" class="map-pins"></div><div id="target-pin" class="target-pin" hidden></div>
  <div id="webgl-error" class="webgl-error" hidden>This browser couldn't start WebGL. Try a browser with hardware acceleration enabled.</div>
 </div>
 <div class="hud">
  <section class="timeplate plate" aria-label="Colony time"><div class="clockline"><span class="sunseal">${icon('sun')}</span><div><span id="day">DAY 01</span><strong id="time">07:00</strong></div><button id="temp-readout" type="button" class="temp-readout" data-band="mild" title="Ambient canyon temperature (click to switch °C / °F)">17°C</button><div class="speeds" role="group" aria-label="Simulation speed"><button data-speed="0" aria-label="Pause (Space)">${icon('pause')}</button><button data-speed="1" title="Calm pace (4 min/day)" aria-label="Calm speed">1×</button><button data-speed="2" title="Brisk pace (1.6 min/day)" aria-label="Brisk speed">2×</button><button data-speed="4" title="Fast pace (40 sec/day)" aria-label="Fast speed">4×</button></div></div><p id="weather-chip" class="weather-chip"></p><p id="drought-warning" class="drought-warning" role="alert" hidden></p></section>
  <section class="stockbar plate" aria-label="Colony inventory">${(['clay','brick','glazed','food','water','fuel'] as const).map(g=>`<div class="stock ${g}" title="${nameGood[g]} across the colony, excluding goods in transit">${icon(goodIcons[g])}<b id="stock-${g}">0</b><span class="stock-name">${nameGood[g]}</span></div>`).join('')}<div class="stock people" title="Settlers">${icon('people')}<b id="settler-count">6</b><span class="stock-name">Geckos</span></div></section>
  <div class="top-tools plate" role="group" aria-label="Colony tools"><button id="audio-toggle" class="square" title="Toggle desert audio" aria-label="Toggle desert audio" aria-pressed="false">${icon('soundOn')}</button><button id="research-toggle" class="square research-pill" title="Research and spendable knowledge" aria-label="Research and technologies" aria-controls="research-panel" aria-expanded="false">${icon('research')}<span id="hud-knowledge" class="hud-knowledge">0</span></button><button id="ledger-toggle" class="square" title="Colony ledger" aria-label="Colony ledger" aria-controls="ledger-panel" aria-expanded="false">${icon('ledger')}</button><button id="menu-toggle" class="square" title="Camera and controls" aria-label="Camera and controls" aria-controls="menu-panel" aria-expanded="false">${icon('menu')}</button></div>
  <div id="build-alert" class="build-alert" role="status" hidden></div>
  <section id="milestone-card" class="milestone-card plate" aria-label="First settlement milestones" hidden><div class="milestone-head"><span class="kicker">FIRST SETTLEMENT</span><button id="milestone-dismiss" class="square small" type="button" title="Hide checklist" aria-label="Hide checklist">${icon('close')}</button></div><ul id="milestone-list" class="milestone-list"></ul></section>
  <section id="research-panel" class="tech-tree-modal plate" role="dialog" aria-modal="true" aria-labelledby="research-title" hidden>
   <div class="popover-head">
    <div><span class="kicker">RESEARCH TREE</span><h2 id="research-title">Desert Technologies</h2></div>
    <div class="tech-head-right"><span id="research-knowledge" class="tech-bank">0 knowledge</span><button class="square small" data-close="research" aria-label="Close research tree">${icon('close')}</button></div>
   </div>
   <p class="research-summary">Staff <strong>Survey studies</strong> to accumulate knowledge slowly over time (1 knowledge per study cycle). Unlock foundational tiers to branch into advanced desert engineering.</p>
   <div id="tech-tree-stage" class="tech-tree-stage">
    <svg id="tech-edges" class="tech-edges" aria-hidden="true"></svg>
    <div id="tech-list" class="tech-tiers"></div>
   </div>
  </section>
  <section id="ledger-panel" class="popover plate ledger-panel" aria-label="Colony ledger" hidden>
   <div class="popover-head"><div><span class="kicker">SETTLEMENT</span><h2>Colony ledger</h2></div><button class="square small" data-close="ledger" aria-label="Close colony ledger">${icon('close')}</button></div><p id="notice"></p>
   <div class="ledger-label">Brickworks <span id="lifetime"></span></div><div id="chain" class="chain"></div>
   <div class="ledger-label">Well-Being <span id="wellbeing-score"></span></div><ul id="wellbeing-factors" class="wellbeing-factors"></ul>
   <div class="ledger-label">Settlement <span id="housing"></span></div><dl class="metrics"><div><dt>Food in store</dt><dd id="food-days"></dd></div><div><dt>Water in store</dt><dd id="water-store"></dd></div><div><dt><label for="water-reserve">Drinking reserve</label></dt><dd><select id="water-reserve" class="reserve-select" aria-label="Drinking water reserve"><option value="0">None (0)</option><option value="6">6 water</option><option value="12">12 water</option><option value="18">18 water</option><option value="24">24 water</option></select></dd></div><div><dt><label for="shift-hours">Work shift</label></dt><dd><select id="shift-hours" class="reserve-select" aria-label="Daily work shift length"><option value="10">10h · Light</option><option value="14">14h · Standard</option><option value="18">18h · Overtime</option><option value="20">20h · Heavy</option></select></dd></div><div><dt>Backup hearth fuel</dt><dd><button id="cold-fuel-toggle" class="soft-button fuel-toggle" type="button" aria-pressed="false">Off</button></dd></div><div><dt>Warm beds last night</dt><dd id="warmth"></dd></div><div><dt>Next hatchling</dt><dd id="hatch-status"></dd></div><div><dt>Construction plans</dt><dd id="plans"></dd></div></dl>
   <div class="ledger-label">Workforce caps <span>Active / Cap</span></div><div id="role-controls" class="role-list"></div>
   <div class="ledger-label">Settlers <span id="morale-avg"></span></div><ul id="gecko-list" class="gecko-list"></ul>
  </section>
  <section id="menu-panel" class="popover plate menu-panel" aria-label="Camera and controls" hidden>
   <div class="popover-head"><div><span class="kicker">SUNBRICK</span><h2>Camera &amp; controls</h2></div><button class="square small" data-close="menu" aria-label="Close camera and controls">${icon('close')}</button></div>
   <div class="camera-tools" role="group" aria-label="Camera controls"><button id="left" class="square" title="Orbit left (Q)" aria-label="Orbit left">${icon('rotate')}</button><button id="right" class="square" title="Orbit right (E)" aria-label="Orbit right"><span class="flip">${icon('rotate')}</span></button><button id="zoom-in" class="square" aria-label="Zoom in">${icon('plus')}</button><button id="zoom-out" class="square" aria-label="Zoom out">${icon('minus')}</button><button id="home" class="square" title="Center camera" aria-label="Center camera">${icon('home')}</button></div>
   <dl class="bindings"><div><dt>Pan</dt><dd>WASD · Shift faster</dd></div><div><dt>Orbit / zoom</dt><dd>Drag / Scroll</dd></div><div><dt>Rotate preview</dt><dd>R / Shift+R</dd></div><div><dt>Undo / redo</dt><dd>Cmd/Ctrl+Z · Shift+Z</dd></div><div><dt>Copy building</dt><dd>Alt+Click</dd></div><div><dt>Pause / inspect</dt><dd>Space / V</dd></div><div><dt>Sun overlay</dt><dd>H</dd></div></dl>
   <button id="temp-unit-toggle" class="soft-button" type="button" aria-pressed="false">Temperature: Celsius (°C)</button>
   <button id="labels-toggle" class="soft-button" aria-pressed="false">Show facility labels</button>
   <details class="help"><summary>How the town works</summary><p>Geckos haul bricks to blueprints. Click a blueprint using Inspect to prioritize it. Drying racks work faster in sun; kilns burn brushwood. Place stairs on the lower side of a cliff with the arrow facing the upper bench. Flat roofs support buildings, decking, and paths.</p></details>
   <button id="reset" class="soft-button reset" title="Choose a map and start a new colony">${icon('reset')} New colony / maps</button>
  </section>
  <svg class="inspect-leader" id="inspect-leader" width="100%" height="100%" aria-hidden="true" hidden><path/><circle r="3"/></svg>
  <section class="inspect-card plate" id="inspect-card" aria-label="Selected object" hidden>
   <div class="inspect-meta"><span id="inspected-tile"></span><button id="inspect-close" class="square small" title="Clear selection" aria-label="Close inspector">${icon('close')}</button></div>
   <div id="inspector"></div><div id="inspect-actions" class="inspect-actions"><button id="priority" class="soft-button priority" hidden></button><button id="facility-pause" class="soft-button" type="button" hidden></button><button id="facility-priority" class="soft-button" type="button" hidden></button><button id="copy-building" class="soft-button" type="button" hidden>Copy</button><button id="gecko-follow" class="soft-button" type="button" hidden></button><button id="gecko-home" class="soft-button" type="button" hidden>Locate home</button><button id="gecko-dest" class="soft-button" type="button" hidden>Locate target</button></div>
  </section>
  <div class="build-wrap" aria-label="Construction"><div id="tool-advice" class="tool-advice" hidden><span id="active-key" class="key-chip"></span><p id="hint" aria-live="polite"></p><div class="work-actions"><button id="facing" class="soft-button facing" title="Rotate placement preview (R / Shift+R)" hidden>${icon('rotate')} <span></span><kbd>R</kbd></button></div></div>
   <div id="build-tray" class="build-tray plate" aria-label="Building choices" hidden>${categories.map(c=>`<div data-tray="${c.id}" class="tray-group" hidden>${c.tools.map(toolButton).join('')}</div>`).join('')}</div>
   <nav class="build-dock plate" aria-label="Build categories">${categories.map(c=>`<button class="dock-tab" data-category="${c.id}" type="button" aria-controls="build-tray" aria-expanded="false">${icon(c.icon)}<span>${c.name}</span></button>`).join('')}<span class="dock-rule"></span><button class="dock-tab utility" data-tool="inspect" type="button" title="Inspect (V)">${icon('inspect')}<span>Inspect</span></button><button class="dock-tab utility" data-tool="remove" type="button" title="Reclaim (X)">${icon('remove')}<span>Reclaim</span></button></nav>
  </div>
  <div class="site-label"><strong>Sunbrick</strong><span id="map-name" class="map-name"></span><div id="tile-legend" class="tile-legend" hidden><i></i> Terrain <i></i> Roof <i></i> Blocked</div></div>
  <div class="viewtools plate" role="group" aria-label="Map and build levels"><button id="overlay" class="square sun-toggle" title="Sun map and forecast (H toggles overlay)" aria-label="Sun map and forecast" aria-controls="sun-panel" aria-expanded="false">${icon('sun')}</button><div class="sun-scrub" role="group" aria-label="Preview sun shadows"><button type="button" data-phase="-1" title="Follow live colony sun">Live</button><button type="button" data-phase="0" title="Preview Dawn shadows (East sun)">AM</button><button type="button" data-phase="1" title="Preview Noon shadows (South sun)">Noon</button><button type="button" data-phase="2" title="Preview Afternoon shadows (West sun)">PM</button></div><label class="layer" id="layer-wrap">${icon('layers')}<select id="floor" aria-label="Elevation cutaway"><option value="${SURFACE}">Full view</option>${Array.from({length:MAX-MIN+1},(_,i)=>{const lv=MAX-i;return `<option value="${lv}">Cutaway ≤ L${lv}</option>`;}).join('')}</select></label><button id="cutaway-reset" class="soft-button cutaway-reset" type="button" title="Restore full view" hidden>Full</button></div>
  <section id="sun-panel" class="popover plate sun-panel" aria-label="Sun map and forecast" hidden><div class="popover-head"><div><span id="forecast-mode" class="kicker"></span><h2>Sun map &amp; forecast</h2></div><button class="square small" data-close="sun" aria-label="Close sun map">${icon('close')}</button></div><div id="phases" class="phases"><button data-phase="-1">Live</button>${PHASES.map((p,i)=>`<button data-phase="${i}">${p.label}</button>`).join('')}</div><div class="sun-foot"><button id="sun-tint" class="soft-button" aria-pressed="false">Show sun overlay</button><span>Preview doesn’t change time.</span></div><div class="ledger-label">Active conditions <span id="active-weather-name"></span></div><ul id="weather-effects" class="weather-effects"></ul><div class="ledger-label">Sun vs. shade <span>Daytime rates</span></div><dl class="metrics sun-effects"><div><dt>Cistern evaporation</dt><dd>1.9/d sun · 0.5/d shade</dd></div><div><dt>Food plot growth</dt><dd>100% sun · 55% shade</dd></div><div><dt>Drying rack speed</dt><dd>100% sun · 34% shade</dd></div><div><dt>Sun wall storage</dt><dd>Charges sun · cools shade</dd></div></dl><div class="ledger-label">Seasonal forecast <span id="forecast-status"></span></div><ul id="forecast-list" class="forecast-list"></ul></section>
  <section id="colony-lost" class="colony-lost plate" role="alertdialog" aria-labelledby="colony-lost-title" hidden><span class="kicker">SETTLEMENT FALLEN</span><h2 id="colony-lost-title">No settlers remain</h2><p id="colony-lost-detail"></p><button id="restart-colony" class="soft-button" type="button">${icon('reset')} Choose a map &amp; restart</button></section>
  <section id="map-picker" class="map-picker plate" role="dialog" aria-modal="true" aria-labelledby="map-picker-title" hidden>
   <div class="popover-head"><div><span class="kicker">NEW COLONY</span><h2 id="map-picker-title">Choose a starting canyon</h2></div><button id="map-picker-close" class="square small" type="button" aria-label="Close map picker">${icon('close')}</button></div>
   <p class="map-picker-intro">Start on a blank canvas with your Colony Center, six settlers, and natural canyon resources.</p>
   <div id="map-cards" class="map-cards">${MAPS.map(m=>`<button class="map-card" type="button" data-map="${m.id}">${mapPreviewSvg(m)}<div class="map-card-body"><div class="map-card-head"><strong>${m.name}</strong><span class="map-diff" data-diff="${m.difficulty.toLowerCase()}">${m.difficulty}</span></div><p>${m.summary}</p></div></button>`).join('')}</div>
  </section>
 </div>
</main>`;
const test=new URLSearchParams(location.search).has('test'),STORE='sunbrick-economy-v20',TEMP_UNIT_STORE='sunbrick-temp-unit',MILESTONE_STORE='sunbrick-milestones-hidden';
const audio=new DesertAudio(test);
function syncAudioBtn(){
 const btn=$('audio-toggle'),muted=audio.isMuted();
 btn.innerHTML=icon(muted?'soundOff':'soundOn');
 btn.setAttribute('aria-pressed',String(muted));
 btn.title=muted?'Unmute desert audio':'Mute desert audio';
}
syncAudioBtn();
let tempUnit:TempUnit='C',milestonesDismissed=test;
try{if(!test&&localStorage.getItem(TEMP_UNIT_STORE)==='F')tempUnit='F';if(!test&&localStorage.getItem(MILESTONE_STORE)==='1')milestonesDismissed=true;}catch{/* optional storage */}
function toggleTempUnit(){
 tempUnit=tempUnit==='C'?'F':'C';
 if(!test)try{localStorage.setItem(TEMP_UNIT_STORE,tempUnit);}catch{/* optional storage */}
 updateHUD();
}
let world=newWorld();
if(!test){const saved=deserializeWorld(localStorage.getItem(STORE));if(saved)world=saved;}
let speed=test?0:1, beforePause=1, tool:Tool='inspect',facing:Facing=2,floor=SURFACE,previewPhase=-1,overlay=false;
const orientations:Partial<Record<Kind,Facing>>={stairs:0};
let hover:Pos|null=null,selected:Pos|null=null,selectedAgentId:number|null=null,followAgent=false,scene:Scene|undefined,cursor:{x:number,y:number}|undefined,shownPhase=-2,shownBlocks:Block[]|null=null,lastSave=0,refreshAt=0;
let timer:number|undefined;
const stage=$('stage');
let pathStart:Pos|null=null,pathEnd:Pos|null=null,pathAxis:'x'|'z'|null=null,pathCells:Pos[]=[],rowStart:Pos|null=null,rowEnd:Pos|null=null,rowAxis:'x'|'z'|null=null,rowCells:Pos[]=[];
const undoStack:EditRecord[]=[],redoStack:EditRecord[]=[];
function recordEdit(rec:EditRecord){
 undoStack.push(rec);if(undoStack.length>40)undoStack.shift();
 redoStack.length=0;
}
function runUndo(){
 const rec=undoStack.pop();if(!rec){flash('Nothing to undo.');return;}
 const n=applyUndo(world,rec);
 redoStack.push(rec);
 save();redraw(true);updateHUD();placement();
 flash(n?`Undid ${rec.kind==='paths'?'path edit':META[rec.tool].name.toLowerCase()}.`:'Nothing left to undo.');
}
function runRedo(){
 const rec=redoStack.pop();if(!rec){flash('Nothing to redo.');return;}
 const n=applyRedo(world,rec);
 undoStack.push(rec);
 save();redraw(true);updateHUD();placement();
 flash(n?`Redid ${rec.kind==='paths'?'path edit':META[rec.tool].name.toLowerCase()}.`:'Nothing left to redo.');
}
function eyedropperAt(p:Pos){
 const b=lookup(world.blocks,p);
 if(!b||!isBuild(b.kind)||b.kind==='pit')return false;
 if(!isToolUnlocked(world,b.kind)){flash(`${names[b.kind]} is locked — research it first.`,true);return true;}
 facing=b.facing??(b.kind==='stairs'?0:2);
 choose(b.kind);
 flash(`Copied ${names[b.kind]} (${FACINGS[facing].label}).`);
 return true;
}
let openCategory:Category|null=null,showLabels=false;
type Popover='research'|'ledger'|'menu'|'sun';
let popup:Popover|null=null;
const popupIds:Record<Popover,string>={research:'research-toggle',ledger:'ledger-toggle',menu:'menu-toggle',sun:'overlay'};
function setCategory(next:Category|null){
 openCategory=next;
 $('build-tray').hidden=!next;
 document.querySelectorAll<HTMLElement>('[data-tray]').forEach(el=>el.hidden=el.dataset.tray!==next);
 document.querySelectorAll<HTMLButtonElement>('[data-category]').forEach(el=>{
  el.setAttribute('aria-expanded',String(el.dataset.category===next));el.dataset.active=String(el.dataset.category===categoryOf(tool)?.id);
 });
}
function drawTechEdges(){
 const stageEl=$('tech-tree-stage'),svg=$('tech-edges') as unknown as SVGSVGElement;
 if(!stageEl||!svg||$('research-panel').hidden)return;
 const sr=stageEl.getBoundingClientRect();
 if(!sr.width||!sr.height)return;
 svg.setAttribute('viewBox',`0 0 ${Math.round(sr.width)} ${Math.round(sr.height)}`);
 const paths:string[]=[];
 for(const tech of TECHS){
  const toEl=stageEl.querySelector<HTMLElement>(`[data-tech-id="${tech.id}"]`);
  if(!toEl)continue;
  const tr=toEl.getBoundingClientRect();
  const x2=tr.left-sr.left, y2=tr.top-sr.top+tr.height/2;
  for(const req of tech.requires){
   const fromEl=stageEl.querySelector<HTMLElement>(`[data-tech-id="${req}"]`);
   if(!fromEl)continue;
   const fr=fromEl.getBoundingClientRect();
   const x1=fr.right-sr.left, y1=fr.top-sr.top+fr.height/2;
   const mx=(x1+x2)/2;
   const cls=hasTech(world,tech.id)?'done':hasTech(world,req)?'ready':'locked';
   paths.push(`<path class="tech-edge ${cls}" d="M${x1.toFixed(1)},${y1.toFixed(1)} C${mx.toFixed(1)},${y1.toFixed(1)} ${mx.toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}"/>`);
  }
 }
 const markup=paths.join('');
 if(svg.dataset.edges!==markup){svg.innerHTML=markup;svg.dataset.edges=markup;}
}
window.addEventListener('resize',()=>requestAnimationFrame(drawTechEdges));
function setPopup(next:Popover|null,returnFocus=false){
 const previous=popup;popup=next;
 for(const id of ['research','ledger','menu','sun'] as const){$(id+'-panel').hidden=id!==next;$(popupIds[id]).setAttribute('aria-expanded',String(id===next));}
 if(next)setCategory(null);
 updateHUD();
 if(returnFocus&&previous&&!next)$(popupIds[previous]).focus({preventScroll:true});
}
const visualPhase=()=>previewPhase<0?phase(world):previewPhase;
function save(){if(!test)try{localStorage.setItem(STORE,serializeWorld(world));}catch{/* optional storage */}}
function flash(text='',bad=false){const el=$('build-alert');clearTimeout(timer);el.textContent=text;el.hidden=!text;el.dataset.bad=String(bad);if(text)timer=window.setTimeout(()=>el.hidden=true,bad?4200:2000);}
let pinned:{b:Block;el:HTMLElement}[]=[];
function rebuildPins(){
 const kinds:Kind[]=showLabels?['pit','brush','intake','cistern','rack','kiln','depot']:[];const ids=new Set<string>();
 const list=kinds.flatMap(k=>world.blocks.filter(b=>b.kind===k&&!b.site).slice(0,1)).concat(world.blocks.filter(b=>b.site&&world.sites[key(b)]?.priority).slice(0,3));
 $('map-pins').replaceChildren();pinned=[];
 for(const b of list){const id=key(b);if(ids.has(id))continue;ids.add(id);const el=document.createElement('span');el.className=`pin map-pin ${b.kind}`;const dot=document.createElement('i');el.append(dot,document.createTextNode(b.site?`Priority · ${names[b.kind]}`:names[b.kind]));$('map-pins').append(el);pinned.push({b,el});}
}
const inspectCard=$('inspect-card'),inspectLeader=document.getElementById('inspect-leader')!;
let inspectSize={w:248,h:120};
new ResizeObserver(([entry])=>{if(entry.contentRect.width>0)inspectSize={w:inspectCard.offsetWidth,h:inspectCard.offsetHeight};}).observe(inspectCard);
const compactHUD=matchMedia('(max-width: 800px), (max-height: 535px)');
function focusTile(p:Pos){
 if(!scene)return;
 followAgent=false;
 scene.target.set(p.x,p.y,p.z);
 scene.cameraUpdate();
}
function selectGecko(id:number|null,center=false){
 selectedAgentId=id;
 followAgent=false;
 if(id!==null){
  selected=null;
  setPopup(null);
  if(tool!=='inspect')choose('inspect',false);
  const pos=scene?.agentPosition(world,id);
  if(center&&pos&&scene){scene.target.set(pos.x,pos.y,pos.z);scene.cameraUpdate();}
 }
 scene?.setSelectedAgent(selectedAgentId);
 updateHUD();placement();
}
function positionInspector(){
 if(!scene||inspectCard.hidden){inspectLeader.setAttribute('hidden','');return;}
 if(compactHUD.matches){inspectLeader.setAttribute('hidden','');return;}
 let anchor:Pos|null=null,lift=.065;
 if(selectedAgentId!==null){
  anchor=scene.agentPosition(world,selectedAgentId);lift=.26;
 }else if(selected){
  const obj=lookup(world.blocks,selected);
  anchor=selected;lift=obj?(obj.site?.30:Math.min(.81,height(obj.kind))):.065;
 }
 if(!anchor){inspectLeader.setAttribute('hidden','');return;}
 const p=scene.project(anchor.x,anchor.y+lift,anchor.z);
 const w=scene.viewWidth,h=scene.viewHeight,cw=inspectSize.w,ch=inspectSize.h;
 if(p.x<0||p.x>w||p.y<55||p.y>h-43){inspectCard.style.left=`${w-cw-24}px`;inspectCard.style.top='110px';inspectLeader.setAttribute('hidden','');return;}
 const preferRight=p.x+cw+68<w, x=Math.max(18,Math.min(w-cw-18,preferRight?p.x+62:p.x-cw-62));
 const y=Math.max(92,Math.min(h-ch-118,p.y-20));
 const edge=preferRight?x:x+cw, bend=preferRight?edge-18:edge+18, endpoint=Math.max(y+16,Math.min(y+ch-14,p.y));
 inspectCard.style.left=`${x}px`;inspectCard.style.top=`${y}px`;
 inspectLeader.querySelector('path')!.setAttribute('d',`M${p.x},${p.y} L${bend},${p.y} L${edge},${endpoint}`);
 const dot=inspectLeader.querySelector('circle')!;dot.setAttribute('cx',String(p.x));dot.setAttribute('cy',String(p.y));inspectLeader.removeAttribute('hidden');
}
function labels(){if(!scene)return;
 for(const {b,el} of pinned){const p=scene.project(b.x,b.y+(b.site?.62:height(b.kind)+.22),b.z);el.style.left=p.x+'px';el.style.top=p.y+'px';el.hidden=p.x<25||p.x>scene.viewWidth-25||p.y<53||p.y>scene.viewHeight-24||floor!==SURFACE&&b.y>floor;}
 if(hover&&(isBuild(tool)||tool==='path')){
  const at=isBuild(tool)?centeredAnchor(hover,tool,facing):hover;
  const bb=isBuild(tool)?blockBounds({...at,kind:tool,facing}):null;
  const p=scene.project(bb?(bb.minX+bb.maxX)/2:hover.x,hover.y+.025,bb?(bb.minZ+bb.maxZ)/2:hover.z);
  const el=$('target-pin');el.style.left=p.x+'px';el.style.top=p.y+'px';
 }
 positionInspector();
}
try{scene=new Scene(stage,labels);}catch(e){console.error(e);$('webgl-error').hidden=false;}
const effectiveSunOverlay=()=>overlay||previewPhase>=0||(isBuild(tool)&&SUN_SENSITIVE_KINDS.has(tool));
function redraw(force=false){
 const p=visualPhase(),changed=shownBlocks!==world.blocks;
 if(force||changed||p!==shownPhase){shownPhase=p;shownBlocks=world.blocks;stage.dataset.phase=String(p);scene?.rebuild(world.blocks,p,effectiveSunOverlay(),floor);if(changed||force)rebuildPins();}
 scene?.population(world.agents.length);scene?.renderTrails(trailsOf(world),floor);
}
const chainKinds=['pit','rack','kiln','depot'] as const;
$('chain').innerHTML=chainKinds.map(k=>`<div class="chain-row ${k}"><span class="chain-icon">${icon(k==='pit'?'brick':k)}</span><div><strong>${names[k]}</strong><small id="chain-${k}"></small></div><b id="chain-count-${k}"></b></div>`).join('');
function updateHUD(){
 const s=stock(world),fc=weatherForecast(world,3),today=day(world),wVol=waterStored(world,true),wCap=waterCapacity(world,true),wDays=waterDays(world);
 for(const g of ['clay','brick','glazed','food','fuel'] as const)$('stock-'+g).textContent=String(s[g]);
 $('stock-water').textContent=fmtQty(wVol);
 $('stock-water').parentElement?.setAttribute('title',`Drinking water in reachable cisterns: ${fmtQty(wVol)} / ${wCap} (${wDays.toFixed(1)} days at current demand)`);
 $('day').textContent=`DAY ${String(today).padStart(2,'0')}`;$('time').textContent=clock(world);
 $('map-name').textContent=getMapDef(world.mapId).name;
 const temp=ambientTemp(world),band=tempBand(temp),tempEl=$('temp-readout'),tempText=formatTemp(temp,tempUnit);
 tempEl.textContent=tempText;tempEl.dataset.band=band;
 tempEl.title=`Ambient temperature: ${tempText} (${fc.current?`${weatherSeverityLabel(fc.current.severity)} ${weatherKindLabel(fc.current.kind).toLowerCase()}`:'temperate'}) · click to switch °C / °F`;
 const unitBtn=$('temp-unit-toggle');
 unitBtn.setAttribute('aria-pressed',String(tempUnit==='F'));
 unitBtn.textContent=tempUnit==='F'?'Temperature: Fahrenheit (°F)':'Temperature: Celsius (°C)';
 stage.dataset.weather=fc.current?.kind??'temperate';
 stage.dataset.severity=String(fc.current?.severity??0);
 stage.dataset.tempBand=band;
 const chip=$('weather-chip');
 if(fc.current){
  const left=fc.current.startDay+fc.current.duration-today;
  chip.textContent=`${weatherSeverityLabel(fc.current.severity)} ${weatherKindLabel(fc.current.kind).toLowerCase()} · Day ${fc.current.startDay}–${fc.current.startDay+fc.current.duration-1} (${left}d left)`;
  chip.dataset.cold=String(fc.current.kind==='cold');chip.dataset.weather=fc.current.kind;chip.dataset.severity=String(fc.current.severity);
 }else{
  chip.textContent=`Temperate · ${weatherSeverityLabel(fc.next.severity)} ${weatherKindLabel(fc.next.kind).toLowerCase()} Day ${fc.next.startDay} (${fc.next.duration}d)`;
  chip.dataset.cold='false';chip.dataset.weather='temperate';chip.dataset.severity='0';
 }
 const warn=colonyShortageWarning(world)||drinkingWaterWarning(world)||droughtReserveWarning(world),warnEl=$('drought-warning');
 warnEl.textContent=warn;warnEl.hidden=!warn;
 const lost=isColonyLost(world),lostEl=$('colony-lost');
 lostEl.hidden=!lost;
 if(lost){
  if(speed)speed=0;
  const last=world.deaths[world.deaths.length-1];
  $('colony-lost-detail').textContent=last
   ? `Survived ${today} ${today===1?'day':'days'}. ${last.name} was the last settler lost (${shortageCauseLabel(last.cause)}). Total losses: ${world.deaths.length}.`
   : `Survived ${today} ${today===1?'day':'days'}. No settlers remain.`;
 }
 $('active-weather-name').textContent=fc.current?`${weatherSeverityLabel(fc.current.severity)} ${weatherKindLabel(fc.current.kind).toLowerCase()}`:'Temperate';
 const fxRows=activeWeatherEffects(world).map(t=>`<li>${t}</li>`).join('');
 const fxEl=$('weather-effects');if(fxEl.dataset.content!==fxRows){fxEl.innerHTML=fxRows;fxEl.dataset.content=fxRows;}
 $('forecast-status').textContent=fc.current?`Cycle ${fc.current.cycle} active`:`Temperate · ${fc.daysUntilNext}d recovery`;
 const fmtRange=(k:typeof fc.next.kind,sev:typeof fc.next.severity)=>formatTempRange(weatherTempRange(k,sev),tempUnit);
 const rows=[
  ...(fc.current?[`<li class="forecast-row active ${fc.current.kind}" data-severity="${fc.current.severity}"><strong>${weatherKindLabel(fc.current.kind)}</strong><span class="sev">${weatherSeverityLabel(fc.current.severity)}</span><small>Active · Day ${fc.current.startDay}–${fc.current.startDay+fc.current.duration-1} · ${fmtRange(fc.current.kind,fc.current.severity)}</small></li>`]:[]),
  ...fc.upcoming.map(ev=>`<li class="forecast-row ${ev.kind}" data-severity="${ev.severity}"><strong>${weatherKindLabel(ev.kind)}</strong><span class="sev">${weatherSeverityLabel(ev.severity)}</span><small>Starts Day ${ev.startDay} (in ${ev.startDay-today}d) · ${ev.duration}d · ${fmtRange(ev.kind,ev.severity)}</small></li>`),
 ].join('');
 const fList=$('forecast-list');if(fList.dataset.content!==rows){fList.innerHTML=rows;fList.dataset.content=rows;}
 $('settler-count').textContent=String(world.agents.length);$('lifetime').textContent=`${world.produced} fired`;
 $('notice').textContent=world.notice;$('food-days').textContent=`${foodDays(world).toFixed(1)} days`;$('water-store').textContent=`${fmtQty(wVol)} / ${wCap} · ${wDays.toFixed(1)} days`;
 $<HTMLSelectElement>('water-reserve').value=String(world.waterReserve);
 $<HTMLSelectElement>('shift-hours').value=String(world.shiftHours);
 const fuelBtn=$('cold-fuel-toggle');
 fuelBtn.setAttribute('aria-pressed',String(world.coldFuelBackup));
 fuelBtn.textContent=world.coldFuelBackup?'On · burns brushwood':'Off';
 $('warmth').textContent=`${world.warm} of ${world.agents.length} (last night)`;$('plans').textContent=String(Object.keys(world.sites).length);
 const openBeds=world.blocks.filter(b=>!b.site&&isHousing(b.kind)&&reach(world,b)).reduce((n,b)=>n+bedsForBlock(b),0)-world.agents.length;
 const shadedNurs=world.blocks.filter(b=>!b.site&&b.kind==='nursery'&&reach(world,b)&&!lit(world.blocks,b,2)).length;
 const hatchPct=Math.round((world.hatchProgress??0)*100);
 const hatchRate=.25+shadedNurs*.35;
 $('hatch-status').textContent=world.agents.length>=MAX_POP?`Max pop (${MAX_POP})`:openBeds<=0?`${hatchPct}% · needs open bed`:`${hatchPct}% · ~${Math.max(1,Math.ceil((1-(world.hatchProgress??0))/hatchRate))}d`;
 const wb=colonyWellBeing(world);
 $('wellbeing-score').textContent=`${wb.score} / ${wb.maxScore} · ${wb.label} (${wb.avgWorkPct}% pace)`;
 const wbRows=wb.factors.map(f=>`<li class="wb-item" data-active="${f.active}"><strong>${f.label}</strong><span>${f.detail}</span></li>`).join('');
 const wbEl=$('wellbeing-factors');if(wbEl.dataset.content!==wbRows){wbEl.innerHTML=wbRows;wbEl.dataset.content=wbRows;}
 const ms=blankCanvasMilestones(world),allDone=ms.every(m=>m.done);
 const msCard=$('milestone-card');
 msCard.hidden=milestonesDismissed||allDone||isColonyLost(world);
 if(!msCard.hidden){
  const msRows=ms.map(m=>`<li data-done="${m.done}"><i></i><span>${m.label}</span></li>`).join('');
  const msEl=$('milestone-list');if(msEl.dataset.content!==msRows){msEl.innerHTML=msRows;msEl.dataset.content=msRows;}
 }
 const beds=world.blocks.filter(b=>isHousing(b.kind)&&!b.site&&reach(world,b)).reduce((n,b)=>n+bedsForBlock(b),0);$('housing').textContent=`${world.agents.length} / ${beds} beds`;
 const roleLabels:Record<Role,string>={farmer:'Farmers',gatherer:'Gatherers',kiln:'Kiln & racks',builder:'Builders',hauler:'Haulers'};
 const activeRoles=roleCounts(world);
 const roleMarkup=[
  `<div class="role-row dedicated"><span>Dedicated haulers</span><div class="role-stepper"><button type="button" class="square small" data-dedicated="-1" aria-label="Decrease dedicated haulers">−</button><b>${world.dedicatedHaulers}</b><button type="button" class="square small" data-dedicated="1" aria-label="Increase dedicated haulers">+</button></div></div>`,
  ...ROLES.map(role=>{
   const cap=world.roleCaps[role],capText=cap>=MAX_POP?'Max':String(cap);
   return `<div class="role-row"><span>${roleLabels[role]}</span><div class="role-stepper"><button type="button" class="square small" data-role="${role}" data-delta="-1" aria-label="Decrease ${roleLabels[role]} cap">−</button><b>${activeRoles[role]} / ${capText}</b><button type="button" class="square small" data-role="${role}" data-delta="1" aria-label="Increase ${roleLabels[role]} cap">+</button></div></div>`;
  }),
 ].join('');
 const rList=$('role-controls');if(rList.dataset.content!==roleMarkup){rList.innerHTML=roleMarkup;rList.dataset.content=roleMarkup;}
 const spendableKnowledge=Math.floor(world.knowledge);
 const canAffordTech=TECHS.some(t=>!hasTech(world,t.id)&&!canUnlockTech(world,t.id));
 $('research-knowledge').textContent=`${spendableKnowledge} knowledge`;
 $('hud-knowledge').textContent=String(spendableKnowledge);
 $('research-toggle').dataset.ready=String(canAffordTech);
 $('research-toggle').title=`Research (${spendableKnowledge} spendable knowledge${canAffordTech?' · technology ready to unlock!':''})`;
 const tierLabels:Record<1|2|3,string>={1:'Tier I · Foundations',2:'Tier II · Industry & Water',3:'Tier III · Desert Mastery'};
 const techMarkup=([1,2,3] as const).map(tier=>{
  const nodes=TECHS.filter(t=>t.tier===tier).map(tech=>{
   const owned=hasTech(world,tech.id),why=canUnlockTech(world,tech.id);
   const prereqsMet=tech.requires.every(id=>hasTech(world,id));
   const state=owned?'done':!why?'ready':prereqsMet?'afford':'locked';
   const reqNames=tech.requires.map(id=>TECHS.find(t=>t.id===id)?.name??id);
   const unlocksHtml=tech.unlocks?.length?`<div class="tech-unlocks">${tech.unlocks.map(k=>`<span class="tech-chip">${icon(k)} ${names[k]}</span>`).join('')}</div>`:'';
   const action=owned?'<span class="tech-badge" data-state="done">Unlocked</span>'
    :`<button type="button" class="soft-button tech-buy" data-tech="${tech.id}" ${why?'disabled':''} title="${why||`Unlock ${tech.name} for ${tech.cost} knowledge`}">${why?(prereqsMet?`Need ${tech.cost}`:`Needs ${reqNames.join(' + ')}`):`Unlock · ${tech.cost}`}</button>`;
   return `<article class="tech-node" data-tech-id="${tech.id}" data-state="${state}"><div class="tech-node-head"><strong>${tech.name}</strong><span class="tech-cost">${tech.cost}</span></div><p>${tech.summary}</p>${unlocksHtml}<div class="tech-node-foot">${action}</div></article>`;
  }).join('');
  return `<div class="tech-tier-col"><h3 class="tech-tier-head">${tierLabels[tier]}</h3><div class="tech-tier-nodes">${nodes}</div></div>`;
 }).join('');
 const tList=$('tech-list');if(tList.dataset.content!==techMarkup){tList.innerHTML=techMarkup;tList.dataset.content=techMarkup;requestAnimationFrame(drawTechEdges);}else if(popup==='research')requestAnimationFrame(drawTechEdges);
 document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>{
  const t=el.dataset.tool as Tool,unlocked=isToolUnlocked(world,t);
  el.hidden=!unlocked;
  el.dataset.locked=String(!unlocked);
  el.disabled=!unlocked;
  el.title=`${names[t]}${keys[t]?` (${keys[t]})`:''}`;
 });
 const avgHappy=world.agents.length?Math.round(world.agents.reduce((n,a)=>n+a.needs.happiness,0)/world.agents.length):0;
 $('morale-avg').textContent=`${avgHappy}% avg mood`;
 const geckoRows=world.agents.map(a=>{
  const {hunger,thirst,rest,warmth,happiness}=a.needs,pct=Math.round(geckoWorkFactor(a)*100),alert=geckoShortage(a),tone=alert?.stage==='critical'?'critical':pct<90?'low':pct>100?'high':'ok';
  const meter=(code:string,label:string,v:number)=>`<span class="need-bar" title="${label}: ${Math.round(v)}%"><em>${code}</em><i style="--v:${Math.round(v)}%" data-low="${v<40}"></i></span>`;
  return `<li class="gecko-row" data-gecko="${a.id}"><div class="gecko-head"><strong>${a.name}</strong><span class="work-chip" data-tone="${tone}">${geckoNeedSummary(a)}</span></div><div class="need-bars">${meter('H','Hunger',hunger)}${meter('T','Thirst',thirst)}${meter('R','Rest',rest)}${meter('W','Warmth',warmth)}${meter('M','Mood',happiness)}</div></li>`;
 }).join('');
 const gList=$('gecko-list');if(gList.dataset.content!==geckoRows){gList.innerHTML=geckoRows;gList.dataset.content=geckoRows;}
 for(const k of chainKinds){const buildings=world.blocks.filter(b=>b.kind===k&&!b.site),b=buildings[0];$('chain-'+k).textContent=b?buildingStatus(world,b):'Not built';$('chain-count-'+k).textContent=buildings.length>1?`×${buildings.length}`:'';}
 document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.speed)===speed)));
 document.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.phase)===previewPhase)));
 $('forecast-mode').textContent=previewPhase<0?'LIVE':`${PHASES[previewPhase].hour} PREVIEW`;
 const tint=overlay||previewPhase>=0;$('overlay').dataset.lit=String(tint);
 $('sun-tint').setAttribute('aria-pressed',String(tint));$('sun-tint').textContent=tint?'Hide sun overlay':'Show sun overlay';
 const geckoInfo=selectedAgentId!==null?inspectGecko(world,selectedAgentId):null;
 if(selectedAgentId!==null&&!geckoInfo){
  selectedAgentId=null;followAgent=false;scene?.setSelectedAgent(null);
  flash('Selected settler is no longer in the colony.');
 }
 const chosen=!geckoInfo&&selected&&lookup(world.blocks,selected),trail=!geckoInfo&&selected&&trailsOf(world)[key(selected)];
 inspectCard.hidden=!!popup||tool!=='inspect'||(!geckoInfo&&(!selected||(!chosen&&!trail)||floor!==SURFACE&&selected.y>floor));
 if(!inspectCard.hidden){
  let content='';
  if(geckoInfo){
   const a=world.agents.find(x=>x.id===geckoInfo.id)!;
   $('inspected-tile').textContent=`${a.stage.toUpperCase()} · DAY ${Math.floor(a.ageDays)} · ${address(geckoInfo.pos)} · L${geckoInfo.pos.y}`;
   const {hunger,thirst,rest,warmth,happiness}=a.needs;
   const meter=(code:string,label:string,v:number)=>`<span class="need-bar" title="${label}: ${Math.round(v)}%"><em>${code}</em><i style="--v:${Math.round(v)}%" data-low="${v<40}"></i></span>`;
   const needsLine=geckoInfo.unmetNeeds.length?`Unmet: ${geckoInfo.unmetNeeds.join(' · ')}`:'All needs met';
   content=`<div class="inspect-title">${icon('people')}<h2>${geckoInfo.name}</h2></div><p>${geckoInfo.jobLabel}${geckoInfo.cargoLabel?` · carrying ${geckoInfo.cargoLabel}`:''}</p><dl class="gecko-meta"><div><dt>Home</dt><dd>${geckoInfo.homeLabel}</dd></div><div><dt>Destination</dt><dd>${geckoInfo.destinationLabel}</dd></div><div><dt>Efficiency</dt><dd>${geckoInfo.workFactorPct}%</dd></div></dl><div class="need-bars">${meter('H','Hunger',hunger)}${meter('T','Thirst',thirst)}${meter('R','Rest',rest)}${meter('W','Warmth',warmth)}${meter('M','Mood',happiness)}</div><small>${needsLine}</small>`;
  }else if(selected){
   $('inspected-tile').textContent=`${address(selected)} · L${selected.y}`;
   if(chosen){
    const id=key(chosen),f=world.facilities[id],site=world.sites[id],jobs=world.agents.filter(a=>a.job&&(a.job.type==='haul'?[a.job.from,a.job.to].includes(id):a.job.at===id));
    const diag=diagnoseWorkplace(world,chosen);
    scene?.renderSupplyRoutes(diag.routes,floor);
    const progress=site?site.delivered/META[chosen.kind].cost:f?.firing?1-f.firing/7:f?.drying?f.drying/11:chosen.kind==='intake'&&f?(f.supply??0)/INTAKE_CAPACITY:chosen.kind==='cistern'&&f?f.stock.water/CISTERN_CAPACITY:null;
    const titleIcon=chosen.kind==='pit'?'clay':chosen.kind==='brush'?'wood':chosen.kind;
    const entries=f?Object.entries(f.stock).filter(([,n])=>n>0).map(([g,n])=>`${fmtQty(n)} ${nameGood[g as Good].toLowerCase()}`).join(' · '):'';
    const accessNote=!chosen.site&&hasDirectionalEntrance(chosen.kind)&&reach(world,chosen)?(pathConnected(world,chosen)?'Fast paved street':'Dirt approach · pave for faster hauling'):'';
    const extra=chosen.kind==='intake'&&f&&!reach(world,chosen)?intakeSummary(world,f):chosen.kind==='cistern'&&f?(!reach(world,chosen)?`${cisternSummary(world,f)} (isolated)`:world.waterReserve>0?`Drinking reserve: ${world.waterReserve} water protected from irrigation`:''):accessNote;
    const stallHtml=diag.stall!=='none'?`<div class="stall-badge" data-stall="${diag.stall}">${diag.explanation}</div>`:'';
    const routeHtml=diag.routes.length?`<div class="route-summary">${diag.routes.map(r=>`<span class="route-chip ${r.kind}">${r.kind==='gate'?'Hub':r.kind==='input'?'In':'Out'}: ${r.label} (${r.cost.toFixed(1)})</span>`).join('')}</div>`:'';
    const depotFilter=chosen.kind==='depot'&&!chosen.site&&f?`<div class="depot-filters">${DEPOT_GOODS.map(g=>{const on=depotAccepts(f,g),tgt=depotTarget(f,g);return `<div class="filter-row"><label><input type="checkbox" data-depot-filter="${g}" ${on?'checked':''}/> ${nameGood[g]}</label><div class="filter-stepper"><button type="button" class="square small" data-depot-target="${g}" data-delta="-4" aria-label="Decrease ${nameGood[g]} target">−</button><b>${tgt}</b><button type="button" class="square small" data-depot-target="${g}" data-delta="4" aria-label="Increase ${nameGood[g]} target">+</button></div></div>`;}).join('')}</div>`:'';
    const titleName=chosen.kind==='depot'&&chosen.fixed?'Colony Center':META[chosen.kind].name;
    content=`<div class="inspect-title">${icon(titleIcon)}<h2>${titleName}${chosen.site?' plan':''}</h2></div><p>${buildingStatus(world,chosen)}</p>${solarStripHtml(chosen)}${stallHtml}${progress!==null?`<progress aria-label="Progress" max="1" value="${Math.min(1,progress)}"></progress>`:''}${routeHtml}${depotFilter}${extra||entries||jobs.length?`<small>${[extra,entries,jobs.length?`${jobs.length} assigned`:null].filter(Boolean).join(' · ')}</small>`:''}`;
   }else if(trail){scene?.renderSupplyRoutes([],floor);content=`<div class="inspect-title">${icon('path')}<h2>Settlement path</h2></div><p>Geckos travel faster along connected path tiles.</p>`;}
  }
  const inspector=$('inspector');if(inspector.dataset.content!==content){inspector.innerHTML=content;inspector.dataset.content=content;}
 }else scene?.renderSupplyRoutes([],floor);
 const site=chosen&&world.sites[key(chosen)];$('priority').hidden=inspectCard.hidden||!site;if(site)$('priority').textContent=site.priority?'Remove build priority':'Prioritize construction';
 const controllable=chosen&&!chosen.site&&isControllableWorkplace(chosen.kind)?world.facilities[key(chosen)]:undefined;
 const fPause=$('facility-pause'),fPri=$('facility-priority');
 fPause.hidden=inspectCard.hidden||!controllable;
 fPri.hidden=inspectCard.hidden||!controllable;
 $('copy-building').hidden=inspectCard.hidden||!chosen||chosen.kind==='pit'||(chosen.kind==='depot'&&!!chosen.fixed);
 if(controllable){
  fPause.textContent=controllable.paused?'Resume site':'Pause site';
  fPause.setAttribute('aria-pressed',String(!!controllable.paused));
  fPri.textContent=controllable.priority?'Normal priority':'High priority';
  fPri.setAttribute('aria-pressed',String(!!controllable.priority));
 }
 const gFollow=$('gecko-follow'),gHome=$('gecko-home'),gDest=$('gecko-dest');
 gFollow.hidden=inspectCard.hidden||!geckoInfo;
 gHome.hidden=inspectCard.hidden||!geckoInfo||!geckoInfo.homePos;
 gDest.hidden=inspectCard.hidden||!geckoInfo||!geckoInfo.destinationPos;
 if(geckoInfo){
  gFollow.textContent=followAgent?'Following':'Follow';
  gFollow.setAttribute('aria-pressed',String(followAgent));
 }
 positionInspector();
}
function solarHintFor(kind:Kind,p:Pos){
 if(!SUN_SENSITIVE_KINDS.has(kind))return '';
 const prof=blockSolarProfile(world.blocks,{...p,kind,facing},solarSensorFor(kind));
 const mark=(f:number)=>f>=.99?'☀':f<=.01?'◐':`${Math.round(f*100)}%☀`;
 const strip=`${mark(prof.dawnFrac)}AM ${mark(prof.noonFrac)}Noon ${mark(prof.afternoonFrac)}PM`;
 if(kind==='nursery')return ` · ${strip} · ${prof.afternoon?'Overheated at PM — shade from West!':'PM shade — ideal for hatching!'}`;
 if(kind==='cistern'){
  const shadePct=Math.round((1-prof.avgSun)*100);
  return ` · ${strip} · ${shadePct===100?'Full shade (4× less evap!)':shadePct===0?'Full sun (4× evap — add East/West walls or bridge roof!)':`${shadePct}% day-shaded (lower evap)`}`;
 }
 if(kind==='rack')return ` · ${strip} · ${prof.avgSun>=.65?'Fast sun drying (2.2×)':'Mostly shaded (slower drying)'}`;
 if(kind==='farm'||kind==='orchard')return ` · ${strip} · ${prof.avgSun>=.65?'Sunny growth (100%)':'Shaded (55% growth)'}`;
 if(kind==='heat')return ` · ${strip} · ${prof.avgSun>=.65?'Charges strong overnight warmth':'Shaded — weak thermal charge'}`;
 if(kind==='mirror')return ` · ${strip} · ${prof.avgSun>=.65?'Strong solar kiln heat (0 fuel)':'Blocked — needs open sky'}`;
 if(kind==='awning')return ` · Overhead canopy for paths & geckos beneath (use walls/buildings for sideways shade)`;
 return '';
}
function solarStripHtml(b:Block){
 if(b.site||!SUN_SENSITIVE_KINDS.has(b.kind))return '';
 const prof=blockSolarProfile(world.blocks,b,solarSensorFor(b.kind));
 const wantShade=b.kind==='nursery'||b.kind==='cistern';
 const pill=(label:string,frac:number,focus=false)=>{
  const isSun=frac>.5, partial=frac>0&&frac<1;
  const good=wantShade?frac<=.25:frac>=.75;
  const iconText=partial?`${Math.round(frac*100)}%☀`:isSun?'☀':'◐';
  return `<span class="solar-pill ${good?'good':'warn'}${focus?' focus':''}">${iconText} ${label}</span>`;
 };
 const shadePct=Math.round((1-prof.avgSun)*100);
 const note=b.kind==='nursery'?(prof.afternoon?'Afternoon sun overheats eggs — shade from the West with a wall or taller building.':'Afternoon shade protects eggs for hatching.')
  :b.kind==='cistern'?(shadePct===100?'Full 4-cell shade cuts evaporation by 4×.':`${shadePct}% shaded across all 4 tiles — combine an overhead bridge deck with East/West walls or cliffs to block low morning & afternoon sun.`)
  :b.kind==='rack'?'Direct sun dries raw clay into kiln-ready dry clay 2.2× faster than shade.'
  :b.kind==='farm'||b.kind==='orchard'?'Direct sun grows crops at 100% vs 55% in shade.'
  :b.kind==='heat'?'Direct sun charges thermal stone for overnight warmth within 2 tiles.'
  :b.kind==='mirror'?'Direct sun fires kilns within 2 tiles using zero fuel.'
  :'Overhead shade cover for paths and geckos directly beneath during heatwaves (does not cast sideways wall shadows).';
 return `<div class="solar-strip"><div class="solar-pills">${pill('Dawn',prof.dawnFrac)}${pill('Noon',prof.noonFrac)}${pill('Afternoon',prof.afternoonFrac,b.kind==='nursery')}</div><small>${note}</small></div>`;
}
function placement(){
 $('tool-advice').hidden=tool==='inspect';$('active-key').textContent=keys[tool]??'';
 const trailMap=trailsOf(world);
 const anchor=hover&&isBuild(tool)?centeredAnchor(hover,tool,facing):hover;
 const bHover=hover&&lookup(world.blocks,hover);
 const removePathHover=tool==='remove'&&!!hover&&!bHover&&!!trailMap[key(hover)];
 const why=anchor?(tool==='path'?trailCheck(world.blocks,anchor):removePathHover?'':unsupported(world,anchor,tool,facing)):'';
 let target=anchor;if(tool==='inspect')target=hover??selected;
 const stair=tool==='stairs'&&anchor?landings(anchor,facing):null;
 const ends=stair?{low:walkable(world.blocks,stair.low),high:walkable(world.blocks,stair.high)||!!lookup(world.blocks,stair.high)}:undefined;
 const b=target&&lookup(world.blocks,target);
 const showInspectHover=tool==='inspect'&&!!hover&&!selected&&(!!b||!!trailMap[key(hover)]);
 $('tool-advice').hidden=tool==='inspect'&&!showInspectHover;$('active-key').textContent=keys[tool]??'';
 const pin=$('target-pin');pin.hidden=!hover||(!isBuild(tool)&&tool!=='path'&&!removePathHover)||!!pathStart;
 if(!pin.hidden&&hover){pin.textContent=`${address(hover)} · L${hover.y} · ${why?'Blocked':removePathHover?'Remove path':tool==='path'?'Path':'Plan'}`;pin.dataset.invalid=String(!!why);labels();}
 $('tile-legend').hidden=!isBuild(tool);
 if(why&&tool!=='inspect')$('hint').textContent=why;
 else if(tool==='path')$('hint').textContent=pathStart?`Laying ${pathCells.length} ${pathCells.length===1?'tile':'tiles'} · R flips corner · Esc cancels`:'Click or drag a straight line or 90° bend (R flips corner, Reclaim X removes paths).';
 else if(tool==='remove'&&pathStart)$('hint').textContent=`Removing ${pathCells.length} path ${pathCells.length===1?'tile':'tiles'} · R flips corner · Esc cancels`;
 else if(removePathHover)$('hint').textContent='Remove path tile (click or drag a straight line / 90° bend).';
 else if(tool==='remove'&&target&&b)$('hint').textContent=`Reclaim ${b.site?`${META[b.kind].name} plan (full refund)`:META[b.kind].name}.`;
 else if(tool==='inspect'&&target&&trailMap[key(target)]&&!b)$('hint').textContent='Settlement path · 1.5× faster hauling and walking.';
 else if(tool==='inspect'&&b){const nm=b.site?`${META[b.kind].name} plan`:b.fixed&&b.kind==='depot'?'Colony Center':META[b.kind].name;$('hint').textContent=`${nm} · ${buildingStatus(world,b)}`;}
 else if(anchor&&isBuild(tool)){
  const shade=solarHintFor(tool,anchor);
  const irrig=tool==='farm'||tool==='orchard'?` · ${isIrrigatedTile(world.blocks,anchor,false)?'Irrigated (near cistern or aqueduct)':isRiverFertile(anchor)&&effectiveStreamFlow(world)>0?'Naturally fertile riverbank':`Dry (place on fertile riverbank, within ${IRRIGATION_RANGE} tiles of a cistern, or within ${AQUEDUCT_IRRIGATION_RANGE} tiles of an aqueduct)`}`:tool==='woodpost'?(()=>{const n=gatherPostTargets(world.blocks,anchor).length;return n?` · ${n} desert scrub ${n===1?'grove':'groves'} within ${GATHER_RANGE} tiles (+50% faster brushwood)`:` · No desert scrub within ${GATHER_RANGE} tiles`;})():tool==='cistern'?` · Irrigates plots within ${IRRIGATION_RANGE} tiles · connects to aqueducts on any side`:tool==='windcatcher'?` · Passively cools homes within ${COOLING_RANGE} tiles`:tool==='room'||tool==='hall'||tool==='courtyard'?` · ${isCooledTile(world.blocks,anchor)?'Passively cooled (Windcatcher)':tool==='courtyard'?'Shaded courtyard cooling':'Uncooled (pair with Windcatcher for heatwaves)'}`:'';
  const doorway=hasDirectionalEntrance(tool)?(()=>{const d=entranceTile({...anchor,kind:tool,facing});return !walkable(world.blocks,d)?' · Doorway blocked':trailMap[key(d)]?' · Fast paved street':' · Dirt approach (works; pave for 1.5× speed)';})():'';
  const spanInfo=tool==='bridge'?(()=>{const s=bridgeSpanSupport(world.blocks,anchor);return s.ok?(s.span===0?' · Directly anchored':` · Cantilever span ${s.span} / ${MAX_CANTILEVER}`):' · Unsupported span';})():tool==='aqueduct'?(()=>{const flow=previewAqueductFlow(world.blocks,anchor,facing);return ` · Gravity ${FACINGS[facing].label.toLowerCase()}${flow.length>1?` (${flow.length-1} downstream)`:''} · Irrigates ${AQUEDUCT_IRRIGATION_RANGE} tiles alongside/below · Drag L-bends (R flips corner)`;})():'';
  const costLabel=tool==='brush'?'Free to plant':tool==='rack'||tool==='woodpost'?'Free to set up':tool==='farm'&&anchor.y===elevation(anchor.x,anchor.z)?'Free on soil':`${formatMaterialCost(tool)} to deliver`;
  $('hint').textContent=`${names[tool]} · ${costLabel}${shade}${irrig}${doorway}${spanInfo}${ends?` · ${ends.high?'Upper end lines up':'No upper landing yet'}`:''}`;
 }else $('hint').textContent=isBuild(tool)?`${names[tool]} · ${trayCost(tool)} · ${tip[tool]}`:tip[tool]??'';
 const turnBtn=$('facing');turnBtn.hidden=!isBuild(tool);
 turnBtn.querySelector('span')!.textContent=`${tool==='stairs'?'Uphill':'Face'} ${FACINGS[facing].mark}`;
 scene?.placementGrid(world.blocks,tool,Infinity,floor,facing);
 scene?.preview(tool==='path'||!isBuild(tool)&&!b?null:target,tool,!why,facing,ends);
 const previewTrailCells=tool==='path'?(pathStart?pathCells:hover?[hover]:[]):tool==='remove'?(pathStart?pathCells:removePathHover&&hover?[hover]:[]):rowCells.length>1?rowCells:[];
 scene?.previewTrail(previewTrailCells,tool==='remove',trailMap);
}
function clearPathDrag(){pathStart=null;pathEnd=null;pathAxis=null;pathCells=[];}
function choose(t:Tool,revealCategory=true){
 if(!isToolUnlocked(world,t)){
  const req=isBuild(t)?requiredTechFor(t):undefined;
  flash(`${names[t]} is locked — research ${req?.name??'the required technology'} first.`,true);
  return;
 }
 const was=tool;tool=t;clearPathDrag();
 if(t!=='inspect'||was!==t){selected=null;selectedAgentId=null;followAgent=false;scene?.setSelectedAgent(null);}
 hover=cursor&&scene?scene.pick(cursor.x,cursor.y,world.blocks,tool,floor):null;
 if(isBuild(t))facing=hover?autoOrientTool(world.blocks,hover,t,orientations[t]??2):(orientations[t]??2);
 document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tool===tool)));
 setCategory(revealCategory?categoryOf(t)?.id??null:openCategory);redraw(true);placement();updateHUD();
}
function changeFacing(delta=1){
 if(!isBuild(tool))return;
 facing=turn(facing,delta);orientations[tool]=facing;placement();
}
function applyPath(tiles:Pos[],erasing=false){
 const before=trailsOf(world);
 const changed=tiles.filter(p=>erasing?!!before[key(p)]:!before[key(p)]&&!trailCheck(world.blocks,p));
 const result=paintTrail(world,tiles,erasing);
 if(result.count){if(changed.length)recordEdit({kind:'paths',cells:changed.map(p=>({...p})),erase:erasing});if(erasing)audio.playRemove();else audio.playPath();save();redraw();}
 if(result.blocked&&!result.count){flash(tiles.length===1?trailCheck(world.blocks,tiles[0]):'Blocked tiles skipped. Use a ground or roof level that is clear.',true);}
 else if(result.count){flash(`${result.count} path ${result.count===1?'tile':'tiles'} ${erasing?'erased':'laid'}${result.blocked?` · ${result.blocked} blocked`:''}.`);}
 placement();
}
function updatePathDrag(p:Pos){
 if(!pathStart||p.y!==pathStart.y)return;
 const dx=p.x-pathStart.x,dz=p.z-pathStart.z;
 if(dx===0&&dz===0)pathAxis=null;
 else if(dx===0)pathAxis='z';
 else if(dz===0)pathAxis='x';
 else if(!pathAxis)pathAxis=Math.abs(dx)>=Math.abs(dz)?'x':'z';
 pathEnd={...p};
 pathCells=tracePathLine(pathStart,pathEnd,pathAxis??'x');
 hover=pathEnd;
 placement();
}
function apply(p:Pos){
 if(tool==='inspect'){
  selectedAgentId=null;followAgent=false;scene?.setSelectedAgent(null);
  const owner=lookup(world.blocks,p);
  selected=owner?{x:owner.x,y:owner.y,z:owner.z}:trailsOf(world)[key(p)]?p:null;
  updateHUD();placement();return;
 }
 if(tool==='path'){applyPath([p]);return;}
 const at=isBuild(tool)?centeredAnchor(p,tool,facing):p;
 const removedOwner=tool==='remove'?lookup(world.blocks,at):undefined;
 const error=tool==='remove'?remove(world,at):addSite(world,at,tool,facing);
 if(error){flash(error,true);return;}
 if(tool==='remove')audio.playRemove();else{audio.playPlace();recordEdit({kind:'sites',tool,facing,cells:[{...at}]});}
 flash(tool==='remove'?'Plan cancelled or materials salvaged.':tool==='brush'?'Desert scrub planted.':tool==='rack'||tool==='woodpost'?`${META[tool].name} planned · free to set up.`:tool==='farm'&&at.y===elevation(at.x,at.z)?'Crops sown directly in natural soil.':`${META[tool].name} planned · workers will deliver ${formatMaterialCost(tool)}.`);
 if(tool==='remove'&&selected&&(key(selected)===key(at)||(removedOwner&&key(selected)===key(removedOwner))))selected=null;
 hover=null;save();redraw();updateHUD();placement();
}
function setSpeed(value:number){if(value)beforePause=value;speed=value;updateHUD();save();}
function orbit(delta:number){scene?.orient(delta);hover=null;placement();}
function zoom(f:number){if(!scene)return;scene.zoom=Math.min(2.8,Math.max(.46,scene.zoom*f));scene.cameraUpdate();hover=null;placement();}
$('priority').onclick=()=>{if(!selected)return;const s=world.sites[key(selected)];if(!s)return;s.priority=!s.priority;save();rebuildPins();updateHUD();};
$('facility-pause').onclick=()=>{if(!selected)return;const id=key(selected),f=world.facilities[id];if(!f)return;setFacilityPaused(world,id,!f.paused);save();updateHUD();};
$('facility-priority').onclick=()=>{if(!selected)return;const id=key(selected),f=world.facilities[id];if(!f)return;setFacilityPriority(world,id,!f.priority);save();updateHUD();};
$('inspector').onclick=e=>{
 if(!selected)return;
 const id=key(selected),f=world.facilities[id];if(!f)return;
 const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-depot-target]');
 if(btn){
  const g=btn.dataset.depotTarget as DepotGood,delta=Number(btn.dataset.delta);
  setDepotTarget(world,id,g,depotTarget(f,g)+delta);save();updateHUD();
 }
};
$('inspector').onchange=e=>{
 if(!selected)return;
 const cb=(e.target as HTMLElement).closest<HTMLInputElement>('input[data-depot-filter]');
 if(!cb)return;
 setDepotFilter(world,key(selected),cb.dataset.depotFilter as DepotGood,cb.checked);save();updateHUD();
};
$('role-controls').onclick=e=>{
 const ded=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-dedicated]');
 if(ded){
  setDedicatedHaulers(world,Math.min(world.agents.length,Math.max(0,world.dedicatedHaulers+Number(ded.dataset.dedicated))));
  save();updateHUD();return;
 }
 const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-role]');
 if(!btn)return;
 const role=btn.dataset.role as Role,delta=Number(btn.dataset.delta);
 const cur=world.roleCaps[role];
 const next=delta<0?(cur>=MAX_POP?Math.max(0,world.agents.length-1):cur-1):(cur>=world.agents.length?MAX_POP:cur+1);
 setRoleCap(world,role,next);save();updateHUD();
};
$('tech-list').onclick=e=>{
 const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tech]');
 if(!btn)return;
 const id=btn.dataset.tech as TechId;
 const err=unlockTech(world,id);
 if(err){flash(err,true);return;}
 const def=TECHS.find(t=>t.id===id);
 audio.playComplete();
 flash(def?.unlocks?.length?`Unlocked ${def.name} — added ${def.unlocks.map(k=>names[k]).join(', ')} to the build dock.`:`Unlocked ${def?.name??id}!`);
 save();updateHUD();placement();
};
$('copy-building').onclick=()=>{if(!selected)return;eyedropperAt(selected);};
$('gecko-follow').onclick=()=>{if(selectedAgentId===null)return;followAgent=!followAgent;updateHUD();};
$('gecko-home').onclick=()=>{const info=selectedAgentId!==null?inspectGecko(world,selectedAgentId):null;if(info?.homePos)focusTile(info.homePos);};
$('gecko-dest').onclick=()=>{const info=selectedAgentId!==null?inspectGecko(world,selectedAgentId):null;if(info?.destinationPos)focusTile(info.destinationPos);};
$('gecko-list').onclick=e=>{
 const row=(e.target as HTMLElement).closest<HTMLElement>('.gecko-row[data-gecko]');
 if(row)selectGecko(Number(row.dataset.gecko),true);
};
function openMapPicker(){
 setPopup(null);
 document.querySelectorAll<HTMLButtonElement>('#map-cards .map-card').forEach(el=>el.setAttribute('aria-current',el.dataset.map===world.mapId?'true':'false'));
 $('map-picker').hidden=false;
}
function startFreshColony(mapId:MapId=world.mapId){
 $('map-picker').hidden=true;
 undoStack.length=0;redoStack.length=0;
 world=restartColony(mapId);
 save();
 setPopup(null);selected=null;selectedAgentId=null;followAgent=false;
 scene?.setSelectedAgent(null);
 (scene as Scene&{rebuildTerrain?:()=>void}|undefined)?.rebuildTerrain?.();
 scene?.home();
 hover=null;previewPhase=-1;setFloor(SURFACE);setSpeed(1);redraw(true);choose('inspect');
}
$('reset').onclick=()=>openMapPicker();
$('restart-colony').onclick=()=>openMapPicker();
$('map-picker-close').onclick=()=>{$('map-picker').hidden=true;};
$('map-cards').onclick=e=>{
 const card=(e.target as HTMLElement).closest<HTMLButtonElement>('.map-card[data-map]');
 if(!card)return;
 const next=card.dataset.map as MapId;
 if(world.blocks.some(b=>!b.fixed)&&!isColonyLost(world)&&!window.confirm(`Start a new colony on ${getMapDef(next).name}? This replaces the current settlement.`))return;
 startFreshColony(next);
};
$('facing').onclick=()=>changeFacing();$('left').onclick=()=>orbit(-Math.PI/4);$('right').onclick=()=>orbit(Math.PI/4);$('zoom-in').onclick=()=>zoom(1.23);$('zoom-out').onclick=()=>zoom(1/1.23);$('home').onclick=()=>{scene?.home();hover=null;placement();};
function toggleSunTint(){if(previewPhase>=0){previewPhase=-1;overlay=false;}else overlay=!overlay;redraw(true);updateHUD();placement();}
$('sun-tint').onclick=toggleSunTint;
for(const [id,button] of Object.entries(popupIds))$(button).onclick=()=>setPopup(popup===id?null:id as Popover);
document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(el=>el.onclick=()=>setPopup(null,true));
$('inspect-close').onclick=()=>{selected=null;selectedAgentId=null;followAgent=false;scene?.setSelectedAgent(null);hover=null;placement();updateHUD();};
$('audio-toggle').onclick=()=>{audio.toggleMute();syncAudioBtn();};
$('temp-readout').onclick=toggleTempUnit;
$('temp-unit-toggle').onclick=toggleTempUnit;
$('milestone-dismiss').onclick=()=>{milestonesDismissed=true;if(!test)try{localStorage.setItem(MILESTONE_STORE,'1');}catch{/* optional storage */}$('milestone-card').hidden=true;};
$('labels-toggle').onclick=()=>{showLabels=!showLabels;$('labels-toggle').setAttribute('aria-pressed',String(showLabels));$('labels-toggle').textContent=showLabels?'Hide facility labels':'Show facility labels';rebuildPins();};
document.querySelectorAll<HTMLButtonElement>('[data-category]').forEach(el=>el.onclick=()=>{
 const next=el.dataset.category as Category;
 setPopup(null);
 if(openCategory===next){setCategory(null);return;}
 if(categoryOf(tool)?.id!==next&&tool!=='inspect'){selected=null;choose('inspect',false);}
 setCategory(next);
});
function setFloor(next:number){
 floor=next;
 $<HTMLSelectElement>('floor').value=String(floor);
 $('cutaway-reset').hidden=floor===SURFACE;
 $('layer-wrap').dataset.cutaway=String(floor!==SURFACE);
 hover=null;redraw(true);placement();updateHUD();
}
$('floor').onchange=e=>setFloor(Number((e.target as HTMLSelectElement).value));
$('cutaway-reset').onclick=()=>setFloor(SURFACE);
$('water-reserve').onchange=e=>{world.waterReserve=Math.max(0,Number((e.target as HTMLSelectElement).value)||0);save();updateHUD();};
$('shift-hours').onchange=e=>{world.shiftHours=Math.max(4,Math.min(22,Number((e.target as HTMLSelectElement).value)||12));save();updateHUD();};
$('cold-fuel-toggle').onclick=()=>{world.coldFuelBackup=!world.coldFuelBackup;save();updateHUD();};
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(el=>el.onclick=()=>setSpeed(Number(el.dataset.speed)));
document.querySelectorAll<HTMLButtonElement>('.phases [data-phase], .sun-scrub [data-phase]').forEach(el=>el.onclick=()=>{previewPhase=Number(el.dataset.phase);redraw(true);updateHUD();placement();});
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(el=>el.onclick=()=>{setPopup(null);choose(el.dataset.tool as Tool);});
const heldPan=new Set<string>();let pointerHeld=false,fastPan=false,panAt:number|null=null;
const clearPan=()=>{heldPan.clear();fastPan=false;panAt=null;};
const textControl=(target:EventTarget|null)=>target instanceof HTMLElement&&!!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]');
window.addEventListener('keyup',e=>{heldPan.delete(e.code);fastPan=e.shiftKey;if(!heldPan.size)panAt=null;});
window.addEventListener('blur',clearPan);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPan();});
document.addEventListener('focusin',e=>{if(textControl(e.target))clearPan();});
window.addEventListener('keydown',e=>{
 if(textControl(e.target))return;
 if((e.metaKey||e.ctrlKey)&&!e.altKey){
  const lk=e.key.toLowerCase();
  if(lk==='z'){e.preventDefault();if(e.shiftKey)runRedo();else runUndo();return;}
  if(lk==='y'){e.preventDefault();runRedo();return;}
 }
 if(e.altKey||e.ctrlKey||e.metaKey)return;
 fastPan=e.shiftKey;
 if(isPanKey(e.code)){e.preventDefault();if(!heldPan.size)panAt=performance.now();heldPan.add(e.code);return;}
 const k=e.key.toUpperCase();
 if(k===' '){e.preventDefault();setSpeed(speed?0:beforePause);return;}
 if(e.repeat)return;const t=tools.find(t=>keys[t]===k);if(t){setPopup(null);choose(t);}
 if(k==='R'){if(pathStart&&pathEnd){pathAxis=pathAxis==='z'?'x':'z';pathCells=tracePathLine(pathStart,pathEnd,pathAxis);placement();}else if(rowStart&&rowEnd&&tool==='aqueduct'){rowAxis=rowAxis==='z'?'x':'z';rowCells=tracePathLine(rowStart,rowEnd,rowAxis);placement();}else changeFacing(e.shiftKey?-1:1);}if(k==='Q')orbit(-Math.PI/4);if(k==='E')orbit(Math.PI/4);if(k==='H')toggleSunTint();
 if(e.key==='['){setFloor(floor===SURFACE?MAX:Math.max(MIN,floor-1));}
 if(e.key===']'){setFloor(floor===SURFACE?SURFACE:floor>=MAX?SURFACE:floor+1);}
 if(k==='ESCAPE'){if(pathStart){clearPathDrag();placement();return;}if(rowStart){rowStart=null;rowEnd=null;rowAxis=null;rowCells=[];placement();return;}if(popup){setPopup(null,true);return;}if(floor!==SURFACE){setFloor(SURFACE);return;}selected=null;selectedAgentId=null;followAgent=false;scene?.setSelectedAgent(null);choose('inspect');}});
window.addEventListener('pagehide',save);
if(scene){
 const canvas=scene.renderer.domElement;let drag:{id:number;x:number;y:number;ox:number;oy:number;move:boolean;pan:boolean;click:boolean;paint:boolean;row:boolean;alt:boolean}|null=null;
 const sample=(x:number,y:number)=>{cursor={x,y};const next=scene!.pick(x,y,world.blocks,tool,floor);if((next?key(next):'')!==(hover?key(hover):'')){hover=next;if(hover&&isBuild(tool)&&(tool==='intake'||tool==='stairs'||tool==='aqueduct')){facing=autoOrientTool(world.blocks,hover,tool,facing);}placement();}};
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.addEventListener('pointerdown',e=>{
  if(drag){if(e.button===2&&(drag.paint||drag.row)){clearPathDrag();rowStart=null;rowEnd=null;rowAxis=null;rowCells=[];drag=null;pointerHeld=false;placement();}return;}
  if(e.button>2)return;
  sample(e.clientX,e.clientY);
  const pan=e.shiftKey||e.button===1;
  const hoverHasPath=!!hover&&!lookup(world.blocks,hover)&&!!trailsOf(world)[key(hover)];
  const paint=(tool==='path'||(tool==='remove'&&hoverHasPath))&&e.button===0&&!pan&&!popup&&!e.altKey;
  const row=isBuild(tool)&&DRAGGABLE_BUILD_KINDS.has(tool)&&e.button===0&&!pan&&!popup&&!e.altKey;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,move:false,pan,click:e.button===0,paint,row,alt:e.altKey};pointerHeld=true;canvas.setPointerCapture(e.pointerId);
  if(paint){clearPathDrag();if(hover){pathStart={...hover};pathEnd={...hover};pathCells=[{...hover}];placement();}}
  if(row&&hover){rowStart={...hover};rowEnd={...hover};rowAxis=null;rowCells=[{...hover}];placement();}
 });
 canvas.addEventListener('pointermove',e=>{const x=e.clientX,y=e.clientY;if(!drag){sample(x,y);return;}if(drag.id!==e.pointerId)return;
  if(drag.paint){
   cursor={x,y};const p=scene!.pick(x,y,world.blocks,tool==='remove'?'remove':'path',floor);
   if(p&&pathStart&&(!pathEnd||key(p)!==key(pathEnd)))updatePathDrag(p);
   return;
  }
  if(drag.row&&rowStart){
   cursor={x,y};const p=scene!.pick(x,y,world.blocks,tool,tool==='bridge'?rowStart.y:floor);
   if(p&&p.y===rowStart.y){
    let line:Pos[];
    if(tool==='aqueduct'){
     const dx=p.x-rowStart.x,dz=p.z-rowStart.z;
     if(dx===0&&dz===0)rowAxis=null;
     else if(dx===0)rowAxis='z';
     else if(dz===0)rowAxis='x';
     else if(!rowAxis)rowAxis=Math.abs(dx)>=Math.abs(dz)?'x':'z';
     rowEnd={...p};
     line=tracePathLine(rowStart,rowEnd,rowAxis??'x');
    }else line=traceRow(rowStart,p);
    if(line.length!==rowCells.length||key(line[line.length-1])!==key(rowCells[rowCells.length-1])){rowCells=line;hover=line[line.length-1];placement();}
   }
   return;
  }
  if(!drag.move&&Math.hypot(x-drag.ox,y-drag.oy)>5){drag.move=true;hover=null;placement();}
  if(drag.move){const dx=x-drag.x,dy=y-drag.y,s=scene!;if(drag.pan){followAgent=false;const q=.016/s.zoom;s.target.x-=Math.cos(s.az)*dx*q+Math.sin(s.az)*dy*q;s.target.z+=Math.sin(s.az)*dx*q-Math.cos(s.az)*dy*q;}else{s.az-=dx*.008;s.elevation=Math.max(.29,Math.min(1.27,s.elevation+dy*.007));}s.cameraUpdate();}
  drag.x=x;drag.y=y;
 });
 const finish=(e:PointerEvent,cancel=false)=>{
  if(!drag||drag.id!==e.pointerId)return;
  const click=!drag.move&&drag.click&&!drag.pan&&!cancel,paint=drag.paint,row=drag.row,alt=drag.alt;drag=null;pointerHeld=false;
  if(paint){
   if(!cancel&&pathStart){const p=scene!.pick(e.clientX,e.clientY,world.blocks,tool==='remove'?'remove':'path',floor);if(p)updatePathDrag(p);}
   const tiles=pathStart?[...pathCells]:[];clearPathDrag();
   if(!cancel&&tiles.length)applyPath(tiles,tool==='remove');else placement();return;
  }
  if(row){
   const cells=[...rowCells];rowStart=null;rowEnd=null;rowAxis=null;rowCells=[];
   if(!cancel&&cells.length>1&&isBuild(tool)){
    const facings=tool==='aqueduct'?aqueductFacingsForPath(cells,facing):undefined;
    const res=addSiteRow(world,cells,tool,facing,facings);
    if(res.placed.length){
     audio.playPlace();
     recordEdit({kind:'sites',tool,facing,cells:res.placed,facings:facings?res.facings:undefined});
     save();redraw(true);updateHUD();placement();
     flash(`Planned ${res.placed.length} ${names[tool].toLowerCase()}${res.placed.length===1?'':'s'}${res.skipped?` (${res.skipped} skipped)`:''}.`);
    }else{flash(res.firstError||'Could not place row there.',true);placement();}
    return;
   }
   if(!cancel&&cells.length===1)apply(cells[0]);else placement();
   return;
  }
  if(click){
   if(popup){setPopup(null);return;}
   if(alt){sample(e.clientX,e.clientY);if(hover&&eyedropperAt(hover))return;}
   if(tool==='inspect'){
    const hitAgent=scene!.pickAgent(e.clientX,e.clientY,world);
    if(hitAgent!==null){selectGecko(hitAgent);return;}
   }
   sample(e.clientX,e.clientY);if(hover)apply(hover);else if(tool==='inspect'){selected=null;selectedAgentId=null;followAgent=false;scene?.setSelectedAgent(null);updateHUD();placement();}else if(isBuild(tool))flash('Choose a marked tile inside the grid.',true);
  }
 };
 canvas.addEventListener('pointerup',e=>finish(e));canvas.addEventListener('pointercancel',e=>finish(e,true));canvas.addEventListener('lostpointercapture',e=>finish(e,true));canvas.addEventListener('pointerleave',()=>{if(!drag){cursor=undefined;hover=null;placement();}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011));},{passive:false});
}
redraw(true);choose('inspect');
let previous=0,lastDraw=0,acc=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let prevCompleted=world.blocks.filter(b=>!b.site).length;
function loop(t:number){
 const dt=previous?Math.min(.1,(t-previous)/1000):0;previous=t;
 // The colony caps catch-up time; camera movement is driven by elapsed hold time instead.
 const panSeconds=panAt===null?0:Math.max(0,(t-panAt)/1000);
 if(panAt!==null)panAt=Math.max(panAt,t);
 if(scene&&heldPan.size&&!pointerHeld){
  const delta=keyboardPan(heldPan,scene.az,scene.zoom,panSeconds,fastPan);
  if(delta){
   followAgent=false;
   scene.target.x+=delta.x;scene.target.z+=delta.z;scene.cameraUpdate();
   if(cursor){const next=scene.pick(cursor.x,cursor.y,world.blocks,tool,floor);
    if((next?key(next):'')!==(hover?key(hover):'')){hover=next;placement();}
   }
  }
 }
 const simRate=simRateForSpeed(speed);
 if(simRate>0){acc+=dt*simRate;let n=0;while(acc>=.125&&n++<8){tick(world,.125);acc-=.125;}}
 const nowCompleted=world.blocks.filter(b=>!b.site).length;
 if(nowCompleted>prevCompleted)audio.playComplete();
 prevCompleted=nowCompleted;
 if(scene&&followAgent&&selectedAgentId!==null){
  const pos=scene.agentPosition(world,selectedAgentId);
  if(pos){scene.target.lerp(scene.target.clone().set(pos.x,pos.y,pos.z),Math.min(1,dt*8+.12));scene.cameraUpdate();}
  else followAgent=false;
 }
 if(shownBlocks!==world.blocks||shownPhase!==visualPhase()){if(cursor&&scene&&!pathStart)hover=scene.pick(cursor.x,cursor.y,world.blocks,tool,floor);redraw();placement();}
 if(t-refreshAt>220){updateHUD();audio.updateAmbience(speed>0&&!isColonyLost(world),weatherForecast(world).current?.kind??'temperate',effectiveStreamFlow(world)>0);refreshAt=t;}
 if(t-lastSave>5000){save();lastSave=t;}
 if(scene){scene.draw(reduced?0:t/1000,world,speed?acc:0,!!speed&&!reduced);}
 requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if(test)Object.assign(window,{sunbrick:{state:()=>({world,tool,facing,speed,floor,selected,selectedAgentId,followAgent,openCategory,popup,previewPhase,overlay}),setFloor:(lv:number)=>setFloor(lv),selectGecko:(id:number|null)=>selectGecko(id),camera:()=>scene?{x:scene.target.x,z:scene.target.z,az:scene.az,zoom:scene.zoom}:null,advance:(seconds:number)=>{for(let i=0;i<Math.round(seconds*8);i++)tick(world,.125);redraw(true);updateHUD();placement();},tile:(x:number,y:number,z:number)=>{const r=stage.getBoundingClientRect(),p=scene!.project(x,y,z);return {x:Math.round(r.x+p.x),y:Math.round(r.y+p.y)};}}});
