import * as T from 'three';
import { elevation, FACINGS, lookup, type Block, type Pos } from '../sim';
import { batch, blade, cyl, mat, mesquite, oval, palette, part, rock, sageBlue, sageShade, slab, straw, timber, tileNoise, twig, upAxis, type Swatch } from './materials';

export function rosette(g:T.Group,dry=false){
 const count=dry?13:18;
 part(g,rock,0,.041,0,.087,.083,.087,dry?palette.olive:sageShade);
 for(let i=0;i<count;i++){
  const ring=Math.floor(i/6),angle=i*2.4,tilt=(dry?.53:1.18)-ring*.38+.12*Math.sin(i*7);
  const length=(dry?.21:.26)-ring*.025+.02*Math.cos(i*4);
  const color=dry?[straw,palette.ochre,palette.olive][i%3]:[sageShade,sageBlue,0x9cb19a][ring];
  const leaf=part(g,blade,Math.sin(angle)*.034,0,Math.cos(angle)*.034,dry?.022:.075,length,dry?.011:.036,color);
  leaf.rotation.set(tilt,angle,0,'YXZ');
 }
}
export function pricklyPear(g:T.Group){
 // Pads grow in offset fans. The new ones carry buds at their upper margins.
 for(const [x,y,z,lean,turn,size] of [[0,.145,0,.08,.15,1],[-.115,.318,.012,.63,-.2,.84],[.105,.36,-.01,-.39,.38,.94],[.178,.535,-.027,-.23,.08,.62],[-.044,.473,.037,-.49,-.48,.58]]){
  const fan=new T.Group();fan.position.set(x,y,z);fan.rotation.set(0,turn,lean,'YXZ');fan.scale.setScalar(size);g.add(fan);
  oval(fan,0,0,0,.104,.166,.046,y<.3?palette.leaf:y<.4?palette.sage:palette.olive);
  for(const side of [-1,1])for(const dx of [-1,0,1]){
   part(fan,rock,dx*.053,dx?.045:-.051,side*(dx?.037:.043),.009,.012,.006,palette.cream);
  }
  if(y>.3)for(const side of [-1,1]){
   oval(fan,side*.044,.154,0,.029,.041,.028,side===1?palette.ochre:0xc8693a).rotation.z=-side*.39;
  }
 }
}
export type Point3=[number,number,number];
export function branch(g:T.Group,a:Point3,b:Point3,r:number,color:Swatch){
 const delta=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
 const stem=part(g,twig,a[0]+delta.x/2,a[1]+delta.y/2,a[2]+delta.z/2,r,delta.length()+r*.45,r,color);
 stem.quaternion.setFromUnitVectors(upAxis,delta.normalize());
}
export function creosote(g:T.Group,crown=g){
 const crook:Point3=[-.059,.171,.008],fork:Point3=[.017,.302,-.032];
 branch(g,[0,-.02,0],crook,.052,mesquite);branch(g,crook,fork,.039,timber);
 // Leave open windows between the forks rather than making a solid canopy.
 for(const [i,[x,y,z]] of [[-.255,.401,.083],[.232,.455,.096],[-.143,.52,-.177],[.112,.58,-.115],[-.037,.485,.197]].entries()){
  const elbow:Point3=[x*.79,y-.13,z*.54],tip:Point3=[x,y,z];
  branch(crown,i===0&&crown===g?crook:fork,elbow,.026,mesquite);branch(crown,elbow,tip,.019,timber);
  branch(crown,elbow,[x*.64,y-.04,z+.048],.013,timber);
  for(let j=0;j<7;j++){
   const a=j*2.4+i,offset=j===0?0:.067;
   const leaf=part(crown,rock,x+Math.sin(a)*offset,y+.025*Math.cos(j*4),z+Math.cos(a)*offset,.049,.034,.077,[palette.sage,palette.olive,palette.leaf][(i+j)%3]);
   leaf.rotation.set(-.34,a,.16,'YXZ');
  }
 }
}
const flora=['agave','grass','pear','scrub'] as const;
export function plant(g:T.Object3D,x:number,y:number,z:number,s:number,species?:typeof flora[number]){
 // Pots and courtyard beds need compact foliage below the walking surface.
 const kind=species??(s<=.16?'agave':flora[Math.abs(Math.round(x*17+z*23))%flora.length]);
 const base=new T.Group();base.position.set(x,y,z);base.scale.setScalar(s);g.add(base);
 if(kind==='scrub')creosote(base);
 else if(kind==='pear')pricklyPear(base);
 else rosette(base,kind==='grass');
 return base;
}

function brushLayers(){
 const base=new T.Group(),crown=new T.Group();
 creosote(base,crown);
 for(let i=0;i<14;i++){
  const a=i*2.4,r=.28+.09*Math.sin(i*4),size=.024+.021*(1+Math.cos(i*3));
  part(base,rock,r*Math.sin(a),.006,r*Math.cos(a),size,size*.59,size*.81,[palette.grout,palette.cream,0xb88b67][i%3]).rotation.y=a;
 }
 plant(base,-.212,-.012,.178,.398,'agave');
 plant(base,.241,-.012,.065,.536,'pear').rotation.y=-.34;
 plant(base,.212,-.012,-.207,.38,'grass');
 plant(base,-.275,-.012,-.146,.34,'grass');
 batch(base);batch(crown);
 return {base,crown};
}
const scrub=brushLayers();
export function brushGrove(p:Pos){
 const group=new T.Group(),base=scrub.base.clone(),crown=scrub.crown.clone();
 base.position.set((tileNoise(p,1)-.5)*.11,0,(tileNoise(p,2)-.5)*.11);
 base.rotation.y=tileNoise(p)*2*Math.PI;
 base.scale.setScalar(.85+.13*tileNoise(p,3));
 // New twigs and leaves grow from the fork, not from the soil.
 const fork=new T.Group();fork.position.set(.017,.302,-.032);crown.position.copy(fork.position).negate();
 fork.add(crown);base.add(fork);group.add(base);
 return {group,update(_wet:boolean,growth:number,sway=0){
  fork.scale.setScalar(.15+.85*growth);fork.rotation.z=sway;
 }};
}
function tiedBrushwood(){
 const g=new T.Group();
 for(let i=0;i<6;i++){
  const y=i<3?0:.034,z=(i%3-1)*.034;
  branch(g,[-.166+i*.005,y,z],[.157-i*.008,y+.006,z+.009*Math.cos(i)],.021,i%2?timber:mesquite);
  if(i>3)branch(g,[.071,y,z],[.149,y+.043,z-.02],.011,timber);
 }
 for(const x of [-.068,.064])part(g,cyl,x,.018,0,.052,.02,.061,straw).rotation.z=Math.PI/2;
 batch(g);g.position.set(.113,.078,.303);g.rotation.y=-.12;g.visible=false;return g;
}
export const brushBundle=tiedBrushwood();
export function brushwoodPost(g:T.Group){
 // A packed apron with a broken sandstone rim. Keep the front clear for stock.
 part(g,cyl,0,.022,0,.474,.052,.46,0xb98259);
 for(let i=0;i<11;i++){
  const a=i*2.4;
  part(g,rock,.425*Math.sin(a),.036,.419*Math.cos(a),.073,.039,.05,i%3?palette.grout:palette.roof).rotation.y=a;
 }
 part(g,twig,-.32,.47,.136,.049,.9,.049,timber);
 for(const y of [.14,.64,.888])part(g,cyl,-.32,y,.136,.046,.033,.046,straw);
 // A low, sloping woven shelter, with a dark selvedge at either end.
 for(const x of [-.305,.304])for(const z of [-.33,.026]){
  const h=.544-z*.28;
  slab(g,x,h/2,z,.032,h,.032,mesquite);
 }
 for(let i=-4;i<=4;i++){
  slab(g,i*.081,.51+.003*i*i,-.152,.083,.023,.47,Math.abs(i)===4?palette.jade:i%2?palette.roof:palette.cream).rotation.x=.28;
 }
 // Exposed end grain on the chopping block and crossed trestle legs.
 part(g,cyl,-.164,.137,-.081,.103,.19,.103,timber);
 part(g,cyl,-.164,.235,-.081,.092,.012,.092,straw);
 for(const x of [.055,.244])for(const side of [-1,1])branch(g,[x,.04,-.119+side*.101],[x,.287,-.119-side*.04],.024,timber);
 slab(g,.15,.25,-.119,.34,.049,.057,mesquite);
 for(const x of [-.056,.247])slab(g,x,.068,.26,.054,.057,.315,timber);
}
export function postPennant(){
 const flag=new T.Group();flag.name='pennant';
 // Give the notched fly a little thickness so it reads from either orbit.
 const shape=new T.Shape();shape.moveTo(0,0);shape.lineTo(.474,-.02);shape.lineTo(.37,-.113);
 shape.lineTo(.47,-.214);shape.lineTo(0,-.194);shape.closePath();
 const cloth=new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false});
 part(flag,cloth,0,0,-.006,1,1,1,0x218681);
 slab(flag,.09,-.1,0,.049,.198,.018,palette.ochre);
 slab(flag,.246,-.104,0,.079,.079,.019,straw).rotation.z=Math.PI/4;
 batch(flag);cloth.dispose();flag.position.set(-.32,.867,.136);flag.rotation.y=.22;
 return flag;
}
function postFrame(){
 const g=new T.Group();
 for(const side of [-1,1]){
  for(const x of [-.4,.4])slab(g,x,.168,side*.4,.048,.336,.048,timber);
  for(const sign of [-1,1]){
   branch(g,[side*.4,.279,sign*.4],[side*.4,.22,0],.014,straw);
   branch(g,[sign*.4,.279,side*.4],[0,.22,side*.4],.014,straw);
  }
 }
 batch(g);return g;
}
export const woodpostFrame=postFrame();

// Shape the soil in tile space. A shared edge keeps its full cross-section;
// exposed edges roll down into the sand. Only 16 edge masks per soil type.
const earthShapes=new Map<number,T.BufferGeometry>();
const soilFinish=(color:number)=>new T.MeshStandardMaterial({color,vertexColors:true,roughness:.96});
const alluvium=soilFinish(0xac593b),looseSoil=soilFinish(0x814d32),parchedSoil=soilFinish(0xc49360);
function earthPatch(bs:Block[],p:Pos,kind:'farm'|'pit'){
 const clay=kind==='pit';
 let mask=clay?16:0;
 FACINGS.forEach(({dx,dz},i)=>{
  const q={x:p.x+dx,y:p.y,z:p.z+dz},other=lookup(bs,q);
  if(other?.kind===kind&&!other.site&&(clay||q.y===elevation(q.x,q.z)))mask|=1<<i;
 });
 const cached=earthShapes.get(mask);if(cached)return cached;
 const geo=new T.PlaneGeometry(1,1,24,18).rotateX(-Math.PI/2),pos=geo.attributes.position,colors:number[]=[];
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),u=2*Math.PI*x,v=2*Math.PI*z;
  const dx=Math.max(0,mask&2?0:x,mask&8?0:-x),dz=Math.max(0,mask&4?0:z,mask&1?0:-z);
  const edge=clay?Math.hypot(dx,dz):Math.hypot(dx**4,dz**4)**.25;
  const rim=T.MathUtils.smoothstep(edge+.035*Math.sin(2*u+3*v),clay?.28:.39,.49);
  const furrow=Math.cos(3*u+.27*Math.sin(v)),vein=Math.cos(2*v+u+.54*Math.cos(2*u+v));
  const profile=clay?.031+.009*Math.sin(2*u+v)+.012*vein:.031+.025*furrow;
  const shade=clay?.86+.19*vein+.11*Math.sin(2*u+v):.82+.29*furrow;
  const highlight=clay?Math.max(0,vein-.75)*1.36:0;
  colors.push(shade+highlight,shade+.53*highlight,shade);
  pos.setY(i,profile*(1-rim)-.02*rim);
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();earthShapes.set(mask,geo);return geo;
}
export function claySeam(bs:Block[],p:Pos){
 const g=new T.Group(),pockets=new T.Group();g.add(pockets);
 const earth=new T.Mesh(earthPatch(bs,p,'pit'),alluvium);earth.receiveShadow=true;g.add(earth);
 pockets.rotation.y=tileNoise(p)*Math.PI*2;
 for(let i=0;i<8;i++){
  const x=(tileNoise(p,i+1)-.5)*.59,z=(tileNoise(p,i+9)-.5)*.55;
  const size=.42+.64*tileNoise(p,i+17),h=.093*size,a=.25+.63*tileNoise(p,i+25);
  part(pockets,rock,x,.031,z,.205*size,h,.109*size,palette.brick).rotation.y=a;
  part(pockets,rock,x,.049,z,.189*size,h,.097*size,i%2?0xc36440:0xdb8150).rotation.y=a;
  if(i%3)part(pockets,rock,x,h+.032,z,.138*size,.012,.021,0xe59b58).rotation.y=a+.18;
 }
 // A coil-built gathering basket with a dark open mouth.
 for(let i=0;i<5;i++)part(pockets,cyl,.27,.048+i*.023,.2,.078+i*.008,.024,.078+i*.008,i%2?0x9b6237:straw);
 part(pockets,cyl,.27,.153,.2,.089,.006,.089,mesquite);
 return g;
}
const dryPlot={soil:mat(0xc49360),leaves:mat(0x9a7a44),tips:mat(0xc4a062)};
function cropLayer(species:number){
 const g=new T.Group();
 for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
  const x=col/3+.018*Math.sin(row*7+col),z=row*.31+.027*Math.cos(col*4+row);
  for(let i=0;i<5;i++){
   const a=i*2.4+row*4+col,dx=Math.sin(a),dz=Math.cos(a);
   if(species===1){
    const h=.12+.049*Math.cos(a*7);
    branch(g,[x,0,z],[x+dx*.069,h,z+dz*.069],.012,0xb49442);
    part(g,rock,x+dx*.075,h+.028,z+dz*.075,.022,.052,.02,0xf0be52).rotation.z=-dx*.24;
   }else{
    const leaf=part(g,blade,x,.004,z,.056,species===0?.079:.094,.026,i%2?0x52733a:0x89a04d);
    leaf.rotation.set(species===0?1.15:.67+.21*Math.sin(a),a,0,'YXZ');
   }
  }
  if(species===0){
   oval(g,x,.073,z,.074,.065,.081,(row+col)%2?palette.ochre:0xca6c24);
   part(g,twig,x,.142,z,.012,.033,.012,palette.leaf);
  }
 }
 batch(g);return g;
}
const crops=[0,1,2].map(cropLayer);
export function farmPlot(bs:Block[],p:Pos){
 const roof=p.y>elevation(p.x,p.z),group=new T.Group();
 const soil=roof?slab(group,0,.033,0,.84,.066,.84,0x75432e):new T.Mesh(earthPatch(bs,p,'farm'),looseSoil);
 if(!roof){soil.receiveShadow=true;group.add(soil);}
 if(roof)for(const side of [-1,1]){
  slab(group,0,.054,side*.433,.93,.108,.068,palette.adobe);
  slab(group,side*.433,.054,0,.068,.108,.8,palette.clay);
 }
 const plants=crops[Math.floor(tileNoise(p)*3)].clone(),moist=soil.material;
 const leaves=plants.children as T.Mesh[],colors=leaves.map(o=>o.material);
 plants.position.set((tileNoise(p,1)-.5)*.036,roof?.066:.045,(tileNoise(p,2)-.5)*.046);
 plants.rotation.y=(tileNoise(p,3)-.5)*.12;group.add(plants);
 return {group,update(wet:boolean,growth:number){
  soil.material=wet?moist:roof?dryPlot.soil:parchedSoil;
  leaves.forEach((o,i)=>o.material=wet?colors[i]:i%2?dryPlot.tips:dryPlot.leaves);
  const width=(roof?.79:.96)*(.51+.49*growth);
  plants.scale.set(width,(wet?1:.6)*(.15+.85*growth),width);
 }};
}
// Shallow overlapping lobes roll into the sand instead of forming a raised box.
export function soilBed(g:T.Group,w:number,d:number,color:number){
 oval(g,0,-.048,0,w,.093,d,color);
 for(const sx of [-1,1])for(const sz of [-1,1]){
  oval(g,sx*w*.52,-.04,sz*d*.49,w*.48,.079,d*.5,color);
 }
 for(let i=0;i<36;i++){
  const a=i*2.4,r=.87+.067*Math.cos(i*3),x=r*Math.sin(a),z=r*Math.cos(a);
  part(g,rock,w*x,.021,d*z,.048,.017,.023,i%3?palette.grout:palette.cream).rotation.y=a;
 }
}
function orchardLayers(){
 const border=new T.Group(),trees=new T.Group();
 const leaf=0x48734a,tip=0x86a854,fig=0xf4aa36,mulch=0x704631;
 soilBed(border,.98,.98,mulch);
 for(let i=0;i<46;i++){
  const a=i*2.4,r=.79*Math.sqrt(i/46);
  part(border,rock,r*Math.sin(a),.041,r*Math.cos(a),.07,.009,.014,i%3?timber:straw).rotation.y=a;
 }
 for(const [x,z,size,turn,palm] of [[-.58,-.53,1.07,.48,0],[.04,-.61,1,-.38,1],[.59,-.4,.98,2.3,0],[-.16,-.03,1.23,.33,0],[-.57,.45,.89,.2,1],[.05,.57,.96,1.45,0],[.57,.33,1.15,2.7,0]]){
  const tree=new T.Group();tree.position.set(x,0,z);tree.scale.setScalar(size);tree.rotation.y=turn;trees.add(tree);
  if(palm){
   part(tree,twig,0,.345,0,.061,.71,.061,timber);
   for(let j=0;j<6;j++)part(tree,cyl,0,.115*j+.092,0,.061-.003*j,.032,.061-.003*j,mesquite);
   for(let j=0;j<12;j++){
    const frond=part(tree,blade,0,.69,0,.083,j<7?.18:.14,.036,j<7?leaf:tip);
    frond.rotation.set(j<7?1.76:.72,j*2.4,0,'YXZ');
   }
   for(const dx of [-.087,.087])oval(tree,dx,.601,.043,.043,.089,.054,fig,0x391500);
   continue;
  }
  part(tree,cyl,-.014,.093,0,.048,.201,.044,mesquite).rotation.z=.18;
  part(tree,cyl,.014,.242,0,.038,.197,.039,mesquite).rotation.z=-.51;
  part(tree,cyl,-.074,.256,-.012,.027,.198,.028,timber).rotation.z=.69;
  part(tree,rock,-.096,.365,-.018,.198,.153,.207,leaf);
  part(tree,rock,.094,.406,.022,.205,.164,.218,leaf);
  part(tree,rock,.017,.52,-.019,.213,.154,.196,tip);
  part(tree,rock,-.084,.443,.111,.173,.114,.156,tip);
  for(const [dx,dy,dz] of [[-.169,.36,.158],[.12,.381,.226],[.22,.433,-.131],[-.078,.488,-.189],[.043,.55,.162]]){
   oval(tree,dx,dy,dz,.041,.053,.041,fig,0x391500);
  }
 }
 batch(border);batch(trees);
 return {border,trees,soil:mat(mulch),leaf:mat(leaf),tip:mat(tip),fig:mat(fig,0x391500)};
}
const grove=orchardLayers();
export function orchardPlot(p:Pos){
 const group=new T.Group(),bed=grove.border.clone(),trees=grove.trees.clone();
 bed.position.set(.5,0,.5);group.add(bed);
 trees.position.set((tileNoise(p,1)-.5)*.043,.026,(tileNoise(p,2)-.5)*.043);
 bed.add(trees);
 const layer=(g:T.Group,m:T.Material)=>g.children.find(o=>o instanceof T.Mesh&&o.material===m) as T.Mesh;
 const soil=layer(bed,grove.soil),leaves=layer(trees,grove.leaf),tips=layer(trees,grove.tip),fruit=layer(trees,grove.fig);
 return {group,update(wet:boolean,growth:number){
  soil.material=wet?grove.soil:dryPlot.soil;
  leaves.material=wet?grove.leaf:dryPlot.leaves;
  tips.material=wet?grove.tip:dryPlot.tips;
  trees.scale.y=.63+.37*growth;
  fruit.visible=growth>=.85;
 }};
}
