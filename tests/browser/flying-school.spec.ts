import {flySkydive,graduationState,skydiveState} from './flySkydive';
import {flyLanding,flyTakeoff} from './flightLessons';
import {expect,type Page} from '@playwright/test';
import {test,recordScenario,finishScenario} from './recordScenario';

const airstripSave={
 version:1,cityUnlocked:3,ownedProperties:[['3411,20245',80000]],propertyOffers:[['3411,20245',4]],
 savedLocation:{x:429,y:2535.52,z:15.54,heading:0,timeMinutes:720},
};
async function seedAirstrip(page:Page,save:object){
 await page.addInitScript(data=>{
  const key='web-gta.progress.v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
 },save);
}
async function atAirstrip(page:Page){
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,state=g?.state(),mission=g?.missionForProfiling();
  return state?.player.grounded&&state.fadeAlpha===0&&!state.terrainHold&&Math.abs(state.player.position.x-429)<2&&
   mission?.runtime.active.some(({thread}:any)=>thread.name==='PSCH')&&!mission.playerOnAMission();
 },undefined,{timeout:30000});
}
const approachMarker=(page:Page,x:number,y:number,height:number)=>page.evaluate(({x,y,height})=>{
 const g=(window as any).__game,floor=g.groundAt(x,-y,height);
 if(floor===null)throw new Error('The mission marker has no supporting ground.');
 g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
},{x,y,height});
const enterSchool=(page:Page)=>approachMarker(page,415.55,2533.57,20.18);

test('the flying school scores takeoff, restores progress, and scores the unlocked landing lesson',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await seedAirstrip(page,airstripSave);
 await page.goto('/?area=verdant-meadows');
 await atAirstrip(page);
 await enterSchool(page);
 await page.waitForFunction(()=> (window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DESERT5'&&thread.sceneSkipIp!==undefined),undefined,{timeout:30000});
 await page.keyboard.down('Enter');
 try{
  await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DESERT5'&&thread.sceneSkipIp!==undefined));
 }finally{await page.keyboard.up('Enter');}
 await page.waitForFunction(()=>{
  const mission=(window as any).__game.missionForProfiling();
  return mission.playerControl&&!mission.playerOnAMission()&&!mission.runtime.active.some(({thread}:any)=>thread.name==='DESERT5');
 });

 const startSelectedLesson=async()=>{
  await enterSchool(page);
  await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.game.displayHud);
  await page.keyboard.down('Shift');
  try{
   await page.waitForFunction(()=>{
    const g=(window as any).__game,mission=g.missionForProfiling(),plane=g.fleet()?.occupiedPlane;
    return plane?.modelId===476&&mission.playerControl;
   });
  }finally{await page.keyboard.up('Shift');}
 };
 await startSelectedLesson();

 const progress=()=>page.evaluate(()=>{
  const {scriptSpace:space,game}=(window as any).__game.missionForProfiling().runtime;
  const globals=new DataView(space.buffer,space.byteOffset,space.byteLength);
  return {score:globals.getInt32(1942*4,true),landingScore:globals.getInt32(1943*4,true),unlocked:globals.getInt32(1952*4,true),
   introduced:globals.getInt32(1954*4,true),flyingSkill:game.stats.get(223)};
 });
 await flyTakeoff(page);
 const earned=await progress();
 expect(earned.score).toBeGreaterThanOrEqual(70);
 expect(earned).toMatchObject({unlocked:2,introduced:1,flyingSkill:60});
 await page.reload();await atAirstrip(page);
 expect(await progress()).toEqual(earned);
 await startSelectedLesson();
 await flyLanding(page);
 const landing=await progress();
 expect(landing.landingScore).toBeGreaterThanOrEqual(70);
 expect(landing).toMatchObject({score:earned.score,unlocked:4,flyingSkill:120});
 expect(errors).toEqual([]);
});

test('the final skydive graduation survives a reload and its contact marker launches DESERT6',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await seedAirstrip(page,{...airstripSave,flyingSkill:540,
  propertyOffers:undefined, // Older saves stored ownership before the airstrip offer counter was saved.
  flightSchool:{bestScores:[92,100,85,85,85,85,85,85,85,0],unlocked:12,selected:12,introduced:true,licenceNoticeShown:true}});
 await page.goto('/?area=verdant-meadows');await atAirstrip(page);
 await page.waitForFunction(()=>{
  const {active,globals}=(window as any).__game.missionForProfiling().runtime;
  return globals.getInt32(593*4,true)===4&&active.some(({thread}:any)=>thread.name==='DESERT');
 });
 await recordScenario(page,83,'Airstrip save with nine lessons complete, staged contact approach and keyboard skydive');
 await enterSchool(page);
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.game.displayHud);
 await page.keyboard.down('Shift');
 try{await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.state().player.position.y>200&&g.missionForProfiling().playerControl;
 },undefined,{timeout:30000});}finally{await page.keyboard.up('Shift');}

 await flySkydive(page);
 const graduation=()=>graduationState(page);
 const earned=await graduation();
 expect(earned).toMatchObject({stage:5,completed:1,stat:1,skill:600,
  school:{sprite:36,shortRange:true,display:3},story:{sprite:5,shortRange:false,display:3}});
 expect(earned.score).toBeGreaterThanOrEqual(70);
 await page.waitForFunction(()=>{
  const mission=(window as any).__game.missionForProfiling();
  return mission.playerControl&&!mission.playerOnAMission();
 },undefined,{timeout:15000});
 await finishScenario(page);
 const startNextMission=async()=>{
  const {position}=earned.story;
  await approachMarker(page,position.x,position.y,position.z+4);
  await page.waitForFunction(()=>{
   const mission=(window as any).__game.missionForProfiling();
   return mission.playerOnAMission()&&mission.runtime.active.some(({thread}:any)=>thread.name==='DESERT6');
  },undefined,{timeout:30000});
 };
 await startNextMission();
 await page.reload();await atAirstrip(page);
 expect(await graduation()).toEqual(earned);
 expect((await skydiveState(page)).passed).toBeUndefined();
 await startNextMission();
 expect(errors).toEqual([]);
});
