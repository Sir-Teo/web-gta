import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_RESCUE_FROM;
test('The Da Nang Thang rescues the captives and ends the Woozie contact',async({page},info)=>{
 test.skip(!resume,'Supply the Amphibious Assault save');
 test.setTimeout(520000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'WUZI_2',passes:54,wooStage:4,wooContact:1});
 await visit(page,'WUZI5',start.wooMarker!.position,57,'After Amphibious Assault. Assist travel, weapon selection and aim. Use the ship pickup for the guard, lock and captain.');
 let next=0,last='';
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='WUZI5')?.thread,ip=t&&t.ip-t.base;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),state=g.state(),p=w.pedPosition(1);
   const id=i(34),heli=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id);
   const inv=g.weapons().inventory;
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   const h=g.nangRoute??={},stage=i(90),phase=i(91);
   let action='',blocker;
   const ready=t&&m.playerControl&&!state.terrainHold&&state.fadeAlpha===0&&!state.entryExits.active;
   const move=(tag:string,x:number,y:number,z:number,angle=270)=>{
    w.setPedCoordinatesNoOffset(1,x,y,z);w.setCharHeading(1,angle);g.render().yaw=angle*Math.PI/180;h[tag]=now;action=tag;
   };
   const ped=(n:number)=>{
    const id=i(n);
    if(id>1&&m.peds.exists(id))return {id,...w.pedPosition(id),hp:m.peds.healthOf(id)};
   };
   const guard=ped(45),captain=ped(65),friends=[59,60,61,62].map(ped);
   const lock=stage===4&&r.game.objects.exists(i(79))?r.game.objects.at(i(79)):undefined;
   const shot=(point:any)=>{
    if(g.fireAt(point.x,point.y,point.z)){h.last=now;action='shot';}
   };
   const attack=(target:any)=>{
    if(!target||target.hp<=0||now-(h.last??0)<150)return;
    const bone=m.pedByHandle(target.id)?.view?.bonePosition(5);
    shot(bone??{x:target.x,y:target.z+.32,z:-target.y});
   };
   if(ready&&stage===2&&!h.board)move('board',-2329.1,1528.7,-.35);
   if(ready&&stage===3&&!h.hatch)move('hatch',-2437.5,1538.4,10.7);
   if(ready&&stage===4&&phase<=4){
    if(!h.ammo)move('ammo',-2428.4,1536.3,2.1);
    else if(now-h.ammo>1300&&!h.armour)move('armour',-2425.3,1536.4,2.1);
    else if(h.armour&&now-h.armour>1300){
     if(w.pedHasWeapon(1,32)&&inv.selected!==32)w.setPedCurrentWeapon(1,32);
     if(!h.hold)move('hold',-2377.4,1542.2,2.1,0);
     else if(now-h.hold>500&&!h.corner)move('corner',-2377.3,1551.9,2.1);
     else if(h.corner&&now-h.corner>300){
      if(guard&&guard.hp>0)attack(guard);
      else if(phase===4&&lock){
       if(!h.door)move('door',-2374.75,1551.9,2.1);
       else if(now-h.door>380&&now-(h.last??0)>220){
        const body=g.scriptObjectViews()?.bodyOf(i(79)),eye=g.sim.player.position;
        for(let j=0;j<(body?.numColliders()??0);j++){
         const q=body.collider(j).translation();
         blocker=g.rayBetween({x:eye.x,y:eye.y+1.3,z:eye.z},q)?.scriptObject;
         if(blocker===i(79)){shot(q);break;}
        }
       }
      }
     }
    }
   }
   if(ready&&stage===5){
    if(!h.bridge)move('bridge',-2477.8,1540.5,32.2,0);
    else if(phase===5&&captain&&captain.hp>0){
     if(w.pedHasWeapon(1,32)&&inv.selected!==32)w.setPedCurrentWeapon(1,32);
     attack(captain);
    }
   }
   if(ready&&stage===6&&friends[3]&&!h.raft){
    const q=friends[3];move('raft',q.x-1.5,q.y,q.z);
   }
   return {now,active:!!t,ip,p,stage,action,ready,guard,captain,friends,lock:lock?{hp:lock.health,x:lock.position.x,mark:lock.targetable}:null,
    blocker,lockId:i(79),tec:w.pedHasWeapon(1,32),rounds:inv.ammo.get(32)?.reserve,armour:g.sim.player.armour,car:w.pedVehicle(1),control:m.playerControl,hold:state.terrainHold,cue:r.game.messages.briefs[0]?.key,
    phase:i(91),leg:i(95),pilot:i(35),id,at:heli?w.vehiclePosition(id):null,health:heli?w.vehicleHealth(id):null,slot:heli?.recordingSlot,
    hp:g.sim.player.health,maxHealth:r.game.playerInfo.maxHealth,swim:g.sim.player.swimming,selected:inv.selected,knife:w.pedHasWeapon(1,4),gun:w.pedHasWeapon(1,38),
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.active,s.stage,s.guard?.hp,s.lock?.hp,s.captain?.hp,s.phase,s.leg,s.selected,s.cue,s.control,s.hold,s.swim,s.health].join('/');
  if(s.action||key!==last||s.now>next){console.log('CABIN',JSON.stringify(s));last=key;next=s.now+1750;}
  expect(s.faults).toEqual([]);expect(s.hp).toBeGreaterThan(0);
  if(s.selected===38&&s.control)seen.add('armed');
  if(s.at&&s.at.y>1450&&s.control&&s.slot>=0&&Math.hypot(s.at.x-s.p.x,s.at.y-s.p.y)<3)seen.add('pass');
  if(s.health===300)seen.add('hit');
  if(s.swim&&s.knife&&!s.gun&&s.selected===4&&s.control&&s.phase===6)seen.add('water');
  if(s.action)seen.add(s.action);
  if(s.stage===4&&s.tec&&s.armour>0)seen.add('supplies');
  if(s.action==='shot'&&s.blocker===s.lockId&&s.selected===32&&s.lock?.mark&&s.lock.hp<999)seen.add('lock');
  if(s.stage===4&&s.phase>=5&&s.guard?.hp===0&&s.lock?.hp===0)seen.add('opened');
  if(s.stage===5&&s.hp===s.maxHealth&&s.captain?.hp>0)seen.add('captain');
  if(s.stage===6&&s.captain?.hp===0&&s.friends.every(q=>q&&q.hp>0))seen.add('freed');
  if(s.stage===6&&s.car)seen.add('escape');
  return !s.active;
 },{timeout:460000,intervals:[115]}).toBe(true);
 await finishScenario(page);
 expect([...seen]).toEqual(expect.arrayContaining(['armed','pass','hit','water']));
 console.log('seen',Array.from(seen).join(','));
 // WUZI checks stage 5 after WAIT $56. The reward frame can still contain the old thread.
 await expect.poll(()=>campaign(page),{timeout:45000}).toMatchObject({wooContact:0,garageMarker:{sprite:expect.any(Number)},control:true,busy:false});
 const after=await campaign(page);
 console.log('after',JSON.stringify(after));
 expect(after).toMatchObject({pass:'WUZI_4',passes:55,respect:start.respect+30,progress:start.progress+1,cash:start.cash+15000,
  wooStage:5,wooContact:0,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'rescue',after.doherty!);
 await visit(page,'SYN7',after.garageMarker!.position,63,'After The Da Nang Thang. Visit the restored garage contact.');
 expect([...seen]).toEqual(expect.arrayContaining(['board','hatch','supplies','lock','opened','captain','freed','escape']));
 expect(errors).toEqual([]);
});
