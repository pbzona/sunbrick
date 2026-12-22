// Absolute terrain levels; the original 12 × 9 colony stays at its old coordinates.
export const START_W=12, START_H=9, W=19, H=14, SURFACE=-99, MAX_CLEARANCE=5;
export const WATER_LEVEL=-2.22;
export const inBounds=(x:number,z:number)=>x>=0&&x<W&&z>=0&&z<H;
const step=(v:number)=>Math.floor(v);
export const isRiverTile=(x:number,z:number)=>inBounds(x,z)&&z===H-1;
export function elevation(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 if(z===H-1)return -3; // Playable canyon river channel carved to -3, bordering the -2 riverbank at z=12.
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
export const landCells=Array.from({length:W*H},(_,i)=>{const x=i%W,z=step(i/W);return {x,z,y:elevation(x,z)};});
export const MIN=Math.min(...landCells.map(c=>c.y));
export const MAX_TERRAIN=Math.max(...landCells.map(c=>c.y));
export const MAX=MAX_TERRAIN+MAX_CLEARANCE;
export const maxBuildLevel=(x:number,z:number)=>Math.min(MAX,elevation(x,z)+MAX_CLEARANCE);
export const isStreamBank=(x:number,y:number,z:number)=>inBounds(x,z)&&!isRiverTile(x,z)&&y===elevation(x,z)&&y<=-2&&([[1,0],[-1,0],[0,1],[0,-1]] as const).some(([dx,dz])=>isRiverTile(x+dx,z+dz));
