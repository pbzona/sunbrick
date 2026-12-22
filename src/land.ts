// Absolute terrain levels; Canyon Terraces keeps the legacy 12 × 9 central bench flat at level 0 while expanding to 34 × 24.
export const START_W=12, START_H=9, W=34, H=24, SURFACE=-99, MAX_CLEARANCE=5;
export const WATER_LEVEL=-2.22;
export const inBounds=(x:number,z:number)=>x>=0&&x<W&&z>=0&&z<H;
const step=(v:number)=>Math.floor(v);

export type MapId='canyon-terraces'|'twin-mesas'|'oasis-basin'|'switchback-gorge';
export type MapDef={
 id:MapId,
 name:string,
 difficulty:'Gentle'|'Balanced'|'Challenging',
 summary:string,
 hub:{x:number,z:number,facing:0|1|2|3},
 pits:readonly [number,number][],
 brushes:readonly [number,number][],
 elevation:(x:number,z:number)=>number,
 river:(x:number,z:number)=>boolean,
};

function canyonRiverCenter(x:number):number{
 if(x<=11)return 13;
 if(x<=15)return 14;
 if(x<=20)return 15;
 if(x<=26)return 16;
 return 15;
}
function canyonTerracesRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 const c=canyonRiverCenter(x);
 return z===c||z===c+1;
}
function canyonTerracesElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(canyonTerracesRiver(x,z))return -3;
 const c=canyonRiverCenter(x);
 // North side of the sweeping canyon river
 if(z<c){
  const dist=c-z;
  // Preserve legacy 12×9 starter bench at y=0 and step cleanly down to -1 (z=9..10) and -2 riverbank (z=11..12).
  if(x<START_W&&z<START_H)return 0;
  if(x<=1&&z===9)return 0;
  if(dist<=2)return -2;
  if(dist<=4)return -1;
  // Dramatic eastern sandstone cliffs rising +1 -> +2 -> +3
  const peakStart=z<=6?30:z<=10?31:34;
  const crestStart=z<=7?26:z<=11?27:30;
  const ridgeStart=z<=8?21:z<=12?22:25;
  if(x>=peakStart)return 3;
  if(x>=crestStart)return 2;
  if(x>=ridgeStart)return 1;
  // Small northwestern sandstone bluff for extra silhouette & shade
  if(x<=3&&z<=2)return 1;
  return 0;
 }
 // South side of the canyon river: buildable southern riverbank rising to sunny south benches & rim!
 const sDist=z-(c+1);
 if(sDist<=2)return -2;
 if(sDist<=4)return -1;
 if(z>=22&&x>=22)return 2;
 if(z>=21&&x>=16)return 1;
 return 0;
}

function twinMesasRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 const c=x<=9?17:x<=23?18:17;
 return z===c||z===c+1;
}
function twinMesasElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(twinMesasRiver(x,z))return -3;
 const c=x<=9?17:x<=23?18:17;
 if(z<c){
  const dist=c-z;
  if(dist<=2)return -2;
  if(dist<=4)return -1;
  // Western mesa (+1 -> +2 -> +3)
  if(z<=11){
   if(x<=3&&z<=6)return 3;
   if(x<=6&&z<=9)return 2;
   if(x<=9&&z<=11)return 1;
  }
  // Eastern mesa (+1 -> +2 -> +3)
  if(z<=11){
   if(x>=30&&z<=6)return 3;
   if(x>=27&&z<=9)return 2;
   if(x>=24&&z<=11)return 1;
  }
  return 0;
 }
 const sDist=z-(c+1);
 if(sDist<=2)return -2;
 if(sDist<=3)return -1;
 return 0;
}

function oasisBasinRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 // Central sunlit oasis lagoon fed by a 2-tile river entering west and exiting east!
 if(x>=12&&x<=21&&z>=11&&z<=16)return true;
 if(x<12&&(z===13||z===14))return true;
 if(x>21&&(z===14||z===15))return true;
 return false;
}
function oasisBasinElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(oasisBasinRiver(x,z))return -3;
 // Distance to oasis water shapes lush stepped banks around the entire amphitheater.
 let minD=99;
 for(let dz=-4;dz<=4;dz++)for(let dx=-4;dx<=4;dx++){
  const d=Math.abs(dx)+Math.abs(dz);
  if(d<minD&&oasisBasinRiver(x+dx,z+dz))minD=d;
 }
 if(minD<=2)return -2;
 if(minD<=4)return -1;
 // Gentle terraced canyon amphitheater rim on north, west, east, and far south corners.
 if((z<=1&&(x<=5||x>=28))||(z>=22&&(x<=4||x>=29)))return 2;
 if(z<=2||x<=1||x>=W-2||z>=22)return 1;
 return 0;
}

function switchbackGorgeRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 const c=x<=12?18:x<=22?19:18;
 return z===c||z===c+1;
}
function switchbackGorgeElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(switchbackGorgeRiver(x,z))return -3;
 const c=x<=12?18:x<=22?19:18;
 if(z<c){
  if(z<=2)return 3;
  if(z<=5)return 2;
  if(z<=8)return 1;
  if(z<=13)return 0;
  if(z<=15)return -1;
  return -2;
 }
 const sDist=z-(c+1);
 if(sDist<=1)return -2;
 if(sDist<=2)return -1;
 return 0;
}

export const MAPS:readonly MapDef[]=[
 {
  id:'canyon-terraces',
  name:'Canyon Terraces',
  difficulty:'Balanced',
  summary:'Sweeping sandstone benches, tall eastern cliffs (+3), a meandering two-tile river, and buildable southern banks.',
  hub:{x:10,z:6,facing:2},
  pits:[[4,4],[5,4],[4,5],[18,5],[19,5],[19,6],[14,19],[15,19]],
  brushes:[[13,3],[14,3],[14,4],[15,4],[3,10],[4,10],[5,11],[17,12],[18,12],[23,13],[8,17],[9,17],[21,19],[22,19]],
  elevation:canyonTerracesElev,
  river:canyonTerracesRiver,
 },
 {
  id:'twin-mesas',
  name:'Twin Mesas',
  difficulty:'Challenging',
  summary:'Two towering +3 mesas flanking a broad sunlit valley and southern canyon river—built for long bridges and high aqueducts.',
  hub:{x:16,z:7,facing:2},
  pits:[[11,5],[12,5],[11,6],[21,6],[22,6],[22,7],[15,21],[16,21]],
  brushes:[[13,9],[14,9],[19,9],[20,9],[12,13],[13,13],[20,13],[21,13],[16,15],[17,15],[9,20],[24,20]],
  elevation:twinMesasElev,
  river:twinMesasRiver,
 },
 {
  id:'oasis-basin',
  name:'Oasis Basin',
  difficulty:'Gentle',
  summary:'Expansive desert amphitheater surrounding a central spring lagoon with fertile shores on every side and gentle rim terraces.',
  hub:{x:8,z:6,facing:2},
  pits:[[4,4],[5,4],[25,5],[26,5],[26,6],[16,20],[17,20]],
  brushes:[[11,7],[12,7],[22,8],[23,8],[7,10],[8,10],[25,11],[26,11],[10,17],[11,17],[22,18],[23,18]],
  elevation:oasisBasinElev,
  river:oasisBasinRiver,
 },
 {
  id:'switchback-gorge',
  name:'Switchback Gorge',
  difficulty:'Challenging',
  summary:'Grand horizontal canyon escarpment stepping from a +3 northern crest down to a deep gorge river—made for vertical cities and cascades.',
  hub:{x:16,z:11,facing:2},
  pits:[[7,10],[8,10],[8,11],[24,10],[25,10],[25,11]],
  brushes:[[11,12],[12,12],[21,12],[22,12],[9,15],[10,15],[23,15],[24,15],[15,16],[16,16],[16,22],[17,22]],
  elevation:switchbackGorgeElev,
  river:switchbackGorgeRiver,
 },
];

let activeMap:MapDef=MAPS[0];
export const getMapId=():MapId=>activeMap.id;
export const getMapDef=(id:MapId=activeMap.id):MapDef=>MAPS.find(m=>m.id===id)??MAPS[0];
export const isRiverTile=(x:number,z:number)=>activeMap.river(x,z);
export function elevation(x:number,z:number):number{
 return activeMap.elevation(x,z);
}
export const landCells=Array.from({length:W*H},(_,i)=>{const x=i%W,z=step(i/W);return {x,z,y:elevation(x,z)};});
export function setActiveMap(id:MapId){
 activeMap=getMapDef(id);
 for(let i=0;i<landCells.length;i++)landCells[i].y=activeMap.elevation(landCells[i].x,landCells[i].z);
 return activeMap;
}
export const MIN=-3;
export const MAX_TERRAIN=3;
export const MAX=MAX_TERRAIN+MAX_CLEARANCE;
export const maxBuildLevel=(x:number,z:number)=>Math.min(MAX,elevation(x,z)+MAX_CLEARANCE);
export const isStreamBank=(x:number,y:number,z:number)=>inBounds(x,z)&&!isRiverTile(x,z)&&y===elevation(x,z)&&y<=-2&&([[1,0],[-1,0],[0,1],[0,-1]] as const).some(([dx,dz])=>isRiverTile(x+dx,z+dz));
