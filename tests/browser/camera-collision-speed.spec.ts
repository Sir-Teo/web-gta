import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('camera collision filters relative vehicle speed and scenery for a driver and a passenger',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  const result=await page.evaluate(async()=>{
    const g=(window as any).__game,sim=g.sim,m=g.missionForProfiling(),w=m.runtime.world;
    const spawn=async(x:number)=>{
      const h=m.vehicles.create(492,{x,y:-1680,z:g.groundAt(x,1680,30)},0);
      await m.vehicles.whenSettled(h);
      return h;
    };
    const a=await spawn(2501),b=await spawn(2516);
    const scenery=(kind:string)=>{
      for(const [handle,source] of g.terrainForProfiling().sources){
        if(source.entityKind!==kind)continue;
        const collider=sim.world.getCollider(handle);
        if(collider?.isEnabled())return collider;
      }
      throw Error('Missing Grove Street '+kind);
    };
    // Streamed prop placements are dummies until promoted to physical objects.
    const building=scenery('building'),dummy=scenery('dummy');
    const dep='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(dep);
    const prop=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(2505,16,1680));
    sim.world.createCollider(RAPIER.ColliderDesc.ball(.2),prop);
    const sample=(handle:number,other:number)=>{
      const own=m.vehicles.entity(handle).car.body,traffic=m.vehicles.entity(other).car.body;
      if(w.pedVehicle(1)!==handle||sim.playerVehicleBody()!==own)throw Error('Player did not board the requested car');
      // 0x466138–61a8 writes the speed limits. 0x3be548–588 accepts only
      // strictly slower relative speeds. Sample synchronously before physics.
      const speeds=(speed:number,limit:number)=>{
        own.setLinvel({x:speed,y:0,z:0},true);
        const filter=sim.cameraCollisionFilter();
        const ignored=[limit-.1,limit,limit+.1].map(z=>{
          traffic.setLinvel({x:speed,y:0,z},true);
          return filter.body(traffic);
        });
        return {ignored,prop:filter.body(prop),dummy:!!filter.fixed?.(dummy),building:!!filter.fixed?.(building)};
      };
      try{return {slow:speeds(10,5),fast:speeds(10.1,50)};}
      finally{for(const body of [own,traffic])body.setLinvel({x:0,y:0,z:0},true);}
    };
    try{
      w.warpPedIntoCar(1,a);
      const driver=sample(a,b);
      w.warpPedIntoCarAsPassenger(1,b,0);
      return {driver,passenger:sample(b,a),seat:w.pedInPassengerSeat(b,0)};
    }finally{sim.world.removeRigidBody(prop);}
  });
  const slow={ignored:[false,true,true],prop:false,dummy:false,building:false};
  const expected={slow,fast:{...slow,prop:true,dummy:true}};
  expect(result).toEqual({driver:expected,passenger:expected,seat:1});
});

test('an uprooted street prop keeps its vehicle camera rule when it settles',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  const result=await page.evaluate(async()=>{
    const g=(window as any).__game,sim=g.sim,m=g.missionForProfiling();
    const h=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
    await m.vehicles.whenSettled(h);
    const scene=g.terrainForProfiling(),views=g.scriptObjectViews(),zero={x:0,y:0,z:0};
    for(const [handle,source] of scene.sources){
      if(source.entityKind!=='dummy')continue;
      const data=views.objectData(source.modelName),collider=sim.world.getCollider(handle),body=collider?.parent();
      if(data?.cameraAvoid!==1||data.mass>=99999||!body?.isFixed()||!collider.isEnabled())continue;
      if((scene.placementInfo(handle)?.part.definition?.flags??0)&0x800)continue;
      // No intervening physics frames. The exact same collider starts as
      // a dummy, moves with the prop, then goes back into the fixed index.
      const ignored=()=>{
        const filter=sim.cameraCollisionFilter();
        return body.isFixed()?!!filter.fixed?.(collider):filter.body(body);
      };
      m.runtime.world.warpPedIntoCar(1,h);
      const before=ignored();
      if(!scene.uprootPlacement(handle,{mass:data.mass,turnMass:data.turnMass,elasticity:data.elasticity,damping:0,linvel:zero,angvel:zero}))
        throw Error('Could not uproot '+source.modelName);
      const moving=ignored();
      for(let i=0;i<11;i++)scene.settleMoving();
      return {before,moving,settled:body.isFixed(),after:ignored()};
    }
    throw Error('No eligible street prop');
  });
  expect(result).toEqual({before:false,moving:true,settled:true,after:true});
});
