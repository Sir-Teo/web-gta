import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {BANK,NativeBankLoader,SLOT} from '../src/audio/native/NativeBankLoader';
import {AE_FRONTEND,NativeFrontendAudio} from '../src/audio/native/NativeFrontendAudio';
import {NativeAudioEnvironment} from '../src/audio/native/NativeSound';
import {NativeSoundManager} from '../src/audio/native/NativeSoundManager';

test('missile warnings play the packaged frontend beep once per playback, even for multiple missiles',async()=>{
 const root='public/play/audio/';
 const bank=new NativeBankLoader(JSON.parse(readFileSync(root+'banks.json','utf8')),async entry=>readFileSync(root+entry.path));
 const manager=new NativeSoundManager(new NativeAudioEnvironment(),bank);
 const volumes=readFileSync(root+'eventvol.dat');
 const frontend=new NativeFrontendAudio(manager,bank,event=>volumes.readInt8(event));
 const warn=()=>frontend.addAudioEvent(AE_FRONTEND.missileLock);
 const warnings=()=>manager.sounds.filter(s=>s.inUse&&s.event===101);
 warn();
 expect(warnings()).toHaveLength(0);
 expect(await bank.loadSoundBankAsync(BANK.frontendGame,SLOT.frontendGame)).toBe(true);
 const beep=bank.sound(0,13)!;
 expect(beep).toMatchObject({sampleRate:25400,loopStart:-1});
 expect(beep.samples).toHaveLength(6628);
 // Race GO uses the same sample on its right channel. Only another
 // missile-lock event on this frontend entity suppresses the warning.
 frontend.addAudioEvent(AE_FRONTEND.raceGo);
 warn();warn();
 expect(warnings()).toHaveLength(1);
 expect(warnings()[0]).toMatchObject({slot:0,sound:13,volume:-10,speed:1,flags:0x101,currPos:{x:0,y:1,z:0}});
 manager.service(0);
 expect(warnings()[0].physicallyPlaying).toBe(true);
 manager.service(260);
 warn();
 expect(warnings()).toHaveLength(1);
 expect(warnings()[0].playTime).toBe(260);
 manager.service(261);
 expect(warnings()).toHaveLength(0);
 warn();
 expect(warnings()).toHaveLength(1);
});
