import {expect,type Page,type TestInfo} from '@playwright/test';

/** Stand beside the next marked crop and aim the issued flamethrower.
 * All fire, damage, markers, NPC actions and the clock remain live. */
export async function clearTruthField(page:Page,info:TestInfo){
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.active.find(({thread:t}:any)=>t.name==='TRUTH2')?.thread;
  if(!t)throw Error(JSON.stringify({pass:r.game.missionPassedKey,errors:m.gaveUp,hp:g.sim.player.health}));
  const at=(i:number)=>t.locals.getInt32(4*i,true),radar=r.game.radar;
  const positions=Array.from({length:44},(_,i)=>radar.traces[radar.index(at(43+i))]?.position as {x:number;y:number;z:number}|undefined);
  const done=positions.filter((_,i)=>at(i+91)===1).length;
  const truth=r.globals.getInt32(584,true);
  return {positions,done,unlit:r.globals.getInt32(28044,true),timer:r.globals.getInt32(28048,true),now:g.gameTimeMs(),
   ammo:w.pedWeaponAmmo(1,37),fires:g.emergency().fires.active.length,hp:g.sim.player.health,truth:w.pedHealth(truth),
   phase:at(87),stage:at(88),control:m.playerControl,position:w.pedPosition(1),grounded:g.sim.player.grounded,
   fault:g.state().subsystemFaults,errors:m.gaveUp,skipped:[...m.skipped.values()]};
 });
 const start=await sample();
 expect(start).toMatchObject({done:0,unlit:44,phase:0,control:true});
 expect(start.positions.filter(Boolean)).toHaveLength(44);
 let target=-1,bearing=0,since=0,previous=-1;
 await expect.poll(async()=>{
  const {positions,...s}=await sample();
  if(s.done!==previous){
   console.log('field',JSON.stringify(s));previous=s.done;
   if(s.done>=22&&s.done<=23)await page.screenshot({path:info.outputPath('field-'+s.done+'.png')});
  }
  expect(s.fault).toEqual([]);expect(s.errors).toEqual([]);expect(s.skipped).toEqual([]);
  if(s.hp<=0||s.truth<=0||s.timer<=0||!s.ammo)throw Error(JSON.stringify(s));
  if(s.phase===1){
   expect(s).toMatchObject({done:44,unlit:0});
   expect(positions.filter(Boolean)).toHaveLength(0);
   expect(s.ammo).toBeLessThan(start.ammo);expect(s.timer).toBeLessThan(start.timer);
   return true;
  }
  if(!s.control||!s.unlit)return false;
  const next=positions.findIndex(Boolean);
  if(next<0)return false;
  const crop=positions[next]!;
  if(next!==target||s.now-since>2700){
   bearing=target===next?(bearing+1)%4:0;
   target=next;since=s.now;
   console.log('aim',target,bearing,JSON.stringify(crop));
   await page.evaluate(({crop,bearing})=>{
    const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
    const x=crop.x+[-4,4,0,0][bearing],y=crop.y+[0,0,-4,4][bearing];
    g.placePlayer(x,g.groundAt(x,-y,crop.z+2)??crop.z,-y);
    w.setPedCurrentWeapon(1,37);
   },{crop,bearing});
  }else if(s.grounded){
   await page.evaluate(p=>(window as any).__game.fireAt(p.x,p.z+.6,-p.y),crop);
  }
  return false;
 },{timeout:460000,intervals:[75]}).toBe(true);
 await page.screenshot({path:info.outputPath('clear.png')});
}
