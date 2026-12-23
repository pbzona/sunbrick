import { buildMaterials, COOLING_RANGE, GATHER_RANGE, H, isBuild, MAX_CANTILEVER, MIN, W, type Kind, type MapDef, type Tool } from '../sim';
import { formatMaterialCost, fmtQty, type Good } from '../economy';

export const icons:Record<string,string>={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',room:'<path d="m3 9 9-5 9 5v9l-9 5-9-5zM3 9l9 5 9-5m-9 5v9"/>',stairs:'<path d="M3 20v-4h5v-4h5V8h5V4h3v16Z"/>',awning:'<path d="M4 9 7 4h10l3 5v3H4zm3 3v8m10-8v8M9 12l1-8m4 0 1 8"/>',inspect:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',remove:'<path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-4 3v7m2-7v7"/>',rotate:'<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6"/>',reset:'<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',home:'<path d="M3 11 12 4l9 7M6 10v10h12V10m-8 10v-6h4v6"/>',brick:'<path d="m2 10 12-6 8 4v6l-12 6-8-4zm0 0 8 4 12-6m-12 6v6"/>',play:'<path d="m9 5 11 7-11 7z"/>',eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',layers:'<path d="m3 9 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',chevron:'<path d="m9 5 7 7-7 7"/>',kiln:'<path d="M5 20V9l7-5 7 5v11Zm4 0v-5a3 3 0 0 1 6 0v5"/>',nursery:'<path d="M4 20h16v-7L12 5 4 13Zm3-9 5-6 5 6m-5 1v5"/>',rack:'<path d="M3 7h18v10H3zm0 4h18M3 14h18M6 17v4m12-4v4"/>',depot:'<path d="M3 9l9-5 9 5v11H3zm4 11v-8h10v8m-10-4h10"/>',farm:'<path d="M5 20h14M12 20v-9M12 12C5 12 4 8 4 5c5 0 8 3 8 7Zm0 3c0-5 4-7 8-7 0 4-3 7-8 7Z"/>',heat:'<path d="M3 19h18M5 16h14M8 13c-3-3 3-4 0-8m4 8c-3-3 3-4 0-8m4 8c-3-3 3-4 0-8"/>',deck:'<path d="M3 8h18v4H3zm3 4v8m12-8v8M3 20h18"/>',intake:'<path d="M3 14h18l-2 6H5zM6 14V6m-3 1 16-4m-3 1v5m-3 0h6l-1 5h-4z"/>',cistern:'<path d="M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0Zm1 1.5V18c0 4 16 4 16 0V7.5M4 12q8 4 16 0m-8 2v4"/>',water:'<path d="M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM9 14a3 3 0 0 0 3 3"/>',pause:'<path d="M9 5v14m6-14v14"/>'};
export const icon=(k:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
icons.path='<path d="M5 21V11c0-4 3-7 7-7h7M10 21V11c0-1.1.9-2 2-2h7M19 4h2m-2 5h2"/>';
export const tools:Tool[]=['path','room','hall','courtyard','windcatcher','stairs','deck','pillar','bridge','rack','kiln','glazer','charburner','mirror','windmill','shaft','mill','pump','depot','study','farm','orchard','woodpost','brush','intake','cistern','aqueduct','heat','awning','nursery','inspect','remove'];
export const names:Record<Tool,string>={path:'Path',room:'Room',hall:'Terrace hall',courtyard:'Courtyard villa',windcatcher:'Windcatcher',stairs:'Stairs',deck:'Deck',pillar:'Pillar',bridge:'Bridge deck',rack:'Drying yard',kiln:'Kiln',glazer:'Glaze kiln',charburner:'Charcoal clamp',mirror:'Solar concentrator',windmill:'Windmill',shaft:'Drive shaft',mill:'Brick press',pump:'Water pump',depot:'Storehouse',study:'Survey study',farm:'Food plot',orchard:'Orchard',woodpost:'Brushwood post',brush:'Plant scrub',intake:'Stream intake',cistern:'Cistern',aqueduct:'Aqueduct',heat:'Sun wall',awning:'Shade sail',nursery:'Nursery',inspect:'Inspect',remove:'Reclaim',pit:'Clay bank'};
export const keys:Partial<Record<Tool,string>>={path:'P',room:'1',hall:'B',stairs:'2',deck:'3',pillar:'L',bridge:'K',rack:'4',kiln:'5',glazer:'G',charburner:'M',mirror:'O',windmill:'N',shaft:'J',mill:'F',pump:'Y',depot:'6',study:'T',farm:'7',orchard:'Z',intake:'I',cistern:'C',aqueduct:'U',heat:'8',awning:'9',nursery:'0',inspect:'V',remove:'X'};
export const nameGood:Record<Good,string>={brick:'Sunbricks',glazed:'Glazed',clay:'Clay',fuel:'Brushwood',charcoal:'Charcoal',food:'Food',water:'Water',green:'Dry clay'};
export const tip:Partial<Record<Tool,string>>={
 path:'Drag to pave · R flips bends · X removes',
 room:'6 beds',hall:'14 beds · build on the roof',courtyard:'18 beds · passive cooling',
 windcatcher:`Cools homes within ${COOLING_RANGE} tiles during heatwaves`,
 stairs:'Point uphill toward a ledge or roof',deck:'Supports paths and buildings',pillar:'Supports bridges and decks',
 bridge:`Extends up to ${MAX_CANTILEVER} tiles from a support`,
 rack:'Dries clay 2.2× faster in sunlight',kiln:'Fires dry clay into sunbricks',glazer:'Fires sunbricks and clay into glazed tiles',
 charburner:'Turns brushwood into faster-burning charcoal',mirror:'Powers kilns within 2 tiles in sunlight',
 windmill:'6+ torque · stronger on high ground',shaft:'Connects windmills to machines',mill:'Dries clay without sunlight · 4 torque',
 pump:'Lifts water up to 3 levels · 3 torque',depot:'Stores 160 goods',study:'Employs researchers to earn knowledge',
 farm:'Plant near water or irrigate',orchard:'12 food per harvest · soil only',intake:'Face the river from a level bank',
 cistern:'Stores 24 water · shade reduces evaporation',aqueduct:'Carries water downhill · R flips bends',
 heat:'Stores sunlight to warm nearby homes',awning:'Shades the path below',nursery:'Afternoon shade boosts hatching and doubles maturation',
 brush:'Grows faster near water',woodpost:`Harvests scrub within ${GATHER_RANGE} tiles`,
 inspect:'Select a building or plan',remove:'Cancel a plan or salvage a building',
};
 icons.woodpost='<path d="M6 20V4m0 2h10l-2 3 2 3H6"/><path d="M10 20h10M12 16h6M13 13h4"/>';
export const categories=[{id:'routes',name:'Routes',icon:'path',tools:['path','stairs','deck','pillar','bridge']},{id:'homes',name:'Homes',icon:'room',tools:['room','hall','courtyard','windcatcher','heat','awning','nursery']},{id:'works',name:'Works',icon:'kiln',tools:['rack','kiln','glazer','charburner','mirror','windmill','shaft','mill','depot','study']},{id:'food',name:'Supply',icon:'farm',tools:['farm','orchard','woodpost','brush','intake','cistern','aqueduct','pump']}] as const;
export type Category=typeof categories[number]['id'];
export const categoryOf=(tool:Tool)=>categories.find(c=>(c.tools as readonly Tool[]).includes(tool));
export const goodIcons:Record<Good,string>={charcoal:'charcoal',green:'rack',brick:'brick',glazed:'glazed',food:'farm',water:'water',clay:'clay',fuel:'wood'} as const;
icons.charcoal='<path d="m2 17 2-7 6-5 5 2 2 5 4 1 1 6H4zM4 10l6 2 5-5m-5 5-1 7m8-7-3 7"/>';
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
export const mapPreviewSvg=(def:MapDef)=>{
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
export function resourceAmount(g:Good,amount:number){
 const label=g==='brick'&&amount===1?'Sunbrick':g==='glazed'?(amount===1?'Glazed tile':'Glazed tiles'):nameGood[g];
 return `<span class="amount ${g}" title="${label}">${icon(goodIcons[g])}${fmtQty(amount)}<span class="sr-only"> ${label}</span></span>`;
}
export function costHtml(t:Kind,soil?:boolean){
 if(t==='farm'&&soil)return 'Free';
 const amounts=buildMaterials(t).map(([g,n])=>resourceAmount(g,n)).join('');
 if(t==='farm'&&soil===undefined)return `Free on soil · ${amounts} on roofs`;
 return amounts||'Free';
}
export function toolButton(t:Tool){
 const shortcut=keys[t]?` (${keys[t]})`:'';
 const cost=isBuild(t)?` · ${t==='farm'?`Free on soil, ${formatMaterialCost(t)} on roofs`:formatMaterialCost(t)}`:'';
 return `<button class="tool" type="button" data-tool="${t}" title="${names[t]}${shortcut}${cost}"><span class="tool-icon">${icon(t)}</span><span>${names[t]}</span>${isBuild(t)?`<small>${costHtml(t)}</small>`:''}</button>`;
}
