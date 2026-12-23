import * as T from 'three';
import type { Pos } from '../sim';
import { MAX_POP, type Agent } from '../economy';
import { loads, mat, oval, part, pivot, slab, timber } from './materials';

// Elliptical cross-sections along local +Z: low hips, raised shoulders and a
// broad cheek tapering into a blunt snout. One set of shapes serves the colony.
function geckoProfile(rings:[number,number,number,number][]){
 const positions:number[]=[],indices:number[]=[],sides=16;
 for(const [i,[z,y,w,h]] of rings.entries())for(let j=0;j<sides;j++){
  const angle=j*Math.PI*2/sides;
  positions.push(w*Math.cos(angle),y+h*Math.sin(angle),z);
  if(!i)continue;
  const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;
  indices.push(a,b,a+sides,b,b+sides,a+sides);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
const geckoBack=geckoProfile([[-.17,-.029,0,0],[-.127,-.013,.056,.051],[-.067,0,.081,.068],
 [0,.009,.086,.073],[.065,.014,.071,.063],[.125,.035,.056,.048],[.155,.041,0,0]]);
const geckoHead=geckoProfile([[-.061,0,0,0],[-.037,.006,.082,.067],[.01,.009,.119,.086],
 [.06,.005,.126,.081],[.104,-.003,.104,.064],[.143,-.012,.077,.044],[.161,-.017,.043,.031],[.168,-.02,0,0]]);
const pad=new T.SphereGeometry(1,8,5),pupil=new T.SphereGeometry(1,14,9);
const tailLink=new T.CylinderGeometry(.8,1,1,10),tailTip=new T.CylinderGeometry(.05,1,1,10);
const geckoCoats=[ // scales, freckles and woven neckerchief
 [0xb9b164,0x756335,0xad5339],[0xe29c4f,0x945135,0x386968],[0x84a37b,0x406953,0xb4553a],
 [0xd4885f,0x884739,0x386968],[0xcaaa70,0x856141,0x477a72],[0x82a392,0x455e53,0xb75f3f],
];
export function gecko(index:number){
 const [skin,spots,cloth]=geckoCoats[index%geckoCoats.length],cream=0xffdda5;
 const g=new T.Group(),body=pivot(g,0,0,0),spine=pivot(body,0,.109,0),head=pivot(spine,0,.058,.108);
 const dot=(node:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>part(node,pad,x,y,z,w,h,d,color);
 part(spine,geckoBack,0,0,0,1,1,1,skin);
 oval(spine,0,-.022,-.008,.077,.049,.131,cream);
 // Follow the slope of the shoulders and hips so the pigment hugs the skin.
 for(const [z,y,tilt] of [[-.095,.052,-.43],[-.04,.073,-.2],[.021,.079,.07],[.068,.075,.06]]){
  dot(spine,0,y,z,index%2?.018:.028,.003,.014,spots).rotation.x=tilt;
  for(const side of [-1,1]){
   const mark=dot(spine,side*.041,y-.01,z+.005,.012,.003,.012,index%2?spots:cream);
   mark.rotation.set(tilt,0,-side*.54);
  }
 }
 const scarf=pivot(spine,0,.026,.079);
 const band=oval(scarf,0,0,0,.089,.074,.029,cloth);
 dot(scarf,-.078,-.004,-.009,.024,.022,.018,cream);
 dot(scarf,-.089,-.017,-.033,.017,.013,.041,cloth).rotation.x=-.45;
 // A contrasting lower jaw and a curved lip line, tucked into the cheeks.
 part(head,geckoHead,0,0,0,1,1,1,skin);
 oval(head,0,-.039,.077,.108,.043,.09,cream);
 oval(head,0,-.028,.096,.099,.014,.077,0x63412e);
 oval(head,0,-.012,.103,.098,.028,.07,skin);
 const eyes=pivot(head,0,.026,.075),lids=pivot(head,0,.026,.075);
 for(const side of [-1,1]){
  dot(head,side*.038,.008,.158,.007,.005,.006,spots);
  dot(head,side*.078,.065,.052,.052,.022,.045,skin);
  dot(head,side*.046,.083,.028,.014,.003,.016,spots).rotation.z=-side*.3;
  const lid=pivot(lids,side*.108,0,0);lid.rotation.y=side*.84;
  oval(lid,0,0,.005,.034,.004,.009,0x513425);
  const eye=pivot(eyes,side*.103,0,0);eye.rotation.y=side*.84;
  oval(eye,0,0,0,.042,.046,.032,0x54311f);
  oval(eye,0,0,.009,.039,.042,.031,0xe8a84c);
  part(eye,pupil,0,.002,.02,.033,.036,.026,0x191817);
  dot(eye,-.01,.017,.043,.009,.009,.006,0xfff8db);
  dot(eye,.014,-.01,.043,.004,.004,.003,cream);
 }
 // The elbows point aft and the knees forward. The lower pivot folds back
 // out to the pad, leaving three independently splayed digits on each foot.
 function leg(side:number,end:number){
  const upper=pivot(body,side*.058,.098,end*.078);
  const lower=pivot(upper,side*.055,-.025,-end*.051);
  const thigh=dot(upper,side*.027,-.012,-end*.026,.048,.027,.027,skin);
  thigh.rotation.y=side*end*.75;thigh.rotation.z=-side*.3;
  dot(lower,0,0,0,.026,.024,.025,skin);
  const shin=dot(lower,side*.016,-.025,end*.02,.02,.041,.02,skin);
  shin.rotation.set(-end*.63,0,side*.48);
  const foot=pivot(lower,side*.032,-.056,end*.042);
  dot(foot,0,0,0,.027,.013,.025,skin);
  for(const toe of [-1,0,1]){
   const angle=side*(.87+toe*.68),x=Math.sin(angle),z=Math.cos(angle);
   dot(foot,x*.026,0,z*.026,.007,.007,.024,skin).rotation.y=angle;
   dot(foot,x*.046,0,z*.046,.012,.008,.013,cream);
  }
  return {upper,lower,foot,side,end};
 }
 const frontL=leg(-1,1),frontR=leg(1,1),backL=leg(-1,-1),backR=leg(1,-1);
 const tail=pivot(spine,0,-.014,-.121),links:T.Group[]=[];
 let joint=tail;
 for(let i=0;i<7;i++){
  const radius=.048*.8**i,shade=i===1||i===4?cream:i===2?spots:skin;
  part(joint,i===6?tailTip:tailLink,0,0,-.022,radius,.048,radius,shade).rotation.x=-Math.PI/2;
  if(i)dot(joint,0,0,0,radius,radius,radius,shade);
  links.push(joint);joint=pivot(joint,0,0,-.044);
 }
 const pack=pivot(spine,0,.076,-.045);
 slab(pack,0,0,0,.152,.018,.136,timber);
 const cargo=slab(pack,0,.044,0,.138,.077,.117,loads.brick);
 for(const x of [-.045,.045])slab(pack,x,.044,0,.012,.081,.121,cream);
 return {g,body,spine,head,eyes,lids,scarf,band,cloth,pack,cargo,tail,links,legs:[frontL,frontR,backL,backR],stride:0,walk:0};
}
export type Gecko=ReturnType<typeof gecko>&{workerId?:number,prevX?:number,prevZ?:number,from?:Pos,previous?:Pos};
// Round only level, perpendicular corners. The two halves share a quadratic
// tangent at the waypoint, including when the simulation advances its route.
export function roundCorner(pt:Pos,before:Pos,corner:Pos,after:Pos,t:number){
 if(before.y!==corner.y||after.y!==corner.y)return;
 const dx=before.x-corner.x,dz=before.z-corner.z,ex=after.x-corner.x,ez=after.z-corner.z;
 if(dx*ex+dz*ez!==0||Math.abs(dx)+Math.abs(dz)!==1||Math.abs(ex)+Math.abs(ez)!==1)return;
 const inset=(.2-t)**2/.8;
 pt.x+=(dx+ex)*inset;pt.z+=(dz+ez)*inset;
}
// Rigs stay off-scene. Collect matching parts into one draw per shared shape,
// regardless of population. Capacity includes hidden packs and scarves.
export function geckoBatches(scene:T.Scene,prototype:Gecko){
 const counts=new Map<T.BufferGeometry,number>(),batches=new Map<T.BufferGeometry,T.InstancedMesh>();
 prototype.g.traverse(o=>{if(o instanceof T.Mesh)counts.set(o.geometry,(counts.get(o.geometry)??0)+1);});
 for(const [geometry,n] of counts){
  const material=new T.MeshStandardMaterial({roughness:geometry===pupil?.21:.88});
  const mesh=new T.InstancedMesh(geometry,material,n*MAX_POP);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0,new T.Color());mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false; // The population moves between terraces every frame.
  mesh.castShadow=geometry!==pad;mesh.receiveShadow=true;
  batches.set(geometry,mesh);scene.add(mesh);
 }
 function collect(o:T.Object3D){
  if(!(o instanceof T.Mesh))return;
  const mesh=batches.get(o.geometry)!;
  mesh.setMatrixAt(mesh.count,o.matrixWorld);mesh.setColorAt(mesh.count,o.material.color);mesh.count++;
 }
 return (rigs:Gecko[])=>{
  for(const mesh of batches.values())mesh.count=0;
  for(const rig of rigs)if(rig.g.visible){rig.g.updateMatrixWorld();rig.g.traverseVisible(collect);}
  for(const mesh of batches.values()){
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
 };
}
export function poseGecko(a:Gecko,worker:Agent,time:number,dt:number){
 const young=worker.stage==='hatchling',active=worker.route.length>0;
 const sleeping=!active&&worker.job?.type==='sleep',working=!active&&worker.job?.type==='work';
 const clock=time+worker.id*1.73,breath=Math.sin(clock*(sleeping?1.7:2.6));
 a.walk=T.MathUtils.damp(a.walk,active?1:0,15,dt);
 const {x,z}=a.g.position;
 if(dt>0&&a.prevX!==undefined&&a.prevZ!==undefined){
  const dx=x-a.prevX,dz=z-a.prevZ;
  a.stride+=Math.hypot(dx,dz)*9.5;
  if(dx||dz){
   const yaw=a.g.rotation.y,diff=Math.atan2(dx,dz)-yaw;
   a.g.rotation.y=T.MathUtils.damp(yaw,yaw+Math.atan2(Math.sin(diff),Math.cos(diff)),14,dt);
  }
 }
 a.prevX=x;a.prevZ=z;
 const wave=Math.sin(a.stride)*a.walk,bob=Math.sin(a.stride*2)*a.walk;
 const nod=working?.5-.5*Math.cos(clock*5):0;
 a.g.scale.setScalar(young?.65:1);
 a.spine.position.y=(sleeping?.075:.109)+breath*.003+bob*.005;
 a.spine.rotation.y=wave*.085;
 a.head.scale.setScalar(young?1.13:1);
 a.head.position.y=(sleeping?.023:.058)+breath*.003-nod*.022;
 a.head.rotation.set((sleeping?.16:-.06)+nod*.25+.04*bob,(sleeping?.48:0)-wave*.14,.03*breath);
 a.eyes.visible=!sleeping;a.lids.visible=sleeping;
 a.scarf.visible=!young;a.band.material=mat(worker.stage==='elder'?0xcad1ad:a.cloth);
 a.pack.visible=!!worker.cargo;if(worker.cargo)a.cargo.material=mat(loads[worker.cargo.good]);
 for(const {upper,lower,foot,side,end} of a.legs){
  // Opposite diagonals share the forward (lifted) half of the stride.
  const lift=Math.max(0,-Math.cos(a.stride)*side*end)*a.walk;
  upper.rotation.y=end*wave*.49;
  upper.position.y=sleeping?.075:.098;
  lower.rotation.z=side*(sleeping?.42:.48*lift);
  lower.rotation.y=-end*wave*.17;
  foot.rotation.z=-lower.rotation.z;
 }
 for(const [i,link] of a.links.entries()){
  link.rotation.x=i===0?(sleeping?-.08:-.25):i===3?.2:0;
  link.rotation.y=(sleeping?.47:.16*Math.cos(i*.62))+.04*Math.sin(clock*2-i*.48)+.11*a.walk*Math.sin(a.stride-i*.65);
 }
}
