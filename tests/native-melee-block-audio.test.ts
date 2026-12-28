import {readFileSync} from 'node:fs';
import {beforeAll,expect,test,vi} from 'vitest';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {BANK,NativeBankLoader,SLOT,type NativeBankManifest} from '../src/audio/native/NativeBankLoader';
import {SOUND} from '../src/audio/native/NativeSound';

const manifest:NativeBankManifest=JSON.parse(readFileSync('public/play/audio/banks.json','utf8'));
const loader=new NativeBankLoader({...manifest,banks:manifest.banks.filter(e=>e.id===BANK.weapons||e.id===BANK.bulletHits)},
 async e=>readFileSync('public/play/audio/'+e.path));
const volumes=new Int8Array(readFileSync('public/play/audio/eventvol.dat'));
const origin={x:1,y:3,z:2};
beforeAll(async()=>{
 expect(await loader.loadSoundBankAsync(BANK.weapons,SLOT.weaponGen)).toBe(true);
 expect(await loader.loadSoundBankAsync(BANK.bulletHits,SLOT.bulletHits)).toBe(true);
});

function fixture(random=0){
 const engine=new NativeAudioEngine(loader,undefined,()=>random),attacker={};
 engine.eventVolumes=volumes;
 engine.setPlayer(()=>({x:9,y:2,z:5}));
 const playing=()=>engine.manager.sounds.filter(s=>s.inUse);
 return {engine,attacker,playing};
}

test.each([[0,36],[1,44],[5,35]])('weapon %i hitting an object plays only impact clip %i at the contact', (weapon,sample)=>{
 const {engine,playing}=fixture();
 engine.combat('impact',weapon,origin,'object');
 expect(playing()).toHaveLength(1);
 expect(playing()[0]).toMatchObject({slot:SLOT.weaponGen,sound:sample,currPos:origin});
 expect(loader.sound(SLOT.weaponGen,sample)).toBeDefined();
});

test('a ped hit still layers the player reaction over the contact sound',()=>{
 const {engine,playing}=fixture();
 engine.combat('impact',0,origin,'player');
 expect(playing().map(s=>[s.sound,s.currPos])).toEqual([[36,origin],[30,{x:9,y:2,z:5}]]);
});

test('a chainsaw hitting an object still requests cutting on the player weapon',()=>{
 const {engine,playing}=fixture();
 const report=vi.spyOn(engine.playerWeapon,'addAudioEvent');
 engine.combat('impact',9,origin,'object');
 expect(report).toHaveBeenCalledWith(155,9,expect.anything());
 expect(report.mock.calls[0][2].position()).toEqual({x:9,y:2,z:5});
 expect(playing()).toHaveLength(0);
});

test.each([
 ['UNARMED',0,0,66,[[58,-14],[36,-17]]],
 ['UNARMED',1,1,66,[[58,-14],[36,-17]]],
 ['UNARMED',2,1,62,[[44,-13],[36,-17]]],
 ['UNARMED',3,0,64,[[82,-20]]],
 ['UNARMED_3',0,0,68,[[59,-17]]],
 ['BBALLBAT',0,3,62,[[35,-29],[36,-17]]],
 ['BBALLBAT',0,5,62,[[34,-24],[36,-17]]],
 ['BBALLBAT',3,5,63,[[34,-24],[82,-20]]],
 ['PISTOL_WHIP',0,22,62,[[44,-29],[36,-17]]],
 ['KNIFE',0,4,62,[[81,-23]]],
 ['SWORD',1,8,62,[[81,-23]]],
 ['FLOWERS',0,14,62,[[54,-14]]],
] as const)('%s move %i, attacker weapon %i uses alternate hit %i',(combo,move,weapon,event,layers)=>{
 const {engine,attacker,playing}=fixture();
 engine.meleeBlock(attacker,origin,combo,move,weapon);
 expect(playing().map(s=>[s.sound,s.volume])).toEqual(layers);
 for(const sound of playing()){
  expect(sound).toMatchObject({slot:5,event,speed:1,speedVariance:weapon===14?.07:.0588,currPos:origin});
  expect(loader.sound(sound.slot,sound.sound)).toBeDefined();
  expect(sound.has(SOUND.lifespanTiedToEntity)).toBe(true);
 }
});

test('a blocked player swing follows CJ on the player ped audio entity',()=>{
 const {engine,playing}=fixture();
 engine.meleeBlock('player',origin,'UNARMED',0,0);
 engine.manager.service(0);
 expect(playing().map(s=>s.currPos)).toEqual([{x:9,y:2,z:5},{x:9,y:2,z:5}]);
});

test('the attacker owns the impact and it moves with them, independently of CJ',()=>{
 const {engine,attacker,playing}=fixture(.99999);
 const next={x:2,y:3,z:2};
 engine.pedSpeechPosition=who=>who===attacker?next:undefined;
 engine.meleeBlock(attacker,origin,'UNARMED',0,0);
 engine.meleeBlock({},origin,'CHAINSAW',0,9);
 expect(playing().map(s=>[s.slot,s.sound,s.volume])).toEqual([[5,58,-14],[5,39,-17],[3,9,-17]]);
 engine.manager.service(0);
 expect(playing().map(s=>s.currPos)).toEqual([next,next,origin]);
});

test.each([300,400,500])('a boxing follow-up waits for %i ms of game time',delay=>{
 const {engine,attacker,playing}=fixture(.99999);
 let gameMs=1000;
 engine.speechClock=()=>gameMs;
 engine.meleeBlock(attacker,origin,'UNARMED_2',(delay-300)/100,0);
 const [first,second]=playing();
 expect(playing()).toHaveLength(2);
 expect(first).toMatchObject({sound:62,speed:1,volume:-17});
 expect(second).toMatchObject({sound:62,speed:0,speedVariance:0,volume:-17});
 engine.manager.service(0);
 gameMs+=delay-1;
 engine.manager.service(600);
 expect(second.listenerSpeed).toBe(0);
 expect(second.playTime).toBe(0);
 gameMs++;
 engine.manager.service(633);
 expect(second.listenerSpeed).toBe(1);
 engine.manager.service(666);
 expect(second.playTime).toBeGreaterThan(0);
});

test('missing weapon bank requests a load and skips the current impact',()=>{
 const bank=new NativeBankLoader({...manifest,banks:[]},async()=>new Uint8Array());
 const engine=new NativeAudioEngine(bank);
 const load=vi.spyOn(bank,'loadSoundBank');
 engine.meleeBlock({},origin,'UNARMED',0,0);
 expect(load).toHaveBeenCalledWith(BANK.weapons,SLOT.weaponGen);
 expect(engine.manager.sounds.some(s=>s.inUse)).toBe(false);
});
