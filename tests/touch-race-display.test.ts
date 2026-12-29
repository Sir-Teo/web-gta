import {expect,test} from 'vitest';
import {ScmIntroText,ScmIntroRectangles,RECT_MONOCOLOR} from '../src/engine/ScmMessages';
import {placeRaceDisplay} from '../src/ui/touchRaceDisplay';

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
