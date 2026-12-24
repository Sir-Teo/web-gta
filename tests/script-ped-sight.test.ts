import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function setup(){
 const player={position:{x:3,y:10,z:4},heading:0};
 const guard={position:{x:3,y:0,z:1},heading:0};
 const clear=vi.fn(()=>true);
 const host={scriptPedAlive:()=>true,playerPed:()=>player,scriptPedPosition:()=>guard.position,scriptPedHeading:()=>guard.heading,
  scriptPedMatrix:()=>undefined as unknown,lineOfSightClear:clear};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const id=m.peds.adopt(guard,4,'MALE01',guard.position,0,100);
 return {see:m.runtime.world!.pedCanSeePed!,id,guard,player,host,clear};
}

test('a lookout sees CJ in front using a head-to-head ray, and cover still hides him',()=>{
 const {see,id,player,clear}=setup();
 expect(see(id,1,'inFront')).toBe(true);
 expect(clear).toHaveBeenCalledExactlyOnceWith({x:3,y:0,z:2},{x:3,y:10,z:5},
  {buildings:true,vehicles:false,peds:false,objects:false,shootThrough:false});
 clear.mockReturnValue(false);
 expect(see(id,1,'inFront')).toBe(false);
 player.position.y=-2;
 expect(see(id,1,'inFront')).toBe(false);
 player.position.y=40;
 expect(see(id,1,'inFront')).toBe(false);
 expect(clear).toHaveBeenCalledTimes(2);
});

test('targeting can look behind CJ and beyond forty units, but objects can block it',()=>{
 const {see,id,player,clear}=setup();
 player.position.y=60;
 expect(see(1,id,'inFront')).toBe(false);
 expect(see(1,id,'targeting')).toBe(true);
 expect(clear).toHaveBeenCalledExactlyOnceWith({x:3,y:60,z:5},{x:3,y:0,z:2},
  {buildings:true,vehicles:false,peds:false,objects:true,shootThrough:true});
 clear.mockReturnValue(false);
 expect(see(1,id,'targeting')).toBe(false);
 expect(see(id,99999,'targeting')).toBe(false);
 expect(see(-1,1,'inFront')).toBe(false);
 expect(clear).toHaveBeenCalledTimes(2);
});

test('a seated lookout faces along the seat matrix, even if the standing ped faced away',()=>{
 const {see,id,host,clear}=setup();
 host.scriptPedMatrix=()=>({position:{x:4,y:12,z:2},forward:{x:0,y:-1,z:0}});
 expect(see(id,1,'inFront')).toBe(true);
 expect(clear).toHaveBeenCalledWith({x:4,y:12,z:3},{x:3,y:10,z:5},expect.anything());
});
