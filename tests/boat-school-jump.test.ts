import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {readCol} from '../src/assets/col';
import {readDff} from '../src/assets/dff';
import {readIdeAssociations} from '../src/assets/ide';
import {indexObjectData,readObjectData} from '../src/assets/objectData';
import {ScmObjects} from '../src/engine/ScmObjects';
import {ScriptObjectViews} from '../src/simulation/ScriptObjectViews';
import {parkedCarEntry} from './carEntryFixture';
import {publishedArchiveEntry} from './publishedArchiveEntry';

test('the Vortex can clear Boat School’s 55 m jump from a standing start on water',async()=>{
 const {sim,car}=await parkedCarEntry(539,0);
 const files='public/play/world/files/';
 const ide=readIdeAssociations(readFileSync(files+'ide/generic/multiobj.ide','latin1'));
 const info=indexObjectData(readObjectData(readFileSync(files+'object.dat','latin1'))).get('waterjumpx2')!.values;
 const model=readDff(await publishedArchiveEntry('waterjumpx2.dff'));
 const col=readCol(await publishedArchiveEntry('multiobj.col')).find(c=>c.name.toLowerCase()==='waterjumpx2')!;
 const views=new ScriptObjectViews(new Scene(),'fixture',ide,sim.world),objects=new ScmObjects();
 onTestFinished(()=>views.dispose());
 views.worldModel=()=>({model,textures:[]});
 views['collisions'].set('waterjumpx2',Promise.resolve(col));
 views.physicsOf=()=>({elasticity:info.elasticity!,damping:0});
 // BOAT places WATERJUMPX2 at the height of the launch vehicle.
 const ramp=objects.create(1655,{x:0,y:0,z:.2390611},{external:false,missionCleanup:true});
 views.update(objects.all);
 await new Promise(resolve=>setImmediate(resolve));
 expect(views.bodyOf(ramp.handle)?.isKinematic()).toBe(true);
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.body.setTranslation({x:0,y:.4,z:300},true);
 car.waterLevel=()=>0;
 car.setPedInAsDriver();
 let air=0,runup=0,distance=0;
 for(let i=0;i<1300;i++){
  const before=car.body.translation();
  // Pull halfway back on approach and keep the accelerator held.
  car.pad.hovercraft={pitch:before.z<23?.5:0,gas:255,brake:0};
  car.beforeStep(1/60,{x:0,y:1},false);
  sim.world.step();
  car.afterStep(1/60);
  const pos=car.body.translation();
  if(pos.z>=4)runup=-car.body.linvel().z;
  // BOAT samples horizontal distance after one second at z below 1.
  if(pos.z<0&&++air>60&&pos.y<1){distance=-pos.z;break;}
 }
 expect(runup).toBeGreaterThan(27);
 expect(distance).toBeGreaterThanOrEqual(55);
});
