import {expect,test} from 'vitest';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {NativeFireManager} from '../src/combat/nativeFire';

// CFire::ProcessFire: a burning ped keeps his fire when he gets into a car, and while it burns an automobile other than
// FIRETRUK (407) is held at 75 health, which sets its engine alight.
const system=(modelId:number)=>{
  const fires=new NativeFireManager();fires.random=()=>.5;
  const car={modelId,health:900,wrecked:false,damage:()=>false,get onFire(){return this.health<250;},playersVehicle:true,car:{body:{handle:3,translation:()=>({x:10,y:1,z:5})}}};
  const self=Object.assign(Object.create(WeaponSystem.prototype),{nowMs:0,fires,fireFrameClock:0,
    // The manager uses its own random source for steam. ProcessFire
    // takes the spread and merge rolls from the world's clock instead.
    fireClock(){return {nowMs:this.nowMs,random:fires.random};},
    toNative:(v:any)=>({x:v.x,y:-v.z,z:v.y}),onCrime(){},damage(){},
    sim:{world:{castRay:()=>null},playerBody:{isEnabled:()=>false},playerCollider:{isEnabled:()=>false},player:{health:100,swimming:false,position:{x:10,y:1,z:5}},damagePlayer(){}},
    pedestrians:()=>({targets:()=>[]}),fleet:()=>({cars:[car],bikes:[],boats:[]})});
  fires.startFireOn({kind:'player',key:'player'},{x:10,y:-5,z:1},7000,2,{nowMs:0,random:()=>.5},'player');
  return {self,car,fires};
};
test('a burning player in a car keeps burning and sets the car alight',()=>{
  const {self,car,fires}=system(411);
  for(let i=0;i<10;i++){self.nowMs+=100;(WeaponSystem.prototype as any).updateFires.call(self,.1);}
  expect(fires.fireOn('player')).toBeTruthy();
  expect(car.health).toBe(75);
});
test.each([[407,900],[544,75]])('burning occupants apply the specific FIRETRUK exemption to %i',(model,health)=>{
  const {self,car}=system(model);
  for(let i=0;i<10;i++){self.nowMs+=100;(WeaponSystem.prototype as any).updateFires.call(self,.1);}
  expect(car.health).toBe(health);
});

test.each([[471,75],[522,900]])('a burning seated player transfers damage only to automobile class %i',(model,health)=>{
 const {self,car}=system(model);
 const bike={...car,body:car.car.body,quad:model===471};
 self.fleet=()=>({cars:[],bikes:[bike],boats:[]});
 self.updateFires(1/30);
 expect(bike.health).toBe(health);
});

test.each([411,471])('vehicle fire uses the rotated headlight dummy and local up on model %i',model=>{
 const {self,car,fires}=system(model);
 fires.clear();
 const q=Math.SQRT1_2;
 const body={...car.car.body,rotation:()=>({x:0,y:0,z:q,w:q}),linvel:()=>({x:0,y:0,z:0})};
 const local={x:.7,y:1.5,z:.25};
 const vehicle=model===471
  ?{...car,playersVehicle:false,body,quad:true,assets:{model:{frames:[{name:'headlights',matrix:[...Array(12).fill(0),local.x,local.y,local.z]}]}}}
  :{...car,playersVehicle:false,car:{body,nativeFramePosition:()=>local}};
 self.fleet=()=>({cars:model===471?[]:[vehicle],bikes:model===471?[vehicle]:[],boats:[]});
 const fire=fires.startFireOn({kind:'vehicle',key:vehicle},{x:10,y:-5,z:1},7000,0,{nowMs:0,random:()=>.5})!;
 self.updateFires(1/30);
 expect(fire.position.x).toBeCloseTo(9.6);
 expect(fire.position.y).toBeCloseTo(-3.5);
 expect(fire.position.z).toBeCloseTo(1.7);
});
