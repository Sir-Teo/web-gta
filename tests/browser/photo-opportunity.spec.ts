import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';

const resume=process.env.SWEEP_PHOTO_FROM;
test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('Photo Opportunity from the garage to all four close-ups and back to the save disc',async({page},info)=>{
 test.skip(!resume,'Supply the save after calls 29 and 31');
 test.setTimeout(480000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({passes:41,pass:'GAR_2',syndContact:1,garageStage:2,photoStat:0,syndStage:0});
 await visit(page,'SYN1',start.garageMarker!.position,58,'Garage save after both calls. Assisted travel and roof approach. Keyboard entry and exit, scripted touch framing, zoom and shutter.');
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,v=g.render();
  if(r.game.cutscene.running)g.skipCutscene();
  const i=(n:number)=>r.missionLocals.getInt32(4*n,true),f=(n:number)=>r.missionLocals.getFloat32(4*n,true);
  const point=(n:number)=>({x:f(n),y:f(n+1),z:f(n+2)});
  const car=i(377),friend=i(376),phase=i(34),step=i(35),who=i([391,406,436,420][step/3-1]??0);
  const driver=car>0&&m.vehicles.entity(car)?w.vehicleDriver(car):undefined;
  const partner=friend>1&&m.peds.exists(friend)?{...w.pedPosition(friend),ride:w.pedVehicle(friend)}:undefined;
  const head=phase===5&&who>1&&m.peds.exists(who)?m.pedByHandle(who)?.view?.headPosition():undefined;
  let subject;
  if(head&&v.firstPersonReady){
   const eye=v.camera.position,dx=head.x-eye.x,dz=head.z-eye.z;
   const yaw=Math.atan2(-dx,-dz)-v.yaw,pitch=Math.atan2(eye.y-head.y,Math.hypot(dx,dz))-v.pitch;
   const screen=eye.clone().copy(head).project(v.camera);
   subject={id:who,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch,framed:Math.abs(screen.z)<1&&Math.abs(screen.x)<.15&&Math.abs(screen.y)<.15};
  }
  return {now:g.gameTimeMs(),phase,step,active:r.active.some(({thread}:any)=>thread.name==='SYN1'),
   control:m.playerControl,hold:g.state().terrainHold,p:w.pedPosition(1),ride:w.pedVehicle(1),car,driver,partner,
   carPos:driver!==undefined?w.vehiclePosition(car):undefined,destination:point(48),roof:point(387),
   attached:w.isCharAttachedToAnyCar(1),fp:v.firstPerson,ready:v.firstPersonReady,fov:v.fov,subject,
   cue:r.game.messages.briefs[0]?.key,wide:r.game.messages.briefs.some((b:any)=>b?.key==='SYN1_05'),
   pass:r.game.missionPassedKey,film:w.pedWeaponAmmo(1,43),photos:r.game.stats.get(166),
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 // Steer with short drags at default sensitivity, then measure the rendered head again.
 const frame=(yaw:number,pitch:number,fov:number)=>page.evaluate(({yaw,pitch,fov})=>{
  const look=document.querySelector('.touch-look')!;
  const drag=(type:string,x:number,y:number)=>look.dispatchEvent(new PointerEvent(type,{
   pointerId:72,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,bubbles:true,cancelable:true,
  }));
  const dx=Math.max(-128,Math.min(128,-yaw*80/(.012*fov)));
  const dy=Math.max(-100,Math.min(100,pitch*80/(.0096*fov)));
  drag('pointerdown',554,181);drag('pointermove',554+dx,181+dy);drag('pointerup',554+dx,181+dy);
 },{yaw,pitch,fov});
 let approached=false,entered=false,drove=false,exit=false,roof=false,touch=false,zoom=false,wide=false;
 const zoomButton=page.getByRole('button',{name:'Zoom +',exact:true});
 const setZoom=(down:boolean)=>zoomButton.dispatchEvent(down?'pointerdown':'pointerup',{pointerType:'touch',pointerId:71},{timeout:2500});
 let last='',log=0,lastShot=-2000,drags=0;
 const shots=new Set<number>();
 const initial=(await read()).photos;
 try{
  await expect.poll(async()=>{
   const s=await read(),{phase,step,car,now}=s;
   const mark=[phase,step,s.control,s.ride,s.partner?.ride,s.cue,s.attached,s.fp,s.photos,s.wide].join('/');
   if(last!==mark||now>log){console.log('photo',JSON.stringify(s));last=mark;log=now+6000;}
   if(errors.length||s.skips.length||s.faults.length||s.errors.length)throw Error(JSON.stringify({s,errors}));
   if(!s.active)return true;
   if(s.hold||!s.control)return false;
   if(phase===1&&!approached){
    await walk(page,{x:-49,y:-431,z:.57});approached=true;
   }
   if(phase===2&&s.partner&&!s.ride&&!entered){
    await page.evaluate(car=>{
     const w=(window as any).__game.missionForProfiling().runtime.world;
     const p=w.vehiclePosition(car),d=w.vehicleMatrix(car).right;
     w.setPedCoordinates(1,p.x-2*d.x,p.y-2*d.y,p.z-.4);
    },car);
    await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
    await page.keyboard.press('KeyF',{delay:150});entered=true;
   }
   if(phase===2&&!drove&&s.ride===car&&s.partner?.ride===car&&s.driver===1){
    await page.evaluate(({car,p})=>{
     const w=(window as any).__game.missionForProfiling().runtime.world;
     w.setVehicleHeading(car,191.19);w.setVehicleCoordinates(car,p.x,p.y,p.z);
    },{car,p:s.destination});drove=true;
   }
   if(phase===3&&!exit&&s.ride){await page.keyboard.press('KeyF',{delay:150});exit=true;}
   if(phase===3&&!roof&&!s.ride){await walk(page,s.roof);roof=true;}
   if(phase===5&&s.attached){
    if(!touch){
     await page.waitForFunction(()=>(window as any).__game.render().firstPersonReady,undefined,{timeout:4500});
     await page.touchscreen.tap(585,187);
     await expect(page.locator('.touch-controls')).toHaveAttribute('data-mode','scope');
     touch=true;
    }
    if(s.wide&&!wide){
     expect(step).toBe(3);expect(s.photos).toBe(initial+1);
     await setZoom(true);zoom=true;wide=true;
    }
    if(zoom&&s.fov<17){
     await setZoom(false);zoom=false;
     await page.evaluate(()=>{
      const g=(window as any).__game,v=g.render(),r=g.missionForProfiling().runtime;
      g.__roofLens={frames:0,resets:0,max:0};
      const sample=()=>{
       if(r.missionLocals.getInt32(34*4,true)!==5)return;
       const trace=g.__roofLens;
       trace.frames++;trace.max=Math.max(trace.max,v.fov);
       if(!v.firstPersonReady||v.fov>=20)trace.resets++;
       requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
     });
    }
    if(s.subject&&!s.subject.framed&&!zoom&&!shots.has(step)){
     await frame(s.subject.yaw,s.subject.pitch,s.fov);drags++;
    }
    if(s.subject?.framed&&!shots.has(step)&&now-lastShot>1350&&((!wide&&s.photos===initial&&s.fov>=20)||(wide&&!zoom&&s.fov<20))){
     console.log('shutter',step,s.subject.id,s.fov);
     await page.locator('.touch-button.fire:not([hidden])').tap({timeout:3000});
     if(wide)shots.add(step);
     lastShot=now;
    }
   }
   return false;
  },{intervals:[130],timeout:430000}).toBe(true);
 }finally{if(zoom)await setZoom(false);}
 await finishScenario(page);
 const finish=await read();console.log('result',JSON.stringify(finish));
 expect(finish).toMatchObject({pass:'SYND_1',attached:false,control:true});
 expect(entered&&drove&&roof&&wide).toBe(true);
 expect([...shots]).toEqual([3,6,9,12]);
 const lens=await page.evaluate(()=>(window as any).__game.__roofLens);
 console.log('lens',lens,'drags',drags);
 expect(lens.frames).toBeGreaterThan(30);
 expect(lens.resets).toBe(0);
 expect(drags).toBeGreaterThan(0);
 const after=await campaign(page);console.log('after',JSON.stringify(after));
 expect(after).toMatchObject({pass:'SYND_1',passes:42,progress:40,respect:194,syndStage:1,photoStat:1,photos:initial+5});
 await checkpoint(page,info,'photo',after.doherty!);
 expect(errors).toEqual([]);
});

test('the reloaded Photo Opportunity save starts Jizzy at the garage contact',async({page})=>{
 const photo=process.env.SWEEP_JIZZY_FROM;
 test.skip(!photo,'Supply the disc save after Photo Opportunity');
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,photo!);
 expect(start).toMatchObject({pass:'SYND_1',passes:42,progress:40,syndStage:1,photoStat:1,syndContact:1});
 await visit(page,'SYN2',start.garageMarker!.position,59,'Doherty disc save after Photo Opportunity. Assisted travel to the contact.');
 expect(await campaign(page)).toMatchObject({busy:true,passes:start.passes,errors:[],faults:[],skips:[]});
 expect(errors).toEqual([]);
});
