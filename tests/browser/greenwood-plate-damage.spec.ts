import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function plateStages(page:Page,model:492|588,steps:[number,number][]){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const fleet=(window as any).__game.fleet();
  return fleet?.catalog&&fleet.carById('starter')?.assets.plate;
 });
 return page.evaluate(async({model,steps})=>{
  const g=(window as any).__game,fleet=g.fleet();
  const car=model===492?fleet.carById('starter'):await fleet.spawnScriptCar(model,{x:2481,y:g.groundAt(2481,1666,40),z:1666},Math.PI/2);
  const root=car.car.root;
  const capture=()=>{
   const shown:string[]=[];
   // Check effective mesh visibility. The intact and damaged plates have different bumper parents.
   root.traverseVisible((mesh:any)=>{
    if(!mesh.isMesh)return;
    const frame=mesh.parent.name;
    if(/^bump_(front|rear)_(ok|dam)$/.test(frame))shown.push(frame);
    if(/^plate_(front_|rear_)?(ok|dam)$/.test(frame))for(const material of [mesh.material].flat()){
     if(material.visible&&material.map)shown.push(frame+'/'+material.map.name);
    }
   });
   return shown.sort();
  };
  const snapshot=(front:number,rear:number)=>{
   const damage=structuredClone(car.damageState);
   damage.panels[5]=front;damage.panels[6]=rear;
   car.restoreDamage(damage,true);
   return capture();
  };
  const samples=[capture(),...steps.map(([front,rear])=>snapshot(front,rear))];
  car.fix();
  return [...samples,capture()];
 },{model,steps});
}

test('the Greenwood plate follows its rear bumper through damage, removal and repair',async({page})=>{
 const stages=await plateStages(page,492,[[1,0],[0,1],[0,2],[0,3]]);
 const intact=['bump_front_ok','bump_rear_ok','plate_ok/carpback','plate_ok/carplate'];
 const damaged=['bump_front_ok','bump_rear_dam','plate_dam/carpback','plate_dam/carplate'];
 expect(stages).toEqual([intact,['bump_front_dam',...intact.slice(1)],damaged,damaged,['bump_front_ok'],intact]);
});

test('the Hotdog selects each plate by bumper damage despite mismatched parent frames',async({page})=>{
 // Both front plates sit under bump_front_ok. The two rear plate parents are reversed.
 const stages=await plateStages(page,588,[[1,0],[0,2],[2,2],[3,3]]);
 const shown=(front:string,rear:string)=>[
  'bump_front_'+front,'bump_rear_'+rear,
  'plate_front_'+front+'/carpback','plate_front_'+front+'/carplate',
  'plate_rear_'+rear+'/carpback','plate_rear_'+rear+'/carplate',
 ];
 const intact=shown('ok','ok');
 expect(stages).toEqual([intact,shown('dam','ok'),shown('ok','dam'),shown('dam','dam'),[],intact]);
});
