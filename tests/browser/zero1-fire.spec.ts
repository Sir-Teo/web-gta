import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('ZERO1 waits for Zero to put out a nearby fire and can disable his response',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start}=readScmHeader(bytes).missions[72],block=(a:number,b:number)=>bytes.subarray(start+a,start+b);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,fires=r.game.fires;
  r.game.allowEmergencyServices=false;
  let zero=0,dm=0;
  const run=(code:Uint8Array,offset=0)=>{
   const space=new Uint8Array(offset+code.length+2);
   space.set(code,offset);space.set([0x4e,0],space.length-2);
   const t=r.start(offset,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(55*4,zero,true);t.locals.setInt32(338*4,dm,true);
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('ZERO1 block did not finish');
   return t.locals;
  };
  run(block(1195,1208));
  const p=w.pedPosition(1);
  zero=m.peds.create(4,290,{x:p.x-6,y:p.y,z:p.z});
  while(!m.peds.entity(zero)?.actor)await new Promise(requestAnimationFrame);
  // Apply Zero's proofs, custom in-vehicle and on-foot response, and fire extinguisher.
  dm=run(block(1463,1549)).getInt32(338*4,true);
  run(block(4917,4927));
  const ped=m.peds.entity(zero),ammo=w.pedWeaponAmmo(zero,42),model=ped.modelRef;
  const crowd=g.pedestrians(),areaShot=crowd.onAreaShot;
  let sprays=0;
  crowd.onAreaShot=(weapon:number,from:unknown,to:unknown,handle:number)=>{
   if(weapon===42&&handle===ped.collider.handle)sprays++;
   return areaShot.call(crowd,weapon,from,to,handle);
  };
  // Keep the original 074F branch and l165 marker, omitting only the shout sequence.
  const gate=block(5576,5737).slice();
  gate.fill(0,5594-5576,5730-5576);
  const wouldShout=()=>run(gate,5576).getInt32(165*4,true);
  const attempt=async(dx:number,limit:number,dz=0)=>{
   const at=w.pedPosition(zero),target={...at,x:at.x+dx,z:at.z+dz};
   const id=fires.startScriptFire(target,1,0);
   if(id<0)throw Error('No script fire available');
   const began=g.gameTimeMs();
   let shout:number|undefined;
   while(g.gameTimeMs()-began<limit){
    await new Promise(requestAnimationFrame);
    if(shout===undefined&&w.pedIsRespondingToEvent(zero,59))shout=wouldShout();
    if(fires.isExtinguished(id)&&!w.pedIsRespondingToEvent(zero,59))break;
   }
   const out=fires.isExtinguished(id),after=w.pedPosition(zero);
   fires.removeScriptFire(id);
   return {shout:shout??null,out,moved:Math.hypot(after.x-at.x,after.y-at.y)};
  };
  const far=await attempt(-23,1250),high=await attempt(3,1250,3);
  const near=await attempt(3,7000),after=wouldShout();
  run(block(14607,14614));
  const cleared=await attempt(-3,2000);
  crowd.onAreaShot=areaShot;
  return {model,ammo,sprays,remaining:w.pedWeaponAmmo(zero,42),far,high,near,after,cleared};
 });
 console.log('ZERO1 fire',result);
 expect(result).toMatchObject({model:'zero',ammo:1000,sprays:1,remaining:999,
  far:{out:false,shout:null},high:{out:false,shout:null},near:{out:true,shout:0},after:1,cleared:{out:false,shout:null}});
 expect(result.near.moved).toBeGreaterThan(1);
 expect(errors).toEqual([]);
});
