import * as T from 'three';
import { MAX_POP, AQUEDUCT_CAPACITY, CISTERN_CAPACITY, INTAKE_CAPACITY, activeWeather, day, effectiveStreamFlow, isCrop, isHousing, isPowerNode, isSleepingIndoors, sleepingOccupants, powerNetworks, type SupplyRoute, type WeatherEvent, type Agent, type Good, type World } from '../economy';
import { canyonStream, canyonSurface, channel, groundHeight, pebbleMesh, sandstone, terraceMesh } from './terrain';
import { getMapDef, inBounds, isRiverTile, isStreamBank, landCells, MAX_TERRAIN, WATER_LEVEL } from '../sim/land';
import { trailCheck, type TrailMap } from '../sim/trails';
import { W, H, MIN, MAX, MAX_CANTILEVER, maxBuildLevel, SURFACE, baseCells, blockBounds, blockSize, occupiedCells, roofCells, isVisibleAtCutaway, cutawayPickable, elevation, ground, aqueductConnections, AQUEDUCT_IRRIGATION_RANGE, aqueductDownstream, previewAqueductFlow, GATHER_RANGE, gatherPostTargets, IRRIGATION_RANGE, isIrrigatedTile, COOLING_RANGE, isCooledTile, PHASES, SUN_SENSITIVE_KINDS, solarSensorFor, META, lookup, lit, type Block, type Pos, type Tool, key, FACINGS, TREADS, landings, sampleWalk, walkPoint, hasDirectionalEntrance, entranceTile, walkable, orientation, isBuild, validation, type Facing } from '../sim';
import { batch, box, cyl, dustBand, fireFalloff, firelight, height, jar, loads, mat, mesquite, oval, palette, part, pivot, rock, shadePool, slab, straw, timber, tileNoise, ventStone } from './materials';
import { brushBundle, brushGrove, claySeam, farmPlot, orchardPlot, plant, postPennant } from './flora';
import { aqueductPiece, clampVents, focusSun, joinWalls, model, planFrame, plaster, vigas, walled, type ModelKind, type Sluice } from './buildings';
import { chevron, coolingRim, coolingTint, footprint, freeOverlay, guideGeometry, guideLines, guides, solarTint, solarTints, sunRay, tileOverlay, workRing } from './overlays';
import { gecko, geckoBatches, poseGecko, roundCorner, type Gecko } from './geckos';

export { height };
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
let seed=190;
function rng(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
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
