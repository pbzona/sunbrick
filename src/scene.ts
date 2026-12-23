import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_POP,AQUEDUCT_CAPACITY,CISTERN_CAPACITY,INTAKE_CAPACITY,activeWeather,day,effectiveStreamFlow,isCrop,isHousing,isPowerNode,isSleepingIndoors,sleepingOccupants,powerNetworks,type SupplyRoute,type WeatherEvent,type Agent,type Good,type World } from './economy';
import { canyonStream, canyonSurface, channel, groundHeight, pebbleMesh, sandstone, terraceMesh } from './terrain';
import { getMapDef,inBounds,isRiverTile,isStreamBank,landCells,MAX_TERRAIN,WATER_LEVEL } from './land';
import { trailCheck,type TrailMap } from './trails';
import { W,H,MIN,MAX,MAX_CANTILEVER,maxBuildLevel,SURFACE,baseCells,blockBounds,blockSize,occupiedCells,roofCells,isVisibleAtCutaway,cutawayPickable,elevation,ground,aqueductConnections,AQUEDUCT_IRRIGATION_RANGE,aqueductDownstream,previewAqueductFlow,GATHER_RANGE,gatherPostTargets,IRRIGATION_RANGE,isIrrigatedTile,COOLING_RANGE,isCooledTile,PHASES, SUN_SENSITIVE_KINDS, solarSensorFor, META, lookup, lit, type Block,type Pos,type Tool, key, FACINGS, TREADS, landings, sampleWalk, walkPoint, hasDirectionalEntrance, entranceTile, walkable, orientation, isBuild, validation, type Facing } from './sim';
const CX=(W-1)/2,CZ=(H-1)/2;
// Cover the complete building envelope from every sun direction and orbit.
const mapRadius=Math.hypot(W,H)/2,shadowRadius=Math.ceil(Math.hypot(mapRadius,(MAX+1-MIN)/2))+2;
// At shallow tilt, a phone in overview sees over 400 tiles of foreground.
const cameraRadius=640,fogNear=cameraRadius+mapRadius,fogFar=fogNear+70;
// Tint targets for daylight and dusk, with horizon colors ordered by phase.
const weatherLight={
 cold:{sun:[0xbad9ff,0x91bcff],sky:[0xa5c6ef,0x829fd3],haze:[0x9caec1,0xb2c9dd,0xacb5c4,0x455d80],direct:-.09,ambient:.04},
 drought:{sun:[0xffcc72,0xe1b7a2],sky:[0xffc184,0xc59e96],haze:[0xd59569,0xefbc78,0xe28c52,0x915e56],direct:.18,ambient:-.06},
 heatwave:{sun:[0xffe9a4,0xf9b496],sky:[0xffda98,0xd5a392],haze:[0xe6ac76,0xffda95,0xffb667,0x9e6259],direct:.48,ambient:-.10},
 sandstorm:{sun:[0xe4a963,0xc89778],sky:[0xe5b37b,0xb59279],haze:[0xbd895e,0xe0b47a,0xcf914f,0x895d47],direct:-.65,ambient:-.12},
};
export const height=(kind:Block['kind'])=>(({windcatcher:3.15,windmill:3.1,shaft:.48,mill:.92,pump:1.95,charburner:.78,mirror:.87,intake:.82,aqueduct:.62,cistern:.78,rack:.35,farm:.25,orchard:.95,pit:.27,brush:.71,woodpost:.92,deck:1,awning:.8} as Partial<Record<Block['kind'],number>>)[kind]??blockSize(kind)[1]);
// Matte earth is the default. Fired glaze, planed timber and worked metal
// carry their own finish so the same swatch also works on cargo and trim.
type Finish={color:number;roughness:number;metalness:number};
type Swatch=number|Finish;
const ceramic=(color:number):Finish=>({color,roughness:.48,metalness:0});
const wood=(color:number):Finish=>({color,roughness:.92,metalness:0});
const metal=(color:number):Finish=>({color,roughness:.44,metalness:.42});
const timber=wood(0x7b583f),mesquite=wood(0x5c402e),brass=metal(0xd5a055),bronze=metal(0x9e633e);
const palette={
 cream:sandstone.pale,roof:sandstone.sand,grout:sandstone.ochre,
 clay:0xc9835c,adobe:0xb46748,brick:0x934d38,dark:0x382923,
 teal:ceramic(0x477a72),jade:ceramic(0x386968),turquoise:ceramic(0x5d978c),
 cobalt:ceramic(0x3a6e8c),indigo:ceramic(0x2f627d),water:ceramic(0x49989e),
 sage:0x738252,leaf:0x5e6e44,olive:0x8e9865,ochre:0xd69a4e,
};
const loads:Record<Good,Swatch>={clay:palette.clay,green:palette.cream,fuel:timber,charcoal:0x343231,
 brick:0xb95539,glazed:palette.cobalt,food:0x9cab55,water:palette.water};
const matlib=new Map<string,T.MeshStandardMaterial>();
const box=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(1,12,8), cyl=new T.CylinderGeometry(1,1,1,12), rock=new T.DodecahedronGeometry(1,0);
function mat(swatch:Swatch,emissive=0){
 const {color,roughness,metalness}=typeof swatch==='number'?{color:swatch,roughness:.9,metalness:0}:swatch;
 const key=`${color}/${roughness}/${metalness}/${emissive}`;
 let material=matlib.get(key);
 if(!material){
  material=new T.MeshStandardMaterial({color,roughness,metalness,emissive});
  matlib.set(key,material);
 }
 return material;
}
function part(g:T.Object3D,geo:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,c:Swatch,e=0){const o=new T.Mesh(geo,mat(c,e));o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;}
const slab=(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:Swatch,e=0)=>part(g,box,x,y,z,w,h,d,c,e);
const oval=(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:Swatch,e=0)=>part(g,sphere,x,y,z,w,h,d,c,e);
const jar=(g:T.Object3D,x:number,y:number,z:number,s:number,c:Swatch=palette.adobe)=>{oval(g,x,y+s*.51,z,s*.36,s*.52,s*.36,c);part(g,cyl,x,y+s*.93,z,s*.22,s*.12,s*.22,mesquite);part(g,cyl,x,y+s*.992,z,s*.15,.012,s*.15,palette.dark);};
let seed=190;
function rng(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
// A folded, pointed leaf with its pivot at the root. Both rosettes and dry
// grasses use this shape, but with different widths, fans and growth angles.
const blade=new T.OctahedronGeometry(1).translate(0,1,0);
const twig=new T.CylinderGeometry(.63,1,1,7),upAxis=new T.Vector3(0,1,0);
const sageBlue=0x73988b,sageShade=0x497669,straw=0xd6ae67;
function rosette(g:T.Group,dry=false){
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
function pricklyPear(g:T.Group){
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
type Point3=[number,number,number];
function branch(g:T.Group,a:Point3,b:Point3,r:number,color:Swatch){
 const delta=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
 const stem=part(g,twig,a[0]+delta.x/2,a[1]+delta.y/2,a[2]+delta.z/2,r,delta.length()+r*.45,r,color);
 stem.quaternion.setFromUnitVectors(upAxis,delta.normalize());
}
function creosote(g:T.Group,crown=g){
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
function plant(g:T.Object3D,x:number,y:number,z:number,s:number,species?:typeof flora[number]){
 // Pots and courtyard beds need compact foliage below the walking surface.
 const kind=species??(s<=.16?'agave':flora[Math.abs(Math.round(x*17+z*23))%flora.length]);
 const base=new T.Group();base.position.set(x,y,z);base.scale.setScalar(s);g.add(base);
 if(kind==='scrub')creosote(base);
 else if(kind==='pear')pricklyPear(base);
 else rosette(base,kind==='grass');
 return base;
}
// Local variation must not advance the canyon scenery's random stream.
function tileNoise({x,z}:Pos,salt=0){
 const n=Math.sin(12.9898*x+78.233*z+37.719*salt)*43758.5453;
 return n-Math.floor(n);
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
function brushGrove(p:Pos){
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
const brushBundle=tiedBrushwood();
function brushwoodPost(g:T.Group){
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
function postPennant(){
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
const woodpostFrame=postFrame();
// Bake once per kind and doorway state. Clones share geometry and materials,
// just like completed buildings; only the parent turns around the build anchor.
const planFrames=new Map<string,T.Group>();
function planFrame(bs:Block[],b:Block){
 if(b.kind==='woodpost')return woodpostFrame.clone();
 const door=hasDirectionalEntrance(b.kind)?entranceTile(b):null;
 const blocked=door&&!walkable(bs,door),id=`${b.kind}/${blocked}`;
 const cached=planFrames.get(id);if(cached)return cached.clone();
 const g=new T.Group(),[w,h,d]=blockSize(b.kind),cx=(w-1)/2,cz=(d-1)/2;
 const left=-.44,right=w-.56,front=d-.56,rope=0xefbd80;
 const accent=blocked?0xd96350:0x238c83;
 function inlay(x:number,z:number,sign=1){
  slab(g,x,.036,z,.68,.068,.51,palette.cream).castShadow=false;
  for(const side of [-1,1]){
   const arm=slab(g,x+side*.124,.079,z,.351,.024,.119,accent,blocked?0x491712:0x073731);
   arm.rotation.y=sign*side*.65;arm.castShadow=false;
  }
 }
 for(const x of [left,right])for(const z of [left,front])slab(g,x,h/2,z,.049,h,.049,0x724d38);
 for(let level=1;level<=h;level++){
  for(const x of [left,right])slab(g,x,level-.07,cz,.03,.03,d-.12,rope);
  slab(g,cx,level-.07,left,w-.12,.03,.03,rope);
  if(!door)slab(g,cx,level-.07,front,w-.12,.03,.03,rope);
 }
 if(door){
  // Project the exact approach tile into scaffold space, not the middle
  // of the facade: even-width buildings have an off-center doorway.
  const {minX,maxX,minZ,maxZ}=blockBounds(b),{dx,dz}=FACINGS[orientation(b)];
  const u=door.x-(minX+maxX)/2,v=door.z-(minZ+maxZ)/2;
  const x=cx+u*dz-v*dx,z=cz+u*dx+v*dz;
  for(const side of [-1,1]){
   const post=x+side*.317,end=side<0?left:right;
   slab(g,post,(h+.13)/2,front,.097,h+.13,.106,timber);
   for(let level=1;level<=h;level++)slab(g,(post+end)/2,level-.07,front,Math.abs(post-end),.03,.03,rope);
  }
  slab(g,x,h+.056,front,.847,.112,.143,timber);
  slab(g,x,h+.12,front,.41,.024,.145,accent);
  slab(g,x,.032,front+.082,.56,.064,.413,accent);
  inlay(x,z-.22);
 }
 if(b.kind==='stairs'||b.kind==='aqueduct'||b.kind==='pump'||b.kind==='intake'){
  // The stair model (and thus its parent rotation) climbs toward local -Z.
  inlay(cx,b.kind==='intake'?front-.216:cz,b.kind==='stairs'?-1:1);
 }else for(let i=0;i<3;i++)slab(g,cx-.15+i*.15,.026,cz,.128,.05,.33,0xb78661);
 batch(g);planFrames.set(id,g);return g.clone();
}
function struts(g:T.Object3D,c:Swatch){for(const x of [-.39,.39])for(const z of [-.38,.38])slab(g,x,.43,z,.052,.86,.052,c);}
function bricks(g:T.Group){
 for(const z of [-.392,.392])for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const x=-.324+.215*i+(j%2?.033:0);if(i===3&&j%2)continue;
  if(z>0&&Math.abs(x)<.18&&j<3)continue;
  slab(g,x,.165+.173*j,z,.187,.129,.029,[palette.clay,0xcb8a64,0xc0805d,0xba7351][(i+j*3)%4]);
 }
 for(const x of [-.394,.394])for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  if(i===3&&j%2)continue;
  slab(g,x,.165+.173*j,-.324+.215*i+(j%2?.03:0),.025,.133,.185,[0xbd7653,palette.clay,0xc18963][(i+j)%3]);
 }
}
// The skirt reaches the recessed ground caps; the upper course meets the sill.
function plinth(g:T.Group,w=.94,d=w,x=0,z=0){
 slab(g,x,.024,z,w,.072,d,palette.grout);
 slab(g,x,.08,z,w-.04,.04,d-.04,palette.roof);
}
// A continuous cap and inset trim under a flush walking surface. Tile mosaics
// and the study compass fill the opening without raising the parapet.
function coping(g:T.Group,trim:Swatch,level=1,bays=1,depth=1){
 const x=(bays-1)/2,z=(depth-1)/2,w=bays-.04,d=depth-.04;
 slab(g,x,level-.111,z,w-.03,.082,d-.03,palette.roof);
 slab(g,x,level-.046,z,w,.048,d,trim);
 for(const sign of [-1,1]){
  slab(g,x,level-.011,z+sign*(d-.034)/2,w,.022,.034,palette.cream);
  slab(g,x+sign*(w-.034)/2,level-.011,z,.034,.022,d-.068,palette.cream);
 }
}
// Panels on a square footprint share the front wall's frame, rotated about the center.
function facade(g:T.Group,side:number,bays=2){
 const wall=new T.Group(),center=(bays-1)/2;
 wall.position.set(center,0,center);wall.rotation.y=side*Math.PI/2;g.add(wall);return wall;
}
function shutters(g:T.Group,x:number,z:number,trim:Swatch){
 slab(g,x,.46,z,.256,.327,.031,palette.dark);
 for(const dx of [-.082,0,.082])slab(g,x+dx,.46,z+.022,.041,.327,.028,trim);
 slab(g,x,.282,z+.029,.29,.047,.084,palette.cream);
 slab(g,x,.643,z+.028,.298,.053,.084,timber);
}
function arch(g:T.Group,glow=0){
 slab(g,0,.237,.411,.34,.35,.021,palette.dark,glow);oval(g,0,.406,.424,.17,.164,.013,palette.dark,glow);
 for(const x of [-.194,.194])slab(g,x,.233,.441,.052,.36,.04,palette.cream);
 for(let i=0;i<7;i++){
  const a=(i+.5)*Math.PI/7;
  slab(g,Math.cos(a)*.19,.408+Math.sin(a)*.19,.444,.082,.065,.048,palette.cream).rotation.z=a-Math.PI/2;
 }
 slab(g,0,.08,.442,.43,.044,.10,palette.cream);
}
// Two-storey workshops share a stone footing and a deep, left-bay portal.
function workshop(g:T.Group,kind:'study'|'kiln'|'glazer'){
 const study=kind==='study',glazed=kind==='glazer';
 const {cream:stone,roof:sand,clay,brick,turquoise,cobalt}=palette;
 const trim=study?palette.jade:glazed?cobalt:brick;
 plinth(g,1.96,1.96,.5,.5);
 slab(g,.5,.505,.49,1.8,.838,1.77,study?clay:brick);
 const entry=new T.Group();entry.position.z=.98;entry.scale.set(1.56,1.3,1);g.add(entry);
 arch(entry,study?0:0x351209);
 for(let side=0;side<4;side++){
  const wall=facade(g,side);
  if(study){
   for(const x of side===0?[.33,.67]:[-.52,0,.52])shutters(wall,x,.908,trim);
  }else{
   // Running bond, interrupted at the arch and the courses of glazed tile.
   for(let row=0;row<4;row++)for(let i=0;i<6;i++){
    const x=(i-2.5)*.28+(row%2?1:-1)*.043;
    if(side===0&&x<0)continue;
    slab(wall,x,.2+row*.187,.905,.268,.171,.065,(i+row)%3?palette.adobe:clay);
   }
   if(side===0)for(const x of [.29,.49,.69]){
    slab(wall,x,.478,.944,.102,.23,.019,palette.dark);
    slab(wall,x,.339,.95,.151,.05,.064,stone);
   }
  }
  slab(wall,-.875,.49,.873,.127,.785,.137,study?sand:clay);
  slab(wall,-.875,.177,.873,.188,.166,.19,stone);
  slab(wall,0,.895,.929,1.918,.117,.074,trim);
  for(let i=-4;i<=4;i++){
   if(glazed)slab(wall,i*.201,.893,.971,.182,.086,.018,i%2?stone:turquoise);
   if(study)slab(wall,i*.19,.893,.971,.059,.059,.018,brass).rotation.z=Math.PI/4;
  }
 }
 slab(g,.5,.99,.5,1.96,.084,1.96,sand);
 coping(g,trim,2,2,2);
 if(study)surveyStudy(g);else fireChamber(g,glazed);
}
function surveyStudy(g:T.Group){
 const {jade,cream:stone,roof:sand}=palette;
 // Open gallery around a recessed drafting room. Its arches support the roof.
 slab(g,.5,1.45,.5,1.32,.85,1.32,palette.brick);
 for(let side=0;side<4;side++){
  const wall=facade(g,side);
  for(let i=-1;i<=1;i++){
   const mid=i*.56;
   slab(wall,mid,1.389,.661,.205,.475,.026,palette.dark);
   slab(wall,mid-.28,1.297,.84,.104,.545,.123,sand);
   slab(wall,mid-.28,1.55,.84,.145,.068,.159,stone);
   for(let j=0;j<7;j++){
    const a=(j+.5)*Math.PI/7;
    slab(wall,mid+.277*Math.cos(a),1.54+.277*Math.sin(a),.84,.131,.077,.12,j===3?stone:sand).rotation.z=a-Math.PI/2;
   }
  }
  slab(wall,0,1.133,.853,1.678,.203,.098,sand);
  slab(wall,0,1.234,.864,1.685,.049,.127,jade);
 }
 // Brass sighting rings are mounted on the front parapet, not in the path.
 for(const width of [1,.46])part(g,new T.TorusGeometry(.219,.019,5,20),.5,1.503,1.428,width,1,1,brass).rotation.z=.52;
 slab(g,.5,1.503,1.46,.035,.526,.038,brass).rotation.z=.52;
 part(g,cyl,.5,1.503,1.462,.058,.05,.058,brass).rotation.x=Math.PI/2;
 slab(g,.5,1.983,.5,1.88,.012,1.88,stone);
 part(g,cyl,.5,1.988,.5,.84,.008,.84,brass);
 part(g,cyl,.5,1.991,.5,.777,.008,.777,jade);
 const rose=new T.Shape();rose.moveTo(0,.714);
 for(let i=1;i<16;i++){
  const a=i*Math.PI/8,r=i%2?.213:i%4?.445:.714;
  rose.lineTo(Math.sin(a)*r,Math.cos(a)*r);
 }
 rose.closePath();
 part(g,new T.ShapeGeometry(rose),.5,1.998,.5,1,1,1,stone).rotation.x=-Math.PI/2;
 part(g,cyl,.5,1.997,.5,.134,.006,.134,brass);
 for(const x of [0,1])for(const z of [0,1])part(g,cyl,x,1.997,z,.048,.006,.048,brass);
}
function fireChamber(g:T.Group,glazed:boolean){
 const {cobalt,turquoise,cream:stone,clay,adobe,brick}=palette;
 slab(g,.5,1.165,.5,1.73,.28,1.73,adobe);
 slab(g,.5,1.335,.5,1.66,.085,1.66,glazed?turquoise:brick);
 slab(g,.5,1.605,.5,1.47,.483,1.47,clay);
 slab(g,.5,1.754,.5,1.564,.114,1.564,glazed?cobalt:adobe);
 for(let side=0;side<4;side++){
  const wall=facade(g,side);
  // Corner flues terminate in grates level with the paving.
  slab(wall,-.801,1.46,.801,.259,.846,.259,brick);
  for(const y of [1.205,1.68,1.803])slab(wall,-.801,y,.801,.307,.08,.307,glazed?turquoise:clay);
  for(let i=-3;i<=3;i++){
   if(glazed)slab(wall,i*.178,1.532,.744,.138,.138,.03,i%2?cobalt:turquoise).rotation.z=Math.PI/4;
   else slab(wall,i*.171,1.521,.741,.058,.177,.023,brick);
  }
 }
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const ring=Math.abs(i)+Math.abs(j),x=.5+i*.268,z=.5+j*.268;
  if(ring===6){
   slab(g,x,1.986,z,.254,.016,.254,palette.dark);
   for(const dx of [-.08,0,.08])slab(g,x+dx,1.997,z,.04,.006,.25,bronze);
  }else slab(g,x,1.989,z,.258,.022,.258,glazed?[stone,turquoise,cobalt][ring%3]:[brick,adobe,clay,palette.roof][Math.min(ring,3)]);
 }
}
function terraceHall(g:T.Group){
 const stone=palette.cream,sand=palette.roof,glaze=palette.teal;
 // The left bay owns the entrance. The second bay extends along local +X.
 plinth(g,1.96,.96,.5);
 slab(g,.5,.52,0,1.79,.85,.78,palette.adobe);
 for(const z of [-.392,.392])for(let row=0;row<4;row++)for(let j=0;j<8;j++){
  const x=(j-1.5)*.22+.06*(row%2);
  if(z>0&&Math.abs(x)<.22&&row<3)continue;
  slab(g,x,.25+row*.187,z,.209,.165,.036,(row+j)%3?palette.clay:palette.adobe);
 }
 arch(g);
 for(const x of [-.395,.5,1.395])for(const z of [-.395,.395]){
  slab(g,x,.527,z,.109,.84,.105,sand);
  slab(g,x,.206,z,.145,.123,.147,stone);
 }
 for(const x of [.78,1.16]){
  slab(g,x,.49,.419,.215,.346,.03,palette.dark);
  for(const dx of [-.055,.055])slab(g,x+dx,.49,.443,.038,.318,.03,glaze);
  slab(g,x,.304,.436,.256,.049,.078,stone);
 }
 slab(g,.5,.915,0,1.91,.052,.9,glaze);
 slab(g,.5,.974,0,1.96,.092,.96,stone);
 // Recessed gallery with four vaulted bays and open stone balustrades.
 slab(g,.5,1.435,0,1.72,.85,.48,palette.brick);
 for(const x of [-.38,1.38])slab(g,x,1.435,0,.095,.85,.76,palette.clay);
 for(const side of [-1,1]){
  for(const z of [-.146,.146]){
   slab(g,.5+side*.432,1.505,z,.022,.29,.16,palette.dark);
   slab(g,.5+side*.45,1.505,z,.018,.29,.026,glaze);
   slab(g,.5+side*.446,1.34,z,.062,.043,.218,stone);
  }
  const wall=new T.Group();wall.position.x=.5;wall.rotation.y=side===1?0:Math.PI;g.add(wall);
  for(let i=-2;i<=2;i++){
   const x=i*.44;
   slab(wall,x,1.312,.39,.081,.605,.113,sand);
   slab(wall,x,1.59,.39,.116,.071,.149,stone);
   if(i===2)continue;
   const mid=x+.22;
   slab(wall,mid,1.358,.245,.235,.49,.036,palette.dark);
   for(const dx of [-.105,0,.105])slab(wall,mid+dx,1.126,.391,.043,.195,.047,stone);
   for(let j=0;j<7;j++){
    const a=(j+.5)*Math.PI/7;
    slab(wall,mid+.216*Math.cos(a),1.6+.216*Math.sin(a),.39,.108,.068,.118,j===3?stone:sand).rotation.z=a-Math.PI/2;
   }
  }
  slab(wall,0,1.224,.406,1.84,.048,.083,glaze);
 }
 slab(g,.5,1.83,0,1.93,.045,.915,sand);
 coping(g,glaze,2,2);
 for(let i=0;i<6;i++)for(let j=0;j<3;j++){
  slab(g,.5+(i-2.5)*.31,1.989,(j-1)*.30,.3,.022,.29,(i+j)%2?palette.cream:palette.roof);
 }
}
// Both the idle timber frames and the firing slits use the same vent centers.
function clampVents(g:T.Group,litVents:boolean){
 const vents=[];
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,vent=new T.Group();vent.position.set(.06,.18,-.065);vent.rotation.y=a;g.add(vent);
  if(litVents){
   const ember=slab(vent,0,0,.376,.123,.028,.009,0xff9837,0xff5310);
   ember.castShadow=false;ember.visible=false;vents.push(ember);
  }else{
   slab(vent,0,0,.35,.176,.11,.044,palette.dark);
   for(const y of [-.049,.049])slab(vent,0,y,.362,.195,.042,.057,mesquite);
  }
 }
 return vents;
}
function charcoalClamp(g:T.Group){
 slab(g,.5,.023,0,1.93,.07,.929,palette.grout);
 part(g,cyl,.06,.158,-.065,.36,.2,.36,palette.brick);
 const dome=new T.SphereGeometry(1,16,7,0,Math.PI*2,0,Math.PI/2);
 part(g,dome,.06,.248,-.065,.36,.423,.36,palette.adobe);
 for(const [y,r] of [[.263,.369],[.427,.334],[.558,.25]])part(g,cyl,.06,y,-.065,r,.034,r,palette.brick);
 clampVents(g,false);
 for(let i=0;i<3;i++)for(const d of [-.079,.079]){
  const cross=i===1;
  slab(g,.06+(cross?d:0),.65+i*.05,-.065+(cross?0:d),cross?.05:.224,.05,cross?.224:.05,timber);
 }
 part(g,cyl,.06,.684,-.065,.068,.044,.068,palette.dark);
 // Bark and pale cut ends on a crib of stacked mesquite behind the coal pile.
 for(const x of [.69,1.28])slab(g,x,.103,-.211,.078,.09,.462,timber);
 for(let tier=0;tier<3;tier++)for(let i=0;i<4-tier;i++){
  const y=.207+tier*.114,z=-.211+(i-(3-tier)/2)*.132;
  part(g,cyl,.985,y,z,.067,.866,.067,mesquite).rotation.z=Math.PI/2;
  for(const x of [.55,1.42])part(g,cyl,x,y,z,.05,.009,.05,palette.ochre).rotation.z=Math.PI/2;
 }
 for(let tier=0;tier<3;tier++)for(let row=0;row<3-tier;row++)for(let j=0;j<5-tier;j++){
  const lump=part(g,rock,.96+(j-2+tier/2)*.155,.126+tier*.112,.224+(row-1+tier/2)*.138,.103,.091,.092,0x2b2d30);
  lump.rotation.set(j*.46,row+j,.26);
 }
}
// Cached meshes share these shapes across rebuilds; only stored heat needs a
// material per building. Vertex alpha keeps the soft edges free of textures.
const ventStone=new T.MeshStandardMaterial({color:0x632c1c,roughness:.96,emissive:0xff621d,emissiveIntensity:0});
function softPlane(detail:number,alpha:(x:number,z:number)=>number){
 const g=new T.PlaneGeometry(1,1,detail,detail).rotateX(-Math.PI/2),p=g.attributes.position;
 const rgba=[];
 for(let i=0;i<p.count;i++)rgba.push(1,1,1,alpha(p.getX(i)*2,p.getZ(i)*2));
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));return g;
}
const fireFalloff=softPlane(14,(x,z)=>Math.max(0,1-x*x-z*z)**2);
const firelight=new T.MeshBasicMaterial({color:0xff6f18,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
const shadePool=softPlane(26,(x,z)=>{
 const edge=T.MathUtils.smoothstep(x**4+z**4,.22,1);
 const flecks=Math.sin(14*x+3*z)*Math.cos(17*z-6*x)+.5*Math.sin(25*x+8*z);
 return (1-edge)*(1-.65*T.MathUtils.smoothstep(flecks,.24,1.15));
});
const dustBand=softPlane(20,(x,z)=>{
 const wisp=z+.17*Math.sin(x*6)+.1*Math.cos(x*11);
 return (1-x*x)**2*(1-T.MathUtils.smoothstep(Math.abs(wisp),0,.72))*(.8+.2*Math.cos(13*x+5*z));
});
const beamShape=new T.CylinderGeometry(.05,.155,1,12,1,true).translate(0,.5,0);
const beamLight=new T.MeshBasicMaterial({color:0xffc04f,transparent:true,opacity:.16,blending:T.AdditiveBlending,depthWrite:false});
function focusSun(m:T.Group,kiln:Block){
 const head=mirrorHead(m);
 for(const angle of [0,Math.PI/2]){
  const glint=oval(head,0,.042,0,.165,.009,.018,0xffd979,0xffa122);
  glint.rotation.y=angle+.3;glint.castShadow=false;
 }
 // Work in the rotated mirror's local frame; its parent is not yet in the scene.
 const beam=new T.Mesh(beamShape,beamLight);
 beam.position.copy(head.position).add(new T.Vector3(0,.055,0).applyQuaternion(head.quaternion));
 const {minX,maxX,minZ,maxZ,maxY}=blockBounds(kiln);
 const aim=m.worldToLocal(new T.Vector3((minX+maxX)/2,maxY,(minZ+maxZ)/2)).sub(beam.position);
 beam.scale.y=aim.length();beam.quaternion.setFromUnitVectors(upAxis,aim.normalize());m.add(beam);
}
function mirrorHead(g:T.Group){
 const head=new T.Group();head.position.y=.61;head.rotation.x=.67;g.add(head);return head;
}
function solarMirror(g:T.Group){
 plinth(g,.62,.6);
 slab(g,0,.138,0,.49,.076,.48,palette.cream);
 part(g,cyl,0,.292,0,.158,.25,.158,palette.roof);
 part(g,cyl,0,.418,0,.19,.074,.19,bronze);
 for(const x of [-.235,.235]){
  slab(g,x*.82,.455,-.062,.06,.226,.079,bronze).rotation.z=-Math.sign(x)*.3;
  part(g,cyl,x,.544,-.062,.059,.099,.059,brass).rotation.z=Math.PI/2;
 }
 // A honeycomb of individually tilted silvered ceramics in brass bezels.
 const head=mirrorHead(g),hex=new T.CylinderGeometry(1,1,1,6);
 for(let i=0;i<7;i++){
  const a=i*Math.PI/3,r=i===6?0:.248,facet=new T.Group();
  facet.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
  facet.rotation.set(-facet.position.z*.52,0,facet.position.x*.52);head.add(facet);
  part(facet,hex,0,-.025,0,.153,.054,.153,bronze);
  part(facet,hex,0,.006,0,.149,.021,.149,brass);
  part(facet,hex,0,.021,0,.132,.012,.132,{color:[0xb8cacc,0xe0e6d8,0x97b4bd][i%3],roughness:.22,metalness:.32});
 }
}
// Bake moving parts about their own axle before placing them on the housing.
function rotor(g:T.Group,parts:T.Group,x:number,y:number,z:number,speed:number){
 batch(parts);parts.position.set(x,y,z);parts.userData.spin=speed;g.add(parts);
}
function spur(g:T.Group,x:number,y:number,z:number,r:number,teeth:number){
 part(g,cyl,x,y,z,r,.058,r,bronze).rotation.x=Math.PI/2;
 for(let i=0;i<teeth;i++){
  const a=i*Math.PI*2/teeth;
  slab(g,x+r*Math.cos(a),y+r*Math.sin(a),z,.054,.04,.063,brass).rotation.z=a;
 }
 for(const dz of [-.031,.031]){
  part(g,cyl,x,y,z+dz,r*.77,.012,r*.77,brass).rotation.x=Math.PI/2;
  part(g,cyl,x,y,z+dz*1.2,r*.35,.02,r*.35,palette.dark).rotation.x=Math.PI/2;
 }
}
function windmill(root:T.Group){
 // Center the tower on all four pads; keep the sails in independent axle space.
 const g=new T.Group();g.position.set(.5,0,.5);g.scale.set(2,1.59,2);root.add(g);
 part(g,cyl,0,.044,0,.49,.112,.49,palette.grout);
 part(g,cyl,0,.14,0,.439,.08,.439,palette.roof);
 part(g,new T.CylinderGeometry(.26,.414,1.46,12),0,.91,0,1,1,1,palette.adobe);
 const entry=new T.Group();entry.position.z=.058;entry.scale.z=.89;g.add(entry);
 arch(entry);
 slab(g,0,.148,.46,.348,.148,.026,palette.dark);
 for(const [y,r] of [[.77,.371],[1.48,.292]])part(g,cyl,0,y,0,r,.056,r,palette.cream);
 for(let i=0;i<6;i++){
  const wall=new T.Group();wall.rotation.y=(i+.5)*Math.PI/3;g.add(wall);
  slab(wall,0,1.115,.321,.086,.244,.024,palette.dark).rotation.x=-.105;
  slab(wall,0,.991,.342,.133,.038,.043,palette.grout);
 }
 part(g,cyl,0,1.56,0,.306,.112,.306,palette.teal);
 part(g,cyl,0,1.647,0,.365,.073,.365,timber);
 part(g,new T.CylinderGeometry(.095,.371,.23,12),0,1.795,0,1,1,1,palette.brick);
 part(g,cyl,0,1.93,0,.091,.04,.091,brass);
 part(g,cyl,0,1.34,.335,.065,.216,.065,timber).rotation.x=Math.PI/2;
 const sails=new T.Group();
 for(let i=0;i<4;i++){
  const blade=new T.Group();blade.rotation.z=Math.PI*(i*.5+.2);sails.add(blade);
  slab(blade,0,.32,0,.036,.64,.038,timber);
  for(let j=0;j<4;j++){
   const width=.094+j*.03;
   slab(blade,width/2,.222+j*.112,0,width,.108,.016,j===3?palette.ochre:palette.cream);
   slab(blade,width/2,.275+j*.112,.009,width+.028,.014,.021,bronze);
  }
 }
 part(sails,cyl,0,0,.01,.102,.071,.102,brass).rotation.x=Math.PI/2;
 part(sails,cyl,0,0,.053,.047,.022,.047,palette.dark).rotation.x=Math.PI/2;
 rotor(root,sails,.5,1.34*g.scale.y,1.37,-.72);
 sails.scale.setScalar(1.45);
}
function driveShaft(g:T.Group){
 const axle=new T.Group();
 part(axle,cyl,0,0,0,.065,.99,.065,timber).rotation.x=Math.PI/2;
 for(const side of [-1,1]){
  const z=side*.316;
  plinth(g,.54,.216,0,z);
  slab(g,0,.161,z,.334,.154,.146,timber);
  part(g,cyl,0,.278,z,.124,.144,.124,bronze).rotation.x=Math.PI/2;
  part(g,cyl,0,.278,z,.091,.162,.091,brass).rotation.x=Math.PI/2;
  spur(axle,0,0,side*.118,.164,12);
 }
 rotor(g,axle,0,.278,0,1.35);
}
function brickPress(g:T.Group){
 plinth(g,1.92,.87,.5);
 for(const x of [-.255,.255,.745,1.255]){
  slab(g,x,.37,-.084,.12,.53,.45,palette.clay);
  for(const y of [.206,.524])slab(g,x,y,-.084,.14,.047,.48,palette.roof);
 }
 slab(g,.5,.637,-.084,1.706,.112,.51,timber);
 part(g,cyl,.5,.397,-.076,.05,1.8,.05,bronze).rotation.z=Math.PI/2;
 // A single clay hopper feeds paired rams and their sloped mold chutes.
 part(g,new T.CylinderGeometry(.37,.19,.22,4).rotateY(Math.PI/4),.5,.802,-.084,2,1,1,palette.roof);
 slab(g,.5,.912,-.084,.923,.012,.454,palette.brick);
 for(const bay of [0,1]){
  slab(g,bay,.485,.104,.108,.276,.122,bronze);
  slab(g,bay,.347,.108,.38,.068,.278,brass);
  slab(g,bay,.156,.259,.482,.062,.46,timber).rotation.x=.12;
  for(const x of [-.105,.105])slab(g,bay+x,.206,.302,.17,.061,.281,loads.green).rotation.x=.12;
 }
 for(const side of [-1,1]){
  const wheel=new T.Group();
  part(wheel,new T.TorusGeometry(.22,.036,6,24),0,0,0,1,1,1,timber);
  for(let i=0;i<3;i++)slab(wheel,0,0,0,.422,.033,.041,timber).rotation.z=i*Math.PI/3;
  spur(wheel,0,0,0,.111,10);
  rotor(g,wheel,.5+side*.89,.397,-.076,.92*side);wheel.rotation.y=side*Math.PI/2;
  const pinion=new T.Group();spur(pinion,0,0,0,.074,7);
  rotor(g,pinion,.5+side*.906,.251,-.222,-.92*side*10/7);pinion.rotation.y=side*Math.PI/2;
 }
}
function waterPump(g:T.Group){
 const glaze=palette.teal,lip=palette.turquoise;
 plinth(g,.91,.84);
 slab(g,0,.122,0,.86,.059,.8,palette.roof);
 slab(g,-.085,.154,0,.644,.018,.39,glaze);
 // Paired masonry bearings carry the wheel between them on a local Z axle.
 for(const z of [-.244,.244]){
  slab(g,-.085,.265,z,.325,.244,.123,palette.clay);
  slab(g,-.085,.425,z,.202,.225,.117,palette.grout);
  slab(g,-.085,.548,z,.27,.055,.163,palette.cream);
  part(g,cyl,-.085,.485,z,.086,.204,.086,bronze).rotation.x=Math.PI/2;
 }
 const wheel=new T.Group(),rim=new T.TorusGeometry(.236,.025,6,24);
 for(const z of [-.101,.101]){
  part(wheel,rim,0,0,z,1,1,1,timber);
  for(let i=0;i<4;i++)slab(wheel,0,0,z,.474,.034,.035,bronze).rotation.z=i*Math.PI/4;
 }
 for(let i=0;i<8;i++){
  const bucket=new T.Group();bucket.rotation.z=i*Math.PI/4;wheel.add(bucket);
  slab(bucket,0,.264,0,.135,.063,.232,timber);
  slab(bucket,0,.297,0,.136,.012,.234,brass);
  slab(bucket,0,.305,0,.096,.006,.183,palette.dark);
 }
 part(wheel,cyl,0,0,0,.052,.735,.052,timber).rotation.x=Math.PI/2;
 spur(wheel,0,0,.365,.111,10);
 rotor(g,wheel,-.085,.485,0,.76);
 const drive=new T.Group();spur(drive,0,0,0,.092,8);
 part(g,cyl,-.085,.258,.33,.052,.136,.052,timber).rotation.x=Math.PI/2;
 rotor(g,drive,-.085,.258,.365,-.76*10/8);
 // Brass collars and an open glazed elbow mark the +Z discharge edge.
 slab(g,.323,.959,-.136,.19,1.616,.287,palette.clay);
 for(const y of [.399,1.029,1.67]){
  slab(g,.323,y,-.122,.25,.094,.375,palette.cream);
  slab(g,.323,y,.119,.081,.058,.232,bronze);
 }
 slab(g,.323,1.78,-.136,.257,.069,.361,glaze);
 part(g,cyl,.323,1,.218,.092,1.7,.092,glaze);
 for(const y of [.196,.399,1.029,1.67])part(g,cyl,.323,y,.218,.108,.075,.108,brass);
 oval(g,.323,1.848,.218,.099,.099,.099,glaze);
 part(g,cyl,.323,1.848,.348,.093,.258,.093,glaze).rotation.x=Math.PI/2;
 part(g,cyl,.323,1.848,.462,.102,.058,.102,lip).rotation.x=Math.PI/2;
 part(g,cyl,.323,1.848,.493,.067,.006,.067,palette.dark).rotation.x=Math.PI/2;
}
function courtyardHome(g:T.Group){
 const {cream:stone,teal:glaze,roof:sand,clay}=palette;
 plinth(g,2.96,2.96,1,1);
 // Wrap an actual sunken patio, with the approach in the middle of the third row.
 const entry=new T.Group();entry.position.set(1,0,2);entry.scale.set(1.42,1.13,1);g.add(entry);arch(entry);
 for(let i=0;i<4;i++){
  const wall=facade(g,i,3);
  slab(wall,-.4,.46,.99,1.98,.78,.8,clay);
  for(const x of [-1.35,-.455,.455]){
   slab(wall,x,.465,1.384,.117,.77,.105,sand);
   slab(wall,x,.157,1.384,.154,.153,.131,stone);
  }
  for(const x of [-1.087,-.725,.725,1.087])shutters(wall,x,1.396,glaze);
  if(i!==0)for(const x of [-.178,.178])shutters(wall,x,1.396,glaze);
  slab(wall,0,.748,1.407,2.83,.057,.066,glaze);
  slab(wall,0,.816,1.409,2.842,.077,.092,stone);
  // Pinwheel corners: each wing owns one corner, with no coplanar overlaps.
  slab(wall,-.44,.909,1.03,2.06,.142,.88,palette.brick);
  slab(wall,-.043,.99,1.427,2.854,.02,.086,stone);
  for(let j=0;j<7;j++)for(let k=0;k<3;k++){
   const x=-1.243+j*.282;
   slab(wall,x,.99,.723+k*.264,.272,.02,.254,k===0?glaze:(j+k)%3?sand:clay);
  }
  // Each garden wall is lined with a shaded sage bed.
  slab(wall,0,.5,.49,.69,.17,.172,sand);
  slab(wall,0,.59,.49,.63,.025,.139,palette.brick);
  for(const x of [-.224,0,.224])plant(wall,x,.594,.49,.245,'agave');
 }
 slab(g,1,.38,1,1.18,.11,1.18,0x774438);
 part(g,cyl,1,.501,1,.377,.128,.377,stone);
 part(g,cyl,1,.573,1,.325,.02,.325,palette.water,0x072529);
 part(g,cyl,1,.641,1,.071,.139,.071,glaze);
 part(g,cyl,1,.728,1,.163,.054,.163,stone);
 part(g,cyl,1,.757,1,.139,.011,.139,palette.turquoise);
 oval(g,1,.799,1,.041,.073,.041,0x9fcbbb);
 for(const dx of [-.51,-.307,.307,.51])slab(g,1+dx,.968,1,.033,.056,1.18,timber);
 for(const z of [.5,1.5])slab(g,1,.917,z,1.18,.046,.055,mesquite);
 const glass=new T.Mesh(box,new T.MeshStandardMaterial({color:0xb5d5cb,roughness:.42,transparent:true,opacity:.12,depthWrite:false}));
 glass.position.set(1,.998,1);glass.scale.set(1.18,.004,1.18);g.add(glass);
}
function windcatcher(g:T.Group){
 const stone=palette.cream,glaze=palette.jade;
 plinth(g,.934);
 slab(g,0,.158,0,.849,.116,.849,stone);
 slab(g,0,.274,0,.706,.118,.706,palette.clay);
 slab(g,0,1.043,0,.604,1.471,.604,palette.clay);
 slab(g,0,1.758,0,.745,.103,.745,stone);
 slab(g,0,1.834,0,.691,.054,.691,glaze);
 slab(g,0,2.401,0,.538,1.103,.538,palette.dark);
 for(let i=0;i<4;i++){
  const face=new T.Group();face.rotation.y=i*Math.PI/2;g.add(face);
  for(const x of [-.256,.256])slab(face,x,1.016,.305,.083,1.381,.07,palette.roof);
  for(const y of [.675,1.36])for(const sign of [-1,1])slab(face,0,y,.322,.042,.82,.041,timber).rotation.z=sign*.62;
  slab(face,0,1.017,.316,.588,.052,.07,glaze);
  slab(face,-.29,2.397,.29,.094,1.1,.094,stone);
  for(const x of [-.085,.085])slab(face,x,2.395,.307,.047,1.09,.07,palette.roof);
  for(let j=0;j<7;j++)slab(face,0,1.992+j*.135,.28,.506,.028,.055,timber).rotation.x=.32;
  slab(face,0,2.932,.33,.739,.052,.07,timber);
 }
 slab(g,0,2.982,0,.788,.065,.788,glaze);
 // The sloped glazed hood opens toward local +Z, even in rotated previews.
 slab(g,0,3.042,.211,.572,.081,.128,palette.dark);
 for(const x of [-.311,.311])slab(g,x,3.025,.187,.063,.089,.32,stone).rotation.x=-.16;
 slab(g,0,3.059,.025,.776,.049,.807,palette.turquoise).rotation.x=-.16;
 slab(g,0,3.116,.417,.806,.068,.063,glaze);
}
function storehouse(g:T.Group,civic:boolean){
 const {cream:stone,jade:glaze,ochre,roof:sand}=palette;
 plinth(g,1.96,1.96,.5,.5);
 // Set the hall back a third of a tile to shelter the cargo apron under the roof.
 slab(g,.5,.468,.355,1.779,.754,1.49,palette.adobe);
 for(const x of [-.384,.5,1.384])for(const z of [-.384,1.377]){
  slab(g,x,.46,z,.124,.79,.124,sand);
  slab(g,x,.164,z,.173,.13,.173,stone);
  slab(g,x,.78,z,.174,.124,.174,stone);
 }
 for(const side of [1,2,3]){
  const wall=facade(g,side);
  for(const x of [-.58,0,.58]){
   if(civic)shutters(wall,x,.896,glaze);
   else{
    slab(wall,x,.562,.899,.317,.133,.034,mesquite);
    for(const dx of [-.086,0,.086])slab(wall,x+dx,.562,.923,.037,.135,.03,timber);
   }
  }
 }
 for(const x of civic?[0]:[0,1]){
  const entry=new T.Group();entry.position.set(x,.024,.701);entry.scale.set(1.58,1.117,1);g.add(entry);arch(entry);
  if(x===1)for(let i=-2;i<=2;i++)slab(g,x+i*.097,.324,1.144,.088,.4,.04,timber);
 }
 for(let i=0;i<6;i++)slab(g,-.292+i*.316,.805,.509,.078,.085,1.926,mesquite);
 coping(g,civic?glaze:palette.grout,1,2,2);
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const ring=Math.abs(i)+Math.abs(j);
  const mosaic=ring===0||ring===2?ochre:ring===1||ring===3?glaze:stone;
  slab(g,.5+i*.268,.989,.5+j*.268,.258,.022,.258,civic?mosaic:(i===0?palette.teal:(i+j)%2?sand:0xd4aa7c));
 }
 if(civic){
  // Striped canopy with a brass sun medallion on the valance.
  for(let i=0;i<11;i++){
   const x=.5+(i-5)*.169,cloth=i%3===0?ochre:glaze;
   slab(g,x,.749,1.296,.169,.049,.38,cloth).rotation.x=.195;
   slab(g,x,.674,1.475,.169,.096,.028,cloth);
  }
  slab(g,0,.67,1.482,.116,.116,.022,stone).rotation.z=Math.PI/4;
  part(g,cyl,0,.67,1.493,.041,.013,.041,brass).rotation.x=Math.PI/2;
  for(const x of [-.311,.336]){
   jar(g,x,.101,1.225,.274,x<0?glaze:palette.brick);
   part(g,cyl,x,.262,1.225,.101,.038,.101,stone);
  }
  for(const x of [.717,.995]){
   slab(g,x,.224,1.268,.247,.245,.25,timber);
   for(const dx of [-.095,.095])slab(g,x+dx,.224,1.399,.03,.25,.035,mesquite);
   slab(g,x,.224,1.399,.03,.275,.031,sand).rotation.z=.73;
  }
 }
}
function nursery(g:T.Group){
 const {teal,turquoise,cream:stone}=palette;
 plinth(g,1.96,.96,.5);
 slab(g,.5,.476,-.033,1.78,.76,.712,palette.clay);
 const entry=new T.Group();entry.position.z=-.064;entry.scale.set(1.35,1.11,1);g.add(entry);arch(entry);
 for(const x of [-.378,.453,1.378]){
  slab(g,x,.46,.399,.091,.761,.098,stone);
  slab(g,x,.184,.399,.135,.164,.14,palette.roof);
 }
 for(const x of [.748,1.079])shutters(g,x,.333,turquoise);
 for(const x of [-.134,.283,.717,1.134]){
  const back=new T.Group();back.position.x=x;back.rotation.y=Math.PI;g.add(back);shutters(back,0,.398,teal);
 }
 for(let i=0;i<11;i++)slab(g,.5+(i-5)*.17,.736,.4,.17,.084,.172,i%2?stone:turquoise).rotation.x=.24;
 slab(g,.5,.814,.416,1.894,.07,.12,teal);
 coping(g,teal,1,2);
 for(let i=0;i<6;i++)for(let j=-1;j<=1;j++){
  slab(g,.5+(i-2.5)*.314,.989,j*.299,.302,.022,.289,j===0?stone:i%2?teal:turquoise);
 }
}

const walled=(kind:Block['kind'])=>hasDirectionalEntrance(kind)||kind==='heat';
function vigas(g:T.Group,kind:Block['kind']){
 const [w,,d]=blockSize(kind);
 for(const x of [-.437,w-.563])for(let bay=0;bay<d;bay++)for(const z of [-.25,0,.25]){
  const y=kind==='glazer'||kind==='study'?.661:.793;
  part(g,cyl,x,y,bay+z,.031,.114,.031,mesquite).rotation.z=Math.PI/2;
 }
}
function plaster(g:T.Group,b:Block){
 // Seven sun-baked shades share the material cache; never recolor a prototype.
 const tint=1+.01*(Math.floor(tileNoise(b,b.y+5)*7)-3);
 for(const mesh of g.children)if(mesh instanceof T.Mesh&&(mesh.material===mat(palette.adobe)||mesh.material===mat(palette.clay))){
  mesh.material=mat(mesh.material.color.clone().multiplyScalar(tint).getHex());
 }
}
function wallTie(door:boolean){
 const g=new T.Group();
 if(!door){
  slab(g,0,.027,0,.942,.078,.156,palette.grout);
  slab(g,0,.084,0,.914,.042,.174,palette.roof);
  slab(g,0,.474,0,.875,.776,.244,palette.adobe);
 }
 // Narrow plaster piers leave the center open on a doorway edge.
 for(const x of [-.404,.404])slab(g,x,.474,0,.094,.792,.156,palette.roof);
 slab(g,0,.887,0,.93,.102,.135,palette.roof);
 slab(g,0,.954,0,.958,.058,.074,palette.grout);
 slab(g,0,.99,0,.96,.02,.04,palette.cream);
 batch(g);return g;
}
const ties=[wallTie(false),wallTie(true)];
function joinWalls(objects:T.Group,blocks:Block[],floor:number){
 // Match one storey at a time so a terrace neighbor can meet just the upper
 // gallery and the cutaway can never leave floating second-storey seams.
 const walls=new Map<string,{b:Block,p:Pos}>();
 for(const b of blocks)if(!b.site&&walled(b.kind)){
  for(const p of occupiedCells(b))if(isVisibleAtCutaway(p.y,floor))walls.set(key(p),{b,p});
 }
 for(const {b,p} of walls.values())for(const {dx,dz} of [FACINGS[1],FACINGS[2]]){
  const q={x:p.x+dx,y:p.y,z:p.z+dz},other=walls.get(key(q))?.b;
  if(!other||other===b)continue;
  const door=hasDirectionalEntrance(b.kind)&&key(entranceTile(b))===key(q)||
             hasDirectionalEntrance(other.kind)&&key(entranceTile(other))===key(p);
  const tie=ties[door?1:0].clone();
  tie.position.set(p.x+dx*.5,p.y,p.z+dz*.5);tie.rotation.y=dx*Math.PI/2;objects.add(tie);
 }
}
type ModelKind=Exclude<Block['kind'],'farm'|'orchard'|'brush'|'pit'>|'colonyCenter';
function model(kind:ModelKind){
 const g=new T.Group();
 if(kind==='woodpost'){brushwoodPost(g);return g;}
 if(kind==='windmill'){windmill(g);return g;}
 if(kind==='shaft'){driveShaft(g);return g;}
 if(kind==='mill'){brickPress(g);return g;}
 if(kind==='pump'){waterPump(g);return g;}
 if(kind==='hall'){terraceHall(g);return g;}
 if(kind==='courtyard'){courtyardHome(g);return g;}
 if(kind==='windcatcher'){windcatcher(g);return g;}
 if(kind==='charburner'){charcoalClamp(g);return g;}
 if(kind==='mirror'){solarMirror(g);return g;}
 if(kind==='stairs'){
  const run=1/TREADS;
  for(let i=0;i<TREADS;i++){
   const h=(i+1)/TREADS,z=.5-(i+.5)*run;
   slab(g,0,h/2,z,.76,h,run+.003,i%2?palette.adobe:palette.clay);
   slab(g,0,h-.014,z+.054,.8,.028,.024,palette.cream);
  }
  // High and low sills deliberately use different finishes.
  slab(g,0,.013,.471,.8,.026,.057,palette.roof);
  slab(g,0,.982,-.47,.85,.036,.059,palette.teal);
  for(const x of [-.405,.405]){
   for(let i=0;i<4;i++)slab(g,x,.197+i*.25,.434-i*.25,.045,.245,.045,mesquite);
   const rail=slab(g,x,.657,-.003,.048,.051,1.32,timber);rail.rotation.x=.79;
  }
  return g;
 }
 if(kind==='awning'){
  struts(g,timber);
  for(let i=0;i<7;i++)slab(g,.12*(i-3),.735+Math.abs(i-3)*.011,0,.123,.035,.94,i%2?palette.roof:0xa3a67c);
  for(const x of [-.431,.431])slab(g,x,.765,0,.024,.08,.965,palette.cream);
  slab(g,0,.712,.471,.91,.094,.026,palette.teal);
  for(let i=0;i<5;i++)slab(g,(i-2)*.163,.677,.487,.029,.038,.013,palette.cream);
  return g;
 }
 if(kind==='rack'){
  const yard=new T.Group();yard.position.x=.5;g.add(yard);
  soilBed(yard,.97,.48,0xb67b50);
  for(const x of [-.75,-.25,.25,.75]){
   for(const z of [-.29,.29])slab(yard,x,.071,z,.076,.139,.076,mesquite);
   slab(yard,x,.139,0,.074,.063,.754,mesquite);
  }
  for(let i=0;i<9;i++)slab(yard,0,.19,(i-4)*.09,1.76,.044,.071,i%3?timber:0xa97449);
  for(const x of [-.87,.87])slab(yard,x,.21,0,.037,.064,.805,mesquite);
  return g;
 }
 if(kind==='cistern'){
  const tank=new T.Group();tank.position.set(.5,0,.5);g.add(tank);
  part(tank,cyl,0,.079,0,.98,.18,.98,palette.grout);
  part(tank,cyl,0,.173,0,.81,.018,.81,0x764939);
  // Inner apothem .72; the dodecagonal water surface meets all twelve walls.
  for(let i=0;i<12;i++){
   const panel=new T.Group();panel.rotation.y=(i+.5)*Math.PI/6;tank.add(panel);
   slab(panel,0,.435,.797,.47,.54,.154,i%2?palette.clay:palette.adobe);
   slab(panel,0,.62,.875,.48,.088,.03,palette.teal);
   slab(panel,0,.741,.815,.498,.078,.211,i%3?palette.cream:palette.roof);
   if(i%2===1){
    slab(panel,0,.32,.899,.22,.47,.136,palette.roof);
    slab(panel,0,.565,.898,.24,.072,.151,palette.cream);
    slab(panel,0,.205,.91,.271,.166,.166,palette.grout);
   }
  }
  // Graduated sight glass faces the approach, readable even at low water.
  slab(tank,0,.458,.923,.158,.57,.064,palette.cream);
  slab(tank,0,.458,.957,.096,.534,.012,palette.dark);
  for(let i=1;i<4;i++)slab(tank,.073,.19+i*.133,.967,.054,.016,.009,palette.cream);
  return g;
 }
 if(kind==='intake'){
  plinth(g,1.94,.94,.5);
  slab(g,.5,.091,0,1.355,.04,.86,mesquite);
  for(const x of [-.135,1.135]){
   slab(g,x,.18,0,.09,.20,.86,palette.clay);
   for(let i=-1;i<=1;i++)slab(g,x,.29,i*.28,.105,.055,.272,i?palette.cream:palette.grout);
  }
  for(const z of [-.38,.38]){
   slab(g,.5,.18,z,1.18,.2,.10,palette.brick);
   for(let i=0;i<4;i++)slab(g,.5+(i-1.5)*.295,.29,z,.285,.055,.105,palette.cream);
  }
  for(const x of [-.32,1.32])for(let i=0;i<4;i++)slab(g,x,.115,(i-1.5)*.22,.26,.07,.214,i%2?palette.grout:palette.roof);
  // One cantilever per bank tile, both facing the river (+Z).
  for(const x of [0,1]){
   for(const dx of [-.079,.079]){
    slab(g,x+dx,.505,.36,.058,.414,.07,mesquite);
    slab(g,x+dx,.606,.36,.064,.052,.079,palette.teal);
   }
   part(g,cyl,x,.69,.36,.037,.25,.037,palette.cream).rotation.z=Math.PI/2;
   slab(g,x,.686,.34,.07,.072,1.1,timber).rotation.x=-.18;
   part(g,rock,x,.59,-.18,.098,.097,.118,palette.grout);
   // The dipper hangs 13 cm into live water, clear of the exposed bed in drought.
   part(g,cyl,x,.33,.85,.016,.92,.016,palette.cream);
   part(g,cyl,x,-.24,.85,.105,.22,.105,palette.brick);
   part(g,cyl,x,-.137,.85,.117,.042,.117,palette.teal);
   part(g,cyl,x,-.113,.85,.084,.009,.084,palette.dark);
   part(g,cyl,x,-.303,.85,.109,.028,.109,palette.cream);
  }
  return g;
 }
 if(kind==='pillar'){
  // Fluted sandstone shaft, with stepped shoes and a full-tile bearing plate.
  const course=(y:number,h:number,w:number,c:number)=>slab(g,0,y,0,w,h,w,c);
  plinth(g,.66);
  course(.132,.084,.55,palette.roof);
  course(.204,.06,.45,palette.cream);
  course(.478,.5,.336,palette.clay);
  for(const x of [-.153,.153])for(const z of [-.153,.153])slab(g,x,.478,z,.079,.49,.079,palette.grout);
  for(const y of [.26,.69])course(y,.037,.403,palette.brick);
  course(.747,.074,.47,palette.cream);
  course(.821,.075,.61,palette.clay);
  course(.887,.06,.78,palette.roof);
  course(.958,.084,.996,palette.cream);
  return g;
 }
 if(kind==='bridge'){
  // A shallow stepped arch on each side, clear of the street below.
  for(const side of [-1,1]){
   const x=side*.395;
   slab(g,x,.906,0,.113,.067,1,mesquite);
   for(const end of [-1,1]){
    slab(g,x,.847,end*.348,.134,.058,.304,palette.roof);
    slab(g,x,.802,end*.424,.155,.044,.152,palette.clay);
   }
   for(let i=-1;i<=1;i++)slab(g,side*.461,.966,i/3,.078,.068,.326,palette.brick);
  }
  slab(g,0,.938,0,.88,.064,1,palette.grout);
  for(let i=0;i<4;i++)slab(g,0,.985,(i-1.5)*.25,.844,.03,.243,i%2?palette.cream:palette.roof);
  return g;
 }
 if(kind==='deck'){
  for(const x of [-.32,.32])for(const z of [-.32,.32])slab(g,x,.47,z,.14,.94,.14,timber);
  for(const z of [-.36,.36])slab(g,0,.84,z,.87,.13,.12,mesquite);
  // Batch the canopy separately from the cedar posts for cutaway transparency.
  slab(g,0,.939,0,.96,.082,.95,mesquite);
  for(let i=0;i<5;i++)slab(g,(i-2)*.184,.99,0,.168,.02,.935,i%2?wood(0xc59968):wood(0xb48559));
  return g;
 }
 if(kind==='heat'){
  plinth(g,.93,.91);
  slab(g,0,.48,0,.87,.78,.84,palette.brick);
  for(let y=0;y<5;y++)for(let i=0;i<4;i++)slab(g,(i-1.5)*.205,.105+y*.169,.417,.193,.131,.037,(i+y)%2?palette.adobe:palette.clay);
  coping(g,palette.adobe);
  // Three recessed thermal flues, below the walkable coping. Keep the
  // inserts together through batching so they cost one draw per Sun wall.
  for(const z of [-.38,.38])slab(g,0,.989,z,.88,.022,.12,palette.roof);
  for(const x of [-.37,-.13,.13,.37])slab(g,x,.989,0,Math.abs(x)>.2?.14:.18,.022,.64,palette.roof);
  for(const x of [-.26,0,.26]){
   slab(g,x,.983,0,.08,.01,.64,palette.dark).material=ventStone;
   slab(g,x,.954,.482,.156,.043,.012,palette.brick);
   slab(g,x,.954,.489,.12,.023,.006,palette.dark).material=ventStone;
  }
  for(const y of [.19,.528])slab(g,0,y,.422,.76,.031,.008,palette.dark).material=ventStone;
  return g;
 }
 if(kind==='colonyCenter'||kind==='depot'){storehouse(g,kind==='colonyCenter');return g;}
 if(kind==='study'||kind==='glazer'||kind==='kiln'){workshop(g,kind);return g;}
 if(kind==='nursery'){nursery(g);return g;}
 plinth(g,.92);
 slab(g,0,.48,0,.779,.82,.779,palette.adobe);bricks(g);
 for(const x of [-.42,.42])for(const z of [-.42,.42])slab(g,x,.503,z,.075,.82,.075,palette.roof);
 arch(g);coping(g,palette.grout);
 for(const side of [1,2,3])shutters(facade(g,side,1),0,.415,palette.teal);
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)slab(g,i*.298,.989,j*.298,.288,.022,.288,(i+j)%2?0xcfaa81:palette.roof);
 for(const x of [-.31,0,.31])slab(g,x,.78,0,.052,.052,.952,mesquite);
 return g;
}
// Bake decoration into a handful of meshes. The source primitives stay shared.
function batch(root:T.Group){
 root.updateMatrixWorld(true);
 const groups=new Map<string,{m:T.Material,cast:boolean,geos:T.BufferGeometry[]}>();
 root.traverse(obj=>{
  if(!(obj instanceof T.Mesh)||Array.isArray(obj.material))return;
  const id=`${obj.material.id}/${obj.castShadow}`, g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
  // The baked group is at the world origin when called.
  g.applyMatrix4(obj.matrixWorld);
  const entry=groups.get(id)??{m:obj.material,cast:obj.castShadow,geos:[] as T.BufferGeometry[]};entry.geos.push(g);groups.set(id,entry);
 });
 root.clear();
 for(const {m,cast,geos} of groups.values()){
  const geo=mergeGeometries(geos);geos.forEach(g=>g.dispose());
  if(!geo)continue;
  const o=new T.Mesh(geo,m);o.castShadow=cast;o.receiveShadow=true;root.add(o);
 }
}
// World-aligned channels have just 15 possible opening masks. Bake the dry
// masonry and the independently scaled water once per mask, not per rebuild.
const channels=new Map<number,{stone:T.Group,water:T.Group}>();
function channelModel(open:boolean[]){
 const mask=open.reduce((bits,on,i)=>on?bits|1<<i:bits,0);
 const cached=channels.get(mask);if(cached)return cached;
 const g=new T.Group(),water=new T.Group();
 for(const z of [-.31,.27]){
  plinth(g,.69,.19,0,z);
  slab(g,0,.147,z,.44,.15,.13,palette.roof);
  for(const side of [-1,1])slab(g,side*.235,.18,z,.114,.24,.126,palette.clay).rotation.z=-side*.65;
  slab(g,0,.286,z,.77,.068,.174,palette.cream);
 }
 slab(g,0,.352,0,.7,.08,.7,palette.brick);
 slab(g,0,.398,0,.42,.024,.42,palette.jade);
 slab(water,0,.5,0,.42,1,.42,palette.water,0x06252b).castShadow=false;
 for(const [f,{dx,dz}] of FACINGS.entries()){
  const edge=pivot(g,0,0,0);edge.rotation.y=Math.atan2(dx,dz);
  // A square corner post joins the coping of either neighboring wall.
  slab(edge,.28,.475,.28,.14,.19,.14,palette.clay);
  slab(edge,.28,.595,.28,.14,.05,.14,palette.cream);
  if(!open[f]){
   slab(edge,0,.475,.28,.42,.19,.14,palette.clay);
   slab(edge,0,.595,.28,.42,.05,.14,palette.roof);
   continue;
  }
  slab(edge,0,.352,.425,.7,.08,.15,palette.brick);
  slab(edge,0,.398,.355,.42,.024,.29,palette.jade);
  for(const side of [-1,1]){
   slab(edge,side*.28,.475,.425,.14,.19,.15,palette.clay);
   slab(edge,side*.28,.595,.425,.14,.05,.15,palette.cream);
  }
  slab(water,dx*.355,.5,dz*.355,dx?.29:.42,1,dz?.29:.42,palette.water,0x06252b).castShadow=false;
 }
 batch(g);batch(water);
 const model={stone:g,water};channels.set(mask,model);return model;
}
// The cistern is round and spans two cells: reach over its curved parapet,
// rather than stopping at the square tile boundary. Local +Z faces the tank.
function sluiceModel(){
 const g=new T.Group();
 slab(g,0,.774,.708,.31,.085,.744,palette.cream);
 for(const x of [-.134,.134]){
  slab(g,x,.842,.708,.05,.077,.744,bronze);
  slab(g,x,.646,.451,.068,.21,.108,palette.roof);
 }
 slab(g,0,.778,.339,.355,.097,.056,bronze);
 batch(g);return g;
}
const sluice=sluiceModel();
type Sluice={ribbon:T.Group,tank:string};
function aqueductPiece(bs:Block[],b:Block,level:number){
 const {open,cisternSides}=aqueductConnections(bs,b),model=channelModel(open);
 const group=model.stone.clone(),sluices:Sluice[]=[];
 for(const [f,{dx,dz}] of FACINGS.entries())if(cisternSides[f]){
  const near={x:b.x+dx,y:b.y,z:b.z+dz};
  const same=lookup(bs,near),tank=same?.kind==='cistern'&&!same.site?same:lookup(bs,{...near,y:b.y+1});
  if(!tank||!isVisibleAtCutaway(tank.y,level))continue;
  const rise=tank.y-b.y,edge=pivot(group,0,rise,0);edge.rotation.y=Math.atan2(dx,dz);
  edge.add(sluice.clone());
  const ribbon=pivot(edge,0,0,0);
  slab(ribbon,0,.836,.693,.213,.025,.76,palette.water,0x06252b).castShadow=false;
  slab(ribbon,0,.626-rise/2,.304,.196,.434+rise,.035,palette.water,0x06252b).castShadow=false;
  ribbon.visible=false;sluices.push({ribbon,tank:key(tank)});
 }
 return {group,water:model.water,open,sluices};
}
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
function claySeam(bs:Block[],p:Pos){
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
function farmPlot(bs:Block[],p:Pos){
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
function soilBed(g:T.Group,w:number,d:number,color:number){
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
function orchardPlot(p:Pos){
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
const guides={teal:0x58b9a6,mint:0x96dfbc,ochre:0xf0ba61,coral:0xe7795d,stone:0xffe4b9,ink:0x513831};
const coolingTint=0x559eb5,coolingRim=0x9cd3de;
// Clones share geometry and materials; only the pulse transform changes.
const workRing=new T.Group();workRing.visible=false;workRing.position.y=.078;
for(const [inner,outer,color] of [[.413,.49,0x166967],[.43,.476,0xffda79]]){
 const band=new T.Mesh(new T.RingGeometry(inner,outer,48),new T.MeshBasicMaterial({color,transparent:true,opacity:.94,depthWrite:false,toneMapped:false}));
 band.rotation.x=-Math.PI/2;band.renderOrder=inner>.42?5:4;workRing.add(band);
}
const guideGeometry=(points:number[])=>new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3));
function guideLines(group:T.Group,points:number[],color:number,opacity:number){
 if(!points.length)return;
 const line=new T.LineSegments(guideGeometry(points),new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false}));
 line.renderOrder=3;group.add(line);
}
const solarTints={
 sun:{fill:0xf7b535,rim:0xffdf86},shade:{fill:0x385674,rim:0x92bed1},
 comfort:{fill:0x178c83,rim:0x70ffe0},caution:{fill:0xe2612e,rim:0xffad55},
};
function solarTint(bs:Block[],b:Block,phase:number){
 const exposed=lit(bs,b,phase,solarSensorFor(b.kind));
 if(b.kind==='nursery'||b.kind==='cistern')return exposed?'caution':'comfort';
 return exposed?'sun':'shade';
}
function tileOverlay(group:T.Group,tiles:Pos[],color=0x398c84,rimColor=guides.mint,opacity=.24,rimOpacity=.58){
 if(!tiles.length)return;
 const faces:number[]=[],edges:number[]=[];
 for(const {x,y,z} of tiles){
  const h=y+.058,d=.459;
  const a=[x-d,h,z-d],b=[x-d,h,z+d],c=[x+d,h,z+d],e=[x+d,h,z-d];
  faces.push(...a,...b,...c,...a,...c,...e);
  edges.push(...a,...b,...b,...c,...c,...e,...e,...a);
 }
 const fill=new T.Mesh(guideGeometry(faces),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false}));
 fill.renderOrder=1;group.add(fill);guideLines(group,edges,rimColor,rimOpacity);
}
// The whole rotated footprint gets one rim, not one box per occupied cell.
function footprint(group:T.Group,block:Block,color:number,blocked=false){
 const {minX,maxX,minY,minZ,maxZ}=blockBounds(block),y=minY+.03;
 const left=minX-.515,right=maxX+.515,back=minZ-.515,front=maxZ+.515;
 guideLines(group,[left,y,back,right,y,back,right,y,back,right,y,front,right,y,front,left,y,front,left,y,front,left,y,back],color,.64);
 // Flat triangles give the corners a consistent width on terrain and rooftops.
 for(const outline of [true,false]){
  const points:number[]=[],w=outline?.056:.035,len=outline?.245:.225;
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=sx<0?left:right,z=sz<0?back:front;
   const rect=(a:number,b:number,c:number,d:number)=>{
    const x0=x-a*sx,x1=x-c*sx,z0=z-b*sz,z1=z-d*sz;
    points.push(x0,y,z0,x1,y,z0,x1,y,z1,x0,y,z0,x1,y,z1,x0,y,z1);
   };
   rect(-w,-w,len,w);rect(-w,w,w,len);
  }
  const material=new T.MeshBasicMaterial({color:outline?guides.ink:color,side:T.DoubleSide,transparent:true,opacity:outline?.52:1,depthTest:!blocked,depthWrite:false,toneMapped:false});
  const ticks=new T.Mesh(guideGeometry(points),material);ticks.renderOrder=outline?4:5;group.add(ticks);
 }
}
// Local +Z is the exit direction. A dark keyline keeps the inlaid marker
// legible even on an existing path, under a ghost or at a blocked doorway.
function chevron(group:T.Group,p:Pos,facing:Facing,color:number){
 for(const outline of [true,false]){
  const w=outline?.208:.172,t=outline?.14:.088;
  const shape=new T.Shape();
  shape.moveTo(-w,-.04-t/2);shape.lineTo(0,.09-t/2);shape.lineTo(w,-.04-t/2);
  shape.lineTo(w,-.04+t/2);shape.lineTo(0,.09+t/2);shape.lineTo(-w,-.04+t/2);shape.closePath();
  const mark=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({color:outline?guides.ink:color,transparent:true,opacity:outline?.82:1,depthTest:false,depthWrite:false,toneMapped:false}));
  mark.rotation.x=-Math.PI/2;mark.rotateZ(-facing*Math.PI/2);
  mark.position.set(p.x,p.y+.04,p.z);mark.renderOrder=outline?6:7;group.add(mark);
 }
}
// Local +Z points toward the sun. Start at the edge of the rotated footprint
// so even the largest ghost leaves the incoming ray and shadow easy to see.
function sunRay(group:T.Group,bounds:ReturnType<typeof blockBounds>,sun:NonNullable<typeof PHASES[number]['sun']>){
 const {minX,maxX,minY,minZ,maxZ}=bounds;
 const ray=pivot(group,(minX+maxX)/2,minY+.065,(minZ+maxZ)/2);
 ray.rotation.y=Math.atan2(sun[0],sun[2]);
 const edge=.5*Math.min((maxX-minX+1)/Math.abs(sun[0]),(maxZ-minZ+1)/Math.abs(sun[2]))*Math.hypot(sun[0],sun[2]);
 const mark=(points:number[],color:number,opacity:number,order:number)=>{
  const mesh=new T.Mesh(guideGeometry(points),new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false}));
  mesh.renderOrder=order;ray.add(mesh);
 };
 const tail=-edge-.08;
 mark([-.12,0,tail,.12,0,tail,.035,0,tail-.86,-.12,0,tail,.035,0,tail-.86,-.035,0,tail-.86],0x344e62,.86,6);
 for(const outline of [true,false]){
  const tip=edge+(outline?-.09:-.025),w=outline?.41:.34,t=outline?.26:.17,r=outline?.105:.065;
  const points:number[]=[];
  for(const x of [-w,w])points.push(0,0,tip,x,0,tip+.36,x,0,tip+.36+t,0,0,tip,x,0,tip+.36+t,0,0,tip+t);
  points.push(-r,0,tip+t,r,0,tip+t,r,0,edge+.86,-r,0,tip+t,r,0,edge+.86,-r,0,edge+.86);
  mark(points,outline?guides.ink:0xffc448,outline?.85:1,outline?6:7);
 }
}
function freeOverlay(group:T.Group){
 group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){o.geometry.dispose();if(!Array.isArray(o.material))o.material.dispose();}});
 group.clear();
}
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
function pivot(parent:T.Group,x:number,y:number,z:number){
 const node=new T.Group();node.position.set(x,y,z);parent.add(node);return node;
}
function gecko(index:number){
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
type Gecko=ReturnType<typeof gecko>&{workerId?:number,prevX?:number,prevZ?:number,from?:Pos,previous?:Pos};
// Round only level, perpendicular corners. The two halves share a quadratic
// tangent at the waypoint, including when the simulation advances its route.
function roundCorner(pt:Pos,before:Pos,corner:Pos,after:Pos,t:number){
 if(before.y!==corner.y||after.y!==corner.y)return;
 const dx=before.x-corner.x,dz=before.z-corner.z,ex=after.x-corner.x,ez=after.z-corner.z;
 if(dx*ex+dz*ez!==0||Math.abs(dx)+Math.abs(dz)!==1||Math.abs(ex)+Math.abs(ez)!==1)return;
 const inset=(.2-t)**2/.8;
 pt.x+=(dx+ex)*inset;pt.z+=(dz+ez)*inset;
}
// Rigs stay off-scene. Collect matching parts into one draw per shared shape,
// regardless of population. Capacity includes hidden packs and scarves.
function geckoBatches(scene:T.Scene,prototype:Gecko){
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
function poseGecko(a:Gecko,worker:Agent,time:number,dt:number){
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
export class Scene{
 stream!:ReturnType<typeof canyonStream>;
 routeOverlay=new T.Group();
 private surfaceCache?:{blocks:Block[];tops:number[];spans:Map<number,Pos>};
 private zoneBlocks?:Block[];
 private hearthLight=new T.MeshBasicMaterial({color:0xffb54f,toneMapped:false});
 private hearths=new Map<string,{dark:T.Mesh,glow:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>}>();
 private sectionMaterials=new Map<T.Material,T.Material>();
 private machines=new Map<string,{kind:Block['kind'];rotors:T.Object3D[]}>();
 private lastSpinTime=0;
 private animationTime=0;
 private walkFraction=0;
 private drawGeckos?:ReturnType<typeof geckoBatches>;
 private routeSignature='';
 private terrace!:ReturnType<typeof terraceMesh>;
 private cutHeight=new T.Uniform(Infinity);
 private daylight=new T.Uniform(1);
 private canopy=new T.MeshStandardMaterial({color:0x96d2bf,transparent:true,opacity:.14,depthWrite:false});
 selectedAgentId:number|null=null;
 private agentRing=new T.Mesh(new T.RingGeometry(.33,.394,48),new T.MeshBasicMaterial({color:0x42e3cc,transparent:true,opacity:.94,depthWrite:false,toneMapped:false}));
 scene=new T.Scene(); camera=new T.OrthographicCamera(-7,7,4,-4,.1,cameraRadius*2); renderer:T.WebGLRenderer;
 sun=new T.DirectionalLight(0xffd3a5,2.4); hemi=new T.HemisphereLight(0xffeed8,0x886353,2.04);
 az=-.58; elevation=.66; zoom=.89; target=new T.Vector3(CX,0,CZ); viewWidth=1; viewHeight=1;
 private firstView=true;
 objects=new T.Group(); highlights=new T.Group(); grid=new T.Group(); zone=new T.Group(); trailMesh=new T.Group(); trailGhost=new T.Group(); ghost=new T.Group(); shell=new T.Group(); agents:Gecko[]=[]; settlers=6; blocks:Block[]=[]; terr=new T.Group(); ray=new T.Raycaster();
 overlay=true; level=SURFACE; phase=2; previewId?:string; zoneId=''; trailId=''; lastTrails?:TrailMap; trailBlocks?:Block[]; trailLevel=-99; industry=new Map<string,{kind:Block['kind'];items:T.Object3D[];basin?:T.Group;outlets?:Block[];sluices?:Sluice[];plot?:ReturnType<typeof brushGrove>;vents?:T.MeshStandardMaterial;ring?:T.Group;flag?:T.Object3D}>(); buildingCache=new Map<ModelKind,T.Group>();
 constructor(public host:HTMLElement,public drawLabels:()=>void){
  this.renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.02;
  this.renderer.localClippingEnabled=true;
  this.renderer.domElement.setAttribute('aria-label','3D cliffside colony. Select a building tool and click a tile.');host.prepend(this.renderer.domElement);
  this.scene.add(this.terr,this.objects,this.routeOverlay,this.highlights,this.grid,this.zone,this.trailMesh,this.trailGhost,this.ghost,this.shell,this.hemi,this.sun,this.sun.target);
  this.agentRing.rotation.x=-Math.PI/2;this.agentRing.renderOrder=6;this.agentRing.visible=false;
  this.scene.add(this.agentRing,this.dust);
  for(let i=0;i<5;i++){
   const band=new T.Mesh(dustBand,this.dustTint);
   band.scale.set(21+i*2,1,3+i%3);band.rotation.set(.15,.16,0);
   band.position.set(0,.52+.3*(i%3),1+i*5);this.dust.add(band);
  }
  this.dust.visible=false;
  this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);
  Object.assign(this.sun.shadow.camera,{left:-shadowRadius,right:shadowRadius,top:shadowRadius,bottom:-shadowRadius,near:.1,far:2*shadowRadius+2});
  this.sun.shadow.camera.updateProjectionMatrix();
  this.sun.shadow.radius=1.1;this.sun.shadow.normalBias=.018;this.sun.shadow.bias=-.00025;
  this.rebuildTerrain();
  this.population(6);
  new ResizeObserver(()=>this.resize()).observe(host);this.resize();
 }
 rebuildTerrain(){
  // All batched scenery owns its geometry and cloned materials. Never dispose
  // the shared primitives and palette used to create the next map.
  freeOverlay(this.terr);
  const previous=this.stream;
  if(previous){
   this.scene.remove(previous);previous.geometry.dispose();previous.material.dispose();
  }
  this.stream=canyonStream();
  this.stream.current.value=previous?.current.value??0;
  this.stream.visible=previous?.visible??true;
  this.terrace=terraceMesh();
  this.surfaceCache=undefined;this.previewId=undefined;this.zoneId='';this.trailId='';
  this.firstView=true;this.weatherDay=0;
  seed=190;
  const pebbles=pebbleMesh(rng);
  this.land();batch(this.terr);
  // Scenery shares the building palette until batched. Isolate its materials
  // before applying local clipping; keep the terrain's sediment shaders intact.
  for(const mesh of this.terr.children)if(mesh instanceof T.Mesh)mesh.material=mesh.material.clone();
  this.terr.add(pebbles);
  for(const surface of [canyonSurface(),this.terrace]){
   // Three's clipping chunk and the sediment shader both declare `plane`.
   const earth=surface.material.onBeforeCompile;
   surface.material.onBeforeCompile=(shader,renderer)=>{
    earth(shader,renderer);
    // Flatten solid rock into a muted section just below the street.
    shader.uniforms.cutHeight=this.cutHeight;
    shader.vertexShader=`uniform float cutHeight;\n`+shader.vertexShader.replace('#include <project_vertex>',`
     if(transformed.y>cutHeight){
      transformed.y=cutHeight-.025;
      vColor.rgb*=vec3(0.54,0.62,0.68);
     }
     #include <project_vertex>`);
    // Cool the sky bounce where the existing sun shadow falls behind a cliff.
    // Reuse the direct light calculation, without another shadow-map sample.
    shader.uniforms.daylight=this.daylight;
    shader.fragmentShader=`uniform float daylight;\n`+shader.fragmentShader.replace('#include <aomap_fragment>',`
     #include <aomap_fragment>
     float shelter=daylight*(1.0-smoothstep(0.0,0.08,reflectedLight.directDiffuse.r));
     reflectedLight.indirectDiffuse*=mix(vec3(1.0),vec3(0.78,0.94,1.17),shelter);
    `).replace('#include <clipping_planes_fragment>','{\n#include <clipping_planes_fragment>\n}');
   };
   this.terr.add(surface);
  }
  this.clipTerrain(this.level);this.setPhase(this.phase);
 }
 land(){
  const g=this.terr;
  this.scene.fog=new T.Fog(0xc89a79,fogNear,fogFar);
  this.scene.add(this.stream);
  // The broken rim behind the work site gives the back of the terrace a landmark.
  for(const [x,z,s,w] of [[-1.9,-2.3,1.15,1],[.1,-3.9,1.68,1.47],[1.9,-4.4,1.36,1.12],[3.2,-3.3,.72,.86],[9.4,-4.5,1.03,1.04],[11,-5.2,1.63,1.35],[12.9,-4.9,1.03,1.16]]){
   const y=groundHeight(x,z), m=part(g,rock,x,y+s*.31,z,w,s,.76*w,[0xa4674d,0xb87c54,0xbd885f][Math.floor(x+3)%3]);
   m.rotation.set(.1,rng()*4,.16);m.castShadow=false;
  }
  // Root scree and scattered shrubs in the slopes. Set them back from the plots.
  for(let i=0;i<670;i++){
   const x=-18+rng()*(W+36),z=-18+rng()*(H+36);
   if((x>-1.5&&x<W+.5&&z>-1.5&&z<H+.5)||Math.abs(z-channel(x))<1.6)continue;
   const y=groundHeight(x,z);
   if(y<=WATER_LEVEL+.1)continue;
   if(i%7===0){plant(g,x,y-.014,z,.41+rng()*.47).rotation.y=x+z;continue;}
   const size=.08+rng()**2*.48;
   const m=part(g,rock,x,y+size*.04,z,size*(1+rng()*.6),size*(.46+rng()*.56),size*(.8+rng()*.48),[0xb47e55,0xc38a61,0xa66f50,0xca9b71][i%4]);
   m.rotation.set(rng()*.33,rng()*6,rng()*.25);m.castShadow=false;
  }
 }
 private sailPools=new Map<string,T.Mesh>();
 private shade=new T.MeshBasicMaterial({color:0x35465a,transparent:true,vertexColors:true,depthWrite:false});
 private dust=new T.Group();
 private dustTint=new T.MeshBasicMaterial({color:0xffd58a,transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 private weatherDay=0;
 private weather:WeatherEvent|null=null;
 setPhase(p:number){
  this.phase=p;this.daylight.value=p===3?0:1;
  const s=PHASES[p].sun??[-.65,.52,-.3];
  // Preserve each phase's direction but center all four shadow volumes on
  // the building envelope, including the roof of the highest occupied cell.
  this.sun.target.position.set(CX,(MIN+MAX+1)/2,CZ);
  this.sun.position.set(s[0],s[1],s[2]).setLength(shadowRadius+1).add(this.sun.target.position);
  // Start from the phase palette every time so switching previews never stacks tints.
  this.sun.intensity=[2.15,2.48,2.36,.62][p];
  this.sun.color.setHex([0xffcf9f,0xffefd8,0xffbb83,0xa6b9ed][p]);
  this.hemi.color.setHex(p===3?0xb4c4ee:0xffeed8);
  this.hemi.groundColor.setHex(p===3?0x62566e:0x886353);
  this.hemi.intensity=p===3?1.72:2.04;
  const fog=this.scene.fog;
  fog?.color.setHex([0xc69a80,0xd7af89,0xcf9677,0x6b6884][p]);
  if(fog instanceof T.Fog){
   // Keep the near terrace readable while dust softens the far canyon.
   const dust=this.weather?.kind==='sandstorm'?this.weather.severity:0;
   fog.near=fogNear-5*dust;fog.far=fogFar-10*dust;
  }
  const hot=this.weather?.kind==='heatwave'&&p!==3?this.weather.severity:0;
  this.shade.opacity=.42+.045*hot;
  if(!this.weather)return;
  const light=weatherLight[this.weather.kind],night=p===3?1:0,strength=.18+.14*this.weather.severity;
  this.sun.color.lerp(new T.Color(light.sun[night]),strength);
  this.hemi.color.lerp(new T.Color(light.sky[night]),strength);
  fog?.color.lerp(new T.Color(light.haze[p]),strength);
  const glare=this.weather.kind==='heatwave'&&(p===0||p===3)?.35:1;
  this.sun.intensity*=1+strength*light.direct*glare+.035*hot;
  if(hot&&fog instanceof T.Fog){
   fog.color.lerp(new T.Color(0xffd489),.1*hot);
   fog.near-=3*hot;
  }
  this.hemi.intensity*=1+strength*light.ambient;
 }
 population(settlers:number){
  this.settlers=Math.min(MAX_POP,settlers);
  while(this.agents.length<this.settlers)this.agents.push(gecko(this.agents.length));
  if(this.agents.length)this.drawGeckos??=geckoBatches(this.scene,this.agents[0]);
  this.agents.forEach((a,i)=>a.g.visible=i<this.settlers);
 }
 resize(){
  const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
  this.viewWidth=w;this.viewHeight=h;this.renderer.setSize(w,h,false);this.cameraUpdate();
 }
 cameraUpdate(){
  // Keep Home at 24–30 tiles across. The input range (.46–2.8) spans
  // an overview with room for the HUD and a close inspection of one street.
  const a=this.viewWidth/this.viewHeight,home=T.MathUtils.clamp(8*a,12,15)/a;
  const overview=Math.max((mapRadius+4)/a,(mapRadius*Math.sin(this.elevation)+7)*1.22);
  const out=Math.max(0,Math.log(this.zoom)/Math.log(.46));
  const v=this.zoom<1?home*(overview/home)**out:home/this.zoom**1.35;
  this.camera.left=-v*a;this.camera.right=v*a;this.camera.top=v;this.camera.bottom=-v;
  // Keep the target label off the grounded ray as zoom and tilt change.
  this.host.style.setProperty('--tile-depth',`${this.viewHeight*Math.sin(this.elevation)/(2*v)}px`);
  const dx=Math.sin(this.az),dz=Math.cos(this.az),slope=Math.tan(this.elevation);
  // At shallow angles, centering a high roof by ground-plane panning can
  // put the target well off-map. Slide it along the same orthographic ray
  // before limiting overscroll so the image doesn't jump at the edge.
  const p=this.target;
  const overX=p.x-T.MathUtils.clamp(p.x,0,W-1),overZ=p.z-T.MathUtils.clamp(p.z,0,H-1);
  const shift=T.MathUtils.clamp(-overX*dx-overZ*dz,(MIN-p.y)/slope,(MAX+1-p.y)/slope);
  const pad=8;
  p.set(T.MathUtils.clamp(p.x+shift*dx,-pad,W-1+pad),p.y+shift*slope,T.MathUtils.clamp(p.z+shift*dz,-pad,H-1+pad));
  // Ease into the map center at the widest zoom without losing the selected
  // street or follow target when zooming back in.
  const focus=out>.55?new T.Vector3(CX,(MIN+MAX+1)/2,CZ).lerp(p,1-T.MathUtils.smoothstep(out,.55,1)):p;
  const reach=Math.cos(this.elevation)*cameraRadius;
  this.camera.position.set(focus.x+dx*reach,focus.y+Math.sin(this.elevation)*cameraRadius,focus.z+dz*reach);
  this.camera.lookAt(focus);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
 }
 home(){
  // Bias the framing toward the nearest reach, especially on the broad
  // northern bench of Twin Mesas. The active map also drives terrain rebuilds.
  const {x,z}=getMapDef().hub,river=channel(x)-z;
  const portrait=this.viewWidth/this.viewHeight<.8;
  this.az=portrait?-.28:-.55;
  this.elevation=portrait?.72:river>14?.51:.62;
  this.target.set(x,elevation(x,z)-.5,z+river*.24);
  this.zoom=1;
  this.cameraUpdate();
 }
 project(x:number,y:number,z:number){const p=new T.Vector3(x,y,z).project(this.camera);return {x:(p.x*.5+.5)*this.viewWidth,y:(.5-p.y*.5)*this.viewHeight};}
 setSelectedAgent(agentId:number|null){
  this.selectedAgentId=agentId;
  if(agentId===null)this.agentRing.visible=false;
  else this.renderSupplyRoutes([],this.level);
 }
 agentPosition(world:World,agentId:number):Pos|null{
  const i=world.agents.findIndex(a=>a.id===agentId);
  if(i<0)return null;
  const worker=world.agents[i];
  if(isSleepingIndoors(world,worker)){
   const home=world.blocks.find(b=>key(b)===worker.homeKey);
   if(home)return {x:home.x,y:home.y+.5,z:home.z};
  }
  const g=this.agents[i]?.g;
  const {x,y,z}=g?.visible?g.position:worker.pos;
  return {x,y,z};
 }
 pickAgent(cx:number,cy:number,world:World):number|null{
  const rect=this.renderer.domElement.getBoundingClientRect();
  const x=cx-rect.left,y=cy-rect.top;
  let nearest:number|null=null,radius=24;
  const distanceTo=(part:T.Group)=>{
   const m=part.matrixWorld.elements,p=this.project(m[12],m[13],m[14]);
   return Math.hypot(x-p.x*rect.width/this.viewWidth,y-p.y*rect.height/this.viewHeight);
  };
  for(const [i,agent] of world.agents.entries()){
   if(!this.agents[i]?.g.visible)continue;
   const distance=Math.min(distanceTo(this.agents[i].spine),distanceTo(this.agents[i].eyes));
   if(distance<=radius){nearest=agent.id;radius=distance;}
  }
  return nearest;
 }
 // Picking can precede the first placement-grid redraw after a tool change.
 private surfaces(bs:Block[]){
  if(this.surfaceCache?.blocks===bs)return this.surfaceCache;
  const tops=landCells.map(c=>c.y),roofTops=tops.slice(),ledges=tops.slice(),spans=new Map<number,Pos>();
  for(const b of bs)for(const c of occupiedCells(b)){
   const i=c.z*W+c.x;
   tops[i]=Math.max(tops[i],c.y+1);
   if(META[b.kind].roof&&!b.site)roofTops[i]=Math.max(roofTops[i],c.y+1);
   if(META[b.kind].roof&&(!b.site||b.kind==='bridge'))ledges[i]=Math.max(ledges[i],c.y+1);
  }
  // Propagate bridge bearing ledges up to MAX_CANTILEVER (2 tiles) so full-view picking
  // offers elevated bridge spans across open gaps AND above low non-roof buildings like cisterns.
  let reach=ledges.slice();
  for(let step=0;step<MAX_CANTILEVER;step++){
   const next=reach.slice();
   for(const {x,z} of landCells){
    const i=z*W+x;
    let best=reach[i];
    for(const {dx,dz} of FACINGS){
     if(!inBounds(x+dx,z+dz))continue;
     const cand=reach[(z+dz)*W+x+dx]-1;
     if(cand>=tops[i]&&cand<=maxBuildLevel(x,z))best=Math.max(best,cand+1);
    }
    next[i]=best;
   }
   reach=next;
  }
  for(const {x,z} of landCells){
   const i=z*W+x;
   const y=reach[i]-1;
   if(y>=tops[i]&&y>roofTops[i]&&y<=maxBuildLevel(x,z))spans.set(i,{x,y,z});
  }
  return this.surfaceCache={blocks:bs,tops,spans};
 }
 pick(cx:number,cy:number,bs:Block[],tool:Tool,level:number):Pos|null{
  const b=this.renderer.domElement.getBoundingClientRect();this.ray.setFromCamera(new T.Vector2((cx-b.left)/b.width*2-1,1-(cy-b.top)/b.height*2),this.camera);
  const ray=this.ray.ray,out=new T.Vector3(),lo=new T.Vector3(),hi=new T.Vector3(),box=new T.Box3(lo,hi);
  const cutting=level!==SURFACE;
  let groundTile:Pos|null=null,dist=Infinity;
  // In cutaway the exact edit plane replaces the stepped terrain raycast.
  // Higher cliffs must not occlude the street, even when orbiting behind one.
  if(!cutting){
   // Only columns between the ray's entry and exit from the terrain slab
   // can occlude a pick. Keep the exact box test for cliffs and river tiles.
   const at=(y:number)=>ray.at((y-ray.origin.y)/ray.direction.y,new T.Vector3());
   const a=at(MAX_TERRAIN),b=at(MIN-1.42);
   const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x)-.5)),x1=Math.min(W-1,Math.floor(Math.max(a.x,b.x)+.5));
   const z0=Math.max(0,Math.ceil(Math.min(a.z,b.z)-.5)),z1=Math.min(H-1,Math.floor(Math.max(a.z,b.z)+.5));
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const tile=landCells[z*W+x];
    // Pick the visible surface but return the foundation on the riverbed.
    const top=this.stream.visible&&isRiverTile(x,z)?WATER_LEVEL:tile.y;
    lo.set(x-.5,MIN-1.42,z-.5);hi.set(x+.5,top,z+.5);
    const p=ray.intersectBox(box,out);if(!p)continue;
    const distance=ray.origin.distanceToSquared(p);
    if(distance<dist){dist=distance;groundTile=p.y>=top-.001?tile:null;}
   }
  }
  let selected:Pos|null=null;
  if(!cutting||tool==='inspect'||tool==='remove')for(const bl of bs){
   const {minX,maxX,minY,maxY,minZ,maxZ}=blockBounds(bl);
   if(cutting&&(level<minY||level>=maxY))continue;
   const top=bl.site||META[bl.kind].roof?maxY:minY+height(bl.kind);
   lo.set(minX-.5,minY,minZ-.5);hi.set(maxX+.5,cutting?Math.min(top,level+1):top,maxZ+.5);
   const hit=ray.intersectBox(box,out);if(!hit)continue;
   const distance=ray.origin.distanceToSquared(hit);if(distance>=dist)continue;
   dist=distance;selected={x:bl.x,y:bl.y,z:bl.z};
   if(!cutting&&!bl.site&&META[bl.kind].roof){
    // Keep the exact hit column before the next intersection overwrites out.
    const top={x:T.MathUtils.clamp(Math.round(hit.x),minX,maxX),y:maxY,z:T.MathUtils.clamp(Math.round(hit.z),minZ,maxZ)};
    if(tool==='path'||isBuild(tool)||((tool==='inspect'||tool==='remove')&&this.lastTrails?.[key(top)]))selected=top;
   }
  }
  if(!cutting&&tool==='bridge'){
   // Hit floating span guides at their visible deck elevation (y+0.78..y+1.0), flush with adjacent roofs.
   for(const span of this.surfaces(bs).spans.values()){
    const {x,y,z}=span;
    lo.set(x-.48,y+.78,z-.48);hi.set(x+.48,y+1,z+.48);
    const hit=ray.intersectBox(box,out);if(!hit)continue;
    const distance=ray.origin.distanceToSquared(hit);
    if(distance<dist){dist=distance;selected=span;}
   }
  }
  if(selected){
   // Paths can still use a finished roof one level above the build ceiling.
   if(isBuild(tool)&&selected.y>maxBuildLevel(selected.x,selected.z))return null;
   return selected;
  }
  if(cutting){
   const p=ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-level),out);
   if(!p)return null;
   const tile={x:Math.round(p.x),y:level,z:Math.round(p.z)};
   if(!cutawayPickable(tile,level))return null;
   if(level<=maxBuildLevel(tile.x,tile.z))return tile;
   return (tool==='path'||tool==='inspect')&&ground(bs,tile)?tile:null;
  }
  return groundTile;
 }
 private clipTerrain(floor:number){
  this.cutHeight.value=floor===SURFACE?Infinity:floor;
  // Shadow depth doesn't run the rock-flattening shader. Clip hidden cliff
  // faces at street level, while scenery on this floor keeps its full height.
  const clip=(y:number)=>floor===SURFACE?[]:[new T.Plane(new T.Vector3(0,-1,0),y)];
  const rock=clip(floor),scenery=clip(floor+.99);
  for(const mesh of this.terr.children)if(mesh instanceof T.Mesh){
   mesh.material.clippingPlanes=mesh===this.terrace?rock:scenery;mesh.material.clipShadows=true;
  }
 }
 rebuild(bs:Block[],phase:number,overlay:boolean,floor:number){
  if(this.blocks!==bs||this.level!==floor){
   this.previewId=undefined;
   // A stair can change the walking positions even if the tile keys stay the same.
   this.renderSupplyRoutes([],floor);
  }
  if(this.level!==floor)this.clipTerrain(floor);
  for(const material of this.sectionMaterials.values())material.dispose();
  this.sectionMaterials.clear();
  const section=new T.Plane(new T.Vector3(0,-1,0),floor+1);
  const previous=this.machines;this.machines=new Map();
  for(const work of this.industry.values())work.vents?.dispose();
  this.sailPools.clear();this.hearths.clear();
  this.blocks=bs;this.objects.clear();this.industry.clear();freeOverlay(this.highlights);freeOverlay(this.grid);this.setPhase(phase);this.level=floor;this.overlay=overlay;
  if(this.firstView){this.firstView=false;this.home();}
  for(const b of bs){
   const {group:m,plot,channel}=this.piece(b);
   if(!b.site){
    // Housing batches the recessed arch and shutter backs in one dark mesh.
    // Swap its visible surface, sharing geometry and the normal cutaway pass.
    if(isHousing(b.kind)&&isVisibleAtCutaway(b.y,floor)){
     const dark=m.children.find((o):o is T.Mesh=>o instanceof T.Mesh&&o.material===mat(palette.dark));
     if(dark){
      const glow=new T.Mesh(dark.geometry,this.hearthLight);
      glow.visible=false;m.add(glow);this.hearths.set(key(b),{dark,glow});
     }
    }
    if(isPowerNode(b.kind)){
     const id=key(b),old=previous.get(id),rotors=m.children.filter(o=>o.userData.spin);
     if(old?.kind===b.kind)rotors.forEach((o,i)=>o.rotation.z=old.rotors[i].rotation.z);
     this.machines.set(id,{kind:b.kind,rotors});
    }
    if(b.kind==='mirror'&&phase!==3&&isVisibleAtCutaway(b.y,floor)&&lit(bs,b,phase,.6)){
     const kiln=bs.find(k=>!k.site&&(k.kind==='kiln'||k.kind==='glazer')&&isVisibleAtCutaway(k.y,floor)&&
      Math.abs(k.x-b.x)+Math.abs(k.z-b.z)<=2&&Math.abs(k.y-b.y)<=1);
     if(kiln)focusSun(m,kiln);
    }
    if(phase!==3&&(b.kind==='awning'||b.kind==='courtyard')){
     const pool=new T.Mesh(shadePool,this.shade);
     // The courtyard garden sits on a recessed slab below its glazed skylight.
     if(b.kind==='courtyard'){pool.position.set(1,.45,1);pool.scale.setScalar(1.18);}
     else{
      this.sailPools.set(key(b),pool);
      pool.position.y=this.lastTrails?.[key(b)] ? .063 : .015;
     }
     m.add(pool);
    }
    let vents:T.MeshStandardMaterial|undefined;
    if(b.kind==='heat')for(const mesh of m.children)if(mesh instanceof T.Mesh&&mesh.material===ventStone){
     mesh.material=vents=ventStone.clone();
    }
    const items:T.Object3D[]=[];
    let ring:T.Group|undefined,flag:T.Object3D|undefined;
    if(b.kind==='woodpost'||b.kind==='brush'||b.kind==='pit'){
     ring=workRing.clone();m.add(ring);
    }
    if(b.kind==='woodpost'){
     flag=m.getObjectByName('pennant');
     for(let i=0;i<8;i++){
      const bundle=brushBundle.clone();
      bundle.position.set(.1,.137+.102*Math.floor(i/2),i%2?.338:.185);
      bundle.scale.set(1.47,1.19,1.23);bundle.rotation.y=i%2?.026:-.032;
      m.add(bundle);items.push(bundle);
     }
    }
    if(b.kind==='brush'){
     const bundle=brushBundle.clone();m.add(bundle);items.push(bundle);
    }
    if(b.kind==='charburner')items.push(...clampVents(m,true));
    // First row: the current batch. The other three hold finished green bricks.
    if(b.kind==='rack')for(let z=0;z<4;z++)for(let x=0;x<4;x++){
     items.push(slab(m,.5+(x-1.5)*.408,.257,(z-1.5)*.19,.345,.09,.151,z?loads.green:palette.clay));
    }
    if(b.kind==='kiln'||b.kind==='glazer'){
     for(let i=0;i<3;i++){
      const hot=b.kind==='glazer'&&i===1;
      const flame=oval(m,(i-1)*.122,.281,1.419,.089,.134,.047,hot?0xffe490:0xffae55,hot?0xff8b2e:0xb74814);
      flame.castShadow=false;items.push(flame);
     }
     // A soft additive falloff on the portal avoids a point light per furnace.
     const glow=new T.Mesh(fireFalloff,firelight);glow.rotation.x=Math.PI/2;
     glow.position.set(0,.331,1.485);glow.scale.setScalar(.94);m.add(glow);items.push(glow);
    }
    if(b.kind==='depot')for(let i=0;i<4;i++){
     // Stack deliveries on the civic crates or on the storehouse apron.
     const rise=Math.floor(i/2)*.069;
     items.push(slab(m,(b.fixed?.724:.913)+(i%2)*.169,(b.fixed?.381:.135)+rise,1.288,.16,.066,.183,loads.brick));
    }
    let basin:T.Group|undefined,outlets:Block[]|undefined;
    if(channel){
     outlets=aqueductDownstream(bs,b);
     basin=channel.water.clone();basin.visible=false;m.add(basin);
     basin.position.y=.41;
     for(const [f,{dx,dz}] of FACINGS.entries())if(channel.open[f]){
      const arm=pivot(basin,0,0,0);arm.rotation.y=Math.atan2(dx,dz);
      const glint=slab(arm,0,1.012,0,.028,.022,.112,0xb4d9cd);
      glint.userData.out=f===orientation(b);glint.castShadow=false;items.push(glint);
     }
    }
    if(b.kind==='intake'||b.kind==='cistern'){
     const tank=b.kind==='cistern';
     basin=new T.Group();basin.position.set(.5,0,tank?.5:0);m.add(basin);
     part(basin,tank?cyl:box,0,0,0,tank?.755:1.182,.012,tank?.755:.662,palette.water,0x06252b).castShadow=false;
     for(const z of (tank?[-.46,-.24,-.13,.1,.31,.44]:[-.19,.03,.12])){
      slab(basin,0,.009,z,.25-.24*Math.abs(z),.004,.023,0xa3d1c6).castShadow=false;
     }
    }
    if(b.kind==='cistern')items.push(slab(m,.5,.19,1.466,.09,1,.006,palette.water,0x06252b));
    if(b.kind==='intake'){
     for(let i=0;i<4;i++){
      const jug=new T.Group();jug.position.set(i%2?1.32:-.32,.15,i<2?.17:-.17);m.add(jug);
      jar(jug,0,0,0,.24);part(jug,cyl,0,.155,0,.084,.034,.084,palette.teal);items.push(jug);
     }
    }
    if(items.length||plot||vents||ring)this.industry.set(key(b),{kind:b.kind,items,basin,outlets,sluices:channel?.sluices,plot,vents,ring,flag});
   }
   if(!b.site&&b.y===floor&&(b.kind==='deck'||b.kind==='bridge'||b.kind==='awning')){
    // Leave the supports solid; ghost only the overhead pieces. The shared
    // canopy material lives for the scene, not for each rebuilt instance.
    for(const mesh of m.children)if(mesh instanceof T.Mesh){
     if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
     if(mesh.geometry.boundingBox.min.y>.5){mesh.material=this.canopy;mesh.castShadow=false;}
    }
   }
   m.visible=isVisibleAtCutaway(b.y,floor);
   // Clip only buildings straddling this section. Shared model materials
   // must stay untouched for shorter neighbors and the next surface view.
   if(m.visible&&floor!==SURFACE&&b.y+blockSize(b.kind)[1]>floor+1){
    m.traverse(mesh=>{
     if(!(mesh instanceof T.Mesh))return;
     let cut=this.sectionMaterials.get(mesh.material);
     if(!cut){
      cut=(mesh.material as T.Material).clone();cut.clippingPlanes=[section];cut.clipShadows=true;
      this.sectionMaterials.set(mesh.material,cut);
     }
     mesh.material=cut;
    });
   }
   this.objects.add(m);
  }
  joinWalls(this.objects,bs,floor);
  const gridPts:number[]=[];
  for(const {x,y,z} of landCells){
   if(floor!==SURFACE&&y!==floor)continue;
   const d=.5,h=y+.018;
   gridPts.push(x-d,h,z-d,x-d,h,z+d,x-d,h,z-d,x+d,h,z-d);
   if(x===W-1||elevation(x+1,z)!==y)gridPts.push(x+d,h,z-d,x+d,h,z+d);
   if(z===H-1||elevation(x,z+1)!==y)gridPts.push(x-d,h,z+d,x+d,h,z+d);
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(gridPts,3));this.grid.add(new T.LineSegments(geom,new T.LineBasicMaterial({color:0x7d5d50,transparent:true,opacity:.38,depthWrite:false})));
  if(overlay){
   const indicators:Record<keyof typeof solarTints,Pos[]>={sun:[],shade:[],comfort:[],caution:[]};
   const colors=[0xffdb90,0x456471];const combined=[[],[]] as number[][];
   const tile=(x:number,y:number,z:number,h:number,s:number)=>{const a=combined[s],d=.444; a.push(x-d,y+h,z-d,x-d,y+h,z+d,x+d,y+h,z+d,x-d,y+h,z-d,x+d,y+h,z+d,x+d,y+h,z-d);};
   for(let z=0;z<H;z++)for(let x=0;x<W;x++){
    const y=elevation(x,z);const here=lookup(bs,{x,y,z});if(!here&&isVisibleAtCutaway(y,floor))tile(x,y,z,.024,lit(bs,{x,y,z},phase,.07)?0:1);
   }
   for(const b of bs){
    if(b.site||!isVisibleAtCutaway(b.y,floor))continue;
    // The whole building uses one sensor, including multi-cell roofs. Never
    // move the badge onto the cut face of a partly hidden kiln.
    if((SUN_SENSITIVE_KINDS.has(b.kind)&&b.kind!=='awning')||b.kind==='kiln'||b.kind==='glazer'){
     const y=b.y+height(b.kind);
     if(floor!==SURFACE&&y>floor+1)continue;
     const tiles=indicators[solarTint(bs,b,phase)];
     for(const {x,z} of baseCells(b))tiles.push({x,y,z});
    }else if(META[b.kind].roof){
     for(const c of roofCells(b))if(isVisibleAtCutaway(c.y-1,floor)){
      const below={...c,y:c.y-1};
      tile(c.x,c.y,c.z,.006,lit(bs,below,phase)?0:1);
     }
    }
   }
   for(const [kind,tiles] of Object.entries(indicators)){
    const {fill,rim}=solarTints[kind as keyof typeof solarTints];
    tileOverlay(this.highlights,tiles,fill,rim,kind==='caution'?.55:.42,.96);
   }
   combined.forEach((a,i)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3)); const m=new T.Mesh(g,new T.MeshBasicMaterial({color:colors[i],transparent:true,opacity:i?.31:.26,depthWrite:false,side:T.DoubleSide}));this.highlights.add(m);});
  }
 }
 angle(kind:Block['kind'],facing:Facing){return (kind==='stairs'?-facing:2-facing)*Math.PI/2;}
 placementGrid(bs:Block[],tool:Tool,bricks:number,level:number,facing:Facing){
  // Plans, completions and reclaim replace the block array. Hover never needs
  // to serialize the settlement or rebuild the merged guide batches.
  const id=`${tool}/${bricks}/${level}/${facing}`;
  if(bs===this.zoneBlocks&&id===this.zoneId)return;
  this.zoneBlocks=bs;this.zoneId=id;freeOverlay(this.zone);if(!isBuild(tool))return;
  const terrain:number[]=[],roofs:number[]=[],irrigated:Pos[]=[],cooled:Pos[]=[],banks:Pos[]=[];
  const bridge=tool==='bridge',supported:Pos[]=[],unsupported:Pos[]=[];
  const {tops,spans}=this.surfaces(bs);
  for(const {x,z,y:base} of landCells){
   const i=z*W+x;
   const y=level!==SURFACE?level:bridge?spans.get(i)?.y??tops[i]:tops[i];
   if(y>maxBuildLevel(x,z)||(y===base&&isRiverTile(x,z)&&tool!=='pillar'))continue;
   const p={x,y,z};
   if(level!==SURFACE&&(y<base||lookup(bs,p)||(!bridge&&!ground(bs,p))))continue;
   if(tool==='intake'){
    // Show the bank even when the current facing needs to be turned.
    if(isStreamBank(x,y,z)&&!lookup(bs,p))banks.push(p);
    continue;
   }
   const why=validation(bs,p,tool,bricks,facing);
   if(bridge&&y>base&&!ground(bs,p)){
    (why?unsupported:supported).push({x,y:y+.96,z});continue;
   }
   if(why)continue; // Only the active footprint needs a rejection color.
   if(isCrop(tool)&&isIrrigatedTile(bs,p))irrigated.push(p);
   else if(isHousing(tool)&&baseCells({...p,kind:tool,facing}).some(cell=>isCooledTile(bs,cell)))cooled.push(p);
   else{
    const points=y>base?roofs:terrain,h=y+.025;
    for(const sx of [-1,1])for(const sz of [-1,1]){
     const a=x+sx*.44,b=z+sz*.44;
     points.push(a,h,b,a-sx*.064,h,b,a,h,b,a,h,b-sz*.064);
    }
   }
  }
  guideLines(this.zone,terrain,guides.stone,.29);
  guideLines(this.zone,roofs,guides.mint,.54);
  tileOverlay(this.zone,irrigated);
  tileOverlay(this.zone,cooled,coolingTint,coolingRim,.23);
  tileOverlay(this.zone,banks,0x388f87,guides.mint,.29);
  tileOverlay(this.zone,supported,0x438e77,guides.mint,.25);
  tileOverlay(this.zone,unsupported,0xb74e3b,guides.coral,.14);
 }
 renderSupplyRoutes(routes:SupplyRoute[],level:number){
  const signature=routes.length?`${level}/${routes.map(r=>r.kind+':'+r.points.map(key).join(';')).join('/')}`:'';
  if(signature===this.routeSignature)return;
  freeOverlay(this.routeOverlay);this.routeSignature=signature;
  const styles={gate:{color:0xd89f48,lift:.14},input:{color:0x1b8d9a,lift:.17},output:{color:0x5e9a69,lift:.20}};
  let inputLane=0;
  for(const {kind,points} of routes){
   const {color,lift}=styles[kind];
   // Separate lanes in both grid directions, including the kiln's second input.
   const offset=kind==='gate'?0:kind==='output'?.15:-.15*++inputLane;
   // Outline every route before drawing its color so intersections stay legible.
   const mark=(geometry:T.BufferGeometry,outline=false)=>{
    const material=new T.MeshBasicMaterial({color:outline?0x392f26:color,transparent:true,opacity:outline?.68:1,depthTest:false,depthWrite:false,toneMapped:false});
    const mesh=new T.Mesh(geometry,material);
    mesh.renderOrder=outline?5:6;this.routeOverlay.add(mesh);return mesh;
   };
   let run:T.Vector3[]=[];
   const finishRun=()=>{
    if(run.length>1){
     const curve=new T.CatmullRomCurve3(run,false,'catmullrom',.2);
     const segments=(run.length-1)*8;
     mark(new T.TubeGeometry(curve,segments,.063,8),true);
     mark(new T.TubeGeometry(curve,segments,.043,8));
    }
    run=[];
   };
   for(const [i,p] of points.entries()){
    // Never bridge a hidden upper floor or invent endpoints at the cut.
    if(!isVisibleAtCutaway(p.y,level)){finishRun();continue;}
    const {x,y,z}=walkPoint(this.blocks,p);
    const point=new T.Vector3(x+offset,y+lift,z+offset);
    run.push(point);
    if(i===0||i===points.length-1){
     for(const node of [mark(new T.RingGeometry(.055,.172,24),true),mark(new T.RingGeometry(.075,.15,24))]){
      node.rotation.x=-Math.PI/2;node.position.copy(point);
     }
    }
   }
   finishRun();
  }
 }
 renderTrails(trails:TrailMap,level:number){
  if(trails===this.lastTrails&&this.trailLevel===level&&this.trailBlocks===this.blocks)return;this.lastTrails=trails;this.trailLevel=level;this.trailBlocks=this.blocks;
  // Paved walks sit above the sand. Keep the pool on the visible surface.
  for(const [id,pool] of this.sailPools)pool.position.y=trails[id] ? .063 : .015;
  // All meshes in this group own their baked geometry and share palette materials.
  this.trailMesh.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});this.trailMesh.clear();
  const doors=new Map<string,string>();
  for(const b of this.blocks)if(!b.site&&hasDirectionalEntrance(b.kind)){
   const door=entranceTile(b),{dx,dz}=FACINGS[orientation(b)];
   doors.set(key({x:door.x-dx,y:door.y,z:door.z-dz}),key(door));
  }
  for(const p of Object.values(trails)){
   if(!isVisibleAtCutaway(p.y,level))continue;
   const {x,y,z}=p,h=y+.034,upper=y>elevation(x,z);
   const trim=upper?0x806e58:0x8e6248,color=upper?0xb3a084:0xaf8665;
   slab(this.trailMesh,x,h,z,.64,.016,.64,trim);
   slab(this.trailMesh,x,h+.007,z,.565,.015,.565,color);
   const joinsStair=(dx:number,dz:number)=>{
    const low=lookup(this.blocks,{x:x+dx,y,z:z+dz}),high=lookup(this.blocks,{x:x+dx,y:y-1,z:z+dz});
    return [low,high].some((b,i)=>b?.kind==='stairs'&&!b.site&&key(landings(b,orientation(b))[i?'high':'low'])===key(p));
   };
   const joinsDoorway=(dx:number,dz:number)=>doors.get(key({x:x+dx,y,z:z+dz}))===key(p);
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const doorway=joinsDoorway(dx,dz);
    if(!doorway&&!trails[key({x:x+dx,y,z:z+dz})]&&!joinsStair(dx,dz))continue;
    // Run the last stone just past the tile edge, under the recessed arch sill.
    const end=doorway?.52:.5015;
    const join=(start:number,width:number,offset:number,thickness:number,tone:number)=>{
     const mid=(start+end)/2,length=end-start;
     slab(this.trailMesh,x+dx*mid,h+offset,z+dz*mid,dx?length:width,thickness,dz?length:width,tone);
    };
    join(.2785,.64,0,.016,trim);
    join(.2625,.565,.007,.015,color);
   }
   for(let i=0;i<3;i++){
    const v=(x*17+z*7+i*13)%11;
    const s=slab(this.trailMesh,x+(i-1)*.152,h+.017,z+((v%5)-2)*.082,.092+(v%3)*.026,.012,.057,upper?(i%2?0xc7b191:0x9f8c71):(i%2?0xc49c75:0x997354));s.rotation.y=v*.23;
   }
  }
  batch(this.trailMesh);
 }
 previewTrail(tiles:Pos[],erase:boolean,trails:TrailMap){
  const stamp=tiles.map(p=>`${key(p)}/${erase?!!trails[key(p)]:trailCheck(this.blocks,p)}`).join(';')+`/${erase}`;
  if(stamp===this.trailId)return;this.trailId=stamp;freeOverlay(this.trailGhost);
  const buckets=[[],[]] as number[][];
  for(const p of tiles){const {x,y,z}=p,h=y+.065,d=.406,ok=erase?!!trails[key(p)]:!trailCheck(this.blocks,p);const a=buckets[ok?0:1];
   a.push(x-d,h,z-d,x-d,h,z+d,x+d,h,z+d,x-d,h,z-d,x+d,h,z+d,x+d,h,z-d);
  }
  for(let i=0;i<buckets.length;i++)if(buckets[i].length){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(buckets[i],3));
   const m=new T.MeshBasicMaterial({color:(i||erase)?0xf39481:0xe8dfab,transparent:true,opacity:i?.27:.46,depthWrite:false,side:T.DoubleSide});const o=new T.Mesh(g,m);o.renderOrder=4;this.trailGhost.add(o);
  }
 }
 // Use the same positioned, world-aligned patches for previews and completion.
 private piece(b:Block){
  const {kind,x,y,z}=b;
  let group:T.Group,plot:ReturnType<typeof brushGrove>|undefined;
  const channel=!b.site&&kind==='aqueduct'?aqueductPiece(this.blocks,b,this.level):undefined;
  if(channel)group=channel.group;
  else if(b.site)group=planFrame(this.blocks,b);
  else if(kind==='pit')group=claySeam(this.blocks,b);
  else if(kind==='farm'||kind==='orchard'||kind==='brush'){
   plot=kind==='farm'?farmPlot(this.blocks,b):kind==='orchard'?orchardPlot(b):brushGrove(b);
   group=plot.group;
  }else{
   group=this.building(b.fixed&&kind==='depot'?'colonyCenter':kind).clone();
   if(walled(kind))plaster(group,b);
  }
  group.position.set(x,y,z);
  if(!channel&&(!plot||kind==='orchard')&&kind!=='pit')group.rotation.y=this.angle(kind,orientation(b));
  return {group,plot,channel};
 }
 private building(kind:ModelKind){
  let source=this.buildingCache.get(kind);
  if(!source){
   source=model(kind);
   if(kind==='colonyCenter'||walled(kind))vigas(source,kind==='colonyCenter'?'depot':kind);
   // Rotors are already batched in axle space; keep their pivots in previews too.
   const rotors=source.children.filter(o=>o.userData.spin);
   for(const r of rotors)source.remove(r);
   batch(source);
   for(const r of rotors)source.add(r);
   if(kind==='woodpost')source.add(postPennant());
   this.buildingCache.set(kind,source);
  }
  return source;
 }
 private gatherGuide(p:Pos){
  // Exposed edges only, stepped to the terrain and clipped to the map.
  const edges:number[]=[];
  for(let x=p.x-GATHER_RANGE;x<=p.x+GATHER_RANGE;x++){
   const span=GATHER_RANGE-Math.abs(x-p.x);
   for(let z=p.z-span;z<=p.z+span;z++){
    if(!inBounds(x,z))continue;
    const y=elevation(x,z);if(!isVisibleAtCutaway(y,this.level))continue;
    for(const {dx,dz} of FACINGS){
     if(inBounds(x+dx,z+dz)&&Math.abs(x+dx-p.x)+Math.abs(z+dz-p.z)<=GATHER_RANGE)continue;
     const a=x+dx*.49,b=z+dz*.49;
     edges.push(a-dz*.5,y+.072,b-dx*.5,a+dz*.5,y+.072,b+dx*.5);
    }
   }
  }
  guideLines(this.ghost,edges,guides.mint,.88);
  const targets=gatherPostTargets(this.blocks,p).filter(b=>isVisibleAtCutaway(b.y,this.level));
  tileOverlay(this.ghost,targets,0x54cfac,0xb5ffdb,.34,.95);
 }
 private previewFlow(p:Pos,facing:Facing,valid:boolean){
  const flow=previewAqueductFlow(this.blocks,p,facing);
  const probe:Block={...p,kind:'aqueduct',facing};
  const targets=flow.slice(1),remaining=new Set(targets.map(key));
  const lines:T.Vector3[]=[];
  const above=(b:Block)=>new T.Vector3(b.x,b.y+height(b.kind)+.055,b.z);
  // The preview is breadth-first: connect each outlet to its parent, not its sibling.
  for(const cell of flow){
   const src=cell===p?probe:lookup(this.blocks,cell);
   if(src?.kind!=='aqueduct')continue;
   for(const dst of aqueductDownstream(this.blocks,src)){
    if(remaining.delete(key(dst)))lines.push(above(src),above(dst));
   }
  }
  // An uphill outlet is absent from the gravity trace. Mark the attempted step.
  if(!valid&&!targets.length){
   const {dx,dz}=FACINGS[facing],x=p.x+dx,z=p.z+dz;
   if(inBounds(x,z)){
    const higher=lookup(this.blocks,{x,y:p.y+1,z});
    const y=Math.max(elevation(x,z),higher?.y??p.y);
    const obstruction=lookup(this.blocks,{x,y,z});
    targets.push({x,y,z});lines.push(above(probe),obstruction?above(obstruction):new T.Vector3(x,y+.06,z));
   }
  }
  if(!targets.length)return;
  const raised=targets.map(c=>{
   const b=lookup(this.blocks,c);
   return {...c,y:c.y+(b?height(b.kind):0)};
  });
  const color=valid?guides.mint:guides.coral;
  tileOverlay(this.ghost,raised,valid?0x398c84:0xb74e3b,color,.26);
  const line=new T.LineSegments(new T.BufferGeometry().setFromPoints(lines),new T.LineBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  line.renderOrder=5;this.ghost.add(line);
 }
 private coverage(probe:Block){
  const bounds=blockBounds(probe),cooling=probe.kind==='windcatcher';
  const range=cooling?COOLING_RANGE:probe.kind==='aqueduct'?AQUEDUCT_IRRIGATION_RANGE:IRRIGATION_RANGE;
  const source:Block[]=[{...probe,site:false}],reach:Pos[]=[];
  const {tops}=this.surfaces(this.blocks);
  // Measure reach from the nearest cell of the rotated source, not its anchor.
  for(let x=bounds.minX-range;x<=bounds.maxX+range;x++){
   const span=range-Math.max(0,bounds.minX-x,x-bounds.maxX);
   for(let z=bounds.minZ-span;z<=bounds.maxZ+span;z++){
    if(!inBounds(x,z)||x>=bounds.minX&&x<=bounds.maxX&&z>=bounds.minZ&&z<=bounds.maxZ)continue;
    // Evaluate existing homes and crops at their foundations and draw the
    // wash on top. Unoccupied tiles follow the actual terrace or roof level.
    const top=tops[z*W+x],y=this.level===SURFACE?top:Math.min(top,this.level+1);
    const below=lookup(this.blocks,{x,y:y-1,z});
    const receiver=below&&!below.site&&(cooling?isHousing(below.kind):isCrop(below.kind));
    const tile={x,y:receiver?below.y:y,z};
    if(!receiver&&(!isVisibleAtCutaway(y,this.level)||!ground(this.blocks,tile)||isRiverTile(x,z)&&y===elevation(x,z)))continue;
    if(cooling?isCooledTile(source,tile):isIrrigatedTile(source,tile,false)){
     reach.push(receiver?{x,y:below.y+height(below.kind),z}:tile);
    }
   }
  }
  if(cooling)tileOverlay(this.ghost,reach,coolingTint,coolingRim,.28);
  else tileOverlay(this.ghost,reach);
 }
 preview(p:Pos|null,tool:Tool,valid:boolean,facing:Facing,status?:{low:boolean,high:boolean}){
  const door=p&&isBuild(tool)&&hasDirectionalEntrance(tool)?entranceTile({...p,kind:tool,facing}):null;
  const doorColor=!door||!walkable(this.blocks,door)?guides.coral:this.lastTrails?.[key(door)]?guides.mint:guides.ochre;
  const id=p?`${key(p)}/${tool}/${this.phase}/${valid}/${facing}/${status?.low}/${status?.high}/${doorColor}`:'';if(id===this.previewId)return;this.previewId=id;
  const sun=isBuild(tool)&&SUN_SENSITIVE_KINDS.has(tool)?PHASES[this.phase].sun:null;
  this.host.classList.toggle('sun-guide',!!sun&&!!p);
  freeOverlay(this.ghost);
  this.shell.traverse(o=>{if(o instanceof T.Mesh&&!Array.isArray(o.material))o.material.dispose();});this.shell.clear();
  if(!p||!isVisibleAtCutaway(p.y,this.level))return;
  if(!isBuild(tool)){
   const owner=lookup(this.blocks,p);
   if(owner){
    const color=tool==='remove'?guides.coral:guides.teal;
    footprint(this.ghost,owner,color,true);
    if(owner.kind==='woodpost')this.gatherGuide(owner);
    if(owner.kind==='cistern'||owner.kind==='aqueduct')this.coverage(owner);
    if(hasDirectionalEntrance(owner.kind))chevron(this.ghost,entranceTile(owner),orientation(owner),color);
   }
   return;
  }
  const probe={...p,kind:tool,facing},bounds=blockBounds(probe);
  footprint(this.ghost,probe,valid?guides.stone:guides.coral,!valid);
  if(sun)sunRay(this.ghost,bounds,sun);
  if(tool==='woodpost')this.gatherGuide(p);
  if(tool==='aqueduct')this.previewFlow(p,facing,valid);
  if(tool==='windcatcher'||tool==='cistern'||tool==='aqueduct')this.coverage(probe);
  // Clone materials only: the model cache owns geometry, including moving parts.
  const solar=sun&&tool!=='awning';
  const wash=new T.Color(!valid?0xb85443:solar?solarTints[solarTint(this.blocks,probe,this.phase)].fill:0xdac6a5);
  const {group:build,plot}=this.piece(probe);plot?.update(true,1);
  const section=this.level!==SURFACE&&bounds.maxY>this.level+1?[new T.Plane(new T.Vector3(0,-1,0),this.level+1)]:null;
  build.traverse(o=>{
   if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
   const old=o.material as T.MeshStandardMaterial;
   o.material=new T.MeshStandardMaterial({color:old.color.clone().lerp(wash,valid?.39:.76),roughness:.91,
    vertexColors:old.vertexColors,transparent:true,opacity:old.opacity*(valid?.54:.42),depthWrite:old.depthWrite,clippingPlanes:section});
   o.renderOrder=5.5;o.castShadow=false;o.receiveShadow=false;
  });
  this.shell.add(build);
  const {dx,dz}=FACINGS[facing];
  if(tool==='stairs'){
   const {low,high}=landings(p,facing);
   // Indicate both landings at their own elevations, pointing uphill.
   if(inBounds(low.x,low.z))chevron(this.ghost,{x:p.x-dx*.73,y:low.y,z:p.z-dz*.73},facing,status?.low?guides.ochre:guides.coral);
   if(inBounds(high.x,high.z))chevron(this.ghost,{x:p.x+dx*.73,y:high.y,z:p.z+dz*.73},facing,status?.high?guides.mint:guides.coral);
  }else{
   const [,,depth]=blockSize(tool),edge=depth/2-.14;
   const marker=door??{x:(bounds.minX+bounds.maxX)/2+dx*edge,y:p.y,z:(bounds.minZ+bounds.maxZ)/2+dz*edge};
   const color=door?doorColor:!valid?guides.coral:tool==='aqueduct'||tool==='intake'?guides.mint:guides.stone;
   chevron(this.ghost,marker,facing,color);
  }
 }
 orient(delta:number){this.az+=delta;this.cameraUpdate();}
 draw(t:number,world:World,fraction:number,moving:boolean){
  // Weather follows the live day even when the sun map holds a preview phase.
  const today=day(world);
  if(today!==this.weatherDay){
   this.weatherDay=today;
   const next=activeWeather(world);
   if(next?.kind!==this.weather?.kind||next?.severity!==this.weather?.severity){
    this.weather=next;this.setPhase(this.phase);
   }
  }
  const dt=T.MathUtils.clamp(t-this.lastSpinTime,0,.1);this.lastSpinTime=t;
  // Advance poses, travel and dust together, without catching up paused time.
  if(moving){this.animationTime+=dt;this.walkFraction=fraction;}
  const storm=this.weather?.kind==='sandstorm'&&this.level===SURFACE?this.weather.severity:0;
  this.dust.visible=storm>0;
  if(storm){
   this.dustTint.opacity=(.19+.05*storm)*(this.phase===3?.55:1);
   for(let i=0;i<this.dust.children.length;i++){
    this.dust.children[i].position.x=CX+15*Math.sin(this.animationTime*.087+i*2.4);
   }
  }
  // Reuse a single power network snapshot rather than recomputing it per gear.
  if(moving&&this.machines.size)for(const network of powerNetworks(world)){
   if(!network.supply)continue;
   for(const id of network.keys){
    const machine=this.machines.get(id);if(!machine)continue;
    if((machine.kind==='mill'||machine.kind==='pump')&&(!network.ok||world.facilities[id]?.paused))continue;
    for(const r of machine.rotors)r.rotation.z+=r.userData.spin*dt;
   }
  }
  const workers=world.agents;
  const warmth=.93+.055*Math.sin(this.animationTime*1.9)+.015*Math.sin(this.animationTime*4.7);
  for(const [id,{dark,glow}] of this.hearths){
   glow.visible=this.phase===3&&sleepingOccupants(world,id)>0;
   dark.visible=!glow.visible;
   if(glow.visible)glow.material.color.setRGB(1,.52*warmth,.08*warmth);
  }
  const collecting=new Set<string>();
  for(const {job} of workers)if(job?.type==='work')collecting.add(job.at);
  const pulse=.5+.5*Math.sin(this.animationTime*4.8);
  this.stream.visible=isVisibleAtCutaway(WATER_LEVEL,this.level)&&effectiveStreamFlow(world)>0;
  if(moving)this.stream.current.value=t;
  for(const [id,work] of this.industry){const f=world.facilities[id];if(!f)continue;
   if(work.ring){
    work.ring.visible=collecting.has(id);
    if(work.ring.visible)work.ring.scale.setScalar(.9+.1*pulse);
    if(work.kind==='pit')continue;
   }
   if(work.flag){
    const wind=this.animationTime*3;
    work.flag.rotation.y=.22+(work.ring?.visible ? .28 : .17)*Math.sin(wind);
    work.flag.rotation.z=.04*Math.sin(wind*1.7);
    for(let i=0;i<work.items.length;i++)work.items[i].visible=i<f.stock.fuel;
    continue;
   }
   if(work.vents){
    const charge=T.MathUtils.clamp(f.heat/130,0,1);
    // Fade through the final unit before homes start receiving stored heat.
    const radiating=T.MathUtils.smoothstep(f.heat,15,16);
    work.vents.emissiveIntensity=(.48*radiating+1.65*charge)*(this.phase===3?1:this.phase===2?.48:.22);
    continue;
   }
   if(work.kind==='brush'){
    work.items[0].visible=f.stock.fuel>0;
    const sway=work.ring?.visible ? .096*Math.sin(this.animationTime*9) : 0;
    work.plot?.update(true,T.MathUtils.clamp(f.growth??1,0,1),sway);
    continue;
   }
   if(work.plot){
    work.plot.update((f.moisture??0)>0,T.MathUtils.clamp(f.growth??0,0,1));
    continue;
   }
   if(work.basin&&work.outlets){
    const volume=f.stock.water;
    work.basin.visible=volume>0;
    for(const {ribbon,tank} of work.sluices??[])ribbon.visible=volume>0||(world.facilities[tank]?.stock.water??0)>0;
    if(!work.basin.visible)continue;
    work.basin.scale.y=.035+.11*Math.min(1,volume/AQUEDUCT_CAPACITY);
    const flowing=work.outlets.some(dst=>{
     const target=world.facilities[key(dst)];
     if(!target)return false;
     if(isCrop(dst.kind))return (target.moisture??0)<.95;
     return target.stock.water<(dst.kind==='cistern'?CISTERN_CAPACITY:AQUEDUCT_CAPACITY);
    });
    work.items.forEach((glint,i)=>{
     const phase=((flowing?this.animationTime*1.3:0)+(i+.5)/work.items.length)%1;
     glint.position.z=.04+(glint.userData.out?phase:1-phase)*.42;
     glint.scale.z=.112*Math.sin(phase*Math.PI);
    });
    continue;
   }
   if(work.basin){
    const tank=work.kind==='cistern',volume=tank?f.stock.water:(f.supply??0);
    const fill=Math.min(1,Math.max(0,volume/(tank?CISTERN_CAPACITY:INTAKE_CAPACITY)));
    work.basin.visible=fill>0;
    work.basin.position.y=(tank?.19+.533*fill:.12+.175*fill)+.003*Math.sin(this.stream.current.value*2);
    for(let i=1;i<work.basin.children.length;i++)work.basin.children[i].position.x=.34*Math.sin(this.stream.current.value*1.1+i*2.4);
    if(tank){
     const gauge=work.items[0];gauge.visible=work.basin.visible;
     gauge.scale.y=.533*fill;gauge.position.y=.19+gauge.scale.y/2;
    }else work.items.forEach((jug,i)=>jug.visible=f.stock.water>2*i);
    continue;
   }
   if(work.kind==='charburner'){
    work.items.forEach((ember,i)=>{
     ember.visible=f.firing>0;
     if(ember.visible)ember.scale.y=.026+.005*Math.sin(this.animationTime*6+i);
    });
    continue;
   }
   if(work.kind==='kiln'||work.kind==='glazer'){
    work.items.forEach((flame,i)=>{
     flame.visible=f.firing>0;
     if(!flame.visible)return;
     const flicker=Math.sin(this.animationTime*8+i);
     if(i===3)flame.scale.setScalar(.94+.09*flicker);
     else flame.scale.y=(i===1?.185:.121)+.034*flicker;
    });
    continue;
   }
   if(work.kind==='rack'){
    work.items.forEach((brick,i)=>brick.visible=i<4?f.drying>0:i-4<f.stock.green);
    continue;
   }
   const count=Math.min(4,Math.ceil(f.stock.brick/4));
   work.items.forEach((item,i)=>item.visible=i<count);
  }
  if(this.settlers!==workers.length)this.population(workers.length);
  this.agentRing.visible=false;
  const lift=(cell:Pos)=>this.lastTrails?.[key(cell)] ? .049 : cell.y===elevation(cell.x,cell.z) ? -.012 : 0;
  for(let i=0;i<this.settlers;i++){
   const worker=workers[i];if(!worker)continue;
   const a=this.agents[i],route=worker.route;
   const rawStep=worker.step+this.walkFraction*(worker.stepRate??2.45);
   const crossed=rawStep>=1&&!!route[1];
   const p=crossed?route[0]:worker.pos,q=crossed?route[1]:route[0]??p;
   const step=route.length?Math.min(.999,crossed?rawStep-1:rawStep):0;
   const pt=sampleWalk(this.blocks,p,q,step);
   if(a.workerId!==worker.id){
    a.workerId=worker.id;a.prevX=a.prevZ=undefined;
    a.from=worker.pos;a.previous=undefined;a.stride=a.walk=0;
    if(route.length)a.g.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);
   }
   if(a.from!==p){a.previous=a.from;a.from=p;}
   if(!route.length)a.previous=undefined;
   const next=route[crossed?2:1];
   if(step>.8&&next)roundCorner(pt,walkPoint(this.blocks,p),walkPoint(this.blocks,q),walkPoint(this.blocks,next),1-step);
   if(step<.2&&a.previous)roundCorner(pt,walkPoint(this.blocks,a.previous),walkPoint(this.blocks,p),walkPoint(this.blocks,q),step);
   a.g.visible=!isSleepingIndoors(world,worker)&&(this.level===SURFACE||pt.y<=this.level+.05);
   a.g.position.set(pt.x,pt.y,pt.z);
   poseGecko(a,worker,this.animationTime,moving?dt:0);
   // The soles meet sand or the raised path cap; keep the tracking anchor on
   // sampleWalk so a threshold transition cannot jolt the follow camera.
   a.body.position.y=T.MathUtils.lerp(lift(p),lift(q),T.MathUtils.smoothstep(step,.28,.72))/a.g.scale.y;
   if(worker.id===this.selectedAgentId&&a.g.visible){
    this.agentRing.visible=true;
    // Follow the walk surface rather than the body's vertical bob.
    this.agentRing.position.set(pt.x,pt.y+.06,pt.z);
    // Aim for at least 24 screen pixels per unit on narrow viewports.
    const scale=T.MathUtils.clamp(24*(this.camera.top-this.camera.bottom)/this.viewHeight,1,1.8);
    this.agentRing.scale.setScalar(scale*(1+.04*a.walk*Math.sin(this.animationTime*4)));
   }
  }
  this.drawGeckos?.(this.agents);
  this.renderer.render(this.scene,this.camera);this.drawLabels();
 }
}
