import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
test('switch from touch to a controller aboard the Streak and use Cross for the next station',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  const pad={id:'DualShock',mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await page.goto('/?campaign&touch=1');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&!s.fadeAlpha&&s.player.grounded&&g.missionForProfiling().playerControl;
 });
 const coach=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  m.runtime.game.disableRandomTrains=true;
  const h=w.createMissionTrain(11,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(h);
  // Start just out of Unity, beyond the initial station dwell.
  m.vehicles.entity(h).carriage.timeWhenStoppedAtStation=(g.gameTimeMs()-40000)>>>0;
  w.setTrainCruiseSpeed(h,8);w.setTrainSpeed(h,8);
  const coach=w.trainCarriage(h,1);
  w.warpPedIntoCar(1,coach);
  return coach;
 });
 const state=()=>page.evaluate(handle=>{
  const g=(window as any).__game,f=g.fleet(),m=g.missionForProfiling(),r=m.runtime,t=f.occupiedTrain;
  return {riding:t===m.vehicles.entity(handle),model:t?.modelId,gas:t?.carriage.prev.padAccelerate,
   rail:t?.carriage.prev.railDistance,target:f.stationDist?.[3],offered:r.trainSkipOffered,
   cross:r.game.pads.pads[0].cross,phase:r.globals.getInt32(38092,true),brief:r.game.messages.briefs[0]?.createdAt,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },coach);
 const next=page.getByRole('button',{name:'Next station'}),prompt=page.locator('.prompt');
 await expect(next).toBeVisible({timeout:40000});
 await expect(prompt).toHaveText('Tap NEXT STATION to skip to the next station.');
 const start=await state();
 expect(start).toMatchObject({riding:true,model:570,gas:0,cross:0,offered:true,phase:1,faults:[]});
 expect(start.target-start.rail).toBeGreaterThan(900);
 // Only a stick so far. The same running brief must now identify Cross.
 await page.evaluate(()=>Object.assign(navigator.getGamepads()[0]!.axes,{2:.3}));
 await expect(next).toBeHidden();
 await expect(prompt).toHaveText('Press CROSS to skip to the next station.');
 expect(await state()).toMatchObject({offered:true,brief:start.brief,cross:0,gas:0});
 const cross=(down:boolean)=>page.evaluate(down=>{
  const pad=navigator.getGamepads()[0]!;
  Object.assign(pad.axes,{2:0});Object.assign(pad.buttons[0],{pressed:down,value:down?1:0});
 },down);
 await cross(true);
 try{await expect.poll(state).toMatchObject({cross:255,offered:false,gas:0});}
 finally{await cross(false);}
 await expect.poll(state,{timeout:30000}).toMatchObject({riding:true,phase:2,cross:0,gas:0,faults:[]});
 const after=await state();
 console.log('Streak controller',JSON.stringify({start,after}));
 expect(Math.abs(after.rail-start.target)).toBeLessThan(60);
 expect(errors).toEqual([]);
});
