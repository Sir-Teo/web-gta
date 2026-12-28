import {test,expect} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';

test('Grove crew recruitment follows, fights and disbands',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');const result=await page.evaluate(async()=>{
  const [{WorldPedestrians},{WantedSystem},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/WantedSystem.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(2490,12,1680));
  sim.respawn={x:2490,y:12.55,z:1680};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  // Zero-star law loads officer assets without patrolling foot cops.
  const law=new WantedSystem();
  const crowd=new WorldPedestrians(sim,scene,base,()=>undefined,law);
  // This isolated scene has no SCM stat store; supply the recruit fixture's total respect.
  crowd.totalRespect=()=>400;
  // Families turf: recruitable homies wander nearby.
  crowd.pedZone=()=>({zoneType:0,city:0,groups:[100]});crowd.gangTurf=()=>({gang:1,strength:255});crowd.gangsNeeded=()=>1<<1;
  const out:Record<string,unknown>={};
  try{
   for(let i=0;i<300&&!crowd.snapshot().people.some((p:any)=>p.gang===1);i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,20));}
   const tick=()=>{law.tick(1/60);crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
   for(let i=0;i<30;i++)tick();
   const mark=crowd.snapshot().people.find((p:any)=>p.gang===1);
   if(!mark)throw new Error('No Families member');
   sim.player.position={x:mark.position.x+2,y:mark.position.y,z:mark.position.z};sim.player.heading=0;
   sim.playerBody.setTranslation({x:mark.position.x+2,y:mark.position.y+.9,z:mark.position.z},true);
   sim.playerBody.setNextKinematicTranslation({x:mark.position.x+2,y:mark.position.y+.9,z:mark.position.z});
   sim.world.step();
   // Without a target the buttons only command a group, and there is none yet.
   out.untargeted=crowd.groupControl('forward');
   // Recruitment supplies a pistol. This fixture exercises the unarmed response to a nightstick attack.
   crowd.onRecruit=(ped:Pedestrian)=>{
    const weapon=ped.weapon?.info.type??ped.weaponType;
    if(weapon!==undefined)crowd.clearWeapon(ped,weapon);
   };
   // Targeting him (he stands two units west, ahead of CJ) and pressing a group button recruits him.
   sim.player.heading=-Math.PI/2;
   out.joined=crowd.groupControl('forward',{range:10});
   const homie=()=>crowd.snapshot().people.find((p:any)=>p.follow);
   if(!homie())throw new Error('Nobody joined');
   // Keep the route and the later nightstick encounter clear of the rest of the spawn party.
   crowd.removeAllRandomPeds();
   // March north: the crew shadows the mark.
   const from={...homie()!.position};
   sim.player.position={x:from.x,y:from.y,z:from.z-25};
   sim.playerBody.setTranslation({x:from.x,y:from.y+.9,z:from.z-25},true);
   sim.playerBody.setNextKinematicTranslation({x:from.x,y:from.y+.9,z:from.z-25});
   sim.world.step();
   for(let i=0;i<300;i++)tick();
   const kept=crowd.snapshot().people.find((p:any)=>p.follow);
   out.followed=kept?Math.hypot(kept.position.x-sim.player.position.x,kept.position.z-sim.player.position.z):null;
   // GROUP_CONTROL_BWD: the crew stays in position while CJ walks on; GROUP_CONTROL_FWD calls it after him again.
   out.stay=crowd.groupControl('back');
   const held={...homie()!.position};
   sim.player.position={x:held.x,y:held.y,z:held.z-40};
   sim.playerBody.setTranslation({x:held.x,y:held.y+.9,z:held.z-40},true);
   sim.playerBody.setNextKinematicTranslation({x:held.x,y:held.y+.9,z:held.z-40});
   sim.world.step();
   for(let i=0;i<300;i++)tick();
   const stayed=homie();
   out.stayedMoved=stayed?Math.hypot(stayed.position.x-held.x,stayed.position.z-held.z):null;
   out.follow=crowd.groupControl('forward');
   for(let i=0;i<600;i++)tick();
   const back=homie();
   out.cameBack=back?Math.hypot(back.position.x-sim.player.position.x,back.position.z-sim.player.position.z):null;
   crowd.meleeRandom=()=>.25;
   // Pick short attack intervals without rolling a guard for either the officer or the recruit.
   crowd.meleeControlRandom=()=>.03;
   law.setLevel(1);
   const officer=await crowd.spawnOfficer('lapd1',22,{x:sim.player.position.x+4,y:sim.player.position.y,z:sim.player.position.z},-Math.PI/2);
   if(officer===false)throw new Error('Could not create the pursuit officer');
   let bloodied=false;
   for(let i=0;i<1500&&!bloodied;i++){if(i%60===0)sim.player.health=100;tick();bloodied=crowd.snapshot().people.some((p:any)=>p.officer&&p.health<100);}
   out.brawl=bloodied;
   out.nightstick=sim.damageEvents.some((hit:{weapon:number})=>hit.weapon===3);
   out.dismissed=crowd.disbandGroup();
   out.crewLeft=crowd.snapshot().people.filter((p:any)=>p.follow).length;
   return out;
  }finally{crowd.dispose();sim.dispose();}
 });
 expect(result.untargeted).toBe('none');
 expect(result.joined).toBe('joined');
 expect(result.followed).toBeLessThan(12);
 expect(result.stay).toBe('stay');
 expect(result.stayedMoved).toBeLessThan(1.5);
 expect(result.follow).toBe('follow');
 expect(result.cameBack).toBeLessThan(12);
 expect(result.nightstick).toBe(true);
 expect(result.brawl).toBe(true);
 expect(result.dismissed).toBe(true);
 expect(result.crewLeft).toBe(0);
});

// TaskAllocatorKillThreatsBasic hands each member CTaskComplexKillPedOnFoot on the leader's attacker: an armed homie
// defending CJ shoots at the ped hitting him, never at CJ.
test('an armed homie shoots at the one attacking CJ, not at CJ',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');const result=await page.evaluate(async()=>{
  const [{WorldPedestrians},{WantedSystem},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/WantedSystem.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(2490,12,1680));
  sim.respawn={x:2490,y:12.55,z:1680};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  // Zero-star law loads officer assets without patrolling foot cops.
  const law=new WantedSystem();
  const crowd=new WorldPedestrians(sim,scene,base,()=>undefined,law);
  // This isolated scene has no SCM stat store; supply the recruit fixture's total respect.
  crowd.totalRespect=()=>400;
  // Families turf: recruitable homies wander nearby.
  crowd.pedZone=()=>({zoneType:0,city:0,groups:[100]});crowd.gangTurf=()=>({gang:1,strength:255});crowd.gangsNeeded=()=>1<<1;
  const out:Record<string,unknown>={};
  try{
   for(let i=0;i<300&&!crowd.snapshot().people.some((p:any)=>p.gang===1);i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,20));}
   const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
   for(let i=0;i<30;i++)tick();
   const mark=crowd.snapshot().people.find((p:any)=>p.gang===1);
   if(!mark)throw new Error('No Families member');
   const place=(x:number,y:number,z:number)=>{sim.player.position={x,y,z};sim.playerBody.setTranslation({x,y:y+.9,z},true);sim.playerBody.setNextKinematicTranslation({x,y:y+.9,z});sim.world.step();};
   place(mark.position.x+2,mark.position.y,mark.position.z);sim.player.heading=-Math.PI/2;
   out.joined=crowd.groupControl('forward',{range:10});
   const homie=(crowd as any).people.find((p:any)=>p.follow);
   if(!homie)throw new Error('Nobody joined');
   crowd.giveWeapon(homie,22,500);
   for(let i=0;i<200&&!homie.weapon;i++)await new Promise(r=>setTimeout(r,20));
   out.armed=!!homie.weapon;
   const shots:{to:{x:number;y:number;z:number};id?:string}[]=[];
   crowd.onShot=(_from:any,to:any,_w:any,_hit:any,shooter:any)=>{shots.push({to:{...to},id:shooter?.id});};
   // A shot reports its first impact. Keep CJ and the random party out of the line of fire.
   crowd.removeAllRandomPeds();
   const h=homie.actor.player.position,at={x:h.x+12,y:h.y,z:h.z+4};
   place(h.x,h.y,h.z-4);
   const foe=await crowd.spawnScripted('MALE01',at,0,false,4);
   if(!foe)throw new Error('No attacker');
   (crowd as any).defendPlayer(foe);
   out.assigned=homie.foe===foe;
   for(let i=0;i<900&&!shots.some(s=>s.id===`ped:${homie.id}`);i++)tick();
   const mine=shots.filter(s=>s.id===`ped:${homie.id}`);
   out.shots=mine.length;
   if(mine.length){
    const last=mine[0].to,me=sim.player.position;
    out.dist={foe:Math.hypot(last.x-at.x,last.z-at.z),me:Math.hypot(last.x-me.x,last.z-me.z)};
    out.towardFoe=Math.hypot(last.x-at.x,last.z-at.z)<Math.hypot(last.x-me.x,last.z-me.z);
   }
   return out;
  }finally{crowd.dispose();sim.dispose();}
 });
 expect(result.joined).toBe('joined');
 expect(result.armed).toBe(true);
 expect(result.assigned).toBe(true);
 expect(result.shots).toBeGreaterThan(0);
 expect(result.towardFoe).toBe(true);
});
