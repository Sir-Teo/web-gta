import {expect,test,vi} from 'vitest';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {SpeechFaces} from '../src/ped/speechFaces';

test('FACTALK fades from its current weight and a replaced line cannot close its successor',()=>{
 let now=0;
 const faces=new SpeechFaces(()=>now,()=>.9),ped={};
 const at=(time:number)=>{now=time;return [...faces.poses()];};
 const stop=faces.start(ped);
 expect(at(0)).toEqual([]);
 expect(at(100)[0]).toMatchObject({ped,weight:.4,player:false});
 stop();
 expect(at(125)[0].weight).toBeCloseTo(.3);
 const finish=faces.start(ped);
 expect(at(150)[0].weight).toBeCloseTo(.4);
 stop();
 expect(at(500)[0].weight).toBe(1);
 expect(at(3100)[0].weight).toBe(1);
 finish();expect(at(3225)[0].weight).toBe(.5);
 expect(at(3350)).toEqual([]);expect(faces.active).toBe(false);
});

test('the same jaw pose and completion callback survive boarding and getting out mid-sentence',()=>{
 let now=0;
 const faces=new SpeechFaces(()=>now,()=>.9),ped={},seat={},returned={};
 const stop=faces.start(ped);
 now=125;
 const [before]=[...faces.poses()];
 faces.transfer(ped,seat);
 const [riding]=[...faces.poses()];
 expect(riding.ped).toBe(seat);
 expect(riding.seconds).toBe(before.seconds);
 expect(riding.weight).toBe(.5);
 now=300;stop();
 faces.transfer(seat,returned);
 now=425;
 const poses=[...faces.poses()];
 expect(poses).toHaveLength(1);
 expect(poses[0].ped).toBe(returned);
 expect(poses[0].weight).toBe(.5);
 now=550;
 expect([...faces.poses()]).toEqual([]);
 expect(faces.active).toBe(false);
});

test('task speed changes once per game frame even when redraws are irregular',()=>{
 let now=0;
 const random=vi.fn().mockReturnValueOnce(.39).mockReturnValueOnce(.6).mockReturnValue(.4);
 const faces=new SpeechFaces(()=>now,random);faces.start(undefined);
 now=30;expect([...faces.poses()][0].seconds).toBeCloseTo(.03);
 now=101;const [player]=faces.poses();
 expect(player.player).toBe(true);
 expect(player.seconds).toBeCloseTo(1/30+(.101-1/30)*2);
 expect(random).toHaveBeenCalledTimes(4);
 expect([...faces.poses()][0]).toEqual(player);
 expect(random).toHaveBeenCalledTimes(4);
});

test('loading and cancelled requests stay still, accepted voices animate until completion, mute or reset',async()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 loader.otherSound=async()=>({samples:new Float32Array(1000),sampleRate:22050,headroom:0,loopStart:-1});
 const engine=new NativeAudioEngine(loader,undefined,()=>0),ped={},at={x:1,y:2,z:3};
 engine.speechClock=()=>7000;
 const stopped:unknown[]=[],started:unknown[]=[];
 engine.startSpeechFace=key=>{started.push(key);return ()=>{stopped.push(key);};};
 const settle=()=>new Promise(r=>setTimeout(r,0));
 engine.scriptPedLine(5809,at,ped);engine.stopPedSpeech(ped);await settle();
 expect(started).toEqual([]);
 expect(engine.scriptSpeechContext(333,at,ped,1,false,true,'wmyammo')).toBe(0);
 expect(started).toEqual([]);await settle();
 expect(started).toEqual([ped]);expect(stopped).toEqual([]);
 engine.manager.service(33);engine.manager.service(133);
 expect(stopped).toEqual([ped]);
 expect(engine.scriptSpeechContext(353,at,undefined,0)).toBe(0);
 engine.scriptPedLine(5810,at,ped);await settle();
 expect(started).toEqual([ped,undefined,ped]);
 engine.stopPedSpeech();expect(stopped).toEqual([ped,undefined]);
 engine.reset();expect(stopped).toEqual([ped,undefined,ped]);
});
