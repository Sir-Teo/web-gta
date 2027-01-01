import type {Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

// The streamed scripts keep the table, dealer, betting limit and interaction prompt
// in different locals. Use the lowest stake at each, which a new player can afford.
export const games=[
 {name:'blackjack',door:'CASINO2',model:'BLCK_JACK',script:'BLACKJ',table:0,dealer:1,limit:29,stake:100,prompt:21,ready:1,distance:1.5},
 {name:'wheel',door:'CASINO2',model:'WHEEL_O_FORTUNE',script:'WOF',table:2,dealer:7,limit:19,stake:100,prompt:14,ready:1,distance:1},
 {name:'roulette',door:'TRICAS',model:'ROULETTE_TBL',script:'ROULETE',table:0,dealer:26,limit:17,stake:2,prompt:1,ready:4,distance:2}
];

/** Stage travel through the actual casino entrance and position CJ at a staffed table. */
export async function stageCasinoTable(page:Page,game:typeof games[number],touch=false,campaign=false,{money=5000,skill=0}={}){
 const url=touch?'/?touch=1':'/';
 await page.goto(campaign?url+(touch?'&':'?')+'campaign':url);
 for(const name of campaign?['Start Game','New Game','Start new game']:['Explore San Andreas']){
  const button=page.getByRole('button',{name,exact:true});
  if(touch)await button.tap({timeout:60000});else await button.click({timeout:60000});
 }
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const area=await page.evaluate(({city,game,money,skill})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const door=g.entryExits().pool.find((e:any)=>e.name===game.door&&e.area===0);
  // INITIAL gives tables a 50% or 60% chance of staffing. Guarantee a dealer
  // for this fixture, leaving the script's model and dialogue choices intact.
  r.game.scriptBrains.brains.find((b:any)=>b.model===game.model).percentageChance=100;
  r.game.stats.set(city,3);g.sim.money=money;
  if(skill)r.game.stats.set(81,skill);
  r.world.switchEntryExit(door.name,true);
  r.world.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
  return door.link.area;
 },{city:STAT_CITY_UNLOCKED,game,money,skill});
 await page.waitForFunction(({area,game})=>{
  const g=(window as any).__game;
  return g.state().lighting.area===area&&g.state().fadeAlpha===0&&g.sim.player.grounded&&
   g.missionForProfiling().runtime.game.objects.all.some((o:any)=>o.model===game.model);
 },{area,game});
 // The roulette floor is outside the 50 m activation radius from the entrance.
 if(game.name==='roulette')await page.evaluate(model=>{
  const g=(window as any).__game,objects=g.missionForProfiling().runtime.game.objects;
  const {position:a,forward:b}=objects.matrix(objects.all.find((o:any)=>o.model===model).handle);
  g.placePlayer(a.x-2*b.x,a.z-.95,-a.y+2*b.y);
 },game.model);
 const seat=await (await page.waitForFunction(game=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  if(!g.sim.player.grounded)return;
  for(const {thread:t} of m.runtime.active){
   if(t.name!==game.script)continue;
   const local=(i:number)=>t.locals.getInt32(i*4,true);
   if(local(game.limit)!==game.stake||!m.peds.entity(local(game.dealer))?.actor||!local(game.table))continue;
   return {dealer:local(game.dealer),table:local(game.table),voice:local(23)};
  }
 },game)).jsonValue();
 if(!seat)throw new Error('No staffed table');
 await page.evaluate(({seat,game})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const {position:a,forward:b}=r.game.objects.matrix(seat.table);
  g.placePlayer(a.x-game.distance*b.x,g.sim.player.position.y,-a.y+game.distance*b.y);
 },{seat,game});
 await page.waitForFunction(({seat,game})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return g.sim.player.grounded&&!r.world.pedIsTalking(seat.dealer)&&r.active.some(({thread:t}:any)=>
   t.name===game.script&&t.locals.getInt32(game.dealer*4,true)===seat.dealer&&t.locals.getInt32(game.prompt*4,true)===game.ready&&
   // The wheel dealer calls out to passersby at 50 s. Join between those calls.
   (game.name!=='wheel'||t.locals.getInt32(32*4,true)<47000));
 },{seat,game});
 return seat;
}
