import {expect,type Page} from '@playwright/test';

export const resumeRecord=(page:Page)=>page.evaluate(()=>localStorage.getItem('web-gta.progress.v1.slot9'));

/** Walking through an entrance already created a silent checkpoint. Return
 * its original bytes so a rejected interaction can prove no overwrite. */
export async function doorCheckpoint(page:Page,door:string){
 const {area,stack,name}=await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits();
  return {area:g.state().lighting.area,stack:e.stack.map((d:any)=>d.index),name:e.enteredBy?.name};
 });
 expect(name).toBe(door);
 expect(area).toBeGreaterThan(0);
 expect(stack.length).toBeGreaterThan(0);
 const record=await resumeRecord(page);
 if(!record)throw new Error('Missing entrance checkpoint for '+door);
 const {quick,savedLocation}=JSON.parse(record);
 expect(quick).toMatchObject({kind:2,script:'ENEX',silent:true});
 expect(savedLocation.area).toBe(area);
 expect(savedLocation.enexStack).toEqual(stack);
 return record;
}
