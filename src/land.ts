// Absolute terrain levels; the default Canyon Terraces preserves the original 12 × 9 central coordinates.
export const START_W=12, START_H=9, W=19, H=14, SURFACE=-99, MAX_CLEARANCE=5;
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

function canyonTerracesElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(z===H-1)return -3;
 const peakStart=[17,17,18,18,18,19,19,19,19,19,19,19,19][z];
 const ridgeStart=[12,12,12,13,12,12,12,13,14,15,16,19,19][z];
 const crestStart=[16,16,17,17,16,16,17,17,18,19,19,19,19][z];
 if(x>=peakStart)return 3;
 if(x>=crestStart)return 2;
 if(x>=ridgeStart)return 1;
 if(z<START_H)return 0;
 const dropStarts=[10,10,9,9,9,9,9,10,10,9,9,9,9,10,11,11,11,11,12];
 if(z<dropStarts[x])return 0;
 const lowStarts=[11,11,10,10,11,11,11,11,12,12,11,11,11,12,12,12,13,13,13];
 if(z>=lowStarts[x])return -2;
 return -1;
}

function twinMesasElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(z===H-1)return -3;
 // Two dramatic mesas on west (x<=4) and east (x>=14) flanking a sunny central canyon floor.
 if(z<=7){
  if(x<=1&&z<=4)return 3;
  if(x<=3&&z<=6)return 2;
  if(x<=5&&z<=7)return 1;
  if(x>=17&&z<=4)return 3;
  if(x>=15&&z<=6)return 2;
  if(x>=13&&z<=7)return 1;
 }
 if(z<=9)return 0;
 if(z===10)return (x>=5&&x<=13)?-1:0;
 if(z===11)return -1;
 return -2;
}

function oasisBasinRiver(x:number,z:number):boolean{
 if(!inBounds(x,z))return false;
 if(z===H-1)return true;
 return z>=11&&x>=7&&x<=11; // Sheltered oasis spring cove reaching north into the valley!
}
function oasisBasinElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(oasisBasinRiver(x,z))return -3;
 // Gentle terraced rim on north, west, and east framing an open sunlit basin around the oasis cove.
 if(z===0&&(x<=3||x>=15))return 2;
 if(z<=1||x===0||x===W-1)return z<=8?1:0;
 if(z>=10&&x>=6&&x<=12)return -2;
 if(z===12)return -2;
 if(z>=9&&x>=5&&x<=13)return -1;
 if(z===11)return -1;
 return 0;
}

function switchbackGorgeElev(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(z===H-1)return -3;
 // Steep sun-drenched northern sandstone ridge stepping down in dramatic terraces to the gorge river.
 if(z<=1)return 3;
 if(z<=3)return 2;
 if(z<=5)return 1;
 if(z<=8)return 0;
 if(z<=10)return -1;
 return -2;
}

export const MAPS:readonly MapDef[]=[
 {
  id:'canyon-terraces',
  name:'Canyon Terraces',
  difficulty:'Balanced',
  summary:'Broad central sandstone bench with stepped eastern cliffs (+3) and a deep southern river channel.',
  hub:{x:6,z:7,facing:2},
  pits:[[1,5],[2,5],[1,6],[2,6]],
  brushes:[[9,3],[10,3],[9,4],[10,4],[10,5],[3,10],[4,10],[8,11]],
  elevation:canyonTerracesElev,
  river:(x,z)=>inBounds(x,z)&&z===H-1,
 },
 {
  id:'twin-mesas',
  name:'Twin Mesas',
  difficulty:'Challenging',
  summary:'Two tall flanking mesas (+3) casting morning and afternoon shade across a central wash—ideal for high bridges and aqueducts.',
  hub:{x:9,z:6,facing:2},
  pits:[[6,4],[7,4],[12,5],[12,6]],
  brushes:[[6,8],[7,8],[11,8],[12,8],[8,10],[10,10],[9,11]],
  elevation:twinMesasElev,
  river:(x,z)=>inBounds(x,z)&&z===H-1,
 },
 {
  id:'oasis-basin',
  name:'Oasis Basin',
  difficulty:'Gentle',
  summary:'Wide sunlit amphitheater surrounding a central spring cove with close riverbank access and gentle perimeter terraces.',
  hub:{x:5,z:6,facing:2},
  pits:[[2,4],[3,4],[14,5],[15,5]],
  brushes:[[13,7],[14,7],[4,9],[5,9],[6,10],[12,8],[12,9],[13,10]],
  elevation:oasisBasinElev,
  river:oasisBasinRiver,
 },
 {
  id:'switchback-gorge',
  name:'Switchback Gorge',
  difficulty:'Challenging',
  summary:'Steep horizontal sandstone benches dropping from a +3 northern crest straight to the river—built for switchback stairs and gravity canals.',
  hub:{x:9,z:6,facing:2},
  pits:[[3,7],[4,7],[14,7],[15,7]],
  brushes:[[5,6],[6,6],[13,6],[14,6],[7,9],[11,9],[9,10]],
  elevation:switchbackGorgeElev,
  river:(x,z)=>inBounds(x,z)&&z===H-1,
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
