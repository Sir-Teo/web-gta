import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {expect,test} from 'vitest';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import voices from '../src/audio/native/swatVoices.json';

test('SWAT rope context 177 preserves the four assigned voices and all 32 Android recordings',()=>{
 expect(voices.models).toEqual({swat:[407,408,409,410]});
 expect(voices.repeats).toEqual({177:7000});
 expect(voices.ranges).toEqual({407:{177:[29,35]},408:{177:[18,27]},409:{177:[13,21]},410:{177:[10,15]}});
 const path='public/play/audio/swat/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+'swat.json','utf8'));
 expect(manifest.firstBank).toBe(365);
 expect(manifest.banks.map(bank=>bank.id)).toEqual(voices.models.swat);
 expect(readdirSync(path).sort()).toEqual([...voices.models.swat.map(id=>`bank-${id}.bin`),'swat.json']);
 const ranges:Record<number,{177:number[]}>=voices.ranges;
 const recordings=createHash('sha256');
 let count=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path),[first,last]=ranges[bank.id][177];
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  expect(bank.sounds).toBe(last-first+1);
  expect(bytes.readUInt16LE()).toBe(bank.sounds);
  let size=2+8*bank.sounds;
  for(let sound=first;sound<=last;sound++){
   const clip=scriptSpeechMp3(bytes,sound-first)!;
   recordings.update(clip);
   size+=clip.byteLength;
   count++;
  }
  expect(bytes.length).toBe(size);
 }
 expect(count).toBe(32);
 // Original spc_ea.osw MP3s in ascending native bank and sample order.
 expect(recordings.digest('hex')).toBe('04b4e64937749453b61ccb18b1cf0199b2d62a9bad4ce98ca0a0b040ac237840');
});
