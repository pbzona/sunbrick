// Absolute terrain levels; the original 12 × 9 colony stays at its old coordinates.
export const START_W=12, START_H=9, W=19, H=13, MIN=-2, SURFACE=-99;
export const inBounds=(x:number,z:number)=>x>=0&&x<W&&z>=0&&z<H;
const step=(v:number)=>Math.floor(v);
export function elevation(x:number,z:number):number{
 if(!inBounds(x,z))return 0;
 const ridgeStart=[12,12,12,13,12,12,12,13,14,15,16,19,19][z];
 const crestStart=[16,16,17,17,16,16,17,17,18,19,19,19,19][z];
 if(x>=crestStart)return 2;
 if(x>=ridgeStart)return 1;
 if(z<START_H)return 0;
 const dropStarts=[10,10,9,9,9,9,9,10,10,9,9,9,9,10,11,11,11,11,12];
 if(z<dropStarts[x])return 0;
 const lowStarts=[11,11,10,10,11,11,11,11,12,12,11,11,11,12,12,12,13,13,13];
 return z>=lowStarts[x]?-2:-1;
}
export const landCells=Array.from({length:W*H},(_,i)=>{const x=i%W,z=step(i/W);return {x,z,y:elevation(x,z)};});
export const isStreamBank=(x:number,y:number,z:number)=>inBounds(x,z)&&z===H-1&&y===MIN&&elevation(x,z)===MIN;
