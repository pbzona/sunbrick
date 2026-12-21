import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W,H,PHASES, META, lookup, paths, lit, type Block,type Pos,type Tool, key } from './sim';
const palette={clay:0xc9825d,brick:0x9e4d37,dark:0x543330,grout:0xdaa482,roof:0xe4a981,teal:0x507b70,cream:0xf4cc95,olive:0x8b9262};
const matlib=new Map<string,T.MeshStandardMaterial>();
const box=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(1,12,8), cyl=new T.CylinderGeometry(1,1,1,12), rock=new T.DodecahedronGeometry(1,0);
function mat(c:number,e=0){let m=matlib.get(`${c}/${e}`);if(!m){m=new T.MeshStandardMaterial({color:c,roughness:.88,emissive:e});matlib.set(`${c}/${e}`,m);}return m;}
function part(g:T.Object3D,geo:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,c:number,e=0){const o=new T.Mesh(geo,mat(c,e));o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;}
const slab=(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:number,e=0)=>part(g,box,x,y,z,w,h,d,c,e);
const oval=(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:number,e=0)=>part(g,sphere,x,y,z,w,h,d,c,e);
const jar=(g:T.Object3D,x:number,y:number,z:number,s:number,c=0xa85e42)=>{oval(g,x,y+s*.51,z,s*.36,s*.52,s*.36,c);part(g,cyl,x,y+s*.93,z,s*.22,s*.12,s*.22,0x754838);part(g,cyl,x,y+s*.992,z,s*.15,.012,s*.15,0x3b2523);};
let seed=190;
function rng(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
function plant(g:T.Object3D,x:number,y:number,z:number,s:number){
 const base=new T.Group();base.position.set(x,y,z);g.add(base);
 for(let i=0;i<6;i++){const a=i*Math.PI/3;const m=oval(base,Math.sin(a)*s*.15,s*.22,Math.cos(a)*s*.15,s*.065,s*(.28+rng()*.13),s*.048,[0x799370,0x52745d,0xa7a972][i%3]);m.rotation.set(Math.cos(a)*.6,0,-Math.sin(a)*.6);}
}
function struts(g:T.Object3D,c:number){for(const x of [-.39,.39])for(const z of [-.38,.38])slab(g,x,.43,z,.045,.86,.045,c);}
function bricks(g:T.Group){
 for(const z of [-.392,.392])for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const x=-.324+.215*i+(j%2?.033:0);if(i===3&&j%2)continue;
  if(z>0&&Math.abs(x)<.18&&j<3)continue;
  slab(g,x,.165+.173*j,z,.187,.129,.029,[0xc47b57,0xcb8a64,0xc0805d,0xba7351][(i+j*3)%4]);
 }
 for(const x of [-.394,.394])for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  if(i===3&&j%2)continue;
  slab(g,x,.165+.173*j,-.324+.215*i+(j%2?.03:0),.025,.133,.185,[0xbd7653,0xc5835e,0xc18963][(i+j)%3]);
 }
}
function arch(g:T.Group,c:number,glow:number){
 slab(g,0,.237,.411,.34,.35,.021,palette.dark,glow);oval(g,0,.406,.424,.17,.164,.013,palette.dark,glow);
 for(const x of [-.194,.194])slab(g,x,.233,.441,.052,.36,.04,c);
 for(let i=0;i<7;i++){const a=(i+.5)*Math.PI/7;const m=slab(g,Math.cos(a)*.19,.408+Math.sin(a)*.19,.444,.082,.065,.048,c);m.rotation.z=a-Math.PI/2;}
 slab(g,0,.057,.442,.43,.056,.10,c);
}
function model(kind:Block['kind']){
 const g=new T.Group();
 if(kind==='stairs'){
  for(let i=0;i<8;i++){const h=(i+1)*.125;slab(g,0,h/2,.39-i*.11,.74,h,.117,i%2?0xc58960:0xcd9166);slab(g,0,h-.009,.435-i*.11,.76,.024,.029,0xe9b386);}
  for(const x of [-.38,.38]){for(let i=0;i<3;i++)slab(g,x,.23+i*.35,.38-i*.33,.033,.35,.033,0x553a36);const rail=slab(g,x,.69,.0,.037,.035,1.2,0x67463a);rail.rotation.x=.79;}
  return g;
 }
 if(kind==='awning'){
  struts(g,0x79503f);
  for(let i=0;i<7;i++)slab(g,.12*(i-3),.735+Math.abs(i-3)*.011,0,.123,.035,.94,i%2?0xd8a66c:0xa3a67c);
  for(const x of [-.431,.431])slab(g,x,.765,0,.024,.08,.965,palette.cream);
  return g;
 }
 slab(g,0,.044,0,.92,.088,.92,0x9e644e);
 slab(g,0,.48,0,.779,.82,.779,kind==='nursery'?0xb97753:0xb56f50);bricks(g);
 arch(g,kind==='nursery'?0xf0c696:0xe0aa7f,kind==='kiln'?0x8f2e13:kind==='nursery'?0x27150d:0);
 for(const x of [-.42,.42])for(const z of [-.42,.42])slab(g,x,.503,z,.075,.82,.075,0xd18d63);
 slab(g,0,.895,0,.93,.084,.93,0xdfa67e);
 slab(g,0,.951,0,.96,.055,.96,kind==='nursery'?0x54746a:kind==='kiln'?0xb96e4d:0xc68d6a);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)slab(g,(i-1)*.279,.982,(j-1)*.279,.267,.01,.267,kind==='nursery'?[0x769487,0x67887d,0x809b8c][(i+j)%3]:[0xe2a981,0xd1a07f,0xd8a486][(i+j)%3]);
 if(kind==='nursery'){
  for(let i=0;i<5;i++)slab(g,(i-2)*.13,.644,.463,.132,.082,.022,i%2?0xc5a87d:0x668e80);
  slab(g,0,.698,.477,.69,.028,.098,0x466b60);jar(g,-.395,.014,.53,.18);plant(g,-.395,.17,.53,.16);
 } else if(kind==='kiln'){
  for(const x of [-.27,.27]){slab(g,x,.722,.41,.12,.06,.023,0x744437);slab(g,x,.742,.429,.088,.018,.014,0xefad67,0x803415);}
  slab(g,0,.158,.458,.164,.056,.025,0xf48d41,0xa03410);
  for(let i=0;i<3;i++)oval(g,(i-1)*.055,.20,.463,.031,.064-i*.007,.02,0xffb350,0xa84e19);
 }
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
function freeOverlay(group:T.Group){
 group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.LineSegments){o.geometry.dispose();if(!Array.isArray(o.material))o.material.dispose();}});
 group.clear();
}
function gecko(c:number){
 const g=new T.Group();oval(g,0,.108,0,.073,.064,.143,c);oval(g,0,.16,.123,.106,.081,.1,c);oval(g,0,.115,.177,.081,.029,.07,0xeccc87);
 for(const x of [-.075,.075]){oval(g,x,.195,.15,.032,.038,.031,0xf5d78f);oval(g,x*1.15,.199,.17,.015,.025,.017,0x2b2926);oval(g,x*1.19,.21,.178,.006,.007,.006,0xffedc1);}
 for(let i=0;i<5;i++)oval(g,Math.sin(i*.63)*.042,.097-i*.011,-.134-i*.045,.044-i*.006,.038-i*.005,.049,c);
 const feet=[];
 for(const x of [-1,1])for(const z of [-1,1]){const foot=new T.Group();foot.position.set(x*.067,.065,z*.062);g.add(foot);oval(foot,x*.048,-.019,0,.058,.022,.025,c);for(let i=0;i<3;i++)oval(foot,x*(.077+i*.008),-.038,(i-1)*.026,.023,.009,.013,c);feet.push(foot);}
 return {g,feet};
}
export class Scene{
 scene=new T.Scene(); camera=new T.OrthographicCamera(-7,7,4,-4,.1,110); renderer:T.WebGLRenderer;
 sun=new T.DirectionalLight(0xffd3a5,2.4); hemi=new T.HemisphereLight(0xffe7c9,0x644e61,2.12);
 az=.58; elevation=.66; zoom=1; target=new T.Vector3(3.5,.18,3.05); viewWidth=1; viewHeight=1;
 objects=new T.Group(); highlights=new T.Group(); grid=new T.Group(); ghost=new T.Group(); agents:ReturnType<typeof gecko>[]=[]; nodes:Pos[][]=[]; terr=new T.Group(); ray=new T.Raycaster();
 overlay=true; level=-1; phase=2; buildingCache=new Map<Block['kind'],T.Group>();
 constructor(public host:HTMLElement,public drawLabels:()=>void){
  this.renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.09;
  this.renderer.domElement.setAttribute('aria-label','3D cliffside colony. Select a building tool and click a tile.');host.prepend(this.renderer.domElement);
  this.scene.add(this.terr,this.objects,this.highlights,this.grid,this.ghost,this.hemi,this.sun,this.sun.target);
  this.sun.castShadow=true;this.sun.shadow.mapSize.set(1536,1536);Object.assign(this.sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.1,far:36});this.sun.shadow.normalBias=.018;this.sun.shadow.bias=-.00025;
  this.land();batch(this.terr);
  for(let i=0;i<6;i++){const a=gecko([0xa8a968,0xd7ab62,0x88a087,0xc09861,0xbab87a,0x85a077][i]);this.agents.push(a);this.scene.add(a.g);}
  this.setPhase(2);new ResizeObserver(()=>this.resize()).observe(host);this.resize();
 }
 land(){
  const g=this.terr;
  const strata=[0xba825e,0xaa6d53,0x915e4e,0xa37157,0x7d574c,0x704d46,0x875b4b];
  for(let i=0;i<7;i++){
   const x=3.51+(rng()-.5)*.28,z=2.99+(rng()-.5)*.23;
   slab(g,x,-.18-i*.26,z,8.30-i*.19,.31,7.3-i*.16,strata[i]);
   for(let a=0;a<7;a++){const m=part(g,rock,x-3.6+a*1.16,-.24-i*.26,6.49-i*.075,.65,.165,.23,strata[(i+a%2)%7]);m.rotation.y=(rng()-.5)*.6;}
   for(let a=0;a<6;a++){const m=part(g,rock,7.53-i*.09,-.24-i*.26,z-2.6+a*1.04,.21,.16,.60,strata[(i+a%2)%7]);m.rotation.y=(rng()-.5)*.5;}
  }
  for(let x=0;x<W;x++)for(let z=0;z<H;z++){
   const n=rng(),col=n>.7?0xd5a178:n>.27?0xd9aa81:0xd2a17c;
   slab(g,x,-.038,z,.983,.076,.983,col);
   for(let k=0;k<3;k++){const px=x+(rng()-.5)*.83,pz=z+(rng()-.5)*.83;part(g,rock,px,.001,pz,.025+rng()*.06,.009,.018+rng()*.035,k===0?0xbf8e6d:0xe7b892);}
  }
  for(let i=0;i<13;i++){
   const x=-1.95+i*.93,z=-1.22-rng()*.5, hh=.72+rng()*2.2;
   const m=part(g,rock,x,hh*.21-1.12,z,.78+rng()*.4,hh,.61+rng()*.48,[0xa36b55,0xb57d5d,0xb88262,0x99614e][i%4]);m.rotation.set(rng()*.17,rng()*5,rng()*.20);
   m.castShadow=false;
  }
  for(const [x,z,s] of [[-.36,1.8,.39],[-.34,4.7,.32],[7.35,1.5,.33],[7.37,4.1,.46],[.25,6.25,.29],[6.95,6.27,.31],[.5,-.31,.32],[4,-.35,.42],[6.6,-.29,.28]])plant(g,x,.011,z,s);
  for(const [x,z,s] of [[.33,.4,.26],[.11,.47,.18],[7.23,5.5,.21],[7.15,5.78,.18],[3.63,6.25,.21],[4.39,6.28,.18]])jar(g,x,0,z,s);
  for(const x of [3.60,4.40]){slab(g,x,.258,6.39,.105,.51,.106,0x72503e);slab(g,x,.518,6.39,.16,.046,.14,0xe3b27d);}
  slab(g,4,.48,6.39,.91,.051,.08,0x9b654b);
  for(let i=0;i<7;i++){const f=slab(g,3.73+i*.09,.426-i%2*.027,6.41,.068,.087,.012,i%2?0xca9861:0x588779);f.rotation.z=(i-3)*.032;}
  // A few scree fragments on the lower ledge.
  for(let i=0;i<23;i++){const x=-.8+rng()*9,z=6.6+rng()*1.02;const m=part(g,rock,x,-1.81-rng()*.11,z,.10+rng()*.38,.095+rng()*.21,.12+rng()*.30,[0xb27c64,0x916557,0xc38f71][i%3]);m.rotation.y=rng()*6;}
 }
 setPhase(p:number){this.phase=p;const s=PHASES[p].sun??[-.65,.52,-.3];this.sun.target.position.set(3.5,0,3);this.sun.position.set(3.5+s[0]*11,s[1]*11,3+s[2]*11);this.sun.intensity=[2.25,2.55,2.7,.55][p];this.sun.color.setHex([0xffc48e,0xffe9cb,0xffbf81,0xa7b7f9][p]);this.hemi.color.setHex(p===3?0xabb6ee:0xffe3c3);this.hemi.intensity=p===3?1.6:2.08;}
 resize(){
  const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
  this.viewWidth=w;this.viewHeight=h;this.renderer.setSize(w,h,false);this.cameraUpdate();
 }
 cameraUpdate(){
  const a=this.viewWidth/this.viewHeight,v=Math.max(5.1,6.55/a)/this.zoom;this.camera.left=-v*a;this.camera.right=v*a;this.camera.top=v;this.camera.bottom=-v;
  const c=Math.cos(this.elevation),r=24;this.camera.position.set(this.target.x+Math.sin(this.az)*c*r,this.target.y+Math.sin(this.elevation)*r,this.target.z+Math.cos(this.az)*c*r);this.camera.lookAt(this.target);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
 }
 home(){this.az=.58;this.elevation=.66;this.zoom=1;this.target.set(3.5,.18,3.05);this.cameraUpdate();}
 project(x:number,y:number,z:number){const p=new T.Vector3(x,y,z).project(this.camera);return {x:(p.x*.5+.5)*this.viewWidth,y:(.5-p.y*.5)*this.viewHeight};}
 pick(cx:number,cy:number,bs:Block[],tool:Tool,level:number):Pos|null{
  const b=this.renderer.domElement.getBoundingClientRect();this.ray.setFromCamera(new T.Vector2((cx-b.left)/b.width*2-1,1-(cy-b.top)/b.height*2),this.camera);
  const ray=this.ray.ray;const out=new T.Vector3();
  if(level>=0){const h=tool==='remove'||tool==='inspect'?(level+.92):level;const p=ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-h),out);return p?this.inGrid(Math.round(p.x),level,Math.round(p.z)):null;}
  let selected:Block|undefined, dist=Infinity;
  for(const bl of bs){const x=bl.x,z=bl.z,y=bl.y;const p=ray.intersectBox(new T.Box3(new T.Vector3(x-.48,y,z-.48),new T.Vector3(x+.48,y+1,z+.48)),out);if(p&&ray.origin.distanceToSquared(p)<dist){dist=ray.origin.distanceToSquared(p);selected=bl;}}
  if(selected)return {x:selected.x,y:selected.y+((tool!=='inspect'&&tool!=='remove')?1:0),z:selected.z};
  const p=ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),out);return p?this.inGrid(Math.round(p.x),0,Math.round(p.z)):null;
 }
 inGrid(x:number,y:number,z:number){return x>=0&&z>=0&&x<W&&z<H?{x,y,z}:null;}
 rebuild(bs:Block[],phase:number,overlay:boolean,floor:number){
  this.objects.clear();freeOverlay(this.highlights);freeOverlay(this.grid);this.setPhase(phase);this.level=floor;this.overlay=overlay;
  for(const b of bs){let source=this.buildingCache.get(b.kind);if(!source){source=model(b.kind);batch(source);this.buildingCache.set(b.kind,source);}const m=source.clone();m.position.set(b.x,b.y,b.z);this.objects.add(m);if(floor>=0&&b.y>floor)m.visible=false;}
  const gridPts=[];const y=(floor<0?0:floor)+.018;
  for(let i=0;i<=W;i++)gridPts.push(i-.5,y,-.5,i-.5,y,H-.5);
  for(let i=0;i<=H;i++)gridPts.push(-.5,y,i-.5,W-.5,y,i-.5);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(gridPts,3));this.grid.add(new T.LineSegments(geom,new T.LineBasicMaterial({color:floor>0?0xf6dcac:0x7d5d50,transparent:true,opacity:floor>0?.48:.40,depthWrite:false})));
  if(overlay){
   const colors=[0xffdb90,0x456471];const combined=[[],[]] as number[][];
   const tile=(x:number,y:number,z:number,h:number,s:number)=>{const a=combined[s],d=.444; a.push(x-d,y+h,z-d,x-d,y+h,z+d,x+d,y+h,z+d,x-d,y+h,z-d,x+d,y+h,z+d,x+d,y+h,z-d);};
   for(let z=0;z<H;z++)for(let x=0;x<W;x++){
    const y=floor<0?0:floor;const here=lookup(bs,{x,y,z});if(!here)tile(x,y,z,.024,lit(bs,{x,y,z},phase,.07)?0:1);
   }
   for(const b of bs)if((floor<0||b.y<=floor)&&META[b.kind].roof)tile(b.x,b.y,b.z,1.006,lit(bs,b,phase)?0:1);
   combined.forEach((a,i)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3)); const m=new T.Mesh(g,new T.MeshBasicMaterial({color:colors[i],transparent:true,opacity:i?.31:.26,depthWrite:false,side:T.DoubleSide}));this.highlights.add(m);});
  }
  const pp=paths(bs);
  this.nodes=Array.from({length:6},(_,i)=>{
   const locations=[...pp.values()];let p=locations[(i*11+3)%locations.length];const seq=[p];const step=(p:Pos,d:Pos)=>{return Math.abs(p.x-d.x)+Math.abs(p.z-d.z)===1&&p.y===d.y||p.x===d.x&&p.z===d.z&&Math.abs(p.y-d.y)===1&&(lookup(bs,p.y<d.y?p:d)?.kind==='stairs');};
   for(let j=0;j<7;j++){const near=locations.filter(d=>step(p,d)&&key(d)!==key(seq.at(-2)??{x:-1,y:-1,z:-1}));if(!near.length)break;p=near[(i*11+j*3)%near.length];seq.push(p);}
   return [...seq,...seq.slice(1,-1).reverse()];
  });
 }
 preview(p:Pos|null,tool:Tool,valid:boolean){
  freeOverlay(this.ghost);if(!p)return;
  const color=valid?0xf4efbf:0xf18a75;
  const shape=new T.BoxGeometry(.965,tool==='inspect'||tool==='remove'?.055:.985,.965);
  const m=new T.Mesh(shape,new T.MeshBasicMaterial({color,transparent:true,opacity:.13,depthWrite:false}));m.position.set(p.x,p.y+(tool==='inspect'||tool==='remove'?1.025:.5),p.z);this.ghost.add(m);
  const edge=new T.LineSegments(new T.EdgesGeometry(shape),new T.LineBasicMaterial({color,transparent:true,opacity:.86}));edge.position.copy(m.position);this.ghost.add(edge);
 }
 orient(delta:number){this.az+=delta;this.cameraUpdate();}
 draw(t:number){
  for(let i=0;i<6;i++){
   const ns=this.nodes[i];if(!ns?.length)continue;const a=this.agents[i], k=t*(.49+i*.018)+i*.33,j=Math.floor(k)%ns.length,f=k-Math.floor(k),p=ns[j],q=ns[(j+1)%ns.length];
   a.g.visible=this.level<0||p.y<=this.level;
   a.g.position.set(T.MathUtils.lerp(p.x,q.x,f)+Math.sin(i*3)*.11,T.MathUtils.lerp(p.y,q.y,f)+Math.abs(Math.sin(k*13))*.024,T.MathUtils.lerp(p.z,q.z,f)+Math.cos(i*3)*.11);
   if(q.x!==p.x||q.z!==p.z)a.g.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);
   for(let j=0;j<4;j++)a.feet[j].rotation.y=Math.sin(k*13+j*Math.PI/2)*.58;
  }
  this.renderer.render(this.scene,this.camera);this.drawLabels();
 }
}
