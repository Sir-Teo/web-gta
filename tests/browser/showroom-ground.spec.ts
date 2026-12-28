import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('shards of the angled San Fierro 3850 land below the ledge just above their first vertex',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const target={x:-1947.859375,y:-850.796875,z:35.40625};
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(181,2);r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.givePedWeapon(1,25,60);r.world.setPedCurrentWeapon(1,25);
  r.world.setPedCoordinates(1,-1945,-858,32.5);
 });
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&g.weapons().ready&&g.glassNear(40).some((p:any)=>
   p.model==='carshowbann_sfsx'&&p.position[0]===x&&p.position[1]===y&&p.position[2]===z);
 },target,{timeout:60000});
 // Stand four metres out on the lower side of the rotated window.
 await page.evaluate(({x,y})=>{
  const g=(window as any).__game,px=x+1.228,pz=-y+3.804;
  g.placePlayer(px,g.groundAt(px,pz,35)+.025,pz);
  g.turnPlayer(Math.atan2(x-px,-y-pz));
 },target);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return g.sim.player.grounded&&!g.render().nativeCharacter?.jumping&&w.ready&&w.inventory.selected===25&&g.glass().panes===0;
 });
 const shot=await page.evaluate(async({x,y,z})=>{
  const g=(window as any).__game,w=g.weapons();
  const pane=g.glassNear(40).find((p:any)=>p.position[0]===x&&p.position[1]===y&&p.position[2]===z);
  const audio='/src/audio/native/NativeCollisionAudio.ts',glass='/src/simulation/nativeGlass.ts';
  const collision=(await import(/* @vite-ignore */ audio)).NativeCollisionAudio.prototype,report=collision.reportGlassCollisionEvent;
  const panes=(await import(/* @vite-ignore */ glass)).GlassPanes.prototype,generate=panes.generatePanesForWindow;
  const fire=w.onObjectShot,spread=w.aimSpread,breaks:any[]=[],landings:number[]=[];
  let rolls=0,base:number[]=[],ground=0;
  try{
   collision.reportGlassCollisionEvent=function(...args:any[]){
    if(args[0]==='hitGround')landings.push(args[1].z);
    else breaks.push(args);
    return report.apply(this,args);
   };
   panes.generatePanesForWindow=function(...args:any[]){
    base=[...args[1]];ground=args.at(-1);
    return generate.apply(this,args);
   };
   // Only pin spread and the two crack/break rolls for this pane.
   w.aimSpread=(d:any)=>d;
   w.onObjectShot=function(...args:any[]){
    if(args[0].collider.handle!==pane.handle)return fire.apply(this,args);
    const draw=Math.random;
    try{Math.random=()=>++rolls===1?0:.6;return fire.apply(this,args);}finally{Math.random=draw;}
   };
   const fired=g.fireAt(x,z,-y),count=g.glass().panes;
   w.onObjectShot=fire;w.aimSpread=spread;
   while(g.glass().panes)await new Promise(requestAnimationFrame);
   return {fired,rolls,breaks,count,base,ground,landings};
  }finally{
   w.onObjectShot=fire;w.aimSpread=spread;
   collision.reportGlassCollisionEvent=report;panes.generatePanesForWindow=generate;
  }
 },target);
 console.log('showroom',JSON.stringify(shot));
 expect(shot.fired).toBe(true);
 expect(shot.rolls).toBe(2);
 expect(shot.breaks).toEqual([['breakFast',target]]);
 expect(shot.count).toBe(15);
 expect(shot.base[0]).toBeCloseTo(-1946.2089,3);
 expect(shot.base[1]).toBeCloseTo(-850.2640,3);
 expect(shot.base[2]).toBe(34.859375);
 // silicon11_sfs face 429 (34.890625) is ABOVE vert0. silicon11_land face 106 is below.
 expect.soft(shot.ground).toBe(31.2265625);
 expect(shot.landings).toEqual(Array(15).fill(31.2265625));
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
