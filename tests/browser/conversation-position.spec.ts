import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet,stopDrawing} from './freeRoam';

test('089B and the active conversation agree during a fight and after a hit to armour',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);await stopDrawing(page);
 const handle=await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  return w.createChar(4,7,p.x,p.y+3.25,p.z);
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)!==undefined,handle);
 const stage=await page.evaluateHandle(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(h);
  w.freezePedPosition(h,true);w.setCharHeading(1,0);w.setCharHeading(h,180);
  w.addArmourToPed(h,50);
  const c=r.game.conversations;
  c.startSettingUp(h);c.setUpNode('DEAL1','DEAL2',undefined,-1,-1,-1);c.setUpNode('DEAL2',undefined,undefined,-1,-1,-1);
  const slot=c.finishSettingUp(true,g.gameTimeMs());
  const check=()=>{
   // dealer.scm +998 checks local 0, gf_meeting.scm +555 checks local 15.
   const query=(index:number)=>{
    const t=r.start(0,[],{space:Uint8Array.of(0x9b,8,3,index,0,0x4e,0)}).thread;
    t.locals.setInt32(index*4,h,true);t.run(g.gameTimeMs(),10,1);
    return t.condition;
   };
   return {dealer:query(0),meeting:query(15),slot:slot.inPosition};
  };
  const hit=()=>{
   const {health,armour}=p,at=g.gameTimeMs();
   const accepted=!!g.pedestrians().damageCollider(p.collider.handle,3,{x:0,z:-1},'bullet',{weapon:22,piece:3});
   // Stop the independent flee response. Keep the hit source while clearing only the weapon record.
   w.givePedScriptedTask(h,{kind:'standStill',time:10000},0x05ba);
   w.clearPedLastWeaponDamage(h);
   return {accepted,at,hpLost:health-p.health,armourLost:armour-p.armour,after:w.isPlayerInPositionForConversation(h)};
  };
  const deadlineSample=()=>({at:g.gameTimeMs(),last:p.lastDamagedBy?.playerHitMs,npcSpeed:p.actor.player.speed,
   heading:w.pedHeading(h),playerHeading:w.pedHeading(1),...check()});
  return {check,hit,deadlineSample};
 },handle);
 const read=()=>stage.evaluate(s=>s.check());
 const ready={dealer:true,meeting:true,slot:true},blocked={dealer:false,meeting:false,slot:false};
 await expect.poll(read).toEqual(ready);
 // An untargeted punch misses at this range. Its fight task outlasts the swing.
 await page.keyboard.press('ControlLeft');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.weapons().fightStance&&g.sim.player.speed<.1;
 },undefined,{timeout:3000});
 await expect.poll(read,{timeout:1500}).toEqual(blocked);
 await expect.poll(read,{timeout:6000}).toEqual(ready);
 const hit=await stage.evaluate(s=>s.hit());
 console.log('conversation hit',hit);
 expect(hit).toMatchObject({accepted:true,hpLost:0,after:false});
 expect(hit.armourLost).toBeGreaterThan(0);
 await expect.poll(read).toEqual(blocked);
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()-at>=5000,hit.at);
 const before=await stage.evaluate(s=>s.deadlineSample());
 console.log('before deadline',before);
 expect(before).toMatchObject({...blocked,last:hit.at,npcSpeed:0,heading:180});
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()-at>=6000,hit.at);
 await expect.poll(read).toEqual(ready);
 const final=await page.evaluate(at=>{
  const g=(window as any).__game;
  return {elapsed:g.gameTimeMs()-at,errors:g.missionForProfiling().snapshot().gaveUp,faults:g.state().subsystemFaults};
 },hit.at);
 console.log('conversation resumed',final);
 expect(final.elapsed).toBeGreaterThanOrEqual(6000);
 expect(final).toMatchObject({errors:[],faults:[]});
});
