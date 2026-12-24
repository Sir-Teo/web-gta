import {test,expect} from '@playwright/test';
import {saveAtDisc,play} from './angelPine';
import {importClub} from './importClub';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

for(const leaveLoaded of [false,true]){
test(leaveLoaded?'Easter Basin reload after leaving the cab with a suspended import':'Easter Basin crane unloads an imported Club',async({page},info)=>{
 test.setTimeout(160000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.text().includes('Terrain window installed without support confirmation'))errors.push(msg.text());});
 const {car,tap,read,visit,ready,days}=await importClub(page,info);
 const h={stand:0,entry:0,travel:0,lower:0,stage:'',start:0,released:0};
 const crane=()=>page.evaluate(({h,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects,now=g.gameTimeMs();
  const v=(n:number)=>r.globals.getInt32(4*n,true),f=(n:number)=>r.globals.getFloat32(4*n,true);
  const rope=m.ropes.find(v(2729)),load=rope?.carried;
  let key='',press='',pic='';
  // Approach the marker relative to the rotating base. Do not move CJ while working the crane.
  if(!h.entry&&(!h.stand||(!v(1910)&&!v(10491)&&now-h.stand>2800))&&o.exists(v(2727))){
    const a=o.matrix(v(2727)),door=(k:string)=>a.position[k]-1.784*a.right[k]+2.47*a.forward[k]-24.152*a.up[k];
    w.setPedCoordinates(1,door('x'),door('y'),door('z')-.7);h.stand=now;
  }
  if(!h.released&&!v(1910)&&v(10491)&&now-h.entry>2000){press='KeyF';h.entry=now;}
  const pos=m.vehicles.entity(car)&&w.vehiclePosition(car),hook=rope?.hook&&o.at(rope.hook.handle).position,top=rope?.segments[0];
  if(h.released&&now-h.released<1700)key='Space';
  else if(v(1910)===2&&m.ropes.enable[0]&&hook&&pos&&!h.released){
    const carrying=load?.kind==='vehicle'&&load.handle===car;
    const stage=carrying?'dock':'ship';
    if(h.stage!==stage){pic=h.stage=stage;h.start=now;h.travel=h.lower=0;}
    const target=carrying?{x:-1632.8,y:61.3}:pos,q=carrying?pos:hook;
    // Project the destination onto the crane axes. Only the touch stick and buttons move the load.
    const dx=target.x-top.x,dy=target.y-top.y,a=f(10506),c=f(10507),side=dx*c-dy*a,forward=dx*a+dy*c;
    const distance=Math.hypot(dx,dy),gap=Math.hypot(q.x-target.x,q.y-target.y),swing=Math.hypot(q.x-top.x,q.y-top.y);
    const speed=Math.hypot(rope.speeds[31].x,rope.speeds[31].y);
    if(rope.height>.745)h.travel=now;
    if(!h.travel)key='Space';
    else if(distance>(h.lower?1.2:.78))key=Math.abs(side)>Math.abs(forward)?(side<0?'KeyA':'KeyD'):(forward<0?'KeyS':'KeyW');
    else if(!h.lower&&now-h.start>1100&&(carrying?gap<1.95||swing<1.2:swing<.65&&speed<.04))h.lower=now;
    if(h.lower&&!key){
     if(carrying){
      if(q.z>4.3&&rope.height>.12)key='ShiftLeft';
      else if(q.z<=4.9&&gap<4.6&&m.ropes.enable[2]){press='ControlLeft';h.released=now;}
     }else if(now-h.lower>7200){h.lower=h.travel=0;h.start=now;}
     else if(q.z>17.35&&rope.height>.405)key='ShiftLeft';
    }
  }
  return {h,key,press,pic,now,mode:v(1910),control:m.playerControl,load,hook,pos,health:m.vehicles.entity(car)?.health,
   fail:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 },{h,car});
 const client=await page.context().newCDPSession(page);
 const up=()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const down=async(key:string,stick=true)=>{
  const axis=({KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]} as Record<string,number[]>)[key];
  if(stick&&axis){
   const x=105,y=270;
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
   await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x+axis[0]*80,y:y+axis[1]*80}]});
  }else{
   const rect=await page.locator('[data-code="'+key+'"]:visible').boundingBox({timeout:2500});
   if(!rect)throw Error('Missing '+key);
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
  }
 };
 let held='';
 try{
  await expect.poll(async()=>{
   const s=await crane();Object.assign(h,s.h);
   if(s.pic||s.press)console.log('crane',JSON.stringify(s));
   if(s.key!==held){if(held)await up();held=s.key;if(held)await down(held);}
   if(s.press)await tap(s.press);
   if(s.pic)await page.screenshot({path:info.outputPath(s.pic+'.png')});
   if(s.fail.length||s.faults.length)return true;
   return leaveLoaded?h.stage==='dock'&&h.travel>0&&s.pos?.z>21:!!h.released&&s.now-h.released>2300;
  },{timeout:80000,intervals:[75]}).toBe(true);
 }finally{if(held)await up();}
 const end=await crane();
 console.log('result',JSON.stringify(end));
 expect(end).toMatchObject({health:1000,fail:[],skips:[],faults:[]});
 if(leaveLoaded){
  expect(end.load).toEqual({kind:'vehicle',handle:car});
  expect(end.pos.z).toBeGreaterThan(21);
  // CRANE2 restores control without pressing the magnet release. MAIN separately drops
  // ownership of the import. Keep the actual hook occupied until CJ leaves the area.
  await tap('KeyF');
  await expect.poll(crane,{timeout:10000}).toMatchObject({mode:0,control:true,load:{kind:'vehicle',handle:car}});
  await page.waitForFunction(id=>!(window as any).__game.missionForProfiling().vehicles.scriptOwned(id),car);
  const disc=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
  });
  expect((await crane()).load).toEqual({kind:'vehicle',handle:car});
  await saveAtDisc(page,disc);
  const vehicles=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign.vehicles);
  console.log('after exit',JSON.stringify(vehicles));
  expect(vehicles.next).toBeGreaterThan(car);
  expect(vehicles.rows.some((row:any)=>row.handle===car)).toBe(false);
  await page.reload();await play(page);
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(
   ({thread:t}:any)=>t.name==='IMPEXPM'&&t.ip===120935));
  await visit();await ready();
  await expect.poll(read).toMatchObject({car:-1,control:true,money:72000,stat:1,failed:[],skipped:[],faults:[]});
  await page.waitForFunction(()=>{
   const m=(window as any).__game.missionForProfiling(),r=m.runtime;
   return r.active.some(({thread:t}:any)=>t.name==='CRANE2')&&m.ropes.find(r.globals.getInt32(10916,true))?.hook;
  });
  const after=await crane();
  console.log('new crane',JSON.stringify(after));
  expect(after.load).toBeUndefined();expect(after.pos).toBeUndefined();
  expect(Math.hypot(after.hook.x+1574,after.hook.y-95)).toBeLessThan(75);
  // Repeat the order on Wednesday with the same list and a new vehicle reference.
  await page.evaluate(()=>{(window as any).__game.sim.weekDay=4;});
  await days();await tap('MenuSelect');
  await expect.poll(read).toMatchObject({prompt:'IE21',selectLatch:0,menu:['Wednesday','Cost','Club','$28000']});
  await tap('MenuSelect');
  await expect.poll(read,{timeout:15000}).toMatchObject({money:44000,stat:2,delivery:{model:589},control:true,failed:[],skipped:[],faults:[]});
  const next=await read();console.log('new order',JSON.stringify(next));
  expect(next.car).toBeGreaterThan(car);expect(errors).toEqual([]);
  return;
 }
 expect(h.released).toBeGreaterThan(0);
 expect(end.load).toBeUndefined();
 expect(Math.hypot(end.pos.x+1632.8,end.pos.y-61.3)).toBeLessThan(8);
 expect(end.pos.z).toBeLessThan(4);
 expect(end.pos.z).toBeGreaterThan(2.5);
 await page.screenshot({path:info.outputPath('unloaded.png')});
 await tap('KeyF');
 await expect.poll(crane,{timeout:10000}).toMatchObject({mode:0,control:true});
 // Walk-up positioning is assisted. Enter with the vehicle button and drive away using the pedal.
 await page.evaluate(car=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=r.world;
  const p=w.vehiclePosition(car),angle=w.vehicleHeading(car)*Math.PI/180;
  w.setPedCoordinates(1,p.x-1.9*Math.cos(angle),p.y-1.9*Math.sin(angle),p.z);
 },car);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await tap('KeyF');
 await page.waitForFunction(car=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  return w.pedVehicle(1)===car&&w.vehicleDriver(car)===1;
 },car,{timeout:12500});
 await down('KeyW',false);
 try{
  await expect.poll(async()=>{
   const {delivery}=await read();
   return delivery?Math.hypot(delivery.x-end.pos.x,delivery.y-end.pos.y):0;
  }).toBeGreaterThan(3);
 }finally{await up();}
 const driver=await read();
 console.log('driver',JSON.stringify(driver));
 expect(driver).toMatchObject({stat:1,money:72000,control:true,failed:[],skipped:[],faults:[]});
 await page.screenshot({path:info.outputPath('driving.png')});
 expect(errors).toEqual([]);
});
}
