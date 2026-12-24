import {expect,test} from '@playwright/test';

test('window and document keys reach the game while text fields retain their keys',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/models.html');
 const state=await page.evaluate(async()=>{
  const path='/src/input/Input.ts',{Input}=await import(path);
  let pauses=0;
  const input=new Input(document.createElement('canvas'),()=>pauses++);
  const key=(target:EventTarget,code:string,type='keydown')=>
   target.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
  const field=document.createElement('textarea');
  document.body.append(field);
  try{
   const forwarded=key(window,'ArrowUp'),arrow=input.consume('ArrowUp');
   key(document,'ArrowUp','keyup');
   key(document,'Escape');
   const alt=key(window,'AltLeft','keyup');
   field.focus();
   const editable=key(field,'Space');
   key(field,'Escape');
   return {forwarded,arrow,pauses,alt,editable,skipped:input.consume('SceneSkip')};
  }finally{field.remove();input.dispose();}
 });
 expect(errors).toEqual([]);
 expect(state).toEqual({forwarded:false,arrow:true,pauses:1,alt:false,editable:true,skipped:false});
});
