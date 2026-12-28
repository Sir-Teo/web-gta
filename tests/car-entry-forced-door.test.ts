import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {DOOR,MODEL_FLAG} from '../src/simulation/nativeDoor';
import {parkedCarEntry} from './carEntryFixture';

// 0x64d6b8, 0x64d790. With forceDoorCheck a missing right frame
// takes the left-only clearance branch before checking the driver.
test.each([406,432,532,483])('model %i chooses an existing front door from the right',async id=>{
 const {sim,entry,car}=await parkedCarEntry(id,1);
 const both=id===483;
 expect(car.modelFlags&MODEL_FLAG.forceDoorCheck).toBeTruthy();
 expect(!!car.car.doorPosition(DOOR.leftFront)).toBe(true);
 expect(!!car.car.doorPosition(DOOR.rightFront)).toBe(both);
 const left=car.worldPoint(entry.doorPoint(car,'left')!),right=car.worldPoint(entry.doorPoint(car,'right')!);
 sim.placePlayerFeet(right.x,0,right.z);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.5,0));
 sim.world.step();
 entry.driverSeated=()=>true;
 const clear=entry.entrySide(car);
 entry.driverOf=()=>({model:'MALE01',cantBeDraggedOut:true});
 const protectedDriver=entry.entrySide(car);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.4,5,.4).setTranslation(left.x,left.y,left.z));
 sim.world.step();
 expect(entry.room(car,'left',true)).toBe(false);
 expect(entry.room(car,'right',true)).toBe(true);
 expect(entry.entrySide(car)).toBeUndefined();
 entry.driverOf=undefined;
 expect({clear,protectedDriver,blocked:entry.entrySide(car)}).toEqual(both?
  {clear:'right',protectedDriver:undefined,blocked:'right'}:{clear:'left',protectedDriver:'left',blocked:undefined});
});
