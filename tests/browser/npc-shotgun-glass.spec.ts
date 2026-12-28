import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test("an NPC's single shell shatters Otto's front window at the winning pellet",async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // Ground-floor 3858, sfe_stream3.ipl. Leave CJ to the side of the shot.
 const target={x:-1654.546875,y:1219.4609375,z:7.53125};
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(181,2);r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,-1650,1215,8);
 });
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&g.glassNear(40).some((p:any)=>p.position[0]===x&&p.position[1]===y&&p.position[2]===z);
 },target,{timeout:60000});
 const guard=await page.evaluate(({x,y})=>{
  const g=(window as any).__game;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:x+3,y:y+3,z:g.groundAt(x+3,-y-3,9)+1}) as number;
 },target);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,135);w.givePedWeapon(h,25,1);
 },guard);
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p.weapon?.info.type===25&&p.actor.player.grounded;
 },guard);
 const shot=await page.evaluate(async({guard,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapon=g.weapons();
  const pane=g.glassNear(40).find((p:any)=>p.position[0]===target.x&&p.position[1]===target.y&&p.position[2]===target.z);
  const module='/src/simulation/nativeGlass.ts',proto=(await import(/* @vite-ignore */ module)).GlassPanes.prototype;
  const original=weapon.onObjectShot,generate=proto.generatePanesForWindow,before={...pane.state};
  const centres:number[][]=[],contacts:any[]=[];
  let rolls=0;
  try{
   proto.generatePanesForWindow=function(...args:any[]){centres.push(args[5]);return generate.apply(this,args);};
   weapon.onObjectShot=function(...args:any[]){
    if(args[0].collider.handle!==pane.handle)return original.apply(this,args);
    const draw=Math.random;
    contacts.push({weapon:args[4],byPlayer:args[5],pellets:args[6].map((hit:any)=>hit.point)});
    // Only fix the glass draws. The actual shotgun rays must supply all contacts.
    try{Math.random=()=>++rolls===1?0:.6;return original.apply(this,args);}finally{Math.random=draw;}
   };
   const start=g.gameTimeMs();
   w.givePedScriptedTask(guard,{kind:'shootAtCoord',...target,time:2000},0x0668);
   while(w.pedWeaponAmmo(guard,25)>0&&g.gameTimeMs()-start<3000)await new Promise(requestAnimationFrame);
   return {before,ammo:w.pedWeaponAmmo(guard,25),contacts,rolls,centres,glass:g.glass()};
  }finally{weapon.onObjectShot=original;proto.generatePanesForWindow=generate;}
 },{guard,target});
 expect(shot.before).toEqual({hasBrokenGlass:false,brokenAltogether:false});
 expect(shot.ammo).toBe(0);
 expect(shot.contacts).toMatchObject([{weapon:25,byPlayer:false}]);
 expect(shot.glass).toEqual({cracked:0,broken:1,panes:45});
 expect(shot.rolls).toBe(2);
 const pellets=shot.contacts[0].pellets;
 expect(pellets).toHaveLength(15);
 expect(pellets[2]).not.toEqual(pellets[0]);
 const {x,y,z}=pellets[2];
 expect(shot.centres).toEqual([[x,-z,y]]);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
