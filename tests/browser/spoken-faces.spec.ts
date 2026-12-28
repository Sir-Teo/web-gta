import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('only a playing speech slot animates its speaker, across cancellation and a BMX mount',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  const bike=m.vehicles.create(481,{...p,x:p.x+4},0);
  return {bike,ped:m.peds.create(4,'RYDER',{...p,x:p.x+5})};
 });
 await page.waitForFunction(({bike,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.vehicles.entity(bike)&&m.peds.entity(ped)?.actor?.player.grounded&&!g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length;
 },ids);
 // Measure the jaw relative to the head. Neither speaker has an SCM
 // facial request or chat gesture, so the audio must drive the motion.
 const sample=(ms:number)=>page.evaluate(async({bike,ped,ms})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),start=g.gameTimeMs();
  const series:{jaw:number[];weight:boolean}[][]=[[],[]];
  do{
   await new Promise(requestAnimationFrame);
   const actor=m.peds.entity(ped),vehicle=m.vehicles.entity(bike);
   const companion=actor.view??g.occupants().views.get('script:'+vehicle.body.handle+':driver')?.view;
   [g.render().nativeCharacter,companion].forEach((view,i)=>{
    const bone=view?.bone(8);
    if(bone)series[i].push({jaw:bone.matrix.toArray(),weight:!!view.talkingJaw?.applied});
   });
  }while(g.gameTimeMs()-start<ms);
  return series.map(rows=>({frames:rows.length,active:rows.filter(p=>p.weight).length,
   motion:Math.max(...rows.map(p=>Math.hypot(...p.jaw.map((a,j)=>a-rows[0].jaw[j]))))}));
 },{...ids,ms});
 let release!:()=>void;
 const hold=new Promise<void>(r=>{release=r;});
 await page.route('**/play/audio/script/bank-166.bin',async route=>{await hold;await route.continue();});
 const say=(who:number)=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.pedSayScript(h,5809,false,true,false);
  return w.pedIsTalking(h);
 },who);
 const waitForLine=(count:number)=>page.waitForFunction(n=>(window as any).__game.state().audio.native.dealerComments>=n,count);
 try{
  expect(await say(ids.ped)).toBe(true);
  const queued=await sample(400);
  for(const pose of queued){expect(pose.frames).toBeGreaterThan(1);expect(pose.active).toBe(0);}
 }finally{release();}
 await waitForLine(1);
 const standing=await sample(420);
 console.log({standing});
 expect(standing[0].active).toBe(0);
 expect(standing[1].motion).toBeGreaterThan(.015);
 await page.evaluate(({ped,bike})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.disablePedSpeech(ped,true);w.enablePedSpeech(ped);w.warpPedIntoCar(ped,bike);
 },ids);
 await page.waitForFunction(({bike,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),b=m.vehicles.entity(bike);
  return m.runtime.world.pedVehicle(ped)===bike&&g.occupants().views.get('script:'+b.body.handle+':driver')?.view.inVehiclePose;
 },ids);
 expect(await say(ids.ped)).toBe(true);expect(await say(1)).toBe(true);
 await waitForLine(3);
 const seated=await sample(300);
 console.log({seated});
 for(const pose of seated)expect(pose.motion).toBeGreaterThan(.015);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.disablePedSpeech(1,true));
 await sample(300);
 const stopped=await sample(150);
 expect(stopped[0].active).toBe(0);
 expect(stopped[1].active).toBeGreaterThan(0);
 await page.waitForFunction(h=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(h),ids.ped);
 await sample(300);
 for(const pose of await sample(400)){expect(pose.frames).toBeGreaterThan(1);expect(pose.active).toBe(0);}
 expect(errors).toEqual([]);
});
