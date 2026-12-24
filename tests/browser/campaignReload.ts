import {expect,type Page} from '@playwright/test';

/** Use the save menu opened by the script. Host-owned stats such as the city
 * unlock live outside the campaign script snapshot. Resume both together. */
export async function resumeScriptSave(page:Page,legacyPlacement=false){
 const menu=page.getByRole('dialog',{name:'Save game'});
 await menu.getByRole('button',{name:'Save checkpoint'}).click({timeout:10000});
 await expect(menu).toBeHidden();
 const stored=await page.evaluate(legacy=>{
  const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!),story=slot.savedLocation.campaign;
  if(!story)throw Error('Expected a full campaign save');
  if(legacy){delete story.iplGroups;localStorage.setItem(key,JSON.stringify(slot));}
  return {city:slot.cityUnlocked,placements:story.iplGroups};
 },legacyPlacement);
 await page.reload();
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>!!(window as any).__game?.missionForProfiling()?.snapshot().started,undefined,{timeout:60000});
 return stored;
}
