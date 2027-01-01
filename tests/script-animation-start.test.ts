import {expect,test,vi} from 'vitest';
import {PlayerScriptTasks} from '../src/simulation/playerScriptTasks';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

const order={kind:'playAnim',file:'KISSING',name:'GIFT_GIVE',loop:false,keepLastFrame:false,seconds:Infinity} as const;
const clip=(name:string)=>({name,flags:0,tracks:[],duration:5});
function actor(){
 let reaction:string|undefined;
 const view={hasReaction:()=>false,installReactions:vi.fn(),playReaction:(name:string)=>{reaction=name;},
  clearReaction:()=>{reaction=undefined;},get reactionName(){return reaction;},reactionDuration:()=>5,reactionProgress:0};
 return {position:{x:0,y:0,z:0},heading:0,speed:0,onFoot:true,view};
}

test('both halves of a loaded scene are ready for the next task update in the same redraw',()=>{
 const load=vi.fn(async()=>undefined),loaded=vi.fn((_file:string,name:string)=>clip(name));
 const player=actor(),partner=actor();
 const tasks=new PlayerScriptTasks({loadedAnimation:loaded,animation:load,placeOnGround(){}});
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{catalog:{loadedScriptAnimation:loaded,scriptAnimation:load}});
 tasks.give(order,player);
 crowd.applyOrder(partner,{...order,name:'GIFT_GET'});
 // No await between the instructions and the next script poll.
 tasks.step(1/30,player);
 expect(player.view.reactionName).toBe('gift_give');
 expect(player.view.installReactions).toHaveBeenCalledExactlyOnceWith({gift_give:clip('GIFT_GIVE')});
 expect(partner.view.installReactions).toHaveBeenCalledExactlyOnceWith({gift_get:clip('GIFT_GET')});
 expect(partner).toMatchObject({order:{kind:'playAnim',clip:'gift_get',started:false,elapsed:0}});
 expect(load).not.toHaveBeenCalled();
});

test('a pending block can still load asynchronously and cannot overwrite a replacement task',async()=>{
 const player=actor(),tasks=new PlayerScriptTasks({loadedAnimation:()=>undefined,animation:async(_,name)=>clip(name),placeOnGround(){}});
 tasks.give(order,player);
 tasks.step(1/30,player);
 expect(player.view.reactionName).toBeUndefined();
 tasks.give({...order,name:'PLAYA_KISS_01'},player);
 await Promise.resolve();
 tasks.step(1/30,player);
 expect(player.view.installReactions).toHaveBeenCalledExactlyOnceWith({playa_kiss_01:clip('PLAYA_KISS_01')});
 expect(player.view.reactionName).toBe('playa_kiss_01');
});
