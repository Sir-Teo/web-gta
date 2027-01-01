import {lowriderKeysFor} from './browser/lowriderInputs';
import {expect,test} from 'vitest';
import {danceControls} from '../src/input/danceControls';
import {ScmIntroRectangles,RECT_MONOCOLOR} from '../src/engine/ScmMessages';
import {placeBeatDisplay} from '../src/ui/touchBeatDisplay';

function dance(phase:number,partner=1027,result=5,latch=5,timer=0,stage=1){
 const locals=new DataView(new ArrayBuffer(34*4));
 for(const [index,value] of [[5,partner],[6,phase],[7,stage],[22,result],[23,latch],[33,timer]])locals.setInt32(index*4,value,true);
 return {name:'DANCE',locals};
}

const arrows=['RHYTHM_UP','RHYTHM_DOWN','RHYTHM_LEFT','RHYTHM_RIGHT'];
test('only DANCE owns the quit hold, and solo play waits for the script to allow it',()=>{
 expect(danceControls(undefined)).toBeUndefined();
 expect(danceControls({...dance(1),name:'LOWGAME'})).toBeUndefined();
 for(const phase of [0,2])expect(danceControls(dance(phase))?.actions).toEqual([]);
 expect(danceControls(dance(1))?.actions).toEqual([...arrows,'DANCE_HOLD']);
 expect(danceControls(dance(1,-1))?.actions).toEqual(arrows);
 expect(danceControls(dance(1,-1,8))?.actions).toContain('DANCE_HOLD');
});

test('the fill follows the script clock only during the hold and the same contact cannot select Back',()=>{
 const pressed=(ms:number)=>danceControls(dance(1,1027,8,99,ms))!;
 expect(pressed(400).hold).toBe(50);
 expect(pressed(825).hold).toBe(100);
 expect(danceControls(dance(1,1027,8,5,400))?.hold).toBe(0);
 expect(danceControls(dance(3,1027,8,5,810,0))?.actions).toEqual([]);
 expect(danceControls(dance(3,1027,8,99,830))?.actions).toEqual([]);
 expect(danceControls(dance(3))?.actions).toEqual(['DANCE_BACK','DANCE_QUIT']);
});

test('the ring, due arrow and flash align while future and past cues stay off the buttons',()=>{
 const display=new ScmIntroRectangles();
 display.loadDictionary('LD_BEAT');
 display.loadSprite(17,'CRING');display.loadSprite(18,'CHIT');display.loadSprite(9,'LEFT');
 for(const [id,ms,size] of [[17,0,64],[9,0,32],[18,0,64],[9,4500,32],[9,-800,32]]){
  display.pending.drawBeforeFade=true;
  display.drawSprite(id,265+(800+ms)*355/5300,390,size,size,[128,128,128,143]);
 }
 const boxes=display.rectangles.slice(0,display.count);
 placeBeatDisplay(boxes,display.spriteBindings,640,448);
 const [lane,ring,arrow,flash,future,past]=boxes;
 expect(lane).toMatchObject({type:RECT_MONOCOLOR,drawBeforeFade:true,textureId:-1});
 for(const b of [ring,arrow,flash]){
  expect((b.cornerA.x+b.cornerB.x)/2).toBeCloseTo(232);
  expect((b.cornerA.y+b.cornerB.y)/2).toBe(376);
  expect(b.colour[3]).toBe(143);
 }
 expect(arrow.colour[0]).toBeGreaterThan(arrow.colour[1]);
 expect(arrow.cornerB.x-arrow.cornerA.x).toBe(42);
 expect(ring.cornerB.x-ring.cornerA.x).toBe(54);
 expect(future.cornerB.x).toBeLessThan(488);
 expect((past.cornerA.x+past.cornerB.x)/2).toBeCloseTo(232-800*365/7000);
 expect(display.count).toBe(5);
 expect(display.rectangles[0].cornerA.y).toBe(358);
 expect(display.rectangles[1].colour).toEqual([128,128,128,143]);
});

test('similarly named sprites from another dictionary stay in place',()=>{
 const display=new ScmIntroRectangles();
 display.loadDictionary('OTHER');display.loadSprite(1,'LEFT');
 display.drawSprite(1,140,150,10,10,[255,255,255,255]);
 const boxes=display.rectangles.slice(0,1);
 placeBeatDisplay(boxes,display.spriteBindings,640,448);
 expect(boxes[0]).toBe(display.rectangles[0]);
});

test('a wide phone keeps repeated arrows separate and the timing ring aligned',()=>{
 const display=new ScmIntroRectangles();
 display.loadDictionary('LD_BEAT');display.loadSprite(1,'DOWN');display.loadSprite(17,'CRING');
 const centre=265+800*355/5300;
 display.drawSprite(17,centre,390,64,64,[128,128,128,255]);
 for(const x of [centre,centre+40])display.drawSprite(1,x,390,32,32,[128,128,128,255]);
 const boxes=display.rectangles.slice(0,display.count);
 placeBeatDisplay(boxes,display.spriteBindings,844,390);
 const [,ring,first,second]=boxes;
 expect(first.cornerB.x).toBeLessThan(second.cornerA.x);
 expect(first.cornerA.x+first.cornerB.x).toBeCloseTo(ring.cornerA.x+ring.cornerB.x);
 const width=(first.cornerB.x-first.cornerA.x)*844/640,height=(first.cornerB.y-first.cornerA.y)*390/448;
 expect(width/height).toBeCloseTo(42/40);
});

test('the lowrider diagonals share the lane with the four straight directions',()=>{
 const display=new ScmIntroRectangles();
 display.loadDictionary('LD_BEAT');
 for(const [i,name] of ['LEFT','RIGHT','UPR','DOWNL','UP','DOWN','UPL','DOWNR'].entries()){
  display.loadSprite(i+9,name);
  display.drawSprite(i+9,265+800*355/5300,390,32,32,[128,128,128,255]);
 }
 const boxes=display.rectangles.slice(0,display.count);
 placeBeatDisplay(boxes,display.spriteBindings,844,390);
 expect(boxes.map(b=>b.textureId)).toEqual([8,9,10,11,12,13,14,15]);
 for(const box of boxes){
  expect((box.cornerA.x+box.cornerB.x)/2).toBeCloseTo(232);
  expect((box.cornerA.y+box.cornerB.y)/2).toBeCloseTo(376);
 }
});

test('lowrider keyboard drags keep both diagonal axes and let go on a rest',()=>{
 expect(lowriderKeysFor(11)).toEqual(['Numpad6','Numpad8']);
 expect(lowriderKeysFor(15)).toEqual(['Numpad4','Numpad8']);
 expect(lowriderKeysFor(12)).toEqual(['Numpad4','Numpad2']);
 expect(lowriderKeysFor(16)).toEqual(['Numpad6','Numpad2']);
 expect(lowriderKeysFor(0)).toEqual([]);
});
