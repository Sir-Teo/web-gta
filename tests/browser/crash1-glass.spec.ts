import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {EXPLOSION} from '../../src/combat/nativeExplosion';
import {endStoryMission} from './freeRoam';
import {readScmHeader,decodeScmInstructions} from '../../src/assets/scm';

async function burningDesire(page:Page,weapon:number){
 test.setTimeout(120000);
 const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const header=readScmHeader(main),mission=header.missions[22];
 expect(header.objectNames[130]).toBe('BD_WINDOW');
 // CRASH1's actual placement subroutine (before RETURN), including l101[0..7].
 const code=main.slice(mission.start+40373,mission.start+40879);
 const ops=decodeScmInstructions(code,0,code.length);
 expect(ops.filter(n=>n.opcode===0x029b).map(n=>n.parameters[0].value)).toEqual([-130,-130,-130,-130,-130,-139,-130,-130]);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const x=weapon===5?2345.9140625:2336.02294921875;
 await page.evaluate(({x,weapon})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,x,weapon===5?-1192:-1192.5,28.1);
 },{x,weapon});
 await page.waitForFunction(x=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&Math.abs(s.player.position.x-x)<2&&g.gameTimeMs()>1000;
 },x);
 const handles=await page.evaluate(({code,weapon})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const t=r.start(0,[],{space:new Uint8Array([...code,0x4e,0]),mission:true}).thread;
  if(t.run(0,100,.5)!=='terminated')throw Error('CRASH1 placement did not complete');
  r.world.givePedWeapon(1,weapon,weapon===5?1:30);r.world.setPedCurrentWeapon(1,weapon);g.turnPlayer(Math.PI);
  return (weapon===5?[101,102,106]:[102,107,101,106]).map(k=>t.locals.getInt32(k*4,true) as number);
 },{code:Array.from(code),weapon});
 await page.waitForFunction(ids=>ids.every(h=>(window as any).__game.scriptObjectViews().bodyOf(h)?.numColliders()),handles);
 await page.waitForFunction(id=>{
  const g=(window as any).__game,w=g.weapons();
  return g.sim.player.grounded&&w.ready&&w.inventory.selected===id&&!g.render().nativeCharacter?.jumping;
 },weapon);
 return handles;
}

test('Burning Desire: a bat cracks then shatters the script window without deleting its mission handle',async({page})=>{
 const handles=await burningDesire(page,5);
 const pane=await page.evaluate(async([id,other,special])=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects,w=g.weapons(),views=g.scriptObjectViews();
  const {model,position}=objects.at(id);
  const audio='/src/audio/native/NativeCollisionAudio.ts';
  const proto=(await import(/* @vite-ignore */audio)).NativeCollisionAudio.prototype,report=proto.reportGlassCollisionEvent;
  const events:any[]=[];
  proto.reportGlassCollisionEvent=function(event:string,pos:any){
   if(event==='hit'||event==='breakFast')events.push({event,pos:{...pos}});
   return report.call(this,event,pos);
  };
  const active=(h:number)=>!!views.bodyOf(h)?.collider(0).isEnabled()&&views.bodyOf(h).isEnabled();
  const sample=()=>{
   const o=objects.at(id);
   return {exists:objects.exists(id),visible:o.visible,usesCollision:o.usesCollision,
    damaged:r.world.objectHasBeenDamaged(id),collider:active(id),panes:g.glass().panes,
    neighbours:[other,special].every(h=>objects.at(h).visible&&active(h))};
  };
  const original=w.resolveStrike;
  w.resolveStrike=function(strike:any){
   const p=g.sim.player.position,heading=g.sim.player.heading;
   const probe={x:p.x+.7*Math.sin(heading),y:p.y+1,z:p.z+.7*Math.cos(heading)};
   const gap=views.bodyOf(id).collider(0).contactShape(new g.RAPIER.Ball(.5),probe,{x:0,y:0,z:0,w:1},0)?.distance;
   const before=sample(),result=original.call(this,strike);
   g.paneStrike={combo:strike.combo,move:strike.move,at:g.gameTimeMs(),gap,before,after:sample(),events};
   return result;
  };
  g.paneSample=sample;
  g.scriptGlassEvents=events;
  return {model,position,special:objects.at(special).model};
 },handles);
 expect(pane).toMatchObject({model:'BD_WINDOW',special:'BD_WINDOW_SHATTER'});
 const swing=async()=>{
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return !g.weapons().fightStance&&(!g.paneStrike||g.gameTimeMs()-g.paneStrike.at>1000);
  });
  await page.evaluate(({x,y})=>{
   const g=(window as any).__game,z=-y+.9;
   g.placePlayer(x,g.groundAt(x,z,29.4)+.025,z);g.turnPlayer(Math.PI);g.paneStrike=undefined;
  },pane.position);
  await page.waitForFunction(()=>{
   const g=(window as any).__game,w=g.weapons();
   return g.sim.player.grounded&&!g.render().nativeCharacter?.jumping&&w.ready&&w.inventory.selected===5;
  });
  await page.keyboard.press('ControlLeft');
  const strike=await (await page.waitForFunction(()=>(window as any).__game.paneStrike,undefined,{timeout:5000})).jsonValue();
  console.log('CRASH1',JSON.stringify(strike));
  expect(strike).toMatchObject({combo:'BBALLBAT',move:0});
  expect(strike.gap).toBeLessThan(0);
  return strike;
 };
 const intact={exists:true,visible:true,usesCollision:true,damaged:false,collider:true,panes:0,neighbours:true};
 const first=await swing();
 expect(first).toMatchObject({before:intact,after:intact});
 const second=await swing();
 expect(second.at-first.at).toBeGreaterThan(1000);
 expect(second.before).toEqual(intact);
 expect(second.after).toMatchObject({exists:true,visible:false,usesCollision:false,damaged:true,panes:30,neighbours:true});
 expect(first.events).toEqual([{event:'hit',pos:pane.position}]);
 expect(second.events).toEqual([...first.events,{event:'breakFast',pos:pane.position}]);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.paneSample())).toEqual({
  exists:true,visible:false,usesCollision:false,damaged:true,collider:false,panes:0,neighbours:true,
 });
 // Physical glass and 0723 BREAK_OBJECT own separate flags. Check both a
 // naturally broken window and a fresh pane, including repeated commands.
 const commands=await page.evaluate(([id,other,special])=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects;
  const run=(handle:number)=>{
   const o=objects.at(handle),{x,y,z}=o.position;
   const smashed=()=>r.world.hasObjectOfTypeBeenSmashed(x,y,z,.1,o.model);
   const before=smashed(),health=o.health,proof=o.proofs.explosion,firstEvent=g.scriptGlassEvents.length;
   r.world.breakObject(handle,1);r.world.breakObject(handle,0);
   return {before,after:smashed(),damaged:r.world.objectHasBeenDamaged(handle),sameHealth:health===o.health,
    sameProof:proof===o.proofs.explosion,collider:g.scriptObjectViews().bodyOf(handle).collider(0).isEnabled(),
    queued:objects.broken.some((entry:any)=>entry.handle===handle),panes:g.glass().panes,
    events:g.scriptGlassEvents.slice(firstEvent),position:o.position};
  };
  const prior=run(id),fresh=run(other);
  r.world.breakObject(special,1);
  return {prior,fresh,special:objects.broken.some((entry:any)=>entry.handle===special&&entry.justFaces)};
 },handles);
 const common={before:false,after:true,damaged:true,sameHealth:true,sameProof:true,collider:false,queued:false};
 expect(commands.prior).toMatchObject({...common,panes:0,events:[]});
 expect(commands.fresh).toMatchObject({...common,panes:30,events:[{event:'breakFast',pos:commands.fresh.position}]});
 expect(commands.special).toBe(true);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});

const intact={exists:true,visible:true,usesCollision:true,damaged:false,collider:true};
const broken={exists:true,visible:false,usesCollision:false,damaged:true,collider:false};
for(const weapon of [25,22])test(weapon===25?
 'Burning Desire: one shotgun blast breaks the scripted ground-floor window on a later pellet':
 'Burning Desire: explosion proof protects the shot window while the pane upstairs shatters',async({page})=>{
 const handles=await burningDesire(page,weapon);
 const result=await page.evaluate(async({handles:[id,upper,adjacent,special],weapon,grenade})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects,w=g.weapons(),views=g.scriptObjectViews();
  // The middle pair has a clear street-facing opening 0.5 m above centre.
  const position=objects.at(id).position,above=objects.at(upper).position;
  const active=(h:number)=>!!views.bodyOf(h)?.collider(0).isEnabled()&&views.bodyOf(h).isEnabled();
  const pane=(h:number)=>{
   const o=objects.at(h);
   return {exists:objects.exists(h),visible:o.visible,usesCollision:o.usesCollision,
    damaged:r.world.objectHasBeenDamaged(h),collider:active(h)};
  };
  const events:any[]=[];
  const sample=()=>({lower:pane(id),upper:pane(upper),panes:g.glass().panes,events:events.slice(),
   neighbours:[adjacent,special].every(h=>objects.at(h).visible&&active(h))});
  const audio='/src/audio/native/NativeCollisionAudio.ts';
  const proto=(await import(/* @vite-ignore */audio)).NativeCollisionAudio.prototype,report=proto.reportGlassCollisionEvent;
  const spread=w.aimSpread,original=w.onObjectShot;
  const contacts:any[]=[];let rolls=0;
  try{
   proto.reportGlassCollisionEvent=function(event:string,pos:any){
    if(event==='hit'||event==='breakFast')events.push({event,pos:{...pos}});
    return report.call(this,event,pos);
   };
   w.aimSpread=(direction:any)=>direction;
   w.onObjectShot=function(...args:any[]){
    const target=views.objectForCollider(args[0].collider.handle);
    contacts.push({target,point:args[1],weapon:args[4],pellets:args[6]?.length??0});
    if(target!==id)return original.apply(this,args);
    const draw=Math.random;
    try{
     // Fail the first roll after a crack. The next pellet should win.
     Math.random=()=>++rolls===1?0:.6;
     return original.apply(this,args);
    }finally{Math.random=draw;}
   };
   const before=sample(),fired=g.fireAt(position.x,position.z+.5,-position.y),after=sample();
   const trace={id,models:[objects.at(id).model,objects.at(upper).model],position,above,before,fired,contacts,rolls,after};
   if(weapon===25)return trace;
   // The grenade has a 9 m radius and force 300 against an uproot limit of 125.
   // From 6 m inside it reaches both panes and misses CJ and the next bay.
   const origin={x:position.x,y:position.z,z:-position.y-6};
   const proofs={...objects.at(id).proofs};
   objects.setProofs(id,{...proofs,explosion:true});
   w.debugExplosion(origin,grenade);
   const protectedHit=sample();
   objects.setProofs(id,proofs);
   w.debugExplosion(origin,grenade);
   return {...trace,proofs,protectedHit,unprotectedHit:sample()};
  }finally{w.onObjectShot=original;w.aimSpread=spread;proto.reportGlassCollisionEvent=report;}
 },{handles,weapon,grenade:EXPLOSION.grenade});
 console.log('CRASH1 impacts',JSON.stringify(result));
 const initial={lower:intact,upper:intact,panes:0,events:[],neighbours:true};
 expect(result.models).toEqual(['BD_WINDOW','BD_WINDOW']);
 expect(result.before).toEqual(initial);
 expect(result.fired).toBe(true);
 expect(result.contacts).toMatchObject([{target:result.id,weapon}]);
 const lower={event:'breakFast',pos:result.position},upper={event:'breakFast',pos:result.above};
 if(weapon===25){
  expect(result.contacts[0].pellets).toBeGreaterThanOrEqual(3);
  expect(result.rolls).toBe(2);
  expect(result.after).toEqual({...initial,lower:broken,panes:30,events:[lower]});
 }else{
  expect(result.after).toEqual(initial);
  expect(result).toMatchObject({
   proofs:{explosion:false},
   protectedHit:{...initial,upper:broken,panes:5,events:[upper]},
   unprotectedHit:{...initial,lower:broken,upper:broken,panes:10,events:[upper,lower]},
  });
 }
});

test('a mission can break another instance of a loaded glass model in the same tick it creates it',async({page})=>{
 const [loaded]=await burningDesire(page,5);
 const state=await page.evaluate(async id=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects,views=g.scriptObjectViews();
  const {model,position}=objects.at(id),at={...position,y:position.y+2};
  const path='/src/audio/native/NativeCollisionAudio.ts';
  const proto=(await import(/* @vite-ignore */path)).NativeCollisionAudio.prototype,report=proto.reportGlassCollisionEvent;
  const events:any[]=[];
  try{
   proto.reportGlassCollisionEvent=function(event:string,pos:any){
    events.push({event,pos:{...pos}});
    return report.call(this,event,pos);
   };
   const o=objects.create(model,at,{external:false,missionCleanup:false});
   const loadedMesh=!!views.modelBounds(model),hasView=!!views.bodyOf(o.handle);
   r.world.breakObject(o.handle,1);r.world.breakObject(o.handle,1);
   return {at,events,loadedMesh,hasView,visible:o.visible,usesCollision:o.usesCollision,broken:o.broken,panes:g.glass().panes};
  }finally{proto.reportGlassCollisionEvent=report;}
 },loaded);
 expect(state).toMatchObject({loadedMesh:true,hasView:false,visible:false,usesCollision:false,broken:true,
  panes:30,events:[{event:'breakFast',pos:state.at}]});
});
