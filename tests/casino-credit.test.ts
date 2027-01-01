import {readFileSync} from 'node:fs';
import {beforeAll,expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {ScmGameState} from '../src/engine/ScmGameState';
import {ScmThread} from '../src/engine/ScmThread';

// Keep the streamed scripts' original branch destinations. Terminate at
// the end of each calculation before it needs the dealer or the world.
const scripts=new Map<string,Uint8Array>();
beforeAll(async()=>{
 const archive=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const index=await readImgIndex(archive);
 for(const [name,end] of [['blackj',33930],['wheelo',11703],['roulette',8858],['debt',380]] as const){
  const data=await readImgEntry(archive,index.find(e=>e.name.toLowerCase()===name+'.scm')!);
  const code=data.slice(0,end+2);
  code.set([0x4e,0],end);
  scripts.set(name,code);
 }
});

function script(name:string,at:number){
 const game=new ScmGameState();
 const thread=new ScmThread(scripts.get(name)!,at,0,undefined,{game,startScript(){}},new Uint8Array(40000));
 return {thread,game};
}

test.each([[0,100,0],[.999,100,0],[1,1000,0],[1.99,1000,0],[2,1000,1000],
 [10,10000,1000],[10.99,10000,1000],[11,10000,10000],[100,100000,10000],
 [100.99,100000,10000],[101,100000,100000],[999.99,100000,100000],[1000,1000000,1000000]])(
 'casino credit at gambling skill %s',(skill,limit,roulette)=>{
  for(const [name,at] of [['blackj',33768],['wheelo',11541]] as const){
   const {game,thread}=script(name,at);
   game.stats.set(81,skill);
   expect(thread.run(0)).toBe('terminated');
   expect(thread.readInt({type:2,value:36800}),name).toBe(limit);
  }
  // Roulette compares truncated skill, then subtracts the allowance
  // from the price of one chip. A positive balance skips the speech.
  const {game,thread}=script('roulette',8143);
  game.money=10;
  game.stats.set(81,skill);
  thread.locals.setInt32(17*4,2,true);
  expect(thread.run(0)).toBe('terminated');
  expect(thread.readInt({type:2,value:13596})).toBe(2-roulette);
 });

test.each([[499,0],[5000,0],[5001,1],[50000,1],[50001,2],[500000,2],[500001,3]])(
 'DEBT assigns passengers for an outstanding balance of $%i',(amount,passengers)=>{
  const {game,thread}=script('debt',265);
  game.money=-amount;
  expect(thread.run(0)).toBe('terminated');
  expect(thread.locals.getInt32(0,true)).toBe(1);
  expect(thread.locals.getInt32(4,true)).toBe(passengers);
 });

test('MOB_RAN checks a debt of $499 inclusively before looking for an existing crew',()=>{
 const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 // Stop at either successor of the negated IS_SCORE_GREATER test.
 for(const at of [189688,190491])main.set([0x4e,0],at);
 for(const balance of [-500,-499,-498,0]){
  const game=new ScmGameState();
  game.money=balance;
  const thread=new ScmThread(main,189669,0,undefined,{game,startScript(){}});
  expect(thread.run(0)).toBe('terminated');
  expect(thread.ip).toBe((balance<=-499?189688:190491)+2);
 }
});
