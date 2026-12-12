import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({viewport:{width:800,height:500}});
test('a pedestrian takes shelter in rain and leaves at the first dry one-second check',async({page},info)=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().pedestrians?.ready,undefined,{timeout:60000});
 const weather=async(code:string)=>{
  await page.locator('canvas.world').focus();
  for(const letter of code)await page.keyboard.press('Key'+letter);
 };
 await weather('AFZLLQLL');
 await page.waitForFunction(()=>(window as any).__game.pedestrians().rain()<.2);
 const dry=await page.evaluate(async()=>{
  const g=(window as any).__game,c=g.pedestrians(),x=2490,z=1673,y=g.groundAt(x,z,40);
  g.placePlayer(x+5,g.groundAt(x+5,z,40)+.05,z);g.turnPlayer(-Math.PI/2);
  const p=await c.spawnScripted('bmyst',{x:x+1.5,y:y+.05,z},-Math.PI/2);
  if(!p)throw new Error('Missing pedestrian');
  p.order=undefined;
  const effect={key:'weather-test',type:4,position:[x,-z,y],queueDir:[1,0,0],useDir:[1,0,0],forwardDir:[1,0,0],probability:100,lookProbability:0};
  const near=c.attractorsNear,decide=c.decide;
  const notice=()=>{
   c.attractorsNear=()=>[effect];c.decide=()=>233;
   try{c.noticeAttractor(p);}finally{c.attractorsNear=near;c.decide=decide;}
  };
  notice();
  g.weatherFixture={p,notice,x,y,z};
  return !!p.attract;
 });
 expect(dry).toBe(false);
 await weather('AUIFRVQS');
 await page.waitForFunction(()=>(window as any).__game.pedestrians().rain()>=.2);
 const observation=await page.evaluate(async()=>{
  const g=(window as any).__game,c=g.pedestrians(),{p,notice,x,y,z}=g.weatherFixture;
  c.placeOnGround(p,x+1.5,z,y);notice();
  const began=g.gameTimeMs();
  while(p.attract?.phase==='go'&&g.gameTimeMs()-began<8000)
   await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const start=g.gameTimeMs();
  while(g.gameTimeMs()-start<1250)
   await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  return {phase:p.attract?.phase,key:p.attract?.key,rain:c.rain()};
 });
 expect(observation).toMatchObject({phase:'stand',key:'weather-test'});
 expect(observation.rain).toBeGreaterThanOrEqual(.2);
 await page.evaluate(()=>{
  const g=(window as any).__game,at=g.weatherFixture.p.actor.player.position;
  g.placePlayer(at.x,g.groundAt(at.x,at.z-4,40)+.05,at.z-4);g.turnPlayer(0);
 });
 await page.waitForTimeout(500);
 await page.screenshot({path:info.outputPath('sheltered.png')});
 await page.evaluate(()=>{
  const g=(window as any).__game,c=g.pedestrians(),f=g.weatherFixture;
  const step=c.stepAttractor.bind(c);
  c.stepAttractor=(p:any,dt:number)=>{
   if(p!==f.p||p.attract?.key!=='weather-test')return step(p,dt);
   const rain=c.rain(),elapsed=p.attract.time+dt;
   if(rain<.2)f.firstDry??=g.gameTimeMs();
   step(p,dt);
   if(!p.attract){
    f.exit={rain,elapsed,delay:g.gameTimeMs()-f.firstDry};
    c.stepAttractor=step;
   }
  };
 });
 await weather('AFZLLQLL');
 const exit=await page.evaluate(async()=>{
  const g=(window as any).__game,c=g.pedestrians(),{p}=g.weatherFixture;
  const start=g.gameTimeMs();
  while(p.attract?.key==='weather-test'&&g.gameTimeMs()-start<8000)
   await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  return {...g.weatherFixture.exit,registered:c.attractorQueues.has('weather-test')};
 });
 await info.attach('weather.json',{body:JSON.stringify({dry,observation,exit}),contentType:'application/json'});
 expect(exit.elapsed).toBeGreaterThanOrEqual(1);
 expect(exit.elapsed).toBeLessThan(1.02);
 expect(exit.rain).toBeLessThan(.2);
 expect(exit.registered).toBe(false);
 expect(exit.delay).toBeLessThanOrEqual(1000);
});
