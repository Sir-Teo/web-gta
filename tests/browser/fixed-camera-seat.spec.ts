import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('fixed camera follows an NPC from walking origin to seat but targets the vehicle for seated CJ',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  const result=await page.evaluate(async()=>{
    const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.runtime.game.camera;
    const car=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},30);
    const ped=m.peds.create(4,'MALE01',{x:2505,y:-1680,z:g.groundAt(2505,1680,30)});
    const advance=async(ready:()=>boolean)=>{
      const start=g.gameFrame();
      do{await new Promise(requestAnimationFrame);}while(g.gameFrame()===start||!ready());
    };
    await advance(()=>m.vehicles.entity(car)&&m.peds.entity(ped)?.actor);
    w.freezeVehiclePosition(car,true);
    const source={x:2497,y:-1687,z:17};
    c.setCamPositionForFixedMode(source,{x:0,y:0,z:0});
    const error=(p:any,q:any)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
    const check=(expected:any)=>{
      const fixed=g.render().fixedCamera;
      if(fixed?.nativeMode!==15)throw Error('Missing fixed shot');
      const t=fixed.target(),d=error(source,expected);
      return {target:error({x:t.x,y:-t.z,z:t.y},expected),
        direction:error(w.activeCameraFront(),{x:(expected.x-source.x)/d,y:(expected.y-source.y)/d,z:(expected.z-source.z)/d})};
    };
    // 0159 retains the NPC pointer. Process_Fixed receives the matrix origin
    // even when GET_CHAR_COORDINATES has switched to the vehicle center.
    w.pointCameraAtPed(ped,false,15,2);
    await advance(()=>!c.startInterScript);
    const feet=m.peds.entity(ped).actor.player.position;
    const walking=check({x:feet.x,y:-feet.z,z:feet.y+1});
    w.warpPedIntoCarAsPassenger(ped,car,2);
    await advance(()=>w.pedInPassengerSeat(car,2)===ped&&m.peds.entity(ped)?.rider);
    await advance(()=>true);
    const seat=w.pedMatrix(ped).position,npc=check(seat),npcOffset=error(seat,w.pedPosition(ped));
    // With CJ already aboard, 0159 passes null and TakeControl selects his vehicle.
    w.warpPedIntoCarAsPassenger(1,car,0);
    await advance(()=>w.pedInPassengerSeat(car,0)===1);
    w.pointCameraAtPed(1,true,15,2);
    await advance(()=>!c.startInterScript);
    const center=w.vehiclePosition(car);
    return {walking,npc,cj:check(center),vehicleSelected:c.targetEntity?.kind==='vehicle'&&c.targetEntity.handle===car,
      npcOffset,cjOffset:error(w.pedMatrix(1).position,center)};
  });
  console.log('Fixed camera origins',JSON.stringify(result));
  expect(result.vehicleSelected).toBe(true);
  expect(result.npcOffset).toBeGreaterThan(.3);
  expect(result.cjOffset).toBeGreaterThan(.3);
  for(const shot of [result.walking,result.npc,result.cj]){
    expect(shot.target).toBeLessThan(.001);
    expect(shot.direction).toBeLessThan(.001);
  }
});
