import {expect,type Page,type TestInfo} from '@playwright/test';
import {hudPointer} from './hudPointer';
import {lowriderStick} from './lowriderInputs';

// The hydraulic widget sits near the right edge. The script pad
// engages beyond half a button width. Keep every drag inside the glass.
export async function hydraulicDrag(page:Page,browserName:string){
 const button=page.getByRole('button',{name:'Hydraulics',exact:true});
 await expect(button).toBeVisible({timeout:20000});
 const box=(await button.boundingBox())!,view=page.viewportSize()!;
 const x=box.x+box.width/2,y=box.y+box.height/2,travel=box.width*.65;
 expect(Math.min(x,y,view.width-x,view.height-y)).toBeGreaterThan(travel);
 const pointer=await hudPointer(page,browserName);
 return {
  ...pointer,
  start:()=>pointer.down(x,y),
  steer:(cue:number)=>{
   const [dx,dy]=lowriderStick[cue];
   return pointer.move(x+dx*travel,y+dy*travel);
  }
 };
}

export function lowriderWager(page:Page){
 return page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,t=r.namedThread('SWEET6');
  const local=(i:number)=>t.locals.getInt32(4*i,true);
  return {step:local(35),amount:local(276),balance:r.game.money,increase:local(277),decrease:local(279),ready:local(134)===0};
 });
}

export async function placeLowriderWager(page:Page,info:TestInfo){
 const read=()=>lowriderWager(page);
 // Switch back from the travel bot's keyboard while scripted control is held.
 await page.touchscreen.tap(400,180);
 const controls=page.locator('.touch-controls');
 await expect(controls).toHaveAttribute('data-activity','wager');
 await expect.poll(read).toMatchObject({amount:50,step:6,ready:true});
 await page.screenshot({path:info.outputPath('wager.png')});
 const {balance}=await read();
 for(const [name,delta] of [['Increase wager',1],['Decrease wager',0],['Increase wager',1]] as const){
  await page.getByRole('button',{name,exact:true}).tap({timeout:5000});
  await expect.poll(read,{intervals:[35]}).toMatchObject({amount:50+delta,balance:balance-delta,increase:0,decrease:0});
 }
 const result=await read();
 console.log('wager',JSON.stringify(result));
 await expect(page.locator('.status .cash')).toHaveText('$'+result.balance);
 await page.screenshot({path:info.outputPath('adjusted.png')});
 await page.getByRole('button',{name:'Place bet',exact:true}).tap({timeout:5000});
 await expect(controls).not.toHaveAttribute('data-activity','wager');
 return {amount:result.amount,balance:result.balance};
}

export async function playLowriderContest(page:Page,browserName:string,info:TestInfo,mission:'SWEET6'|'LOWR'='SWEET6'){
 await expect(page.locator('.touch-controls')).toHaveAttribute('data-activity','lowrider');
 const seating=await page.evaluate(mission=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,t=r.namedThread(mission);
  const car=t.locals.getInt32((mission==='LOWR'?68:71)*4,true),passenger=t.locals.getInt32((mission==='LOWR'?99:102)*4,true);
  return {driving:r.world.pedVehicle(1)===car,attached:r.world.carCharIsAttachedTo(passenger)===car};
 },mission);
 const pointer=await hydraulicDrag(page,browserName);
 let last=-1,drags=0;
 const directions=new Set<number>();
 try{
  for(;;){
   const next=await page.waitForFunction(last=>{
    const t=(window as any).__game.missionForProfiling().runtime.namedThread('LOWGAME');
    if(!t)return {number:-1,key:0};
    const l=(i:number)=>t.locals.getInt32(4*i,true);
    if(l(13)===2&&l(21)>=9&&l(21)<=16&&l(22)>last&&l(20)<=62&&l(20)>-55)return {key:l(21),number:l(22)};
   },last,{timeout:35000});
   const cue=await next.jsonValue();await next.dispose();
   if(!cue?.key)break;
   last=cue.number;
   await pointer.start();
   await pointer.steer(cue.key);
   await page.waitForTimeout(51);
   await pointer.up();
   drags++;directions.add(cue.key);
   if(drags===5||drags===55)await page.screenshot({path:info.outputPath('contest-'+drags+'.png')});
  }
 }finally{await pointer.detach();}
 const scores=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {playerScore:r.globals.getInt32(4072,true),opponentScore:r.globals.getInt32(4076,true),faults:g.state().subsystemFaults};
 });
 console.log('contest',drags,directions.size,scores);
 expect(drags).toBeGreaterThan(50);
 expect(scores.faults).toEqual([]);
 return {...scores,...seating,drags,directions:directions.size,lastBeat:last};
}

// Carry the actual SWEET6 unlock, wallet and car into LOWR. Stage only
// the walks between the stand and the car and the drive to the marker.
export async function verifyLowriderRematch(page:Page,info:TestInfo,cash:number){
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const c=r.namedThread('LOWRCON'),t=r.namedThread('LOWR'),car=(window as any).__sweep.storyLowrider;
  return {contact:c?.locals.getInt32(4,true),active:!!t,help:r.game.help.message,brief:r.game.messages.briefs[0]?.key,
   control:m.playerControl,unlocked:r.globals.getInt32(780,true),cash:r.game.money,wager:t?.locals.getInt32(273*4,true),
   player:r.world.pedPosition(1),model:car?.modelId,occupied:car?.occupied,kit:car?.hydraulicsInstalled,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 const start=await read();
 console.log('story car',JSON.stringify(start));
 expect(start).toMatchObject({unlocked:1,cash,occupied:false,kit:true,faults:[]});
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 // The post-cutscene position is already within MAIN's stream range.
 await expect.poll(read,{timeout:30000}).toMatchObject({contact:1});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1813.37,-1929.92,12.549));
 await expect.poll(read,{timeout:20000}).toMatchObject({contact:4,help:'TALK_1',cash});
 await page.screenshot({path:info.outputPath('rematch-contact.png')});
 await button('Yes').tap({timeout:5000});
 await expect.poll(read,{timeout:30000}).toMatchObject({active:true,control:true,kit:true});
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),start.player);
 await page.locator('.touch-button.enter').tap({timeout:9000});
 await expect.poll(read,{timeout:18000}).toMatchObject({occupied:true,kit:true,cash});
 await page.screenshot({path:info.outputPath('rematch-car.png')});
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCarCoordinatesNoOffset(w.pedVehicle(1),1793.068,-1904.254,13.5);
 });
 await expect.poll(read,{timeout:30000}).toMatchObject({help:'LOW_37',active:true,wager:50,cash:cash-50,occupied:true,kit:true,faults:[]});
 await page.screenshot({path:info.outputPath('rematch-wager.png')});
 await button('Forfeit wager').tap({timeout:5000});
 await expect.poll(read,{timeout:25000}).toMatchObject({active:false,unlocked:1,cash:cash-50,occupied:true,control:true,faults:[]});
 console.log('rematch',JSON.stringify(await read()));
 await page.screenshot({path:info.outputPath('rematch-end.png')});
}
