import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('the worn Sadler uses the damaged plate atomics paired with its intact bumper and boot',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.fleet()?.catalog);
 const stages=await page.evaluate(async()=>{
  const g=(window as any).__game,car=await g.fleet().spawnScriptCar(605,{x:2497,y:14,z:1680},0);
  const capture=(front:number,boot:number)=>{
   const d=structuredClone(car.damageState);
   d.panels[5]=front;d.doors[1]=boot;car.restoreDamage(d,true);
   const shown=new Set<string>();
   car.car.root.traverseVisible((mesh:any)=>{
    if(mesh.isMesh&&/^(bump_front|boot|plate_.+)_(ok|dam)$/.test(mesh.parent.name))shown.add(mesh.parent.name);
   });
   return [...shown].sort();
  };
  return [capture(0,0),capture(1,0),capture(0,2),capture(1,2),capture(3,4),capture(0,0)];
 });
 const intact=['boot_ok','bump_front_ok'];
 expect(stages).toEqual([intact,['boot_ok','plate_front_dam'],['bump_front_ok','plate_rear_dam'],
  ['plate_front_dam','plate_rear_dam'],[],intact]);
});

test('the damaged Elegy bumper and its plate both use the component dummy transform',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.fleet()?.catalog);
 const offsets=await page.evaluate(async()=>{
  const g=(window as any).__game,car=await g.fleet().spawnScriptCar(562,{x:2497,y:14,z:1680},0);
  const d=structuredClone(car.damageState);
  d.panels[6]=2;car.restoreDamage(d,true);
  const root=car.car.root;
  root.updateWorldMatrix(true,true);
  const dummy=root.getObjectByName('bump_rear_dummy');
  return ['bump_rear_dam','plate_rear_dam'].map(name=>{
   const node=root.getObjectByName(name);
   return {visible:node.visible,onDummy:node.matrixWorld.equals(dummy.matrixWorld)};
  });
 });
 expect(offsets).toEqual([{visible:true,onDummy:true},{visible:true,onDummy:true}]);
});
