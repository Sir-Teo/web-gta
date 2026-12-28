import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('the CRASH1 zoom and 09A6 pair changes actual target pixels without hiding coordinate traces',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const stage=await page.evaluateHandle(async()=>{
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const script=readScmHeader(bytes);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,radar=r.game.radar;
  // The original zoom and enable instructions are adjacent in CRASH1.
  // MAF4 has an independent disable and CRASH1 later resets the zoom.
  const command=(mission:number,offset:number,length:number)=>{
   const start=script.missions[mission].start+offset;
   const code=decodeScmInstructions(bytes,start,start+length);
   const space=Uint8Array.of(...bytes.subarray(start,start+length),0x4e,0);
   r.start(0,[],{space}).thread.run(g.gameTimeMs(),100,0);
   return code.map((i:any)=>i.name);
  };
  const p=r.world.pedPosition(1);
  const car=m.vehicles.create(492,{x:p.x+95,y:p.y,z:p.z+9},90);
  await m.vehicles.whenSettled(car);
  r.world.freezeVehiclePosition(car,true);
  const move=(dz:number)=>m.vehicles.setPosition(car,{x:p.x+95,y:p.y,z:p.z+dz});
  move(9);
  // Unique opaque colours make the two traces distinguishable on both canvases.
  const target=radar.setEntityBlip(1,car,2),point=radar.setCoordBlip(4,{x:p.x-95,y:p.y,z:p.z+9},2);
  for(const [id,colour] of [[target,0xdf1387ff],[point,0x11dc49ff]]){
   radar.changeColour(id,colour);radar.changeScale(id,3);radar.setFade(id,true);
  }
  const pixels=async(full=false)=>{
   for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
   const canvas=document.querySelector<HTMLCanvasElement>(full?'.world-map-panel canvas':'.minimap-button canvas')!;
   const rgba=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data;
   let target=0,point=0;
   for(let i=0;i<rgba.length;i+=4){
    const rgb=rgba[i]<<16|rgba[i+1]<<8|rgba[i+2];
    if(rgb===0xdf1387)target++;
    if(rgb===0x11dc49)point++;
   }
   return {target,point};
  };
  return {command,pixels,move,remain:()=>radar.setAlwaysDisplayInZoom(target,true)};
 });
 const result=await page.evaluate(async({command,pixels,move})=>{
  const ordinary=await pixels(),pair=command(22,38795,8),all=await pixels();
  const off=command(81,30369,4),hidden=await pixels();
  move(0);const level=await pixels();
  move(-9);const below=await pixels();
  move(9);const raised=await pixels();
  return {ordinary,pair,all,off,hidden,level,below,raised};
 },stage);
 console.log('Radar levels',JSON.stringify(result));
 expect(result.pair).toEqual(['SET_RADAR_ZOOM','SHOW_BLIPS_ON_ALL_LEVELS']);
 expect(result.off).toEqual(['SHOW_BLIPS_ON_ALL_LEVELS']);
 for(const sample of [result.ordinary,result.all,result.level])expect(sample.target).toBeGreaterThan(0);
 for(const sample of [result.hidden,result.below,result.raised])expect(sample.target).toBe(0);
 for(const sample of [result.ordinary,result.all,result.hidden,result.level,result.below,result.raised])expect(sample.point).toBeGreaterThan(0);
 const inspectMap=async()=>{
  await page.keyboard.press('m');
  await expect(page.locator('.world-map-panel')).toBeVisible();
  const sample=await page.evaluate(({pixels})=>pixels(true),stage);
  await page.keyboard.press('m');
  await expect(page.locator('.world-map-panel')).toBeHidden();
  expect(sample.point).toBeGreaterThan(0);
  return sample.target;
 };
 // The car east of Grove is outside the frontend's 2990 m circle. A
 // forced-range blip still has to pass the independent height test.
 await page.evaluate(async({command,pixels})=>{command(22,38799,4);await pixels();},stage);
 const outside=await inspectMap();
 await page.evaluate(async({remain,pixels})=>{remain();await pixels();},stage);
 const forced=await inspectMap();
 await page.evaluate(async({command,pixels})=>{command(81,30369,4);await pixels();},stage);
 const hidden=await inspectMap();
 console.log('Map target pixels',{outside,forced,hidden});
 expect(outside).toBe(0);expect(forced).toBeGreaterThan(0);expect(hidden).toBe(0);
 const reset=await page.evaluate(async({command,pixels})=>{
  command(22,42020,4);
  return pixels();
 },stage);
 expect(reset.target).toBeGreaterThan(0);
});
