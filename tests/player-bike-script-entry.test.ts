import {expect,test,vi} from 'vitest';
import {PlayerScriptTasks,type PlayerTaskBody,type PlayerTaskWorld} from '../src/simulation/playerScriptTasks';

const body:PlayerTaskBody={position:{x:0,y:0,z:0},heading:0,speed:0,onFoot:true};
const enter={kind:'enterCar',vehicle:7,seat:-1,seconds:Infinity} as const;
const away={x:0,y:1,cameraYaw:0},toward={...away,y:-1};
const door={x:0,y:1,z:0,side:'left' as const};
const setup=(options:Partial<PlayerTaskWorld>={})=>{
 const tasks=new PlayerScriptTasks({
  animation:async()=>undefined,placeOnGround:()=>{},passengerSeat:()=>0,passengerDoor:()=>door,...options,
 });
 tasks.give(enter,body);
 return tasks;
};

test('05CA uses the original steering clock through streaming and while waiting for the rear seat',()=>{
 const board=vi.fn(()=>'wait' as const);
 let loading=true;
 const tasks=setup({passengerDoor:()=>loading?'loading':door,mountPassenger:board});
 expect(tasks.step(.49,body,away)).toEqual({kind:'hold'});
 loading=false;
 tasks.step(.01,body,away);
 expect(board).toHaveBeenCalledOnce();
 tasks.step(.1,body,toward);
 tasks.step(.1,body,{...away,y:.75});
 expect(tasks.active).toBe(true);
 tasks.step(.01,body,away);
 expect(tasks.active).toBe(false);
});

test('810 and 807 refuse ordinary clear and timeout, then release the script once the passenger is seated',()=>{
 let reserved=true,mounting=false,seated=false;
 const warp=vi.fn(()=>true);
 const tasks=setup({mountPassenger:()=>{
  if(reserved)return 'wait';
  mounting=true;return 'started';
 },entryAnimationActive:()=>mounting,carState:()=>seated?'seated':mounting?'entering':'none',warpIntoCarAsPassenger:warp});
 tasks.give({...enter,seconds:.15},body);
 tasks.step(.1,body);
 tasks.clear(body,false);
 tasks.step(.2,body);
 expect(tasks.active).toBe(true);
 reserved=false;
 tasks.step(.1,body);
 expect(mounting).toBe(true);
 tasks.step(.6,body,away);
 expect(tasks.active).toBe(true);
 expect(warp).not.toHaveBeenCalled();
 mounting=false;seated=true;
 tasks.step(.1,body);
 expect(tasks.active).toBe(false);
});

test.each([-1,'driver'] as const)('704 holds the entry to seat %s until set-out, then honors an expired deadline',seat=>{
 let leaving=false,seated=true;
 const leave=vi.fn(()=>{leaving=true;return 'started' as const;});
 const warp=vi.fn(()=>{seated=true;return true;});
 const tasks=setup({needsTransfer:()=>true,leaveCar:leave,enterCar:()=>false,
  carState:()=>seated?'seated':leaving?'entering':'none',warpIntoCar:warp,warpIntoCarAsPassenger:warp});
 tasks.give({...enter,seat,seconds:.2},body);
 tasks.step(.1,body);
 tasks.step(.1,body);
 seated=false;
 tasks.step(.1,body);
 expect(leave).toHaveBeenCalledOnce();
 expect(warp).not.toHaveBeenCalled();
 leaving=false;
 tasks.step(.01,body);
 expect(warp).toHaveBeenCalledOnce();
 expect(warp.mock.calls[0]).toEqual(seat==='driver'?[7]:[7,0]);
});

test('a new command waits for the active jump before advancing the replacement sequence',()=>{
 let mounting=false;
 const tasks=setup({mountPassenger:()=>{mounting=true;return 'started';},entryAnimationActive:()=>mounting});
 tasks.step(.1,body);
 tasks.giveSequence([{kind:'standStill',seconds:.1}],false,body);
 tasks.step(.3,body);
 expect(tasks.progress).toBe(-1);
 mounting=false;
 tasks.step(.1,body);
 expect(tasks.progress).toBe(0);
 tasks.step(.2,body);
 expect(tasks.active).toBe(false);
});

test('an expired 05CA walks to a full named saddle and asks the occupant at arrival',()=>{
 const old={pull:vi.fn(()=>true)},current={pull:vi.fn(()=>true)};
 const warp=vi.fn(()=>true),mount=vi.fn(()=>'started' as const);
 let near=false;
 const tasks=setup({passengerSeat:()=>near?current:old,passengerDoor:()=>({...door,z:near?0:4}),
  mountPassenger:mount,warpIntoCarAsPassenger:warp});
 tasks.give({...enter,seat:0,seconds:0},body);
 expect(tasks.step(.1,body)).toMatchObject({kind:'move'});
 expect(mount).not.toHaveBeenCalled();
 near=true;
 tasks.step(.1,body);
 expect(mount).toHaveBeenCalledWith(7,'left',current);
 expect(old.pull).not.toHaveBeenCalled();
 expect(warp).not.toHaveBeenCalled();
});

test('an 810 wait outlives the deadline and resumes a normal jump when the rear door clears',()=>{
 const warp=vi.fn(()=>true),mount=vi.fn(()=>'started' as const);
 let busy=true;
 const tasks=setup({passengerSeat:()=>busy?'busy':0,mountPassenger:mount,warpIntoCarAsPassenger:warp});
 tasks.give({...enter,seat:1,seconds:.05},body);
 expect(tasks.step(.02,body)).toEqual({kind:'hold'});
 tasks.step(1,body);
 expect(mount).not.toHaveBeenCalled();
 busy=false;
 tasks.step(.1,body);
 expect(mount).toHaveBeenCalledWith(7,'left',undefined);
 expect(warp).not.toHaveBeenCalled();
});

test.each([0,.2])('05CB keeps its original approach at an occupied deadline of %s seconds',seconds=>{
 let occupied=true,approaching=false;
 const warp=vi.fn(),start=vi.fn(()=>approaching=true);
 const tasks=setup({driverSeatOccupied:()=>occupied,enterCar:start,warpIntoCar:warp,carState:()=>approaching?'entering':'none'});
 tasks.give({...enter,seat:'driver',seconds},body);
 tasks.step(.1,body);tasks.step(.25,body);tasks.step(.5,body);
 expect(tasks.active).toBe(true);
 expect(start).toHaveBeenCalledExactlyOnceWith(7,0);
 expect(warp).not.toHaveBeenCalled();
 occupied=false;
 tasks.step(1/60,body);
 expect(warp).toHaveBeenCalledExactlyOnceWith(7);
 expect(tasks.active).toBe(false);
});
