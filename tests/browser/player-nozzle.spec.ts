import {expect,test} from '@playwright/test';
import type {Vector3} from 'three';
import {endStoryMission,stageGroveStreet} from './freeRoam';

interface Sample {
 at:number;aimed:boolean;tip:Vector3;front:Vector3;
 originError:number;shotError:number;targetError:number;alignment:number;clear:boolean;parallax:number;
 effect?:string;fxOriginError?:number;fxDirectionError?:number;
}

for(const touch of [false,true])test.describe(touch?'Touch':'Keyboard',()=>{
 test.use({hasTouch:touch,viewport:{width:1024,height:768}});
 test('the extinguisher shoots and emits from the hand at hip level and while aiming',async({page},testInfo)=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  await page.evaluate(()=>{
   const g=(window as any).__game,world=g.missionForProfiling().runtime.world;
   world.givePedWeapon(1,42,200);world.setPedCurrentWeapon(1,42);
   g.turnPlayer(-Math.PI/2);g.render().yaw=Math.PI/2;g.render().pitch=-.1;
  });
  await page.waitForFunction(()=>{
   const g=(window as any).__game,w=g.weapons();
   return w.ready&&w.inventory.selected===42&&w.fx?.ready&&g.render().nativeCharacter?.hasHitSpheres&&!g.state().terrainHold;
  });
  await page.evaluate(touch=>{
   const g=(window as any).__game,r=g.render(),w=g.weapons(),fx=w.fx;
   const shots:Sample[]=g.nozzleShots=[],add=w.addAreaShot,emit=fx.areaEffect;
   // Read AddShot's endpoint before its random spread, then check the
   // actual particle system's matrix after DoWeaponEffect has run.
   w.addAreaShot=function(...args:any[]){
    const [id,info,origin,target,creator]=args;
    const result=add.apply(this,args);
    if(id!==42||creator!==undefined)return result;
    const camera=r.camera,vector=()=>camera.position.clone();
    const hand=r.nativeCharacter.boneMatrix(24);
    const tip=vector().set(...info.fireOffset).applyMatrix4(hand);
    const heading=g.sim.player.heading,projected=!touch&&!w.aiming;
    const elevation=w.aiming?-r.pitch+Math.atan(.2*Math.tan(r.fov*Math.PI/360)/camera.aspect):-20*Math.PI/180;
    const front=projected?vector().set(.06,.2,.5).unproject(camera).sub(camera.position).normalize():
     vector().set(Math.sin(heading)*Math.cos(elevation),Math.sin(elevation),Math.cos(heading)*Math.cos(elevation));
    const start=projected?vector().addScaledVector(front,tip.clone().sub(camera.position).dot(front)):tip.clone();
    const end=start.clone().addScaledVector(front,projected?info.weaponRange:1);
    const shot=w.shots.at(-1),velocity=vector().copy(shot.velocity).normalize();
    shots.push({at:g.gameTimeMs(),aimed:w.aiming,tip,front,originError:tip.distanceTo(origin),
     shotError:tip.distanceTo(shot.origin),targetError:end.distanceTo(target),
     alignment:velocity.dot(end.sub(tip).normalize()),clear:!projected||!w.ray(start,front,info.weaponRange),
     parallax:start.distanceTo(tip)});
    return result;
   };
   fx.areaEffect=function(...args:any[]){
    const result=emit.apply(this,args),sample=shots.at(-1);
    if(args[0]===42&&sample){
     const system=fx.area?.system,m=system?.parent;
     if(m)Object.assign(sample,{effect:system.name.toLowerCase(),
      fxOriginError:sample.tip.distanceTo(sample.tip.clone().set(m[9],m[11],-m[10])),
      fxDirectionError:sample.front.distanceTo(sample.front.clone().set(m[3],m[5],-m[4]))});
    }
    return result;
   };
  },touch);
  const fire=()=>touch?page.getByRole('button',{name:'Fire',exact:true}).tap():page.keyboard.press('ControlLeft');
  await fire();
  await page.waitForFunction(()=>{
   const g=(window as any).__game,s=g.nozzleShots[0];
   return s&&g.gameTimeMs()-s.at>=700;
  });
  if(touch)await page.getByRole('button',{name:'Aim',exact:true}).tap();
  else{
   await page.mouse.move(620,380);await page.mouse.down({button:'right'});
   await page.mouse.move(620,250);
  }
  await page.waitForFunction(()=>{
   const w=(window as any).__game.weapons();
   return w.aiming&&w.gunPoseTime===w.inventory.info().loop.start;
  });
  await fire();
  await page.waitForFunction(()=>(window as any).__game.nozzleShots.some((s:Sample)=>s.aimed));
  if(touch)await page.getByRole('button',{name:'Aim',exact:true}).tap();
  else await page.mouse.up({button:'right'});
  const samples=await page.evaluate(()=>(window as any).__game.nozzleShots) as Sample[];
  await testInfo.attach('nozzle.json',{body:JSON.stringify(samples),contentType:'application/json'});
  expect(samples[0].aimed).toBe(false);
  if(!touch)expect(samples[0].parallax).toBeGreaterThan(.05);
  for(const shot of samples){
   expect(shot.clear).toBe(true);
   expect(shot.effect).toBe('extinguisher');
   expect(shot.originError).toBeLessThan(.0001);
   expect(shot.shotError).toBeLessThan(.0001);
   expect(shot.targetError).toBeLessThan(.0001);
   expect(shot.alignment).toBeGreaterThan(.998);
   expect(shot.fxOriginError).toBeLessThan(.0001);
   expect(shot.fxDirectionError).toBeLessThan(.0001);
  }
 });
});
