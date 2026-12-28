import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WantedSystem} from '../src/simulation/WantedSystem';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

// Keep the published catalog, IFP lookup and actual bindings on the ped skeleton.
let crowd:WorldPedestrians;
beforeAll(async()=>{
 await RAPIER.init();
 const base=pathToFileURL('public/play/world/').href;
 vi.stubGlobal('fetch',async(url:URL)=>new Response(new Uint8Array(await readFile(url))));
 const sim=new Simulation();
 crowd=new WorldPedestrians(sim,new Scene(),base,()=>undefined,new WantedSystem());
 return ()=>{crowd.dispose();sim.dispose();vi.unstubAllGlobals();};
});

test('new civilians have the fist guard and GIVE_MELEE_ATTACK_TO_CHAR binds the current gym style only',async()=>{
 const ped=await crowd.spawnScripted('MALE01',{x:0,y:0,z:0},0);
 expect(ped,crowd.snapshot().error??'missing civilian').toBeDefined();
 const view=ped!.view;
 expect(view.reactionDuration('fighta_block')).toBeCloseTo(28/60,5);
 expect(view.hasReaction('bat_block')).toBe(false);
 // Both requests are in flight, but only the latter style should reach the actor.
 crowd.setFightingStyle(ped!,5,6);
 for(const [style,prefix] of [[6,'fightc'],[7,'fightd'],[5,'fightb']] as const){
  crowd.setFightingStyle(ped!,style,6);
  await vi.waitFor(()=>expect(view.hasReaction(prefix+'_1')).toBe(true));
  expect(view.reactionDuration(prefix+'_block')).toBeCloseTo(28/60,5);
  expect(view.hasReaction(prefix+'_idle')).toBe(true);
  if(style===6)expect(view.hasReaction('fightb_block')).toBe(false);
 }
});

test('weapon grants load the right guard independently of the default held model pack',async()=>{
 const ped=(await crowd.spawnScripted('MALE01',{x:2,y:0,z:0},0))!;
 for(const [id,key] of [[5,'bat_block'],[11,'knife_block'],[15,'sword_block'],[10,'dildo_block'],[9,'fighta_block'],[14,'fighta_block']] as const){
  await crowd.loadHeldWeapon(id);
  crowd.giveWeapon(ped,id,1);
  await vi.waitFor(()=>expect(ped.weapon?.info.type).toBe(id));
  expect(ped.weapon?.block?.name.toLowerCase()).toBe(key);
  expect(ped.view.reactionDuration(key)).toBeCloseTo(28/60,5);
 }
});

test('a city officer has both fist and nightstick guards before drawing the nightstick',async()=>{
 const id=await crowd.spawnOfficer('lapd1',3,{x:4,y:0,z:0},0,undefined,undefined,false,undefined,undefined,undefined,undefined,'vehicleExit');
 const officer=crowd.scanPeds.find(p=>p.id===id)!;
 expect(officer.copWeapon).toBe('unarmed');
 expect(officer.view.hasReaction('cop_bat_1')).toBe(true);
 expect(officer.view.hasReaction('bat_idle')).toBe(true);
 for(const key of ['fighta_block','bat_block'])expect(officer.view.reactionDuration(key)).toBeCloseTo(28/60,5);
});

for(const guard of [true,false])test.each([
 ['UNARMED',5,0],['PISTOL_WHIP',7,22],
] as const)(`NPC %s against a ${guard?'guarding':'waiting'} civilian checks the live pose on the contact frame`,async(combo,hitFrame,weapon)=>{
 const attacker=(await crowd.spawnScripted('MALE01',{x:10,y:0,z:1},0))!;
 const defender=(await crowd.spawnScripted('MALE01',{x:10,y:0,z:1.9},Math.PI))!;
 const previous={meleeRandom:crowd['meleeRandom'],meleeControlRandom:crowd['meleeControlRandom'],
  onMeleeBlock:crowd.onMeleeBlock,gameTimeMs:crowd.gameTimeMs};
 onTestFinished(()=>{
  Object.assign(crowd,previous);
  crowd.soundEvents.clear();
  crowd.removeScripted(attacker);crowd.removeScripted(defender);
 });
 const blocked=vi.fn<NonNullable<WorldPedestrians['onMeleeBlock']>>();
 crowd.onMeleeBlock=blocked;
 crowd['meleeRandom']=()=>.25;
 let draws=0,tick=0;
 crowd['meleeControlRandom']=()=>draws++===0||!guard ? .8 : .005;
 crowd.gameTimeMs=()=>Math.trunc(tick*1000/30);
 const dt=1/30;
 const defend=()=>{
  defender.view.stepReaction(dt);
  crowd['controlBrawl'](defender,attacker,dt);
  tick++;
 };
 for(let i=0;i<10;i++)defend();
 if(weapon===22){
  await crowd.loadHeldWeapon(22);
  crowd.giveWeapon(attacker,22,12);
  await vi.waitFor(()=>expect(attacker.weapon?.info.type).toBe(22));
  expect(crowd['canNpcPistolWhip'](attacker,defender)).toBe(true);
  attacker.view.playMeleeReaction('gun_butt');
  attacker.pistolWhip={target:defender,time:0,struck:false,crouched:false,duration:attacker.view.reactionDuration('gun_butt')!};
 }
 const step=(elapsed=dt)=>{
  defend();
  attacker.view.stepReaction(elapsed);
  if(weapon===22)crowd['stepNpcPistolWhip'](attacker,elapsed);
  else crowd['stepBrawl'](attacker,defender,elapsed);
 };
 expect(defender.view.fightIdleName).toBe('fightidle');
 const before=defender.health;
 // Start halfway through a control tick so both hit markers fall strictly inside a step.
 step(dt/2);
 for(let i=1;i<hitFrame;i++)step();
 expect(defender.health).toBe(before);
 expect(blocked).not.toHaveBeenCalled();
 expect(crowd.soundEvents.events).toHaveLength(0);
 const pose=defender.view.meleeReaction;
 if(guard)expect(pose).toMatchObject({name:'fighta_block',stopped:true,time:.2});
 else expect(pose).toBeUndefined();
 step();
 if(guard){
  expect(defender.health).toBe(before);
  expect(defender.view.meleeReaction).toBe(pose);
  expect(pose!.stopped).toBe(false);
  expect(blocked).toHaveBeenCalledOnce();
  expect(blocked.mock.calls[0][0]).toBe(attacker);
  expect(blocked.mock.calls[0].slice(1)).toEqual([{x:10,y:-1,z:1},combo,0,weapon]);
  expect(crowd.soundEvents.events).toHaveLength(0);
 }else{
  expect(defender.health).toBeLessThan(before);
  expect(blocked).not.toHaveBeenCalled();
  expect(crowd.soundEvents.events.map(e=>e.level)).toEqual([55]);
  expect(crowd.soundEvents.events[0].source).toBe(attacker);
 }
});

test.each([
 [3,'fightsh_fwd',40,0,1898],
 [7,'fightshf',32,0,1375],
 [8,'fightsh_left',40,-1846,0],
 [9,'fightshb',28,0,-1375],
 [10,'fightsh_bwd',40,0,-1898],
] as const)('command %i extracts the authored steps of %s and fades its own association',async(command,clip,ticks,x,y)=>{
 const ped=(await crowd.spawnScripted('MALE01',{x:25,y:0,z:2},0))!;
 onTestFinished(()=>{crowd.removeScripted(ped);});
 const {view}=ped;
 view.installReactions({[clip]:crowd['catalog']!.animations[clip]});
 view.playFightShuffle(clip);
 expect(view.fightShuffle).toBe(true);
 expect(view.reactionDuration(clip)).toBeCloseTo(ticks/60);
 const raw=view.reactionClipMotion(clip,0,ticks/60);
 expect(raw.x).toBeCloseTo(x/1024,5);
 expect(raw.y).toBeCloseTo(y/1024,5);
 const step=(advance=true)=>{
  const motion=view.fightShuffleStep(1/60,advance);
  view.stepReaction(1/60);
  return motion;
 };
 const first=step()!;
 expect(first.y).toBeCloseTo(view.reactionClipMotion(clip,0,1/60).y*8/60,5);
 if(command!==8)expect(first.x).toBe(0);
 const early=command===8||command===10;
 for(let i=1;i<(early?16:ticks);i++)step();
 expect(view.fightShuffle).toBe(true);
 if(early){
  // At 40% the next step still gets its full weight. Fade starts after that.
  for(const [i,weight] of [[16,1],[17,1-4/60]]){
   const actual=step()!,unscaled=view.reactionClipMotion(clip,i/60,(i+1)/60);
   const axis=command===8?'x':'y';
   expect(actual[axis]).toBeCloseTo(unscaled[axis]*weight,5);
  }
 }else if(command===3){
  expect(step()!.y).toBeCloseTo(view.reactionClipMotion(clip,0,1/60).y,5);
 }else expect(step()!.y).toBeCloseTo(0,5);
 for(let i=0;i<16;i++)step(false);
 expect(view.fightShuffle).toBe(false);
 expect(view.reactionName).toBeUndefined();
});

test.each([
 ['lapd1',undefined,1818],['lapd1',40,1500],['swat',undefined,983],
] as const)('CREATE_CHAR type 6 %s with shoot rate %s schedules its own first attack at %i ms',async(model,rate,delay)=>{
 const actor=(await crowd.spawnScripted(model,{x:35,y:0,z:0},0,false,6))!;
 const foe=(await crowd.spawnScripted('MALE01',{x:35,y:0,z:1.6},Math.PI))!;
 const previous={gameTimeMs:crowd.gameTimeMs,meleeControlRandom:crowd['meleeControlRandom']};
 onTestFinished(()=>{
  Object.assign(crowd,previous);
  crowd.removeScripted(actor);crowd.removeScripted(foe);
 });
 actor.shootingRate=rate;
 let draw=0;
 crowd.gameTimeMs=()=>200;
 crowd['meleeControlRandom']=()=>draw++===0?.5:.21;
 foe.actor.player.position.y=.1;
 expect(crowd['controlBrawl'](actor,foe,1/30)).toBe(false);
 foe.actor.player.position.y=0;
 expect(crowd['controlBrawl'](actor,foe,1/30)).toBe(true);
 expect(actor.meleeControl?.deadline).toBe(200+delay);
 expect(actor.view.fightIdleName).toBe('fightidle');
 expect(actor.view.reactionName).toBeUndefined();
 foe.actor.player.position.z=8;
 expect(crowd['controlBrawl'](actor,foe,1/30)).toBe(true);
 expect(actor.view.reactionName).toBe('fightsh_fwd');
 crowd.placeScriptedPed(actor,{x:35,y:0,z:1});
 expect(actor.meleeControl).toBeUndefined();
 expect(actor.view.fightIdleName).toBeUndefined();
 expect(actor.view.reactionName).toBeUndefined();
});

test('a scheduled attack releases the guard before starting and survives a lower movement request',async()=>{
 const actor=(await crowd.spawnScripted('MALE01',{x:45,y:0,z:0},0))!;
 const foe=(await crowd.spawnScripted('MALE01',{x:45,y:0,z:.95},Math.PI))!;
 const previous={gameTimeMs:crowd.gameTimeMs,meleeControlRandom:crowd['meleeControlRandom'],meleeRandom:crowd['meleeRandom']};
 onTestFinished(()=>{
  Object.assign(crowd,previous);
  crowd.removeScripted(actor);crowd.removeScripted(foe);
 });
 let now=0;
 crowd.gameTimeMs=()=>now;
 crowd['meleeControlRandom']=()=>now===0?.21:.005;
 crowd['meleeRandom']=()=>.25;
 const tick=(time:number)=>{
  now=time;
  actor.view.stepReaction(1/30);
  crowd['controlBrawl'](actor,foe,1/30);
 };
 tick(0);
 const deadline=actor.meleeControl!.deadline!;
 for(let i=1;i<10;i++)tick(i*33);
 expect(actor.view.meleeReaction).toMatchObject({name:'fighta_block',time:.2,stopped:true});
 tick(deadline);
 expect(actor.meleeControl?.attackPending).toBe(true);
 expect(actor.view.meleeReaction).toBeUndefined();
 expect(actor.fight).toBeUndefined();
 foe.actor.player.position.z=1.8;
 tick(deadline+33);
 expect(actor.meleeControl?.command).toBe(3);
 expect(actor.meleeControl?.attackPending).toBe(false);
 expect(actor.view.reactionName).toBe('fighta_1');
});
