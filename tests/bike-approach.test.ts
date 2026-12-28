import {expect,test,vi} from 'vitest';
import {BikeApproach} from '../src/simulation/BikeApproach';
import type {BikeMount} from '../src/simulation/BikeMount';
import type {WorldBike} from '../src/simulation/WorldBike';

const player={position:{x:0,y:0,z:0},heading:Math.PI/2},idle={x:0,y:0,cameraYaw:0};
function setup(distance=1){
 const at={x:distance,y:0,z:0};
 const bike={body:{linvel:()=>({x:0,y:0,z:0}),translation:()=>at},distance:()=>at.x,
  assets:{animGroup:{}},enterCheck:()=>'',interact:vi.fn(),disposed:false};
 const mount={ready:vi.fn(()=>false),mount:vi.fn(()=>false)};
 const blocked=vi.fn(()=>false);
 const start=(elapsed?:number)=>BikeApproach.start(bike as unknown as WorldBike,mount as unknown as BikeMount,blocked,elapsed);
 return {at,bike,mount,blocked,start};
}
test.each([3.85,7])('a request from %s m walks in first and respects a rejected mounting side',distance=>{
 const {at,bike,mount,start}=setup(distance);
 const task=start()!;
 expect(mount.ready).toHaveBeenCalledOnce();
 expect(task.step(.1,player,idle)).toEqual({x:1,y:-0,walk:false});
 at.x=1.5;
 mount.ready.mockReturnValue(true);
 expect(task.step(.1,player,idle)).toBeUndefined();
 expect(mount.mount).toHaveBeenCalledOnce();
 expect(bike.interact).not.toHaveBeenCalled();
});
test('waiting at the bike rechecks the seat and the path before boarding',()=>{
 const {bike,start,blocked,mount}=setup();
 const task=start()!;
 expect(task.step(.1,player,idle)).toEqual({x:0,y:0,walk:true});
 blocked.mockReturnValue(true);
 mount.ready.mockReturnValue(true);
 expect(task.step(.1,player,idle)).toBeUndefined();
 expect(mount.mount).not.toHaveBeenCalled();
 expect(bike.interact).not.toHaveBeenCalled();
});
test('walking away or losing the bike cancels entry while the animation streams',()=>{
 const {bike,start}=setup();
 const walk=start()!,away={...idle,x:-1};
 expect(walk.step(.5,player,away)).toBeDefined();
 expect(walk.step(.01,player,away)).toBeUndefined();
 const task=start()!;
 bike.disposed=true;
 expect(task.step(2,player,idle)).toBeUndefined();
 expect(bike.interact).not.toHaveBeenCalled();
});
test('a failed stream has a bounded wait and still permits boarding a clear bike',()=>{
 const {bike,start}=setup();
 const task=start()!;
 expect(task.step(1.9,player,idle)).toBeDefined();
 expect(bike.interact).not.toHaveBeenCalled();
 expect(task.step(.11,player,idle)).toBeUndefined();
 expect(bike.interact).toHaveBeenCalledOnce();
});

test.each([true,false])('a rolling BMX must be approached again while clips stream (ready %s)',ready=>{
 const {at,bike,mount,start}=setup();
 const task=start()!;
 task.step(1.95,player,idle);
 // Still inside the four-metre Enter radius, now out of saddle reach.
 at.x=3.5;
 mount.ready.mockReturnValue(ready);
 expect(task.step(.1,player,idle)).toEqual({x:1,y:-0,walk:false});
 expect(mount.mount).not.toHaveBeenCalled();
 expect(bike.interact).not.toHaveBeenCalled();
 at.x=1.3;
 if(!ready){
  expect(task.step(.1,player,idle)).toEqual({x:0,y:0,walk:true});
  expect(bike.interact).not.toHaveBeenCalled();
  mount.ready.mockReturnValue(true);
 }
 expect(task.step(.1,player,idle)).toBeUndefined();
 expect(mount.mount).toHaveBeenCalledOnce();
 expect(bike.interact).not.toHaveBeenCalled();
});

test('05CB can approach a distant, decelerating bike while ordinary Enter is out of reach',()=>{
 const {at,bike,mount,start}=setup(24);
 bike.body.linvel=()=>({x:12,y:0,z:0});
 expect(start()).toBeUndefined();
 const approach=start(0)!;
 expect(approach.step(11,player,idle)).toMatchObject({walk:false});
 at.x=1;
 bike.body.linvel=()=>({x:0,y:0,z:0});
 mount.ready.mockReturnValue(true);
 approach.step(.1,player,idle);
 expect(mount.mount).toHaveBeenCalledOnce();
});

test('05CB checks the 3D door range and includes elapsed leave time in the steering guard',()=>{
 const {at,start}=setup(45);
 expect(start(0)!.step(.1,player,idle)).toBeDefined();
 expect(start(.5)!.step(.01,player,{...idle,x:-1})).toBeUndefined();
 at.y=25;
 expect(start(0)!.step(.1,player,idle)).toBeUndefined();
});

test('an unavailable entry clip must never silently take an occupied bike',()=>{
 const {bike,start}=setup();
 Object.assign(bike,{hasDriver:true});
 const approach=start()!;
 expect(approach.step(2,player,idle)).toBeUndefined();
 expect(bike.interact).not.toHaveBeenCalled();
});

test('a selected kick keeps the front point even within normal boarding reach',()=>{
 const {bike,mount,blocked}=setup(1.45);
 mount.ready.mockReturnValue(true);
 Object.assign(mount,{frontDoor:()=>({x:-1.5,y:0,z:0})});
 const task=BikeApproach.start(bike as unknown as WorldBike,mount as unknown as BikeMount,blocked,undefined,true);
 expect(task).toBeDefined();
 expect(mount.mount).not.toHaveBeenCalled();
 const runner={...player,moveBlend:2};
 expect(task!.step(.1,runner,idle)).toMatchObject({x:-1,walk:false});
 const atDoor={...runner,position:{x:-1.4,y:0,z:0}};
 expect(task!.step(.1,atDoor,idle)).toBeUndefined();
 expect(blocked).toHaveBeenCalledWith(bike,true);
 expect(mount.mount).toHaveBeenCalledWith(bike,true);
});

test('a direct approach rechecks the running threshold before attempting a kick',()=>{
 const {bike,mount,blocked}=setup(1.45);
 mount.ready.mockReturnValue(true);
 const frontDoor=vi.fn(()=>({x:-1.5,y:0,z:0}));
 Object.assign(mount,{frontDoor});
 const task=BikeApproach.start(bike as unknown as WorldBike,mount as unknown as BikeMount,blocked,undefined,true)!;
 expect(task.step(.1,{...player,moveBlend:1.51},idle)).toBeDefined();
 blocked.mockReturnValue(true);
 expect(task.step(.1,{...player,moveBlend:1.5},idle)).toBeUndefined();
 expect(frontDoor).toHaveBeenCalledOnce();
 expect(blocked).toHaveBeenCalledWith(bike,false);
 expect(mount.mount).not.toHaveBeenCalled();
});
