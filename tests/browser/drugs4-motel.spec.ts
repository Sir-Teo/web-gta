import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';

import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

test('DRUGS4 rescues Sweet, downs the helicopter and survives the getaway',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_DRUGS4!=='1','Motel rescue including the police ambush');
 test.setTimeout(820000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,37,'direct launch, staged vehicle entry, motel approach, rooms, rooftop and escape positions, assisted shotgun aim at guards and helicopter, assisted rifle aim at pursuing vehicles and officers boarding the car');
 const stats={pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const before=await page.evaluate(({pass,progress,respect})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const state={passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),story:r.globals.getInt32(458*4,true)};
  r.loadAndLaunchMission(37);return state;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DRUGS4'));
 const shots=new Set<string>();
 let sawGunner=false,sawTarget=false,chaseShots=0;
 const rappels=new Set<number>();
 let maxRopes=0;
 let last='',next=0,finish:any;
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='DRUGS4')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const stage=i(128),roof=i(171),car=a(136),sweet=a(131),p=w.pedPosition(1),v=w.pedVehicle(1);
   const area=r.game.currentArea,now=g.gameTimeMs(),hold=g.state().terrainHold;
   const pos=(h:number)=>h>0&&m.peds.exists(h)?w.pedPosition(h):undefined;
   const hp=(h:number)=>h>0&&m.peds.exists(h)?m.peds.healthOf(h):undefined;
   const ready=(h:number)=>h>0&&m.vehicles.entity(h)&&!w.vehicleIsDeadForScript(h);
   const near=(x:number,y:number,z:number,d:number)=>Math.hypot(p.x-x,p.y-y,p.z-z)<d;
   const inv=g.weapons().inventory;
   const fire=(point:{x:number;y:number;z:number},offset:number)=>{
    if(inv.selected!==25)inv.select(25);
    if(g.fireAt(point.x,point.z+offset,-point.y))action='fire';
   };
   let action='';
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   if(t&&m.playerControl&&!hold&&g.sim.player.health>0&&now>=(g.motelNext??0)){
    if(!stage&&!v&&ready(car)&&near(2517,-1671,13,20)){w.warpPedIntoCar(1,car);action='enter';}
    else if(stage===1&&v===car&&ready(car)&&!near(2256.239,-1146.909,25,5)){
     w.setCarCoordinatesNoOffset(car,2256.239,-1146.909,25.8);w.setVehicleForwardSpeed(car,0);action='motel';
    }else if(stage===24&&area===0&&!near(2232.87,-1159.71,25,1.35)){
     w.setPedCoordinates(1,2232.87,-1159.71,24.94);action='portal';
    }else if(stage===25&&area===15&&!roof){
     const waypoints=[[2229.59,-1150.65,1028.8],[2240.8,-1151.2,1028.8],[2240.8,-1164.5,1028.8],[2241.34,-1186.11,1028.8],[2232.7,-1188.84,1028.8],[2204.65,-1188.62,1028.8],[2193.41,-1176.12,1028.8],[2193.4,-1173.53,1028.8],[2193.12,-1161.86,1028.8],[2200.5,-1156.9,1028.8]];
     const j=g.motelWaypoint??0;
     const threat=[81,80].map(i).find(h=>hp(h)>0&&pos(h));
     if(j>=9&&threat){
      if(!near(2193.4,-1157,1029.8,1.2)){w.setPedCoordinates(1,2193.4,-1157,1028.8);action='hall';}
      else if(g.sim.player.grounded)fire(pos(threat),[-.28,.25,-.5,.05][inv.ammo.get(25).reserve%4]);
     }
     else if(j<waypoints.length){w.setPedCoordinates(1,...waypoints[j]);action='room'+j;g.motelWaypoint=j+1;}
    }
    else if(roof>=11&&roof<20&&ready(i(40))){
     const [x,y]=roof===11?[2193.2,-1176.1]:roof===12?[2193.9,-1181.5]:roof<15?[2198.3,-1186.1]:roof<17?[2201.5,-1188.3]:roof<19?[2209.4,-1185.6]:[2220,-1188.6];
     if(!near(x,y,33.56,2.2)){w.setPedCoordinates(1,x,y,32.56);action='roof'+roof;}
     else fire(w.vehiclePosition(i(40)),0);
    }
    else if(roof===21&&pos(sweet)&&!near(pos(sweet).x,pos(sweet).y,pos(sweet).z,3)){
     const q=pos(sweet);w.setPedCoordinates(1,q.x-1.5,q.y,q.z-1);action='follow';
    }
    else if(roof===22&&!near(2197.78,-1194,26,4)){
     w.setPedCoordinates(1,2197.78,-1194,25);action='escape';
    }
    else if(roof===23&&inv.selected===30){
     // The two bike officers switch to CJ's car and punch him until their
     // health drops below 901. Aim at the visible torso while they board.
     let boarder:{x:number;y:number;z:number}|undefined;
     for(const [actor,phase,done] of [[218,308,309],[219,307,310]]){
      if(i(phase)<2||i(phase)>7||i(done)||(hp(i(actor))??0)<901)continue;
      const rider=m.peds.entity(i(actor)),targets=g.weapons().attachedPeds();
      const cop=targets?.find((t:any)=>t.rider===rider);
      boarder=cop?.hitSpheres()?.find((s:any)=>s.piece===3)?.center;
      if(boarder)break;
     }
     // Both legs of the scripted getaway reuse these locals for the pursuing cars and bikes.
     const targets=[186,187,188,189,190,191,192,193,212,213,214,215,235].map(i)
      .filter(h=>h>0&&h!==car&&ready(h)&&w.vehicleHealth(h)>250)
      .map(h=>w.vehiclePosition(h)).filter(Boolean);
     const distance=(q:any)=>Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
     const q=targets.sort((a,b)=>distance(a)-distance(b))[0];
     if(boarder){
      if(g.fireAt(boarder.x,boarder.y,boarder.z)){action='rifle';g.boarderShots=(g.boarderShots??0)+1;}
     }else if(q&&distance(q)<65&&g.fireAt(q.x,q.z+.25,-q.y))action='rifle';
    }
    if(action&&action!=='fire'&&action!=='rifle')g.motelNext=now+450;
   }
   const msg=r.game.messages;
   const targets=roof>=11&&roof<20?g.weapons().attachedPeds():undefined;
   const wing=targets&&[51,52,53,54].map(n=>{
    const b=m.peds.entity(i(n)),model=targets.find((a:any)=>a.rider===b);
    return {target:b?.driveBy?.target?.handle,age:b?.driveBy?.shotAge,rate:b?.shootingRate,visible:!!model?.hitSpheres()?.length};
   });
   const lines=m.ropes.ropes.filter((line:any)=>line?.type===8&&line.id>=100);
   const riding=[47,48,49,50].map(i).filter(h=>{
    const order=h>0&&m.peds.entity(h)?.order;
    return order?.kind==='abseil'&&order.line?.active&&order.share>0&&w.scriptTaskStatus(h,0x503)!==7;
   });
   return {lines:lines.length,riding,active:!!t,wing,boarderShots:g.boarderShots,body:ready(car)?w.vehicleHealth(car):undefined,phase:i(178),ms:now,ip:t&&t.ip-t.base,action,stage,roof,control:m.playerControl,hold,area,p,v,hp:g.sim.player.health,sweet:pos(sweet),sweetHp:hp(sweet),car,heli:roof&&ready(i(40))?w.vehicleHealth(i(40)):undefined,
    weapon:inv.selected,ammo:inv.ammo.get(25),air:roof&&ready(i(40))?w.vehiclePosition(i(40)):undefined,guards:!roof?[80,81].map(j=>[hp(i(j)),pos(i(j))]):undefined,cues:[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean),pass:r.game.missionPassedKey,
    passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect),story:a(458),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  for(const h of s.riding)rappels.add(h);
  if(s.lines>maxRopes){
   maxRopes=s.lines;
   if(maxRopes>=4)await page.screenshot({path:info.outputPath('rappels.png')});
  }
  if(s.wing?.some((gun:any)=>gun.target&&gun.age!=null))sawGunner=true;
  if(s.wing?.some((gun:any)=>gun.visible))sawTarget=true;
  if(s.action==='rifle')chaseShots++;
  const key=[s.stage,s.roof,s.phase,s.hp,s.control,s.area,s.v,s.cues].join('-');
  if(last!==key||s.action&&s.action!=='rifle'||Date.now()>next||!s.active){console.log('MOTEL',JSON.stringify(s));next=Date.now()+4000;last=key;}
  const shot=s.roof>=23?(s.weapon===30?'chase':'escape'):s.roof>10?'roof':s.roof?'rescue':s.action==='hall'?'hall':s.stage===24&&'raid';
  if(shot&&!shots.has(shot)){shots.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||s.hp<=0||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:705000,intervals:[70]}).toBe(true);
 expect(errors).toEqual([]);expect(finish).toMatchObject({active:false,control:true,failed:[],skipped:[],pass:'LA1FIN1',
  passes:before.passes+1,progress:before.progress+1,respect:before.respect+15,story:before.story+1});
 expect(sawGunner).toBe(true);expect(sawTarget).toBe(true);
 expect(maxRopes).toBeGreaterThanOrEqual(4);
 expect(rappels.size).toBeGreaterThanOrEqual(4);
 expect(chaseShots).toBeGreaterThan(0);
 console.log('Rifle shots',chaseShots);
 await page.waitForFunction(()=>(window as any).__game.state().fadeAlpha<.05);
 await page.screenshot({path:info.outputPath('passed.png')});
});
