import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission,PLAYER_VEHICLE_HANDLE} from '../src/simulation/ScmMission';
import {ScmThread} from '../src/engine/ScmThread';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function setup(playerSeat?:'driver'|number){
 const car={},position={x:21,y:47,z:4},crowd=new Map<number,object>();
 const say=vi.fn(()=>-1);
 const scan=vi.fn((vehicle:unknown,seat:number,_scanOnly?:boolean)=>{
  const ped=crowd.get(seat);
  if(vehicle===car&&ped)return {ped,pedType:8,model:'FAM3'};
 });
 const m=new ScmMission(main,{infoLabels:['TEST'],population:[]} as any,{
  playerPed:()=>({position,vehicle:playerSeat===undefined?undefined:{model:492,passenger:playerSeat!=='driver',passengerSeat:playerSeat}}),
  playerVehicleEntity:()=>playerSeat===undefined?undefined:car,
  scriptVehicleMatrix:()=>({position}),scriptVehiclePosition:()=>position,scriptVehicleHeading:()=>0,scriptVehicleAlive:()=>true,
  scriptPedAlive:()=>true,scriptPedHealth:()=>100,scriptPedPosition:()=>position,scriptPedHeading:()=>0,
  scriptVehiclePassengerPed:scan,sayPedContext:say,
 } as any);
 const w=m.runtime.world!,vehicle=m.vehicles.handleFor(car,492);
 // The project's shared CRT source contributes one high bit, then 15 low bits.
 const draw=vi.spyOn(m.runtime.random!,'next');
 const roll=(value:number,handle=vehicle,context=37)=>{
  draw.mockReturnValueOnce(value>>>15).mockReturnValueOnce(value&32767);
  w.randomPassengerSay!(handle,context);
 };
 return {car,position,m,w,vehicle,roll,draw,scan,say,crowd};
}

test('one 16-bit draw walks the passenger array cyclically, bypassing holes and the driver',()=>{
 const {roll,scan,draw,say,car,position,crowd,m}=setup('driver');
 const a={},b={};
 crowd.set(0,a);crowd.set(2,b);
 for(const [sample,which] of [[0,a],[8191,a],[8192,b],[24575,b],[24576,a],[65535,a]] as const){
  roll(sample);
  expect(say).toHaveBeenLastCalledWith(37,position,which,false,true);
 }
 expect(draw).toHaveBeenCalledTimes(12);
 expect(say).toHaveBeenCalledTimes(6);
 expect(m.peds.handleOf(a)).toBeUndefined();
 expect(m.peds.handleOf(b)).toBeUndefined();
 crowd.clear();scan.mockClear();
 roll(65535);
 expect(scan.mock.calls).toEqual([7,0,1,2,3,4,5,6].map(seat=>[car,seat,true]));
 expect(say).toHaveBeenCalledTimes(6);
});

test('the first passenger ends the search even when the voice is unavailable or the recruit is muted',()=>{
 const {m,w,car,crowd,position,roll,say,scan}=setup('driver');
 const recruit={},other={};
 expect(m.boardStreetPassenger({},recruit,8,'fam1',car,492,0)).toBe(true);
 const handle=m.peds.handleOf(recruit)!;
 crowd.set(1,other);
 w.disablePedSpeech!(handle,false);
 roll(0,PLAYER_VEHICLE_HANDLE);
 expect(say).not.toHaveBeenCalled();
 w.enablePedSpeech!(handle);
 roll(0,PLAYER_VEHICLE_HANDLE);
 expect(say).toHaveBeenCalledExactlyOnceWith(37,position,recruit,false,true);
 expect(scan).not.toHaveBeenCalled();
 roll(8192);
 expect(say).toHaveBeenLastCalledWith(37,position,other,false,true);
 expect(m.peds.handleOf(other)).toBeUndefined();
});

test('CJ occupies his passenger slot, while an unrelated vehicle uses spatial playback',()=>{
 const {crowd,roll,say,position}=setup(7);
 crowd.set(0,{});
 roll(65535);
 expect(say).toHaveBeenCalledExactlyOnceWith(37,position,undefined,false,false);
 const away=setup();
 const ped={};
 away.crowd.set(7,ped);
 away.roll(0);
 expect(away.say).toHaveBeenCalledExactlyOnceWith(37,position,ped,false,false);
 away.roll(0,-1);
 expect(away.say).toHaveBeenCalledTimes(1);
});

test('09AB forwards the script car and a 16-bit CPed::Say context',()=>{
 const {m,w}=setup();
 const speak=vi.spyOn(w,'randomPassengerSay');
 const code=Uint8Array.of(0xab,9,4,46,1,37,0,1,0,0x4e,0);
 expect(new ScmThread(code,0,0,undefined,{world:w,game:m.runtime.game,startScript:vi.fn()}).run(0)).toBe('terminated');
 expect(speak).toHaveBeenCalledExactlyOnceWith(46,37);
});
