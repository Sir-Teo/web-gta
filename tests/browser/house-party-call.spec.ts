import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:667,height:375}});
test('the Grove Street phone call holds the House Party marker until OG Loc hangs up',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 const before=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,{globals,game}=r;
  const set=(i:number,v:number)=>globals.setInt32(i*4,v,true);
  // Invitation received, earlier phone calls answered. The real MOB_LA1
  // scheduler selects call 6 and owns the mission flag until hang-up.
  for(const i of [1343,1344,1347,1349,1939])set(i,1);
  for(const i of [409,1342,1420])set(i,0);
  set(455,4);
  g.sim.timeMinutes=21*60;game.clock.setGameClock(21,0,0,g.gameTimeMs());
  if(!r.namedThread('STRAP'))r.start(63814);
  if(!r.namedThread('MOB_LA1'))r.start(180137);
  r.world.setPedCoordinates(1,2495,-1675,12.4);
  return game.stats.get(147);
 });
 const sample=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,at=(i:number)=>r.globals.getInt32(i*4,true);
  return {phone:at(1412),busy:at(409),heard:at(1342),stage:at(455),passes:r.game.stats.get(147),
   playing:!!r.namedThread('MUSIC5'),line:r.game.messages.briefs[0]?.key};
 });
 const action=page.getByRole('button',{name:'Action',exact:true});
 await expect(action).toBeVisible({timeout:35000});
 expect(await sample()).toMatchObject({phone:6,busy:1,heard:0,playing:false});
 await action.tap();
 await expect.poll(sample,{timeout:15000,intervals:[100]}).toMatchObject({line:'MLOC03A'});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const [x,y,z]=[474,475,476].map(i=>r.globals.getFloat32(i*4,true));
  r.world.setPedCoordinates(1,x,y,z);
 });
 await expect.poll(sample,{timeout:60000,intervals:[180]}).toMatchObject({line:'MLOC03H',busy:1,playing:false});
 await expect.poll(sample,{timeout:25000}).toMatchObject({heard:1,busy:1,stage:4,playing:true,passes:before});
});
