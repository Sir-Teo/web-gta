import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test("a bat cracks then shatters the far end of the showroom pane at Otto's Autos",async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(181,2);
  r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,-1650,1215,8);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&!g.render().nativeCharacter?.jumping&&g.gameTimeMs()>1000&&
   g.glassNear(40).some((e:any)=>e.model==='ottosmash1');
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),R=g.RAPIER;
  const pane=g.glassNear(40).find((e:any)=>e.model==='ottosmash1'),[x,y]=pane.position;
  const resolve=w.resolveStrike;
  w.resolveStrike=function(strike:any){
   const {position:p,heading}=g.sim.player;
   const ray=new R.Ray({...p,y:p.y+(strike.weapon===5?1:1.5)},{x:Math.sin(heading),y:0,z:Math.cos(heading)});
   const hit=g.sim.world.castRay(ray,4,true,R.QueryFilterFlags.ONLY_FIXED);
   const before={...pane.state},result=resolve.call(this,strike);
   g.paneStrike={weapon:strike.weapon,combo:strike.combo,move:strike.move,at:g.gameTimeMs(),before,after:{...pane.state},glass:g.glass(),
    collidable:g.sim.world.getCollider(pane.handle)?.parent()?.isEnabled(),
    onPane:hit?.collider.handle===pane.handle,distance:hit?.timeOfImpact,fromOrigin:Math.hypot(x-p.x,y+p.z)};
   return result;
  };
 });
 const swing=async(weapon:number,distance:number)=>{
  // Let the combo expire and the global physical-glass timer reset before the next contact.
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return !g.weapons().fightStance&&(!g.paneStrike||g.gameTimeMs()-g.paneStrike.at>1000);
  });
  await page.evaluate(({weapon,distance})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const [x,y]=g.glassNear(40).find((e:any)=>e.model==='ottosmash1').position;
   // Six metres along the pane, beyond the generic prop search's five-metre centre cutoff.
   g.placePlayer(x+(distance-6)*Math.SQRT1_2,6.2125,-y-(distance+6)*Math.SQRT1_2);
   g.turnPlayer(-Math.PI/4);
   if(weapon===5)r.world.givePedWeapon(1,5,1);
   r.world.setPedCurrentWeapon(1,weapon);
   g.paneStrike=undefined;
  },{weapon,distance});
  await page.waitForFunction(id=>{
   const g=(window as any).__game,w=g.weapons();
   return g.sim.player.grounded&&!g.render().nativeCharacter?.jumping&&w.ready&&w.inventory.selected===id;
  },weapon);
  await page.keyboard.press('ControlLeft');
  const strike=await (await page.waitForFunction(()=>(window as any).__game.paneStrike,undefined,{timeout:5000})).jsonValue();
  expect(strike).toMatchObject({weapon,onPane:true,combo:weapon===5?'BBALLBAT':'UNARMED',move:0});
  expect(strike.fromOrigin).toBeGreaterThan(5);
  // Compare the live distance at the hit frame with the strike sphere.
  const radius=weapon===5 ? .5 : .4;
  expect(Math.abs(strike.distance-.7)<radius).toBe(distance<1);
  return strike;
 };
 const intact={hasBrokenGlass:false,brokenAltogether:false},cracked={...intact,hasBrokenGlass:true};
 expect(await swing(0,.9)).toMatchObject({before:intact,after:intact});
 expect(await swing(5,2.4)).toMatchObject({before:intact,after:intact});
 expect(await swing(5,.9)).toMatchObject({before:intact,after:cracked,collidable:true,glass:{cracked:1,broken:0,panes:0}});
 const last=await swing(5,.9);
 expect(last).toMatchObject({before:cracked,after:{hasBrokenGlass:true,brokenAltogether:true},collidable:false,glass:{broken:1,panes:45}});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.glass().panes)).toBe(0);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
