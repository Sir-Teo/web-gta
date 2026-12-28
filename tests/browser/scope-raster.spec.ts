import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// Android CHud::DrawCrossHairs sizes each quarter from the shorter screen
// dimension. Mode 7 alone draws black rectangles behind the perimeter.
test('sniper mask, camera and launcher sights keep square quarters on wide and tall screens',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 for(const [id,mode] of [[34,'sniper'],[43,'camera'],[35,'rocket'],[36,'rocketHs']] as const){
  await page.keyboard.press('Backquote');
  await page.locator(`[data-weapon="${id}"]`).click();
  await page.waitForFunction(id=>{
   const g=(window as any).__game,w=g.weapons();
   return w.ready&&w.inventory.selected===id&&g.sim.player.grounded&&!g.state().terrainHold;
  },id);
  await page.mouse.down({button:'right'});
  await page.waitForFunction(mode=>{
   const v=(window as any).__game.render();
   return v.firstPersonReady&&v.firstPerson===mode;
  },mode);
  const rocket=id===35||id===36;
  const sight=page.locator(rocket?'.weapon-crosshair.native-rocket':'.weapon-crosshair.native-scope');
  await expect(sight).toBeVisible();
  for(const [width,height] of [[1440,900],[844,390],[390,844]]){
   await page.setViewportSize({width,height});
   const layout=await sight.evaluate(el=>{
    const {x,y,width,height}=el.getBoundingClientRect();
    const tiles=[...el.querySelectorAll('i')].map(i=>{
     const {x,y,width,height}=i.getBoundingClientRect();
     return {x,y,width,height};
    });
    return {x,y,width,height,tiles,mask:getComputedStyle(el,'::before').boxShadow};
   });
   const side=Math.min(width,height)*(rocket?.04:id===34?.4:.275);
   const gapX=rocket?40*width/640:0,gapY=rocket?40*height/448:0;
   expect(layout.tiles).toHaveLength(4);
   for(const [i,tile] of layout.tiles.entries()){
    expect(tile.width).toBeCloseTo(side,1);
    expect(tile.height).toBeCloseTo(side,1);
    expect(tile.x).toBeCloseTo(width/2+(i%2?gapX/2:-side-gapX/2),1);
    expect(tile.y).toBeCloseTo(height/2+(i>=2?gapY/2:-side-gapY/2),1);
   }
   expect(layout.mask!=='none').toBe(id===34);
   if(id===34||width===844){
    const png=await page.screenshot({path:info.outputPath(`${mode}-${width}.png`)});
    if(id!==34)continue;
    const pixels=await page.evaluate(async({image,width,height,side})=>{
     const frame=new Image();frame.src='data:image/png;base64,'+image;await frame.decode();
     const c=document.createElement('canvas');
     c.width=width;c.height=height;
     const ctx=c.getContext('2d')!;ctx.drawImage(frame,0,0,width,height);
     return [[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>
      Array.from(ctx.getImageData(width/2+dx*(side+7),height/2+dy*(side+7),1,1).data));
    },{image:png.toString('base64'),width,height,side});
    for(const pixel of pixels)expect(pixel).toEqual([0,0,0,255]);
   }
  }
  await page.mouse.up({button:'right'});
  await expect(sight).toBeHidden();
  await page.setViewportSize({width:1440,height:900});
 }
 expect(errors).toEqual([]);
});
