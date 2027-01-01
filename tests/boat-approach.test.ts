import {expect,test,vi} from 'vitest';
import {BoatApproach} from '../src/simulation/BoatApproach';
import type {WorldBoat} from '../src/simulation/WorldBoat';
import {MODEL_FLAG} from '../src/simulation/nativeDoor';

function approach(sit=false){
 const p={x:0,y:1,z:0},q={x:0,y:0,z:0,w:1};
 const boat={body:{translation:()=>p,rotation:()=>q,isEnabled:()=>true},seat:()=>({x:1,y:2,z:1}),
  playerAboardOrTouching:vi.fn(()=>true),modelFlags:sit?MODEL_FLAG.sitInBoat:0,finishEnter:vi.fn()};
 const task=new BoatApproach(boat as unknown as WorldBoat);
 const player={position:{x:1,y:1,z:0},heading:Math.PI};
 const step=(dt:number,x=0,y=0)=>task.step(dt,player,{x,y,cameraYaw:0},.25);
 return {task,step,player,boat,p,q};
}

test('wheel follows the actual dummy, refreshing only beyond 0.2 in three dimensions',()=>{
 const {step,p,task}=approach();
 expect(step(.01)).toEqual({x:0,y:1,walk:true});
 p.x=.19;
 expect(step(.01)?.x).toBe(0);
 p.y+=.1;
 expect(step(.01)?.x).toBeGreaterThan(0);
 expect(task.seconds).toBeUndefined();
});

test('walk can be abandoned after half a second or when contact is lost',()=>{
 const a=approach();
 expect(a.step(.5,1)).toBeDefined();
 expect(a.step(.01,1)).toBeUndefined();
 expect(a.boat.finishEnter).not.toHaveBeenCalled();
 const b=approach();
 b.boat.playerAboardOrTouching.mockReturnValue(false);
 expect(b.step(.01)).toBeUndefined();
 expect(b.boat.finishEnter).not.toHaveBeenCalled();
});

test.each([true,false])('the last half metre starts the correct clip before handing over the helm, seated %s',sit=>{
 const {step,task,boat,player}=approach(sit);
 expect(task.clip).toBe(sit?'car_sit':'drive_boat');
 player.position.z=-1.5;
 expect(step(.01)).toEqual({x:0,y:0,walk:true});
 expect(task.seconds).toBe(0);
 step(.24);
 expect(boat.finishEnter).not.toHaveBeenCalled();
 expect(step(.01)).toBeUndefined();
 expect(boat.finishEnter).toHaveBeenCalledOnce();
});
