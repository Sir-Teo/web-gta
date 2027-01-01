import {expect,test} from 'vitest';
import {policePursuitMode} from '../src/simulation/WorldPolice';
import {BLOCK_TO_STOP_DISTANCE,STOP_TO_BLOCK_DISTANCE,blockPlayerTarget} from '../src/vehicle/nativeCarCtrl';

test('the police mission roll selects far blocking or ramming, with no draw at one star',()=>{
 const rolls=[0,.25,.5,.75];
 const modes=(stars:number)=>rolls.map(roll=>policePursuitMode(stars,()=>roll));
 expect(policePursuitMode(1,()=>{throw Error('unexpected draw');})).toBe('block');
 expect(modes(1)).toEqual(['block','block','block','block']);
 expect(modes(2)).toEqual(['block','block','block','ram']);
 expect(modes(3)).toEqual(['block','block','ram','ram']);
 for(const stars of [4,5,6])expect(modes(stars)).toEqual(['block','ram','ram','ram']);
});
// SteerAICarWithPhysicsTryingToBlockTarget (PC carctrl.cpp:7001): the target is the player a CARAI second (60 frames) of his speed
// ahead, the speed capped at 0.13 a frame; the stop comes within 5 of the target and ends 10 from the player.
test('the block target leads the player by his capped speed',()=>{
 expect(blockPlayerTarget({x:100,y:200},{x:.1,y:0})).toEqual({x:106,y:200});
 const capped=blockPlayerTarget({x:0,y:0},{x:0,y:.5});expect(capped.x).toBe(0);expect(capped.y).toBeCloseTo(7.8,6);
 expect(blockPlayerTarget({x:3,y:4},{x:0,y:0})).toEqual({x:3,y:4});
 expect([BLOCK_TO_STOP_DISTANCE,STOP_TO_BLOCK_DISTANCE]).toEqual([5,10]);
 expect(blockPlayerTarget({x:2304.125,y:0},{x:.26,y:0})).toEqual({x:2311.925048828125,y:0});
});
