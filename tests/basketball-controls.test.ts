import {test,expect} from 'vitest';
import {ScmPads,emptyPadState} from '../src/engine/ScmPads';
import {basketballActions} from '../src/input/basketballControls';
import {updateScriptPad} from '../src/input/nativePadState';

function court(action:number,playing=action,challenge=0){
 const locals=new DataView(new ArrayBuffer(34*4));
 locals.setInt32(17*4,action,true);
 locals.setInt32(18*4,playing,true);
 return {name:'BBALL',locals,readInt:({value}:{value:unknown})=>value===7684?challenge:0};
}

test('only the active basketball court can offer a challenge',()=>{
 expect(basketballActions(undefined,true)).toBeUndefined();
 expect(basketballActions({...court(11),name:'OTB'},true)).toBeUndefined();
 expect(basketballActions(court(11),false)).toEqual(['BALL_TRICK1','BALL_TRICK2','BALL_EXIT','BALL_SHOOT']);
 expect(basketballActions(court(11),true)).toContain('BALL_START');
 for(const read of [false,true]){
  const actions=basketballActions(court(12,12,1),read);
  expect(actions).toEqual(['BALL_END','BALL_EXIT','BALL_RUN']);
 }
});

test('tricks require a settled dribble and a held shot survives the wind-up',()=>{
 for(const action of [1,2,3,4,6,11])expect(basketballActions(court(action,2),false)).toContain('BALL_SHOOT');
 for(const action of [10,16,17])expect(basketballActions(court(action),false)).toEqual([]);
 for(const action of [14,15])expect(basketballActions(court(action),false)).toEqual(['BALL_EXIT']);
 expect(basketballActions(court(11,3),false)).toEqual(['BALL_EXIT','BALL_SHOOT']);
 expect(basketballActions(court(4),false)).toEqual(['BALL_SHOOT']);
});

test.each([['BallShoot','cross'],['BallTrick1','square'],['BallTrick2','circle'],['BallExit','triangle'],['BallChallenge','rightShock']])(
 '%s leaves the dribble stick alone and clears on release', (code,button)=>{
  const pads=new ScmPads();
  const poll=(held:string)=>updateScriptPad(pads,{scriptDown:key=>key===held,scriptMouseMovement:{x:0,y:0},
   stick:{x:.5,y:1},bicycleLean:0},'thirdPerson',false,false,false);
  const stick={...emptyPadState(),leftStickX:64,leftStickY:-128};
  poll(code);
  expect(pads.pads[0]).toEqual({...stick,[button]:255});
  poll('');
  expect(pads.pads[0]).toEqual(stick);
 });
