import {seedCrashSave,waitForCrashSave,afterBurningDesire} from './crashDate';
import {finishDinner,foodDateState} from './denise';
import {test,expect} from '@playwright/test';
import {suspend} from './suspendCampaign';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const routes=[
 {name:'a flower gift and dinner',venue:'FDCHICK',area:9,clip:'DATE2A',skip:false,liked:true,interaction:'gift'},
 {name:'a kiss and dinner',venue:'FDCHICK',area:9,clip:'DATE2A',skip:false,liked:true,interaction:'kiss'},
 {name:'pizza',venue:'FDPIZA',area:5,clip:'DATE1A',skip:false,liked:true},
 {name:'burgers',venue:'FDBURG',area:10,clip:'DATE1A',skip:false,liked:true},
 {name:'a bar visit',venue:'BAR1',area:17,clip:'DATE6A',skip:false,liked:true},
 {name:'the beach diner',venue:'DINER1',area:4,clip:'DATE3B',skip:false,liked:false},
 {name:'the full dinner scene',venue:'FDCHICK',area:9,clip:'DATE2A',skip:false,liked:true},
 {name:'skipping dinner',venue:'FDCHICK',area:9,clip:'DATE2A',skip:true,liked:true},
 {name:'a disliked diner',venue:'DINER2',area:5,clip:'DATE4B',skip:false,liked:false},
 {name:'a disliked restaurant',venue:'FDREST1',area:1,clip:'DATE5B',skip:false,liked:false},
];
for(const {name,venue,area,clip,skip,liked,interaction} of routes)
test('Denise returns to the restaurant entrance after '+name,async({page},info)=>{
 test.setTimeout(skip?270000:175000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(skip?'/?touch=1':'/?campaign&touch=1');
 const menu=skip?['Explore San Andreas']:['Start Game','New Game','Start new game'];
 for(const name of menu)await page.getByRole('button',{name,exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 // Stage the Burning Desire unlock, venue access and starting point.
 // The skip replay travels both ways in a Greenwood. The other routes stage travel.
 // GFINIT supplies the initial rating, schedule and food preferences.
 await page.evaluate(venue=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.globals.setInt32(1624,r.globals.getInt32(1624,true)|1,true);
  r.world.switchEntryExit(venue,true);
  r.game.money=500;
  g.sim.timeMinutes=480;r.game.clock.setGameClock(8,0,0,g.gameTimeMs());
  r.world.setPedCoordinates(1,2401.965,-1723.22,12.6);
 },venue);
 const read=foodDateState(page,venue);
 await expect.poll(read,{timeout:20000}).toMatchObject({active:false,help:'GF_0048',rating:15,faults:[]});
 await page.screenshot({path:info.outputPath('morning.png')});
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.sim.timeMinutes=1080;r.game.clock.setGameClock(18,0,0,g.gameTimeMs());
 });
 const {end,result}=await finishDinner(page,info,{venue,area,clip,liked,skip,interaction});
 if(!skip){
  const data=JSON.parse(await suspend(page)??'null');
  expect(data).toMatchObject({quick:{script:'SUSPEND',kind:2,silent:true},money:end.cash});
  await page.reload();
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').tap({timeout:45000})]);
  await page.waitForFunction(()=>!!(window as any).__game?.missionForProfiling()?.runtime?.headName,undefined,{timeout:45000});
  await expect.poll(read,{timeout:45000}).toMatchObject({area:0,stack:[],...result,active:false,
   dateDoor:false,grounded:true,control:true,visible:true,cash:end.cash,faults:[]});
  const restored=await read();
  expect(Math.hypot(restored.at.x-end.at.x,restored.at.y-end.at.y)).toBeLessThan(1);
  console.log('restored',JSON.stringify(restored));
  await page.screenshot({path:info.outputPath('restored.png')});
 }
 expect(errors).toEqual([]);
});

test('the first date and Doberman call survive both safehouse saves after Burning Desire',async({page},info)=>{
 test.setTimeout(210000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await seedCrashSave(page,true);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await waitForCrashSave(page,true);
 await afterBurningDesire(page,info,true);
 expect(errors).toEqual([]);
});
