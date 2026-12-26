import {readFileSync} from 'node:fs';
import {expect,type Page} from '@playwright/test';

type Point = readonly [number,number];
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const heading=(a:Point,b:Point)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));

/** Use a real slot in an isolated browser profile. After boot all gameplay
 * inputs go through the keyboard. Script and physics observations are read-only. */
export async function campaignControls(page:Page,slot:string){
 await page.addInitScript(value=>{
  if(!localStorage.getItem('web-gta.progress.v1'))localStorage.setItem('web-gta.progress.v1',value);
 },readFileSync(slot,'utf8'));
 await page.goto('/?campaign&touch=0');
 for(const name of ['Start Game','Load Game',/^Slot 1 /,'Load selected game']){
  await page.getByRole('button',{name,exact:true}).click({timeout:45000});
 }
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&g.missionForProfiling()?.playerControl;
 },undefined,{timeout:60000});

 const pose=()=>page.evaluate(()=>{
  const g=(window as any).__game,s=g.state(),car=g.fleet().occupied;
  const at=car?car.body.translation():s.player.position;
  const point:[number,number]=[at.x,-at.z];
  if(!car)return {point,yaw:s.camera.yaw as number,car:null};
  const q=car.body.rotation(),v=car.body.linvel();
  const x=-2*(q.x*q.z+q.w*q.y),y=1-2*(q.x*q.x+q.y*q.y);
  return {point,yaw:s.camera.yaw as number,car:{model:Number(car.modelId),angle:Math.atan2(y,x),
   speed:v.x*x-v.z*y,turn:Number(car.body.angvel().y)}};
 });
 let keys:string[]=[];
 async function hold(...next:string[]){
  for(const key of keys)if(!next.includes(key))await page.keyboard.up(key);
  for(const key of next)if(!keys.includes(key))await page.keyboard.down(key);
  keys=next;
 }
 const press=(key:string)=>page.keyboard.press(key,{delay:110});
 async function walk(target:Point,radius=1.7){
  const until=Date.now()+30000;
  try{
   while(Date.now()<until){
    const {point,yaw,car}=await pose(),d=distance(point,target);
    if(car)throw Error('Still driving on the approach to '+target);
    if(d<radius)return;
    const angle=Math.PI/2-heading(point,target)+yaw;
    const dir=['W','WD','D','SD','S','SA','A','WA'][(Math.round(angle*4/Math.PI)%8+8)%8];
    await hold(...[...dir].map(key=>'Key'+key),...(d>3?['ShiftLeft']:[]));
    await page.waitForTimeout(d>4?90:22);
   }
   throw Error('Could not walk to '+target+' from '+(await pose()).point);
  }finally{await hold();}
 }
 async function enter(){
  await press('KeyF');
  await expect.poll(async()=>!!(await pose()).car,{timeout:8500}).toBe(true);
  await page.waitForTimeout(900);
 }
 async function exit(){
  await press('KeyF');
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.missionForProfiling().runtime.world.pedVehicle(1)==null&&g.state().player.grounded&&!g.carEntry().seated;
  },undefined,{timeout:7000});
  await page.waitForTimeout(550);
 }
 async function stop(){
  try{
   for(let n=0;n<50;n++){
    const speed=(await pose()).car?.speed??0;
    if(Math.abs(speed)<.22)return;
    await hold(Math.abs(speed)<1.1?'Space':speed>0?'KeyS':'KeyW');
    await page.waitForTimeout(55);
   }
  }finally{await hold();}
 }
 // Follow a route with steering and pedal taps. Look farther ahead at
 // speed and start braking before a tight corner or the last marker.
 async function drive(points:Point[],limit:number,{radius=3,reverse=false}={}){
  const path=[(await pose()).point,...points],sign=reverse?-1:1;
  const until=Date.now()+150000;
  try{
   let i=1,best=Infinity,lastProgress=Date.now();
   while(i<path.length&&Date.now()<until){
    const {point,car}=await pose();
    if(!car)throw Error('Lost the vehicle near '+point);
    const a=path[i-1],b=path[i],length=distance(a,b)||.01;
    const along=((point[0]-a[0])*(b[0]-a[0])+(point[1]-a[1])*(b[1]-a[1]))/length;
    const last=i===path.length-1;
    const d=distance(point,b);
    if(d<(last?radius:2.8)||along>=length&&(!last||d<5)){i++;best=Infinity;continue;}
    if(d<best-.4){best=d;lastProgress=Date.now();}
    if(Date.now()-lastProgress>5500)throw Error('Vehicle stopped near '+point+' on the way to '+b);
    const speed=car.speed*sign,look=Math.max(4,Math.min(18,4+speed*.53));
    let aim=path[path.length-1];
    let desired=Math.min(limit,Math.sqrt(Math.max(0,distance(point,aim)-radius)*11)+1);
    let remaining=length-Math.max(0,along),ahead=false;
    // Even a long straight needs a steering target on this segment.
    // Only the search for upcoming corners stops at 90 metres.
    for(let k=i;k<path.length&&(!ahead||remaining<90);k++){
     const start=path[k-1],end=path[k];
     if(!ahead&&remaining>=look){
      const t=(remaining-look)/(distance(start,end)||1);
      aim=[end[0]+(start[0]-end[0])*t,end[1]+(start[1]-end[1])*t];ahead=true;
     }
     if(k+1===path.length)break;
     const turn=Math.abs(wrap(heading(end,path[k+1])-heading(start,end)));
     if(turn>.2)desired=Math.min(desired,Math.sqrt(Math.min(18,7/turn)**2+Math.max(0,remaining-6)*10));
     remaining+=distance(end,path[k+1]);
    }
    const angle=wrap(heading(point,aim)-car.angle-(reverse?Math.PI:0));
    if(Math.abs(angle)>.55)desired=Math.min(desired,5.5);
    const correction=sign*(angle-car.turn*.185),input:string[]=[];
    if(speed<desired-.22)input.push(reverse?'KeyS':'KeyW');
    else if(speed>desired+1.3)input.push(reverse?'KeyW':'KeyS');
    if(Math.abs(correction)>.037)input.push(correction>0?'KeyA':'KeyD');
    await hold(...input);
    await page.waitForTimeout(41);
   }
   if(i<path.length)throw Error('Could not reach '+path[i]+' from '+(await pose()).point);
  }finally{await hold();}
  await stop();
 }
 return {walk,enter,exit,press,hold,pose,drive,stop};
}
