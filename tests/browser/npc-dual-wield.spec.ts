import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('a skill-2 guard fires from both sawed-off muzzles, reloads and spends the last round',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const hangar={x:-1409.154,y:506.464,z:10.195};
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:true,fire:true,collision:false,melee:false});
  w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x+12,y,z);
 },hangar);
 await page.waitForFunction(x=>{
  const g=(window as any).__game;
  return Math.abs(g.sim.player.position.x-x)<.2&&g.sim.player.grounded&&!g.state().terrainHold;
 },hangar.x+12);
 const h=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,hangar);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,h);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270);w.setPedShootRate(h,100);w.setPedWeaponSkill(h,2);w.givePedWeapon(h,26,5);
 },h);
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p.actor.player.grounded&&p.weapon?.info.type===26;
 },h);
 const op=scmOpcode('TASK_SHOOT_AT_CHAR');
 const code=[op&255,op>>8,...[h,1,6500].flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255]),78,0];
 const result=await page.evaluate(async({h,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=g.pedestrians(),w=m.runtime.world,p=m.peds.entity(h);
  const start=g.gameTimeMs(),onShot=c.onShot,step=m.step;
  const right=p.gun?.root,left=p.leftGun?.root;
  if(!left||!right)throw Error('Both held models required');
  const attached=right.parent===p.view.hand(24)&&left.parent===p.view.hand(34);
  w.hidePedWeaponForScriptedCutscene(h,true);
  const hidden=!left.visible&&!right.visible;
  w.hidePedWeaponForScriptedCutscene(h,false);
  const shown=left.visible&&right.visible;
  const read=()=>({at:g.gameTimeMs()-start,rounds:p.gunState.rounds,ammo:w.pedWeaponAmmo(h,26),reload:p.gunState.reload,
   clip:p.view.reactionName,shot:w.pedIsShooting(h),right:p.flash,left:p.leftFlash??0});
  const rows:ReturnType<typeof read>[]=[];
  const shots:(ReturnType<typeof read>&{from:string;gap:number})[]=[];
  m.step=function(...args:unknown[]){rows.push(read());return step.apply(this,args);};
  c.onShot=function(...args:any[]){
   if(args[4]?.id==='ped:'+p.id&&args[2]===26){
    const a=p.view.nodePosition(right.getObjectByName('gunflash'));
    const b=p.view.nodePosition(left.getObjectByName('gunflash'));
    const from=args[0].distanceTo(a)<1e-5?'right':args[0].distanceTo(b)<1e-5?'left':'unknown';
    shots.push({...read(),from,gap:a.distanceTo(b)});
   }
   return onShot?.apply(this,args);
  };
  try{
   const {thread}=m.runtime.start(0,[],{space:new Uint8Array(code)});
   thread.usesMissionCleanup=false;thread.run(start,20,1);
   while(g.gameTimeMs()-start<7000)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  }finally{m.step=step;c.onShot=onShot;}
  w.setPedCurrentWeapon(h,0);
  const disposed=!right.parent&&!left.parent&&!p.gun&&!p.leftGun;
  return {rows,shots,attached,shown,hidden,disposed};
 },{h,code});
 await info.attach('dual-wield.json',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result).toMatchObject({attached:true,shown:true,hidden:true,disposed:true});
 expect(result.shots.map(s=>[s.from,s.rounds,s.ammo])).toEqual([
  ['right',3,4],['left',2,3],['right',1,2],['left',0,1],['right',0,0],
 ]);
 expect(result.shots.every(s=>s.gap>.1)).toBe(true);
 expect(result.shots[0]).toMatchObject({right:10000,left:0});
 expect(result.shots[1].left).toBe(10000);
 // The fourth shot enters RELOADING and skips its flash. The fifth
 // spends the very last cartridge and remains in FIRING.
 expect(result.shots[3]).toMatchObject({left:0});
 expect(result.shots[4]).toMatchObject({right:10000,reload:0});
 expect(result.rows.some(r=>r.clip==='police_reload'&&r.rounds===0&&r.ammo===1)).toBe(true);
 expect(result.shots[4].at-result.shots[3].at).toBeGreaterThan(2000);
 expect(result.rows.at(-1)).toMatchObject({ammo:0,rounds:0,reload:0,shot:false,left:0,right:0});
 expect(errors).toEqual([]);
});
