import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {decodeNamedTextures} from '../../src/assets/modelTextures';
import {decodeScmInstruction} from '../../src/assets/scm';
import {plateTextTexture} from '../../src/vehicle/nativeCarPlates';
import {endStoryMission} from './freeRoam';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const [charset]=decodeNamedTextures(['platecharset'],new Uint8Array(readFileSync('public/play/world/files/vehicles/vehicle.txd')));
for(const [mission,offset,model,text] of [
 ['TORENO2',1927344,461,'PREACHER'],
 ['DRUGS1',932986,581,' IMY AK '],
] as const)test(mission+' consumes the motorcycle plate request but renders the stock text',async({page})=>{
 test.setTimeout(90000);
 const op=decodeScmInstruction(main,offset);
 expect(op.name).toBe('CUSTOM_PLATE_FOR_NEXT_CAR');
 const code=[...main.subarray(op.offset,op.end),0x4e,0];
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return g.fleet()?.catalog&&s.player.grounded&&!s.terrainHold&&!s.fadeAlpha;
 });
 const custom=Array.from(plateTextTexture(text,charset).mips[0].data);
 const result=await page.evaluate(async({code,model,custom})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,catalog=g.fleet().catalog,owner={};
  // Both missions stream the model before 0674. Use its original raster as the reference.
  const stock=await catalog.retainModel(model,owner);
  try{
   const expected=stock.textures.find((t:any)=>t.name==='carplate').mips[0].data.slice();
   const matches=(data:Uint8ClampedArray,reference=expected)=>data.length===reference.length&&data.every((v,i)=>v===reference[i]);
   const slot=r.start(0,[],{space:Uint8Array.from(code)});
   slot.thread.run(g.gameTimeMs(),5,1);
   const staged=r.game.customPlates.get(model)?.text;
   // Stage CREATE_CAR on the loaded street to inspect the real bike up close.
   const handle=r.world.createCar(model,2497,-1680,-100);
   const bike=await m.vehicles.whenSettled(handle);
   const consumed=!r.game.customPlates.has(model);
   const instance=bike.assets.textures.find((t:any)=>t.name==='carplate').mips[0].data;
   const maps=new Set<any>();
   bike.car.root.traverse((mesh:any)=>{
    if(mesh.isMesh)for(const mat of [mesh.material].flat())if(mat.map?.name==='carplate')maps.add(mat);
   });
   const initial=[...maps].map(mat=>matches(mat.map.image.data));
   // +734 == 9 skips the custom texture swap. Observe the draw itself so restoration
   // of the stock texture after a frame cannot hide an incorrect temporary swap.
   const drawn:boolean[]=[],restore:(()=>void)[]=[];
   const camera=r.game.camera,p=bike.body.translation();
   camera.setCamPositionForFixedMode({x:p.x,y:-p.z-3,z:p.y+.6},{x:0,y:0,z:0});
   camera.takeControlNoEntity({x:p.x,y:-p.z,z:p.y},2,2);
   for(const mat of maps){
    const before=mat.onBeforeRender;
    mat.onBeforeRender=function(...args:any[]){
     before.apply(this,args);
     drawn.push(matches(this.map.image.data));
    };
    restore.push(()=>{mat.onBeforeRender=before;});
   }
   try{
    const until=g.gameTimeMs()+2000;
    while(drawn.length<2&&g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   }finally{for(const reset of restore)reset();}
   return {model:bike.modelId,stock:stock.plate.text,staged,consumed,assigned:bike.assets.plate.text,
    customRaster:matches(instance,custom),initial,drawn,faults:g.state().subsystemFaults};
  }finally{catalog.releaseModel(model,owner);}
 },{model,code,custom});
 console.log(mission,JSON.stringify(result));
 expect(result).toMatchObject({model,staged:text,consumed:true,assigned:text,customRaster:true,faults:[]});
 expect(result.stock).not.toBe(text);
 expect(result.initial.length).toBeGreaterThan(0);
 expect(result.drawn.length).toBeGreaterThanOrEqual(2);
 expect(result.initial).toEqual(result.initial.map(()=>true));
 expect(result.drawn).toEqual(result.drawn.map(()=>true));
});
