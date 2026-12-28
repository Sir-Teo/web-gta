import {RECT_MONOCOLOR,RECT_TEXTURED,type ScmIntroRectangle} from '../engine/ScmMessages';
import type {PortLayoutFile} from '../input/TouchControls';

// The four Android 2.11.311 touchdefault*.cfg entries for WIDGET_POSITION_TATTOO_PREVIEW.
const preview:Record<PortLayoutFile,readonly [number,number,number,number]>={
 TouchDefaultPhone3x2:[580,190,120,105],
 TouchDefaultPhoneWidescreen:[625,190,120,105],
 TouchDefaultTablet4x3:[545,170,100,90],
 TouchDefaultTabletWidescreen:[615,190,120,105],
};

/** tattoo.scm +13299 reads widget 188 and draws a black rectangle four units
 * larger than the fully opaque sprite. Keep the frame inside the browser
 * viewport and limit horizontal stretch on extra-wide screens. */
export function placeTattooPreview(rectangles:ScmIntroRectangle[],file:PortLayoutFile,width:number,height:number){
 const index=rectangles.findIndex(r=>r.type===RECT_TEXTURED&&r.textureId===0);
 if(index<1||rectangles[index-1].type!==RECT_MONOCOLOR||width<=0||height<=0)return;
 const [anchor,y,w,h]=preview[file];
 const scale=Math.min(1,640*height/(448*width)),x=Math.min(anchor,640-(w/2+14)*scale);
 const box=(r:ScmIntroRectangle,padding:number):ScmIntroRectangle=>{
  const dx=(w/2+padding)*scale,dy=h/2+padding;
  return {...r,cornerA:{x:x-dx,y:y-dy},cornerB:{x:x+dx,y:y+dy},colour:[r.colour[0],r.colour[1],r.colour[2],255]};
 };
 // The draw pass owns this array, but its input records belong to the VM.
 rectangles[index-1]=box(rectangles[index-1],2);
 rectangles[index]=box(rectangles[index],0);
}
