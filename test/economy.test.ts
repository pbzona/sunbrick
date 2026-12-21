import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newWorld,tick,addSite,remove,stock,stored,phase,phaseAt,day,nextCold,isCold,buildingStatus,reach,HOUR,type World} from '../src/economy';
import {key,lit,type Block} from '../src/sim';
const run=(w:World,seconds:number)=>{for(let i=0;i<seconds*8;i++)tick(w,.125);};
const building=(w:World,kind:Block['kind'])=>w.blocks.find(b=>b.kind===kind)!;

test('geckos bootstrap the full chain from no clay, fuel, or dry bricks',()=>{
 const w=newWorld();const inv=stock(w);
 assert.equal(inv.clay+inv.green+inv.fuel,0);assert.equal(inv.brick,14);
 let sawClay=false,sawFuel=false,sawDry=false,sawFiring=false,sawBrickCargo=false,sawNightFiring=false;
 for(let i=0;i<700;i++){
  tick(w,.125);
  sawClay ||= w.agents.some(a=>a.cargo?.good==='clay');sawFuel ||= w.agents.some(a=>a.cargo?.good==='fuel');sawDry ||= w.agents.some(a=>a.cargo?.good==='green');
  const firing=w.facilities[key(building(w,'kiln'))].firing>0;
  sawFiring ||= firing;sawNightFiring ||= firing&&phase(w)===3;sawBrickCargo ||= w.agents.some(a=>a.cargo?.good==='brick');
 }
 assert.ok(sawClay&&sawFuel&&sawDry&&sawFiring&&sawNightFiring&&sawBrickCargo);
 assert.ok(w.produced>=4);
 assert.ok(stored(w,'brick')>inv.brick);
 assert.equal(stock(w).brick+w.agents.reduce((n,a)=>n+(a.cargo?.good==='brick'?a.cargo.amount:0),0),14+w.produced);
});

test('queuing does not spend stock, and a new room needs delivered bricks and completed work',()=>{
 const w=newWorld(),p={x:5,y:0,z:6};
 assert.equal(addSite(w,p,'room',2),'');assert.equal(stock(w).brick,14);assert.equal(w.sites[key(p)].delivered,0);
 assert.match(addSite(w,{...p,y:1},'room',2),/flat roof/);
 let sawDeliveryBeforeCompletion=false;
 for(let i=0;i<280;i++){tick(w,.125);if(w.sites[key(p)]?.delivered===4)sawDeliveryBeforeCompletion=true;}
 assert.ok(sawDeliveryBeforeCompletion);
 assert.equal(w.sites[key(p)],undefined);assert.equal(w.blocks.find(b=>key(b)===key(p))?.site,false);assert.equal(w.delivered,4);
 assert.equal(addSite(w,{...p,y:1},'room',2),'');
});

test('with an empty store and no kiln, time cannot mint bricks',()=>{
 const w=newWorld(),depot=w.facilities[key(building(w,'depot'))];depot.stock.brick=0;
 assert.equal(remove(w,building(w,'kiln')),'');depot.stock.brick=0;
 const p={x:5,y:0,z:6};addSite(w,p,'room',2);run(w,210);
 assert.equal(w.produced,0);assert.equal(stock(w).brick,0);assert.equal(w.sites[key(p)].delivered,0);
});

test('solar exposure accelerates a batch, but shade still dries it',()=>{
 const sun=newWorld(),shade=newWorld();sun.time=shade.time=15*HOUR;
 const rack=building(shade,'rack'),block:Block={...rack,x:rack.x-1,y:0,kind:'room'};
 shade.blocks=[...shade.blocks,block];shade.facilities[key(block)]={stock:{clay:0,fuel:0,green:0,food:0,brick:0},heat:50,drying:0,firing:0};
 assert.equal(lit(sun.blocks,building(sun,'rack'),2,.28),true);
 assert.equal(lit(shade.blocks,rack,2,.28),false);
 for(const w of [sun,shade])w.facilities[key(building(w,'rack'))].drying=.001;
 run(sun,5);run(shade,5);
 assert.ok(sun.facilities[key(building(sun,'rack'))].drying>shade.facilities[key(rack)].drying);
 assert.ok(shade.facilities[key(rack)].drying>1);
});

test('forecast and cold spell follow the colony clock; a warm wall buffers a home',()=>{
 const a=newWorld(),b=newWorld();assert.equal(nextCold(a),3);assert.equal(phaseAt(22),3);
 a.time=b.time=(3*24+20)*HOUR;
 assert.equal(day(a),4);assert.equal(isCold(a),true);
 const home=building(a,'room');const wall:Block={...home,x:home.x-1,kind:'heat'};
 b.blocks=[...b.blocks,wall];b.facilities[key(wall)]={stock:{clay:0,fuel:0,green:0,brick:0,food:0},drying:0,firing:0,heat:70};
 run(a,10);run(b,10);
 assert.ok(b.facilities[key(home)].heat>a.facilities[key(home)].heat);
});

test('a pitched roof level plan without stairs is reported as unreachable',()=>{
 const w=newWorld(),home=building(w,'room'),p={...home,y:1};assert.equal(addSite(w,p,'rack',2),'');
 const site=w.blocks.find(b=>key(b)===key(p))!;assert.equal(reach(w,site),false);assert.match(buildingStatus(w,site),/No walking route/);
});

test('cancelling a supplied plan returns its bricks without increasing lifetime production',()=>{
 const w=newWorld(),p={x:5,y:0,z:6};addSite(w,p,'room',2);
 for(let i=0;i<240&&!w.sites[key(p)].delivered;i++)tick(w,.125);
 const fed=w.sites[key(p)].delivered;assert.ok(fed>0);
 const before=stock(w).brick,produced=w.produced;assert.equal(remove(w,p),'');assert.equal(stock(w).brick,before+fed);assert.equal(w.produced,produced);
});
