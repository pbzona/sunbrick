import {
 buildMaterials,
 elevation,
 isBuild,
 isRiverFertile,
 key,
 lookup,
 META,
 validation,
 type Block,
 type BuildMaterial,
 type Facing,
 type Kind,
 type Pos,
 type Tool,
} from '../sim';
import { assignHomes } from './agents';
import { paintTrail, pruneTrails } from './nav';
import {
 blank,
 CISTERN_CAPACITY,
 facility,
 fmtQty,
 isToolUnlocked,
 requiredTechFor,
 storeAtCamp,
 type World,
} from './types';
import { cisterns } from './water';
import { effectiveStreamFlow } from './weather';

export const unsupported=(w:World,p:Pos,tool:Tool,facing:Facing)=>{
 if(isBuild(tool)&&!isToolUnlocked(w,tool)){const req=requiredTechFor(tool)!;return `${META[tool].name} requires ${req.name} research.`;}
 return validation(w.blocks,p,tool,Infinity,facing);
};

export function addSite(w:World,p:Pos,tool:Block['kind'],facing:Facing){
 const why=unsupported(w,p,tool,facing);if(why)return why;
 if(tool==='brush'){
  w.blocks=[...w.blocks,{...p,kind:'brush',facing,site:false}];
  w.facilities[key(p)]={...facility(),growth:.15};
  pruneTrails(w);
  w.notice='Desert scrub planted; grows faster near water.';
  return '';
 }
 if(tool==='farm'&&p.y===elevation(p.x,p.z)){
  // Ground food plots sow directly into natural soil (free, no masonry box); rooftop gardens still build a planter frame.
  const moist=isRiverFertile(p)&&effectiveStreamFlow(w)>0?1:0;
  w.blocks=[...w.blocks,{...p,kind:'farm',facing,site:false}];
  w.facilities[key(p)]={...facility(),growth:.05,moisture:moist};
  pruneTrails(w);
  w.notice=moist?'Crops sown in moist riverbank soil.':'Crops sown; keep moist with a nearby cistern, aqueduct, or riverbank.';
  return '';
 }
 w.blocks=[...w.blocks,{...p,kind:tool,facing,site:true}];w.sites[key(p)]={delivered:0,deliveredByGood:{},progress:0,priority:false};return '';
}

export const DRAGGABLE_BUILD_KINDS=new Set<Kind>(['deck','pillar','bridge','aqueduct','farm','brush','shaft','awning']);

export function traceRow(from:Pos,to:Pos):Pos[]{
 const dx=to.x-from.x,dz=to.z-from.z;
 const useX=Math.abs(dx)>=Math.abs(dz);
 const steps=Math.abs(useX?dx:dz),dir=Math.sign(useX?dx:dz);
 const out:Pos[]=[];
 for(let i=0;i<=steps;i++)out.push({x:from.x+(useX?i*dir:0),y:from.y,z:from.z+(useX?0:i*dir)});
 return out;
}

export function aqueductFacingsForPath(cells:Pos[],fallback:Facing):Facing[]{
 const dirBetween=(a:Pos,b:Pos):Facing=>b.x>a.x?1:b.x<a.x?3:b.z>a.z?2:0;
 if(cells.length<=1)return cells.map(()=>fallback);
 return cells.map((c,i)=>i<cells.length-1?dirBetween(c,cells[i+1]):dirBetween(cells[i-1],c));
}

export function addSiteRow(w:World,cells:Pos[],tool:Kind,facing:Facing,facings?:Facing[]){
 const placed:Pos[]=[],placedFacings:Facing[]=[];let skipped=0,firstError='';
 for(let i=0;i<cells.length;i++){
  const p=cells[i],f=facings?.[i]??facing;
  const err=addSite(w,p,tool,f);
  if(!err){placed.push({...p});placedFacings.push(f);}
  else{skipped++;if(!firstError)firstError=err;}
 }
 return {placed,facings:placedFacings,skipped,firstError};
}

export type EditRecord={kind:'sites',tool:Kind,facing:Facing,cells:Pos[],facings?:Facing[]}|{kind:'paths',cells:Pos[],erase:boolean};

export function applyUndo(w:World,rec:EditRecord){
 if(rec.kind==='paths')return paintTrail(w,rec.cells,!rec.erase).count;
 let undone=0;
 for(let i=rec.cells.length-1;i>=0;i--)if(!remove(w,rec.cells[i]))undone++;
 return undone;
}

export function applyRedo(w:World,rec:EditRecord){
 if(rec.kind==='paths')return paintTrail(w,rec.cells,rec.erase).count;
 return addSiteRow(w,rec.cells,rec.tool,rec.facing,rec.facings).placed.length;
}

export function remove(w:World,p:Pos){
 if(!lookup(w.blocks,p)&&w.trails?.[key(p)]){
  paintTrail(w,[p],true);
  w.notice='Path removed.';
  return '';
 }
 const why=unsupported(w,p,'remove',0);if(why)return why;
 const b=lookup(w.blocks,p)!;
 const id=key(b);
 // Cancelled plans return delivered bricks. Demolition salvages half the bricks used.
 const c={...(w.facilities[id]?.stock??blank())};
 if(b.site){
  const site=w.sites[id];
  if(site){
   let counted=0;
   for(const [g,n] of Object.entries(site.deliveredByGood??{}) as [BuildMaterial,number][]){
    if(n>0){c[g]+=n;counted+=n;}
   }
   if(counted===0&&site.delivered>0)c.brick+=site.delivered;
  }
 }else{
  if(b.kind==='brush'&&(w.facilities[id]?.growth??1)>=.35)c.fuel+=2;
  for(const [g,need] of buildMaterials(b.kind))c[g]+=Math.floor(need/2);
 }
 if((b.kind==='cistern'||b.kind==='aqueduct')&&!b.site){
  if(c.water>0)w.notice=`${META[b.kind].name} reclaimed; ${fmtQty(c.water)} water drained.`;
  c.water=0;
 }else if(c.water>0){
  let left=c.water;
  for(const tank of cisterns(w,true)){
   if(key(tank)===id)continue;
   const tf=w.facilities[key(tank)];if(!tf)continue;
   const accept=Math.min(left,Math.max(0,CISTERN_CAPACITY-tf.stock.water));
   tf.stock.water+=accept;left-=accept;
   if(left<=0)break;
  }
  c.water=0;
 }
 storeAtCamp(w,c);
 w.blocks=w.blocks.filter(x=>key(x)!==id);delete w.facilities[id];delete w.sites[id];pruneTrails(w);assignHomes(w);return '';
}
