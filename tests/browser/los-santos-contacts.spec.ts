import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
for(const [stage,announced,next] of [[11,false,'DRUGS4'],[11,true,'DRUGS4'],[12,true,'LA1FIN2']] as const){
 test(`stage ${stage} with the finale contact ${announced?'announced':'pending'} launches ${next} once`,async({page})=>{
  test.setTimeout(85000);
  await page.addInitScript(({stage,announced})=>{
   const intro={stage,ryder:3,smoke:4,loc:5,crash:2,tutorial:3,passes:stage+14,progress:stage+14,
    respect:stage===11?144:159,streetRespect:145,
    flags:['call19','call9','gymTour','housePartyCall','crashContact','cesarContact','dobermanCall','girlfriendTutorial','raceWon',
      ...(announced?['finaleContact']:[])],
    territory:{zones:[['GLN1',0,0,40,0,0,0,0,0,0,0,0]],taken:1,lost:0,record:18}};
   localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
   localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,savedLocation:{
    x:2495,y:-1680,z:13.3,heading:0,timeMinutes:690,intro,
   }}));
  },{stage,announced});
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:50000});
  await page.waitForFunction(()=>{
   const g=(window as any).__game,s=g?.state();
   return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0;
  });
  const read=()=>page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   const at=(i:number)=>r.globals.getInt32(i,true);
   const marker=r.game.radar.traces[r.game.radar.index(at(1740))];
   const scripts=r.active.map(({thread}:any)=>thread.name);
   return {sweet:at(1808),finale:at(1832),announced:at(228),contact:scripts.filter((n:string)=>n==='LA1FIN').length,
    old:scripts.includes('SWEET'),flow:scripts.includes('FLOW'),at:marker?.position,tracking:marker?.tracking,
    passes:r.game.stats.get(147),unlocks:r.game.stats.get(314),errors:m.gaveUp.map((e:any)=>e.command)};
  });
  console.log('contact on load',stage,announced,JSON.stringify(await read()));
  await expect.poll(read,{timeout:11000}).toMatchObject({sweet:9,finale:stage-11,announced:1,contact:1,old:false,
   tracking:true,passes:stage+14,unlocks:stage-11,errors:[]});
  const {at}=await read();
  await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),at);
  await page.waitForFunction(next=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const running=r.active.filter(({thread}:any)=>thread.thisMustBeTheOnlyMissionRunning);
   return r.playerOnAMission()&&running.length===1&&running[0].thread.name===next;
  },next,{timeout:12000});
  expect((await read()).passes).toBe(stage+14);
 });
}

// Opt in with the export from scripts/research/reuniting-touch.mjs --save.
test('Resume after Reuniting the Families restores the freeway exit and the Green Sabre contact',async({page},info)=>{
 const path=process.env.SWEEP_DRUGS4_AUTOSAVE;
 test.skip(!path,'Requires rescue-autosave.json from the touch replay');
 test.setTimeout(115000);
 const raw=readFileSync(path!,'utf8'),{savedLocation:location,auto,money,owned}=JSON.parse(raw);
 expect(auto).toMatchObject({kind:'mission',script:'DRUGS4',wanted:0});
 // The mounted rifle is removed during cleanup at 1162119.
 expect(owned).not.toContain(30);
 expect(location.campaign.passed).toBe('LA1FIN1');
 // The first eight bytes of MAIN precede the saved global array.
 expect(Buffer.from(location.campaign.globals,'base64').readInt32LE(1832-8)).toBe(1);
 await page.addInitScript(text=>localStorage.setItem('web-gta.progress.v1.autosave',text),raw);
 await page.goto('/?touch=1&campaign');
 await page.getByRole('button',{name:'Resume',exact:true}).tap({timeout:40000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling();
  return m?.playerControl&&g.state().player.grounded&&!g.state().terrainHold&&!g.state().fadeAlpha&&!m.runtime.missionRunning;
 },undefined,{timeout:60000});
 const after=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  return {onFoot:!w.pedVehicle(1),p:w.pedPosition(1),money:g.sim.money,key:r.game.missionPassedKey,
   health:g.sim.player.health,wanted:g.state().wanted.level,owned:[...g.weapons().inventory.owned].sort(),
   // Earlier saves still contain SMOKE3's hate for CJ on MISSION1.
   alliesHostile:w.isRelationshipSet(4,24,0),familiesRespect:w.isRelationshipSet(0,8,0),
   contacts:[452,453,454,455,456,457,458].map(i=>r.globals.getInt32(i*4,true)),
   stats:[147,0,224].map(a=>r.game.stats.get(a)),faults:g.state().subsystemFaults,skips:[...m.skipped.values()],errors:m.gaveUp};
 });
 console.log('rescue',JSON.stringify(after));
 expect(after).toMatchObject({onFoot:true,money,health:auto.health,wanted:0,owned:owned.sort(),
  key:'LA1FIN1',alliesHostile:false,familiesRespect:true,contacts:[9,3,4,5,2,1,1],
  stats:[26,26,159],errors:[],skips:[],faults:[]});
 expect(Math.hypot(after.p.x-location.x,after.p.y-location.y)).toBeLessThan(2);
 expect(Math.hypot(after.p.x-2170.6,after.p.y+1515.47)).toBeLessThan(4);
 await page.screenshot({path:info.outputPath('resume-rescue.png')});
});
