// Absolute terrain levels; Canyon Terraces keeps the legacy 12 × 9 NW bench flat at level 0 while expanding all maps to 64 × 64.
export const START_W=12, START_H=9, W=64, H=64, SURFACE=-99, MAX_CLEARANCE=5;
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
 // Starts at z=13 across the NW starter bank (x=0..11), then sweeps dramatically SE through the heart of the 64×64 canyon.
 if(x<=11)return 13;
 const t=Math.min(1,(x-11)/28);
 const s=t*t*(3-2*t);
 return Math.round(13+s*19+Math.sin((x-11)*.13)*2.2);
}
function canyonTerracesRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 const c=canyonRiverCenter(x);
 const w=x<=11?3:x>=30&&x<=48?4:3;
 return z>=c&&z<c+w;
}
function canyonTerracesElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(canyonTerracesRiver(x,z))return -3;
 const c=canyonRiverCenter(x);
 const rw=x<=11?3:x>=30&&x<=48?4:3;
 // North side of the meandering canyon river
 if(z<c){
  const dist=c-z;
  if(x<START_W&&z<START_H)return 0;
  if(x<=1&&z===9)return 0;
  if(dist<=2)return -2;
  if(dist<=4)return -1;
  // Grand eastern sandstone cliffs rising +1 -> +2 -> +3
  const peakStart=z<=18?54:z<=26?57:64;
  const crestStart=z<=20?48:z<=28?51:56;
  const ridgeStart=z<=22?41:z<=30?44:49;
  if(x>=peakStart)return 3;
  if(x>=crestStart)return 2;
  if(x>=ridgeStart)return 1;
  // Subtle northern rim ledges along z=0..3
  if(z<=2&&x>=20&&x<=36)return 1;
  return 0;
 }
 // Expansive buildable southern canyon plateau & southern sandstone rim!
 const sDist=z-(c+rw-1);
 if(sDist<=3)return -2;
 if(sDist<=6)return -1;
 if(z>=57&&(x<=14||x>=44))return 3;
 if(z>=53&&(x<=18||x>=38))return 2;
 if(z>=49&&(x<=22||x>=32))return 1;
 return 0;
}

function twinMesasRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 const c=Math.round(38+Math.sin(x*.1)*2.5);
 return z>=c&&z<c+4;
}
function twinMesasElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(twinMesasRiver(x,z))return -3;
 const c=Math.round(38+Math.sin(x*.1)*2.5);
 if(z<c){
  const dist=c-z;
  if(dist<=3)return -2;
  if(dist<=6)return -1;
  // Colossal western mesa (+1 -> +2 -> +3)
  if(z<=30){
   if(x<=11&&z<=20)return 3;
   if(x<=15&&z<=25)return 2;
   if(x<=19&&z<=30)return 1;
  }
  // Colossal eastern mesa (+1 -> +2 -> +3)
  if(z<=30){
   if(x>=52&&z<=20)return 3;
   if(x>=48&&z<=25)return 2;
   if(x>=44&&z<=30)return 1;
  }
  return 0;
 }
 const sDist=z-(c+3);
 if(sDist<=3)return -2;
 if(sDist<=6)return -1;
 if(z>=58)return 2;
 if(z>=54)return 1;
 return 0;
}

function oasisBasinRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 // Grand central sunlit oasis lagoon fed by western canyon inlet and eastern outflow.
 const dx=(x-31.5)/11.5, dz=(z-30.5)/7.5;
 if(dx*dx+dz*dz<=1)return true;
 if(x<22&&z>=29&&z<=31)return true;
 if(x>41&&z>=30&&z<=32)return true;
 return false;
}
function oasisBasinElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(oasisBasinRiver(x,z))return -3;
 // Smooth radial distance to lagoon/inlets for lush fertile oasis shores.
 const dx=(x-31.5)/11.5, dz=(z-30.5)/7.5;
 const lagoonD=Math.hypot(dx,dz);
 const channelDist=x<22?Math.min(Math.abs(z-29),Math.abs(z-31)):x>41?Math.min(Math.abs(z-30),Math.abs(z-32)):99;
 if(lagoonD<=1.28||channelDist<=2)return -2;
 if(lagoonD<=1.58||channelDist<=4)return -1;
 // Amphitheater outer canyon walls rising gently to +1, +2, and +3 corners.
 const rim=Math.min(x,W-1-x,z,H-1-z);
 if(rim<=2&&(x<=14||x>=50))return 3;
 if(rim<=4)return 2;
 if(rim<=8)return 1;
 return 0;
}

function switchbackGorgeRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 const c=Math.round(46+Math.sin(x*.09)*2);
 return z>=c&&z<c+4;
}
function switchbackGorgeElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(switchbackGorgeRiver(x,z))return -3;
 const c=Math.round(46+Math.sin(x*.09)*2);
 if(z<c){
  if(z<=7)return 3;
  if(z<=15)return 2;
  if(z<=23)return 1;
  if(z<=36)return 0;
  if(z<=41)return -1;
  return -2;
 }
 const sDist=z-(c+3);
 if(sDist<=2)return -2;
 if(sDist<=5)return -1;
 if(z>=59)return 1;
 return 0;
}

export const MAPS:readonly MapDef[]=[
 {
  id:'canyon-terraces',
  name:'Canyon Terraces',
  difficulty:'Balanced',
  summary:'Vast 64×64 sandstone canyon with broad plateaus, towering +3 eastern cliffs, a meandering river, and an expansive southern bank.',
  hub:{x:22,z:14,facing:2},
  pits:[[14,10],[15,10],[14,11],[34,12],[35,12],[35,13],[22,42],[23,42],[23,43],[44,44],[45,44]],
  brushes:[[18,8],[19,8],[19,9],[29,10],[30,10],[30,11],[16,18],[17,18],[25,22],[26,22],[36,26],[37,26],[18,36],[19,36],[33,40],[34,40],[45,38],[46,38]],
  elevation:canyonTerracesElev,
  river:canyonTerracesRiver,
 },
 {
  id:'twin-mesas',
  name:'Twin Mesas',
  difficulty:'Challenging',
  summary:'Two colossal +3 flat-topped mesas overlooking a wide central valley and 4-tile canyon river—built for monumental bridges and aqueducts.',
  hub:{x:31,z:18,facing:2},
  pits:[[23,14],[24,14],[23,15],[38,15],[39,15],[39,16],[28,48],[29,48],[35,48]],
  brushes:[[25,22],[26,22],[36,22],[37,22],[24,30],[25,30],[37,30],[38,30],[30,33],[31,33],[22,45],[23,45],[40,45],[41,45]],
  elevation:twinMesasElev,
  river:twinMesasRiver,
 },
 {
  id:'oasis-basin',
  name:'Oasis Basin',
  difficulty:'Gentle',
  summary:'Sprawling 64×64 sunlit crater surrounding a grand central oasis lagoon with wide fertile shores and terraced amphitheater rims.',
  hub:{x:16,z:18,facing:2},
  pits:[[11,14],[12,14],[11,15],[48,16],[49,16],[49,17],[28,48],[29,48],[35,48]],
  brushes:[[18,24],[19,24],[22,19],[23,19],[41,20],[42,20],[45,25],[46,25],[21,40],[22,40],[40,41],[41,41],[14,35],[15,35]],
  elevation:oasisBasinElev,
  river:oasisBasinRiver,
 },
 {
  id:'switchback-gorge',
  name:'Switchback Gorge',
  difficulty:'Challenging',
  summary:'Monumental 64×64 stepped canyon escarpment descending six broad shelves from a +3 ridge to a deep gorge river.',
  hub:{x:31,z:30,facing:2},
  pits:[[18,28],[19,28],[18,29],[43,28],[44,28],[44,29],[28,55],[29,55]],
  brushes:[[24,33],[25,33],[38,33],[39,33],[16,39],[17,39],[44,39],[45,39],[29,42],[30,42],[22,53],[23,53],[40,53],[41,53]],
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
