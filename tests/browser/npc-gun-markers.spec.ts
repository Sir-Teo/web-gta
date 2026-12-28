import {writeFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const post={x:-1409.154,y:506.464,z:10.195};
for(const [name,type,ammo,count] of [['M4',31,53,52],['minigun',38,20,5]] as const){
 test(`on-foot ${name} shots follow the animation marker and reset each loop`,async({page},info)=>{
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.evaluate(({x,y,z})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setPedCoordinates(1,x,y+5,z);
  },post);
  await page.waitForFunction(x=>{
   const g=(window as any).__game;
   return Math.abs(g.sim.player.position.x-x)<.2&&g.sim.player.grounded&&!g.state().terrainHold;
  },post.x);
  const guard=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,post);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
  await page.evaluate(({guard,type,ammo})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(guard,270);w.setPedShootRate(guard,100);w.givePedWeapon(guard,type,ammo);
  },{guard,type,ammo});
  await page.waitForFunction(({guard,type,ammo})=>{
   const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(guard);
   return p.weapon?.info.type===type&&p.actor.player.grounded&&m.runtime.world.pedWeaponAmmo(guard,type)===ammo;
  },{guard,type,ammo});
  const rows=await page.evaluate(async({guard,type,post,ammo,count})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(guard);
   const crowd=g.pedestrians(),step=crowd.stepPedGun,start=g.gameTimeMs();
   const read=()=>({at:g.gameTimeMs()-start,ammo:w.pedWeaponAmmo(guard,type) as number,rounds:p.gunState.rounds as number,
    reload:p.gunState.reload as number,time:p.gunState.time as number,clip:p.view.reactionName,shot:p.firingWeapon});
   const frames:ReturnType<typeof read>[]=[];
   // Observe each physics tick, including the pose between minigun shots.
   crowd.stepPedGun=function(...args:unknown[]){
    const result=step.apply(this,args);
    if(args[0]===p&&(frames.length||args[6]))frames.push(read());
    return result;
   };
   try{
    w.givePedScriptedTask(guard,{kind:'shootAtCoord',x:post.x+12,y:post.y,z:post.z+1.5,time:12000},0x0668);
    while(g.gameTimeMs()-start<11000&&w.pedWeaponAmmo(guard,type)>ammo-count)await new Promise(requestAnimationFrame);
   }finally{crowd.stepPedGun=step;}
   return frames;
  },{guard,type,post,ammo,count});
  writeFileSync(info.outputPath('gun-frames.json'),JSON.stringify(rows));
  const shots=rows.flatMap((row,i)=>row.ammo<(rows[i-1]?.ammo??ammo)?[i+1]:[]);
  expect(errors).toEqual([]);
  expect(shots.slice(0,5)).toEqual(type===31?[15,22,29,36,43]:[24,26,28,30,32]);
  expect(shots.length).toBeGreaterThanOrEqual(count);
  for(const [index,tick] of shots.entries())expect(rows[tick-1]).toMatchObject({ammo:ammo-index-1,shot:true});
  if(type===38){
   for(const tick of shots.slice(0,5))expect(rows[tick-1]).toMatchObject({time:Math.fround(11/30),clip:'police_fire',reload:0});
   for(let i=0;i<4;i++){
    const tick=shots[i];
    expect(rows[tick]).toMatchObject({clip:'police_fire',ammo:ammo-i-1});
    expect([33,34]).toContain(rows[tick+1].at-rows[tick-1].at);
   }
  }else{
   expect(rows[shots[49]-1]).toMatchObject({ammo:3,rounds:0,reload:1,clip:'police_reload'});
   const refill=rows.slice(shots[49],shots[50]-1);
   expect(refill.some(row=>row.ammo===3&&row.rounds===3&&row.reload===0)).toBe(true);
   expect(rows[shots[50]-1]).toMatchObject({ammo:2,rounds:2,reload:0,clip:'police_fire'});
   expect(shots[51]-shots[50]).toBe(7);
  }
 });
}
