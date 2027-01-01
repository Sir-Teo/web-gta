import {test,expect} from '@playwright/test';
import {saveAtHome,enterContact,seedCrashSave,waitForCrashSave,afterBurningDesire} from './crashDate';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Doberman takes Glen Park through three waves and saves the territory',async({page},info)=>{
 test.skip(!process.env.SWEEP_DOBERMAN,'Full Doberman replay');
 test.setTimeout(520000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const connected=process.env.SWEEP_DOBERMAN==='date';
 if(connected)await seedCrashSave(page,true);
 else await page.addInitScript(()=>{
  if(localStorage.getItem('web-gta.progress.v1'))return;
  localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
  const intro={stage:9,smoke:1,loc:2,crash:1,tutorial:3,passes:13,progress:13,respect:46,lastPassed:'CRASH_1',
   denise:{rating:15,progress:0,carHelp:false},
   flags:['crashContact','gymTour','cesarContact','call19','call9','denisePending','dobermanCall']};
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,money:500,savedLocation:{
   x:1362,y:-1282,z:13.5,heading:0,timeMinutes:600,intro,
  }}));
 });
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await waitForCrashSave(page,true);
 if(connected)await afterBurningDesire(page,info,true);
 else{
  const marker=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,radar=r.game.radar;
   return radar.traces[radar.index(r.globals.getInt32(1740,true))]?.position;
  });
  expect(marker).toMatchObject({x:expect.closeTo(1365.25,1),y:expect.closeTo(-1280.12,1)});
  await enterContact(page,info,marker,'CRASH4');
 }
 let h={park:0,shots:0,waves:[] as {step:number;weapons:number[];strength:number[];zone:string}[],aim:-1,since:0,turn:0,final:0};
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,game=r.game,w=r.world,t=r.namedThread('CRASH4');
  const war=g.gangWars(),s=g.state(),step=war.state,now=g.gameTimeMs();
  const i=(n:number)=>r.globals.getInt32(n,true),l=(n:number)=>t?.locals.getInt32(n*4,true);
  const p=w.pedPosition(1),at=[p.x,p.y,p.z].map(Math.round),ip=t&&t.ip-t.base+678915;
  const ready=t&&m.playerControl&&!s.terrainHold&&!s.fadeAlpha;
  const strength=[0,1].map(gang=>game.zones.gangStrength('GLN1',gang));
  const people=g.pedestrians().people,d=(q:any)=>Math.hypot(q.actor.player.position.x-p.x,q.actor.player.position.z+p.y);
  const foes=people.filter((q:any)=>q.health>0&&!q.follow&&(q.attackWave||q.gang===0&&!step&&d(q)<55))
   .sort((a:any,b:any)=>d(a)-d(b));
  let pic='';
  const shoot=(x:number,y:number,z:number)=>{
   const angle=Math.atan2(p.x-x,-z-p.y);
   w.setCharHeading(1,angle*180/Math.PI);g.render().yaw=angle;
   if(g.fireAt(x,y,z))h.shots++;
  };
  if(ready&&game.gangWarsTrainingMission&&war.active&&!h.park){
   w.givePedWeapon(1,38,4000);w.setPedCurrentWeapon(1,38);w.addArmourToPed(1,100);
   w.setPedCoordinates(1,2038.184,-1143.772,23.455);h.park=h.since=now;
  }else if(ready&&h.park&&now-h.park>2000){
   if(l(34)>1&&m.peds.exists(l(34))&&!w.pedIsDeadForScript(l(34))){
    const q=w.pedPosition(l(34));
    if(!h.final){h.final=now;pic='final';}
    if(now-h.final>2500&&Math.hypot(p.x-q.x,p.y-q.y)>32){
     const floor=g.groundAt(q.x-8,-q.y,q.z+2);
     if(floor!==null)w.setPedCoordinates(1,q.x-8,q.y,floor+.015);
    }
    shoot(q.x,q.z+.36,-q.y);
   }else if(strength[0]>0){
    const target=foes.find((q:any)=>{
     const to=q.view?.bonePosition(3);
     if(!to)return false;
     const hit=g.rayBetween({x:p.x,y:p.z+.3,z:-p.y},to);
     return !hit||hit.at>hit.of-1;
    })??foes[0];
    if(step&&step%2===0&&target?.attackWave&&!h.waves.some(wave=>wave.step===step)){
     h.waves.push({step,weapons:foes.map((q:any)=>q.weaponType),strength,zone:war.zoneToFightOver.infoLabel});pic='wave-'+step/2;
    }
    if(!target&&!step&&now-h.since>4800){
     // Rotate streets when the original patrol was too small. Sample
     // each road separately because Glen Park rises west of the pond.
     const [x,y]=[[1970,-1144],[2038,-1144],[2025,-1264],[1882,-1264],[1860,-1137]][h.turn++%5];
     const floor=g.groundAt(x,-y,32);
     if(floor!==null&&floor>9)w.setPedCoordinatesNoOffset(1,x,y,floor);
     else w.setPedCoordinates(1,2038,-1144,23.45);
     h.since=now;
    }else if(target){
     if(h.aim!==target.id){h.aim=target.id;h.since=now;}
     const a=target.actor.player.position,b=target.view?.bonePosition(3);
     if(now-h.since>2300){
      const [dx,dy]=[[-6,-2],[2,-6],[6,2],[-2,6]][h.turn++%4],x=a.x+dx,y=-a.z+dy;
      const floor=g.groundAt(x,-y,a.y+2);
      if(floor!==null&&Math.abs(floor-a.y)<1.5)w.setPedCoordinates(1,x,y,floor+.015);
      h.since=now;
     }else shoot(b?.x??a.x,b?.y??a.y+1.35,b?.z??a.z);
    }
   }
  }
  return {h,pic,now,ip,at,control:m.playerControl,active:!!t,step,foes:foes.length,first:foes[0]?.id,provocation:war.provocation,
   hp:g.sim.player.health,armour:w.pedArmour(1),wanted:game.wanted.level,final:l(34),help:game.help.message,brief:game.messages.briefs[0]?.key,
   training:game.gangWarsTrainingMission,war:war.active,strength,passes:game.stats.get(147),last:game.missionPassedKey,respect:game.stats.get(224),
   taken:game.stats.get(234),sweet:i(1808),tcash:!!r.namedThread('TCASH'),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },h);
 let next=0,last='',prev=-1,lines:string[]|undefined;
 await expect.poll(async()=>{
  const s=await read();h=s.h;
  if(s.now>next||s.pic||s.step!==prev||!s.active||s.faults.length||s.brief&&s.brief!==last){
   console.log('battle',JSON.stringify(s));next=s.now+7000;last=s.brief;prev=s.step;
  }
  if(s.pic)await page.screenshot({path:info.outputPath(s.pic+'.png')});
  if(!lines&&s.strength[0]===0&&h.waves.length===3&&s.control&&s.active){
   await page.getByRole('button',{name:'Pause',exact:true}).tap();
   await page.getByRole('button',{name:'Brief',exact:true}).tap();
   const panel=page.locator('.brief-panel');
   await expect(panel).toBeVisible();
   lines=await panel.locator('li').allTextContents();
   console.log('brief',JSON.stringify(lines));
   await page.screenshot({path:info.outputPath('brief.png')});
   await page.getByRole('button',{name:'Resume game',exact:true}).tap();
  }
  return s.active;
 },{intervals:[90],timeout:325000}).toBe(false);
 await page.screenshot({path:info.outputPath('end.png')});
 expect(h.waves.map(wave=>wave.step)).toEqual([2,4,6]);
 expect(h.waves.map(wave=>wave.zone)).toEqual(['GLN1','GLN1','GLN1']);
 expect(h.waves.map(wave=>wave.strength)).toEqual([[40,0],[28,12],[19,21]]);
 expect(h.waves.map(wave=>[...new Set(wave.weapons)])).toEqual([[5],[22],[32]]);
 expect(h.final).toBeGreaterThan(0);
 await expect.poll(read).toMatchObject({passes:14,sweet:8,respect:86,training:false,war:true,tcash:true,taken:1,last:'CRASH_2',wanted:0,faults:[]});
 const territory=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,{stats,zones,pickups}=r.game;
  const i=(offset:number)=>r.globals.getInt32(offset,true);
  const site=pickups.at(i(2840));
  return {passes:stats.get(147),respect:stats.get(224),street:stats.get(68),sweet:i(1808),
   taken:stats.get(234),strength:[0,1].map(gang=>zones.gangStrength('GLN1',gang)),
   active:g.gangWars().active,training:r.game.gangWarsTrainingMission,remaining:g.gangWars().timeTillNextAttack,
   markers:[...pickups.protectionPickups()].filter((p:any)=>Math.abs(p.position.x-2502.1)<.2).length,
   tcash:r.active.filter((a:any)=>a.thread.name==='TCASH').length,at:site?.position,
   rate:site?.moneyPerDay,daily:i(2848),share:i(2844)};
 });
 const before=await territory();
 console.log('captured',JSON.stringify(before));
 expect(before).toMatchObject({strength:[0,40],markers:1,tcash:1,at:{x:expect.closeTo(2502,1)}});
 const street=await saveAtHome(page,info,'doberman');
 await expect.poll(async()=>(await territory()).share,{timeout:60000}).toBeGreaterThan(0);
 const saved=await territory();
 console.log('restored',JSON.stringify(saved));
 expect(saved).toMatchObject({passes:14,sweet:8,respect:86,street:before.street,strength:before.strength,
  active:true,training:false,taken:1,markers:1,tcash:1,at:before.at,rate:saved.share*50,daily:saved.share*50});
 expect(saved.remaining).toBeGreaterThan(0);
 if(connected){
  expect(street).toMatchObject({success:1,failed:0,doberman:1});
  expect(street.minute).toBeGreaterThanOrEqual(540);
  expect(street.minute).toBeLessThan(1020);
  if(process.env.SWEEP_DOBERMAN_SAVE)await page.context().storageState({path:info.outputPath('after-doberman.json')});
  await enterContact(page,info,street.sweet,'SWEET7');
 }
 expect(lines?.filter(line=>/provoked a gang war|survived the|hood is yours/i.test(line))).toEqual([
  'You have provoked a gang war','You survived the first wave!','You survived the second wave!','This hood is yours!',
 ]);
 expect(errors).toEqual([]);
});
