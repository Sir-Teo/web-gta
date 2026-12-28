import {expect,test,vi} from 'vitest';
import {BANK,NativeBankLoader,SLOT} from '../src/audio/native/NativeBankLoader';
import {NativeFireAudio} from '../src/audio/native/NativeFireAudio';
import {NativeAudioEnvironment,SOUND} from '../src/audio/native/NativeSound';
import {NativeSoundManager} from '../src/audio/native/NativeSoundManager';

const at={x:4,y:5,z:6};
function setup(){
 const bank=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 const ready=vi.spyOn(bank,'isSoundBankLoaded').mockReturnValue(true);
 vi.spyOn(bank,'loadSoundBank').mockImplementation(()=>{});
 const manager=new NativeSoundManager(new NativeAudioEnvironment(),bank);
 const volumes=[-21,-15,-9,-15,-15,-24,-27];
 const volume=vi.fn((event:number)=>volumes[event-130]);
 const owner=()=>new NativeFireAudio(manager,bank,volume);
 const voices=(fire:NativeFireAudio)=>manager.sounds.filter(s=>s.inUse&&s.entity===fire);
 return {manager,bank,ready,volume,owner,voices};
}

test('the five fire pitches advance once per pair across owners and wrap independently per manager',()=>{
 const {owner,voices,volume}=setup();
 const events=[130,131,132,133,134,135,136] as const;
 events.forEach((event,i)=>{
  const fire=owner(),base=[-21,-15,-9,-15,-15,-24,-27][i],speed=[1.08,1,.92,.84,1.16,1.08,1][i];
  fire.service(at,event);fire.service(at,event);
  const sounds=voices(fire);
  expect(sounds).toMatchObject([
   {slot:4,sound:0,volume:base,event:-1,speed:Math.fround(speed)},
   {slot:19,sound:26,volume:base-17,event:1,clientVariable:base+3},
  ]);
  expect(sounds[1].speed).toBeCloseTo(.6*speed,6);
  for(const sound of sounds)expect(sound).toMatchObject({flags:SOUND.requestUpdates,rollOff:2,doppler:1,speedVariance:0,playTime:0});
 });
 expect(volume.mock.calls.flat()).toEqual(events);
 const other=setup(),fire=other.owner();
 fire.service(at);
 expect(other.voices(fire)[0].speed).toBe(Math.fround(1.08));
});

test('pause and stop block new pairs while existing fire voices follow the effect and finish their normal envelope',()=>{
 const {owner,voices}=setup(),fire=owner();
 fire.service(at,130,'paused');fire.service(at,130,'stopped');
 expect(voices(fire)).toHaveLength(0);
 fire.service(at);
 const [crackle,low]=voices(fire);
 fire.service({...at,x:7},130,'paused');
 for(const sound of [crackle,low])sound.updateParameters(1);
 expect(low.volume).toBe(-36);
 expect(crackle.currPos.x).toBe(7);
 fire.service({...at,x:9},130,'stopped');
 for(let i=2;i<=10;i++)for(const sound of [crackle,low])sound.updateParameters(i);
 expect(crackle).toMatchObject({volume:-21,currPos:{x:9}});
 expect(low).toMatchObject({event:1,volume:-18,currPos:{x:9}});
 low.updateParameters(11);
 expect(low).toMatchObject({event:2,volume:-18});
 for(let i=12;i<=27;i++)low.updateParameters(i);
 expect(low).toMatchObject({volume:-30,requestedStop:false});
 low.updateParameters(28);
 expect(low.requestedStop).toBe(true);
 expect(voices(fire)).toEqual([crackle]);
 fire.terminate();
 expect(crackle.requestedStop).toBe(true);
});

test('waiting for the primary bank preserves the first pitch but a failed voice allocation consumes one',()=>{
 const {owner,voices,ready,bank,manager}=setup(),fire=owner();
 ready.mockImplementation(id=>id!==BANK.explosions);
 fire.service(at);
 expect(bank.loadSoundBank).toHaveBeenCalledWith(BANK.explosions,SLOT.explosions);
 expect(voices(fire)).toHaveLength(0);
 ready.mockReturnValue(true);fire.service(at);
 expect(voices(fire)[0].speed).toBe(Math.fround(1.08));
 const next=owner();
 for(const sound of manager.sounds)sound.inUse=true;
 next.service(at);
 expect(voices(next)).toHaveLength(0);
 manager.sounds.at(-1)!.inUse=false;
 next.service(at);
 expect(voices(next)).toMatchObject([{slot:4,sound:0,speed:Math.fround(.92)}]);
});
