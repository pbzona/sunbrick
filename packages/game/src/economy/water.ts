import {
 AQUEDUCT_IRRIGATION_RANGE,
 aqueductDownstream,
 baseCells,
 blockSunFraction,
 FACINGS,
 IRRIGATION_RANGE,
 key,
 lookup,
 orientation,
 sides,
 up,
 type Block,
} from '../sim';
import { canReachBlock, componentFrom, nav, reach } from './nav';
import { blockPowerInfo, PUMP_FLOW_RATE, PUMP_MAX_LIFT } from './power';
import {
 AQUEDUCT_CAPACITY,
 AQUEDUCT_FLOW_RATE,
 CISTERN_CAPACITY,
 CISTERN_EVAP_SHADE,
 CISTERN_EVAP_SUN,
 CISTERN_SUN_SENSOR,
 complete,
 fmtQty,
 hasTech,
 HOUR,
 INTAKE_CAPACITY,
 INTAKE_REFILL_RATE,
 IRRIGATION_COST,
 isCrop,
 isWaterHolderBlock,
 THIRST_SEEK_THRESHOLD,
 WATER_PER_GECKO_DAY,
 type Facility,
 type Good,
 type World,
} from './types';
import {
 activeWeather,
 droughtDaysRemaining,
 effectiveStreamFlow,
 isDrought,
 phase,
 weatherForecast,
} from './weather';

export const cisterns=(w:World,onlyReachable=true)=>complete(w).filter(b=>b.kind==='cistern'&&(!onlyReachable||reach(w,b)));
export const waterHolders=(w:World,onlyReachable=true)=>complete(w).filter(b=>isWaterHolderBlock(b)&&(b.kind==='cistern'||(w.facilities[key(b)]?.stock.water??0)>0)&&(!onlyReachable||reach(w,b)));
export const waterStored=(w:World,onlyReachable=true)=>waterHolders(w,onlyReachable).reduce((n,b)=>n+(w.facilities[key(b)]?.stock.water??0),0);
export const waterCapacity=(w:World,onlyReachable=true)=>cisterns(w,onlyReachable).length*CISTERN_CAPACITY+complete(w).filter(b=>b.kind==='depot'&&b.fixed&&(w.facilities[key(b)]?.stock.water??0)>0&&(!onlyReachable||reach(w,b))).reduce((n,b)=>n+Math.ceil(w.facilities[key(b)]?.stock.water??0),0);
export const waterDemandPerDay=(w:World)=>w.agents.length*WATER_PER_GECKO_DAY;
export const waterDays=(w:World)=>{const d=waterDemandPerDay(w);return d>0?waterStored(w,true)/d:0;};

export function withdrawWater(w:World,amount:number,fromKey?:string){
 if(amount<=0)return 0;
 const tanks=waterHolders(w,true).filter(b=>!fromKey||key(b)===fromKey);
 let left=amount,taken=0;
 for(const b of tanks){
  const f=w.facilities[key(b)];if(!f||f.stock.water<=0)continue;
  const draw=Math.min(left,f.stock.water);
  f.stock.water-=draw;taken+=draw;left-=draw;
  if(left<=0)break;
 }
 return taken;
}

export const stored=(w:World,g:Good)=>g==='water'?waterStored(w,true):w.blocks.reduce((n,b)=>n+(!b.site&&b.kind==='depot'?(w.facilities[key(b)]?.stock[g]??0):0),0);

export function droughtReserveWarning(w:World){
 const days=waterDays(w);
 const active=activeWeather(w);
 if(active?.kind==='drought'){
  const left=droughtDaysRemaining(w);
  if(days<left)return `Water reserves (${days.toFixed(1)}d) will run out before stream flow resumes in ${left.toFixed(1)}d.`;
  return '';
 }
 const fc=weatherForecast(w,1);
 if(fc.next.kind==='drought'&&fc.daysUntilNext<=2&&days<fc.next.duration){
  return `Drought in ${fc.daysUntilNext}d (${fc.next.duration}d dry): reserves (${days.toFixed(1)}d) below drought length.`;
 }
 return '';
}

export function canAnyGeckoDrink(w:World){
 if(!w.agents.length)return false;
 const n=nav(w),tanks=waterHolders(w,false).filter(b=>(w.facilities[key(b)]?.stock.water??0)>=.25);
 if(!tanks.length)return false;
 for(const a of w.agents){
  const area=n.reachable.has(key(a.pos))?n.reachable:componentFrom(w.blocks,a.pos);
  if(tanks.some(t=>canReachBlock(w.blocks,area,t)))return true;
 }
 return false;
}

export function drinkingWaterWarning(w:World){
 if(!w.agents.length||canAnyGeckoDrink(w))return '';
 if(w.agents.some(a=>a.needs.thirst<=THIRST_SEEK_THRESHOLD))return 'No reachable drinking water: thirsty geckos cannot drink. Fill or connect a cistern.';
 if(cisterns(w,true).length===0)return 'No reachable cistern: geckos have nowhere to drink.';
 return '';
}

export function irrigatePlot(w:World,plot:Block){
 if(!isCrop(plot.kind)||plot.site||!reach(w,plot))return false;
 const f=w.facilities[key(plot)];if(!f||(f.moisture??0)>0)return false;
 const bs=complete(w),cells=baseCells(plot);
 // 1) Prefer flowing aqueducts within AQUEDUCT_IRRIGATION_RANGE (same level or up to 2 levels above) — desert acequia canal irrigation!
 const aqCandidates=bs.filter(a=>!a.site&&a.kind==='aqueduct'&&(w.facilities[key(a)]?.stock.water??0)>=IRRIGATION_COST&&cells.some(pc=>pc.y<=a.y&&a.y-pc.y<=2&&Math.abs(a.x-pc.x)+Math.abs(a.z-pc.z)<=AQUEDUCT_IRRIGATION_RANGE));
 if(aqCandidates.length){
  aqCandidates.sort((a,b)=>(Math.abs(a.x-plot.x)+Math.abs(a.z-plot.z))-(Math.abs(b.x-plot.x)+Math.abs(b.z-plot.z)));
  w.facilities[key(aqCandidates[0])].stock.water-=IRRIGATION_COST;
  f.moisture=1;
  return true;
 }
 // 2) Otherwise draw surplus drinking-safe water from a reachable cistern within IRRIGATION_RANGE (5 tiles).
 const surplus=waterStored(w,true)-Math.max(0,w.waterReserve);
 if(surplus<IRRIGATION_COST)return false;
 const candidates=bs.filter(c=>!c.site&&c.kind==='cistern'&&reach(w,c)&&(w.facilities[key(c)]?.stock.water??0)>=IRRIGATION_COST&&cells.some(pc=>baseCells(c).some(tc=>Math.abs(tc.y-pc.y)<=1&&Math.abs(tc.x-pc.x)+Math.abs(tc.z-pc.z)<=IRRIGATION_RANGE)));
 candidates.sort((a,b)=>(Math.abs(a.x-plot.x)+Math.abs(a.z-plot.z))-(Math.abs(b.x-plot.x)+Math.abs(b.z-plot.z)));
 const source=candidates[0];if(!source)return false;
 w.facilities[key(source)].stock.water-=IRRIGATION_COST;
 f.moisture=1;
 return true;
}

export function cisternEvapRate(w:World,b:Block,phaseIndex=phase(w)){
 if(phaseIndex===3)return 0;
 const bs=complete(w),sunFrac=blockSunFraction(bs,b,phaseIndex,CISTERN_SUN_SENSOR);
 const weather=activeWeather(w);
 const weatherScale=weather?.kind==='heatwave'?1.35:weather?.kind==='drought'?1.25:weather?.kind==='cold'?.5:1;
 const techScale=hasTech(w,'hydrology')?.75:1;
 const base=CISTERN_EVAP_SHADE+(CISTERN_EVAP_SUN-CISTERN_EVAP_SHADE)*sunFrac;
 return base*weatherScale*techScale;
}

export function cisternDailyEvap(w:World,b:Block){
 // Daytime spans Dawn (3h), Noon (4h), Afternoon (5h) = 12h total (48s).
 const hours=[3,4,5];
 return hours.reduce((sum,h,i)=>sum+cisternEvapRate(w,b,i)*h*HOUR,0);
}

export function pumpLinks(w:World,b:Block){
 const bs=complete(w);
 let source:Block|null=null;
 for(const s of sides(b)){
  const cand=lookup(bs,s)??lookup(bs,up(s,-1));
  if(cand&&(cand.kind==='intake'||cand.kind==='cistern'||cand.kind==='aqueduct')){source=cand;break;}
 }
 const dir=FACINGS[orientation(b)];
 let outlet:Block|null=null,lift=0;
 for(let dy=1;dy<=PUMP_MAX_LIFT;dy++){
  const ahead=lookup(bs,{x:b.x+dir.dx,y:b.y+dy,z:b.z+dir.dz});
  if(ahead&&(ahead.kind==='aqueduct'||ahead.kind==='cistern')){outlet=ahead;lift=dy;break;}
  const above=lookup(bs,up(b,dy));
  if(above&&(above.kind==='aqueduct'||above.kind==='cistern')){outlet=above;lift=dy;break;}
 }
 return {source,outlet,lift};
}

export function stepPumps(w:World,dt:number){
 const pumps=complete(w).filter(b=>b.kind==='pump');
 for(const b of pumps){
  const f=w.facilities[key(b)];if(!f||f.paused)continue;
  if(!blockPowerInfo(w,b).powered)continue;
  const {source,outlet}=pumpLinks(w,b);
  if(!source||!outlet)continue;
  const sf=w.facilities[key(source)],of=w.facilities[key(outlet)];
  if(!sf||!of)continue;
  const avail=source.kind==='intake'?Math.max(0,sf.supply??0):Math.max(0,sf.stock.water);
  const cap=outlet.kind==='aqueduct'?AQUEDUCT_CAPACITY:CISTERN_CAPACITY;
  const free=Math.max(0,cap-of.stock.water);
  const moved=Math.min(avail,free,PUMP_FLOW_RATE*dt);
  if(moved<=1e-9)continue;
  if(source.kind==='intake')sf.supply=Math.max(0,(sf.supply??0)-moved);
  else sf.stock.water=Math.max(0,sf.stock.water-moved);
  of.stock.water+=moved;
 }
}

export function stepAqueducts(w:World,dt:number){
 stepPumps(w,dt);
 const bs=complete(w),channels=bs.filter(b=>b.kind==='aqueduct');
 if(!channels.length)return;
 // 1) Supply intake: elevated or level cisterns (above reserve) and intakes feed adjacent channels pointing away.
 for(const a of channels){
  const af=w.facilities[key(a)];if(!af)continue;
  const free=Math.max(0,AQUEDUCT_CAPACITY-af.stock.water);
  if(free<=1e-9)continue;
  const dir=FACINGS[orientation(a)];
  const aheadX=a.x+dir.dx,aheadZ=a.z+dir.dz;
  for(const s of sides(a)){
   if(s.x===aheadX&&s.z===aheadZ)continue; // downstream side is an outlet, not an intake
   const src=lookup(bs,s)??lookup(bs,up(s,1));
   if(!src)continue;
   const sf=w.facilities[key(src)];if(!sf)continue;
   if(src.kind==='cistern'&&src.y>=a.y){
    const surplus=Math.max(0,waterStored(w,false)-Math.max(0,w.waterReserve));
    const avail=Math.min(sf.stock.water,surplus,AQUEDUCT_FLOW_RATE*dt,Math.max(0,AQUEDUCT_CAPACITY-af.stock.water));
    if(avail>1e-9){sf.stock.water=Math.max(0,sf.stock.water-avail);af.stock.water+=avail;}
   }else if(src.kind==='intake'&&src.y>=a.y&&(sf.supply??0)>0){
    const avail=Math.min(sf.supply??0,AQUEDUCT_FLOW_RATE*dt,Math.max(0,AQUEDUCT_CAPACITY-af.stock.water));
    if(avail>1e-9){sf.supply=Math.max(0,(sf.supply??0)-avail);af.stock.water+=avail;}
   }
  }
 }
 // 2) Gravity flow downstream (same level or lower), supporting even splits, blocked outlets, and strict conservation.
 // Process highest elevations first so water cascades cleanly downhill.
 const ordered=[...channels].sort((x,y)=>y.y-x.y);
 for(const a of ordered){
  const af=w.facilities[key(a)];if(!af||af.stock.water<=1e-9)continue;
  const targets=aqueductDownstream(bs,a);
  if(!targets.length)continue; // blocked outlet: water stays safely inside channel
  const budget=Math.min(af.stock.water,AQUEDUCT_FLOW_RATE*dt);
  const share=budget/targets.length;
  let moved=0;
  for(const dst of targets){
   const df=w.facilities[key(dst)];if(!df)continue;
   if(dst.kind==='aqueduct'){
    const accept=Math.min(share,Math.max(0,AQUEDUCT_CAPACITY-df.stock.water));
    if(accept>1e-9){df.stock.water+=accept;moved+=accept;}
   }else if(dst.kind==='cistern'){
    const accept=Math.min(share,Math.max(0,CISTERN_CAPACITY-df.stock.water));
    if(accept>1e-9){df.stock.water+=accept;moved+=accept;}
   }else if(isCrop(dst.kind)){
    const m=df.moisture??0;
    if(m<.95){
     const accept=Math.min(share,1-m);
     if(accept>1e-9){df.moisture=Math.min(1,m+accept);moved+=accept;}
    }
   }
  }
  af.stock.water=Math.max(0,af.stock.water-moved);
 }
}

export const intakeRefillPerHour=(w:World)=>effectiveStreamFlow(w)*INTAKE_REFILL_RATE*HOUR;

export const intakeSummary=(w:World,f:Facility)=>{
 const supply=Math.max(0,f.supply??0),rate=intakeRefillPerHour(w);
 const dryReason=isDrought(w)?'drought':'stream dry';
 const refill=rate<=0?`Refill 0/hr (${dryReason})`:supply>=INTAKE_CAPACITY?`Refill +${fmtQty(rate)}/hr (basin full)`:`Refill +${fmtQty(rate)}/hr`;
 return `${fmtQty(supply)} / ${INTAKE_CAPACITY} basin supply · ${refill}`;
};

export const cisternSummary=(w:World,f:Facility)=>{
 const vol=Math.max(0,f.stock.water),d=waterDemandPerDay(w),days=d>0?vol/d:0;
 return `${fmtQty(vol)} / ${CISTERN_CAPACITY} water · ${days.toFixed(1)} days at current demand`;
};
