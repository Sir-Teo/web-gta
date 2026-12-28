import {expect,test} from 'vitest';
import {canBlockMove,PlayerMeleeBlock} from '../src/simulation/playerMeleeBlock';

const player={position:{x:1,z:2},heading:0},front={x:1,z:3};

function fixture(combo='UNARMED',weapon=0){
 const guard=new PlayerMeleeBlock();
 const view={
  meleeReaction:undefined as {name:string;time:number;stopped:boolean}|undefined,
  get reactionName(){return this.meleeReaction?.name;},
  reactionDuration:():number|undefined=>28/60,
  playMeleeReaction(name:string){this.meleeReaction={name,time:0,stopped:false};},
  clearMeleeReaction(){this.meleeReaction=undefined;},
  setReactionProgress(name:string,value:number){
   if(name!==this.reactionName)return false;
   this.meleeReaction!.time=value*28/60;return true;
  },
  setReactionPlaying(name:string,playing:boolean){
   if(name!==this.reactionName)return false;
   this.meleeReaction!.stopped=!playing;return true;
  },
 };
 const step=(ms=16)=>guard.step(view,weapon,combo,ms);
 const pose=()=>view.meleeReaction!;
 const sample=(time:number)=>{pose().time=time;step();};
 const hit=(attack='UNARMED_2',move=0,at=front)=>guard.hit(view,player,attack,move,at);
 step();
 return {guard,view,pose,step,sample,hit};
}

test.each(['UNARMED','UNARMED_2','UNARMED_3','UNARMED_4','BBALLBAT','SWORD','KNIFE','DILDO'])(
 '%s needs a paused live association and consumes it only once',(combo)=>{
  const {pose,sample,hit}=fixture(combo);
  sample(.19);expect(hit()).toBe(false);
  sample(.207);expect(pose().time).toBeCloseTo(.2);expect(pose().stopped).toBe(true);
  expect(hit()).toBe(true);expect(pose().stopped).toBe(false);expect(hit()).toBe(false);
  sample(.35);expect(hit()).toBe(false);
  sample(.37);
  const second=combo==='UNARMED'||combo==='UNARMED_2';
  expect(pose().time).toBeCloseTo(second ? .2 : .37);expect(hit()).toBe(second);
 });

test('only forward distance counts, including the 0.3 metre boundary',()=>{
 const {guard,view,hit,sample}=fixture();
 sample(.2);
 expect(hit('UNARMED',0,{x:1,z:1})).toBe(false);
 expect(hit('UNARMED',0,{x:1,z:2.299})).toBe(false);
 expect(hit('UNARMED',0,{x:2,z:2.3})).toBe(true);
 sample(11/30);
 const turned={...player,heading:Math.PI/2};
 expect(guard.hit(view,turned,'UNARMED',0,front)).toBe(false);
 expect(guard.hit(view,turned,'UNARMED',0,{x:1.4,z:2})).toBe(true);
});

test.each(['BBALLBAT','GOLFCLUB','SWORD','CHAINSAW'])('%s can block heavy attacks, a knife can only block knives and lighter attacks',heavy=>{
 expect(canBlockMove(heavy,'KNIFE',1)).toBe(true);
 expect(canBlockMove('KNIFE',heavy,0)).toBe(false);
 expect(canBlockMove('SWORD',heavy,2)).toBe(true);
 expect(canBlockMove('UNARMED',heavy,1)).toBe(false);
});

test('excluded contacts leave the guard ready for an eligible move',()=>{
 const {hit,sample}=fixture('KNIFE',4);
 sample(.2);expect(hit('UNARMED_4',1)).toBe(false);
 expect(hit('BBALLBAT')).toBe(false);expect(hit('KNIFE')).toBe(true);
 expect(canBlockMove('UNARMED','UNARMED_4',0)).toBe(true);
 expect(canBlockMove('UNARMED','UNARMED_4',2)).toBe(true);
});

test.each(['CHAINSAW','FLOWERS','GOLFCLUB'])('%s defends with standard fists',combo=>{
 const {pose,sample,hit}=fixture(combo);
 expect(pose().name).toBe('fighta_block');
 sample(.2);expect(hit('KNIFE')).toBe(false);expect(hit('PISTOL_WHIP')).toBe(true);
});

test('release, idle deadline and equipment changes drop the paused guard',()=>{
 const {view,guard,step,hit,sample,pose}=fixture();
 sample(.2);guard.step(view,0,undefined,0);
 expect(view.meleeReaction).toBeUndefined();expect(hit()).toBe(false);
 step();sample(.2);guard.step(view,1,'UNARMED',0);
 expect(pose().stopped).toBe(false);expect(hit()).toBe(false);
 pose().time=.2;guard.step(view,1,'UNARMED',1999);
 expect(pose().stopped).toBe(true);guard.step(view,1,'UNARMED',1);
 expect(view.meleeReaction).toBeUndefined();expect(hit()).toBe(false);
});

test('neither an absent clip nor a new association with the same name can block',()=>{
 const {view,guard,sample,pose,step,hit}=fixture();
 sample(.2);
 const other={...pose()};view.meleeReaction=other;
 expect(hit()).toBe(false);guard.cancel();expect(view.meleeReaction).toBe(other);
 view.clearMeleeReaction();view.reactionDuration=()=>undefined;
 step();expect(view.meleeReaction).toBeUndefined();expect(hit()).toBe(false);
});
