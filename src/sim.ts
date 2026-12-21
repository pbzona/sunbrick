export const W=8,H=7,MAX=3;
export type Kind='room'|'stairs'|'awning'|'kiln'|'nursery';
export type Tool='inspect'|'room'|'stairs'|'awning'|'remove';
export type Pos={x:number,y:number,z:number};
export type Block=Pos&{kind:Kind,fixed?:boolean};
export const META={room:{name:'Terrace room',cost:4,roof:true},stairs:{name:'Stairs',cost:2,roof:false},awning:{name:'Shade sail',cost:2,roof:false},kiln:{name:'Sun kiln',cost:0,roof:true},nursery:{name:'Nursery',cost:0,roof:true}};
export const PHASES=[{label:'Dawn',hour:'07:00',sun:[1,.75,.18]},{label:'Noon',hour:'12:00',sun:[.16,1,.66]},{label:'Afternoon',hour:'16:00',sun:[-1,.64,.10]},{label:'Dusk',hour:'19:00',sun:null}] as const;
export const key=(p:Pos)=>`${p.x},${p.y},${p.z}`;
export const up=(p:Pos,n=1)=>({...p,y:p.y+n});
export const sides=(p:Pos)=>[{...p,x:p.x-1},{...p,x:p.x+1},{...p,z:p.z-1},{...p,z:p.z+1}];
export const inside=(p:Pos)=>p.x>=0&&p.x<W&&p.z>=0&&p.z<H&&p.y>=0&&p.y<=MAX;
export const camp={x:4,y:0,z:6};
export const start=():Block[]=>[{x:2,y:0,z:3,kind:'room',fixed:true},{x:3,y:0,z:3,kind:'nursery',fixed:true},{x:5,y:0,z:3,kind:'kiln',fixed:true}];
export const lookup=(bs:Block[],p:Pos)=>bs.find(b=>key(b)===key(p));
export const ground=(bs:Block[],p:Pos)=>p.y===0||!!META[lookup(bs,up(p,-1))?.kind as Kind]?.roof;
export function validation(bs:Block[],p:Pos,t:Tool,bricks:number){
 const b=lookup(bs,p);
 if(t==='inspect')return '';
 if(!inside(p))return 'Outside the building grid.';
 if(t==='remove')return !b?'Nothing to reclaim.':b.fixed?'This is an original settlement building.':lookup(bs,up(p))?'Reclaim the piece above it first.':'';
 if(b)return 'That cell is occupied. Try the level above.';
 if(key(p)===key(camp))return 'Keep the settlement gate clear.';
 if(!ground(bs,p))return 'Needs solid ground or a flat roof directly below.';
 if(bricks<META[t].cost)return `Needs ${META[t].cost} bricks.`;
 return '';
}
export function paths(bs:Block[]){
 const node=new Map<string,Pos>();
 for(let x=0;x<W;x++)for(let z=0;z<H;z++)for(let y=0;y<=MAX+1;y++){
  const p={x,y,z}, h=lookup(bs,p)?.kind, below=lookup(bs,up(p,-1))?.kind;
  if((!h||h==='stairs'||h==='awning')&&(ground(bs,p)||below==='stairs'))node.set(key(p),p);
 }
 const route=new Map<string,Pos>(); const queue=[camp]; route.set(key(camp),camp);
 for(let i=0;i<queue.length;i++){
  const p=queue[i]; const near=sides(p);
  if(lookup(bs,p)?.kind==='stairs')near.push(up(p));
  if(lookup(bs,up(p,-1))?.kind==='stairs')near.push(up(p,-1));
  for(const n of near){const id=key(n); if(node.has(id)&&!route.has(id)){route.set(id,n);queue.push(n);}}
 }
 return route;
}
export const accessible=(p:Pos,route:Map<string,Pos>)=>sides(p).some(n=>route.has(key(n)))||route.has(key(p));
function hit(o:number[],d:readonly number[],lo:number[],hi:number[]){
 let tmin=.001,tmax=30;
 for(let i=0;i<3;i++){
  if(d[i]===0){if(o[i]<lo[i]||o[i]>hi[i])return false;continue;}
  const a=(lo[i]-o[i])/d[i],b=(hi[i]-o[i])/d[i];tmin=Math.max(tmin,Math.min(a,b));tmax=Math.min(tmax,Math.max(a,b));if(tmin>tmax)return false;
 }
 return true;
}
export function lit(bs:Block[],p:Pos,phase:number,sensor=.82){
 const d=PHASES[phase].sun;if(!d)return false;
 const o=[p.x,p.y+sensor,p.z];
 return !bs.some(b=>{
  if((key(b)===key(p)&&sensor>.1)||b.kind==='stairs')return false;
  const low=b.kind==='awning'?.68:.02, high=b.kind==='awning'?.79:1, side=b.kind==='awning'?.49:.47;
  return hit(o,d,[b.x-side,b.y+low,b.z-side],[b.x+side,b.y+high,b.z+side]);
 });
}
export function report(bs:Block[]){
 const n=bs.find(b=>b.kind==='nursery')!,k=bs.find(b=>b.kind==='kiln')!, route=paths(bs);
 const kiln=[false,1,2,3].map((p,i)=>i>0&&i<3&&!!p&&accessible(k,route)&&lit(bs,k,i));
 const cool=accessible(n,route)&&!lit(bs,n,2);
 const upper=bs.some(b=>b.kind==='room'&&b.y>0&&accessible(b,route));
 return {kiln,cool,upper,pass:kiln[1]&&kiln[2]&&cool&&upper};
}
