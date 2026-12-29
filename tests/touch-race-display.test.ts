import {readFileSync} from 'node:fs';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {expect,test} from 'vitest';
import {ScmIntroText,ScmIntroRectangles,RECT_MONOCOLOR} from '../src/engine/ScmMessages';
import {hasRaceDisplay,placeRaceDisplay} from '../src/ui/touchRaceDisplay';

const font=new ScmIntroText();
function entry(key:string,number1=-1,number2=-1){
 return {line:{...font.defaults(),position:{x:582,y:356},key,number1,number2},text:key==='TIME'?'2:16':key};
}
const box=()=>({...ScmIntroRectangles.defaults(),type:RECT_MONOCOLOR,cornerA:{x:553,y:327},cornerB:{x:612,y:385}});

test('Dirt Track keeps all three racing rows clear of the pedals, without rewriting script text',()=>{
 const original=[entry('RACES32',3,6),entry('TH'),entry('NUMBER',12),entry('OUT_OF',12),entry('TIME',2,16)];
 const rectangles=Array.from({length:6},box);
 const before=structuredClone({original,rectangles});
 const extra=entry('EXTRA'),overlay={...box(),cornerA:{x:120,y:48}};
 for(const file of ['TouchDefaultPhoneWidescreen','TouchDefaultPhone3x2','TouchDefaultTabletWidescreen','TouchDefaultTablet4x3'] as const){
  const lines=[...original,extra],boxes=[...rectangles,overlay];
  placeRaceDisplay(lines,boxes,file,844,390);
  expect(lines.map(l=>l.text)).toEqual(['EXTRA','POSITION','12/12','LAP','3/6','TIME','2:16']);
  expect(boxes[0]).toBe(overlay);
  expect(boxes).toHaveLength(4);
  for(const r of boxes.slice(1)){
   expect(r.cornerA.x+r.cornerB.x).toBe(640);
   expect(r.cornerB.y).toBeLessThan(100);
  }
 }
 expect({original,rectangles}).toEqual(before);
});

test('a one-lap race omits the lap row and an unrelated panel remains untouched',()=>{
 const lines=[entry('ST'),entry('NUMBER',1),entry('OUT_OF',6)];
 const boxes=Array.from({length:3},box);
 placeRaceDisplay(lines,boxes,'TouchDefaultPhoneWidescreen',667,375);
 expect(lines.map(l=>l.text)).toEqual(['ST','NUMBER','OUT_OF']);
 lines.push(entry('TIME',2,16));
 placeRaceDisplay(lines,boxes,'TouchDefaultPhoneWidescreen',667,375);
 expect(lines.map(l=>l.text)).toEqual(['POSITION','1/6','TIME','2:16']);
 expect(boxes).toHaveLength(2);
});

test('the triathlon shows position and time in the touch racing widget',()=>{
 const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {runtime}=ScmRuntime.load(file);
 expect(hasRaceDisplay(runtime)).toBe(false);
 runtime.touchControls=true;runtime.loadAndLaunchMission(130);
 const t=runtime.active[0].thread;
 const slice=(start:number,end:number)=>{
  const saved=runtime.scriptSpace.slice(t.base+end,t.base+end+4);
  runtime.scriptSpace.set([1,0,4,0],t.base+end);
  t.ip=t.base+start;
  try{t.run(137000,180);}finally{runtime.scriptSpace.set(saved,t.base+end);}
 };
 slice(67,78);slice(103,107);slice(196,476); // TRIA name, text mode and panel coordinates.
 t.locals.setInt32(942*4,1,true);
 slice(3296,3303); // The first course has nine entrants.
 t.locals.setInt32(767*4,1000,true);
 slice(18612,19672);
 const {introText,introRectangles}=runtime.game;
 const lines=introText.lines.slice(0,introText.count).map(line=>({line,text:line.key==='TIME'?line.number1+':'+line.number2:line.key}));
 const boxes=introRectangles.rectangles.slice(0,introRectangles.count);
 expect(lines.map(l=>l.text)).toEqual(['ND','NUMBER','OUT_OF','2:16']);
 expect(boxes).toHaveLength(3);
 if(hasRaceDisplay(runtime))placeRaceDisplay(lines,boxes,'TouchDefaultPhoneWidescreen',844,390);
 expect(lines.map(l=>l.text)).toEqual(['POSITION','2/9','TIME','2:16']);
 expect(boxes).toHaveLength(2);
 expect(boxes[1].cornerB.y).toBeLessThan(100);
});
