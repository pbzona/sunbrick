import {
 adjacentPerimeter,
 baseCells,
 gatherPostTargets,
 key,
 lit,
 occupiedCells,
 up,
 type Block,
 type Pos,
} from '../sim';
import {
 BATCH,
 complete,
 isCrop,
 isPowerNode,
 type Facility,
 type World,
} from './types';
import { activeWeather, phase } from './weather';

export const PUMP_POWER_DEMAND=3, PUMP_MAX_LIFT=3, PUMP_FLOW_RATE=1;

export function hasSolarHeat(w:World,b:Block){
 const p=phase(w);
 if(p===3)return false;
 const bs=complete(w),cells=baseCells(b);
 return bs.some(m=>!m.site&&m.kind==='mirror'&&cells.some(c=>Math.abs(m.y-c.y)<=1&&Math.abs(m.x-c.x)+Math.abs(m.z-c.z)<=2)&&lit(bs,m,p,.6));
}

export function kilnFuelPlan(w:World,b:Block,f:Facility):{source:'solar'|'charcoal'|'fuel'|'none',burnTime:number,label:string}{
 if(hasSolarHeat(w,b))return {source:'solar',burnTime:b.kind==='glazer'?5.5:5,label:'Solar heat (0 fuel · 5.0s)'};
 if(f.stock.charcoal>=1)return {source:'charcoal',burnTime:b.kind==='glazer'?5.2:4.5,label:'Charcoal (1 charcoal · 4.5s)'};
 if(f.stock.fuel>=1)return {source:'fuel',burnTime:b.kind==='glazer'?8:7,label:'Brushwood (1 fuel · 7.0s)'};
 return {source:'none',burnTime:7,label:'No heat source (needs solar, charcoal, or brushwood)'};
}

export const windmillOutput=(w:World,b:Block)=>{
 const base=6+Math.max(0,b.y)*2;
 const boost=activeWeather(w)?.kind==='sandstorm'?1.25:1;
 return Math.round(base*boost);
};

export const powerDemand=(b:Block,f?:Facility)=>{
 if(f?.paused)return 0;
 if(b.kind==='mill')return 4;
 if(b.kind==='pump')return PUMP_POWER_DEMAND;
 return 0;
};

export type PowerNetwork={id:number,nodes:Block[],keys:Set<string>,supply:number,demand:number,available:number,shortfall:number,ok:boolean};

export function powerNetworks(w:World):PowerNetwork[]{
 const nodes=complete(w).filter(b=>isPowerNode(b.kind));
 const byCell=new Map<string,Block>();
 for(const b of nodes)for(const c of occupiedCells(b))byCell.set(key(c),b);
 const visited=new Set<string>(),nets:PowerNetwork[]=[];
 const neighbors=(b:Block)=>{
  const out:Block[]=[],seen=new Set<string>([key(b)]);
  const add=(p:Pos)=>{const n=byCell.get(key(p));if(n&&!seen.has(key(n))){seen.add(key(n));out.push(n);}};
  for(const p of adjacentPerimeter(b))add(p);
  for(const c of occupiedCells(b)){add(up(c,1));add(up(c,-1));}
  return out;
 };
 for(const start of nodes){
  const sk=key(start);if(visited.has(sk))continue;
  const q=[start],comp:Block[]=[],keys=new Set<string>([sk]);
  visited.add(sk);
  for(let i=0;i<q.length;i++){
   const cur=q[i];comp.push(cur);
   for(const nxt of neighbors(cur)){
    const nk=key(nxt);if(visited.has(nk))continue;
    visited.add(nk);keys.add(nk);q.push(nxt);
   }
  }
  let supply=0,demand=0;
  for(const b of comp){
   if(b.kind==='windmill')supply+=windmillOutput(w,b);
   demand+=powerDemand(b,w.facilities[key(b)]);
  }
  nets.push({id:nets.length+1,nodes:comp,keys,supply,demand,available:supply-demand,shortfall:Math.max(0,demand-supply),ok:supply>0&&supply>=demand});
 }
 return nets;
}

export function blockPowerInfo(w:World,b:Block){
 const net=powerNetworks(w).find(n=>n.keys.has(key(b)));
 const dem=powerDemand(b,w.facilities[key(b)]);
 if(!net)return {connected:false,supply:0,demand:dem,available:0,shortfall:dem,powered:false,network:null as PowerNetwork|null};
 return {connected:net.supply>0,supply:net.supply,demand:net.demand,available:net.available,shortfall:net.shortfall,powered:net.ok&&(dem===0||!w.facilities[key(b)]?.paused),network:net};
}

export const canWork=(w:World,b:Block,f:Facility)=>!f.paused&&(f.staffCap??1)>0&&(b.kind==='study'?true:b.kind==='pit'?f.stock.clay<12:b.kind==='brush'?(f.growth??1)>=.35&&f.stock.fuel<8:b.kind==='woodpost'?f.stock.fuel<8&&gatherPostTargets(complete(w),b).some(g=>(w.facilities[key(g)]?.growth??1)>=.35):b.kind==='intake'?(f.supply??0)>=1&&f.stock.water<8:isCrop(b.kind)?(f.growth??0)>=1&&f.stock.food<(b.kind==='orchard'?16:10):b.kind==='rack'?f.drying===0&&f.stock.clay>=BATCH&&f.stock.green<=8:b.kind==='mill'?f.firing===0&&f.stock.clay>=BATCH&&f.stock.green<=8&&blockPowerInfo(w,b).powered:b.kind==='charburner'?f.firing===0&&f.stock.fuel>=2&&f.stock.charcoal<8:b.kind==='kiln'?f.firing===0&&f.stock.green>=BATCH&&kilnFuelPlan(w,b,f).source!=='none'&&f.stock.brick<12:b.kind==='glazer'?f.firing===0&&f.stock.brick>=2&&f.stock.clay>=1&&kilnFuelPlan(w,b,f).source!=='none'&&f.stock.glazed<8:false);
