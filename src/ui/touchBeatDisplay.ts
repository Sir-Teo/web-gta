import {RECT_MONOCOLOR,RECT_TEXTURED,type ScmIntroRectangle,type ScmSpriteBinding} from '../engine/ScmMessages';

// BDISPLY, MAIN +118426 (PC) and +127167 (Android). Preserve the PC
// cue times, including the moving hit flash, in the phone's shorter lane.
const target=265+355*800/5300,scale=(365/7000)/(355/5300);
const arrows:Record<string,[number,number,number]>={
 up:[255,224,52],down:[75,146,255],left:[255,85,75],right:[86,238,95],
 upr:[255,255,255],upl:[255,255,255],downr:[255,255,255],downl:[255,255,255]
};
export function placeBeatDisplay(boxes:ScmIntroRectangle[],sprites:readonly (ScmSpriteBinding|undefined)[],width:number,height:number){
 if(width<=0||height<=0)return;
 // A wider screen gives more space between cue centres. Stretching
 // the art by the same amount makes successive directions overlap.
 const aspect=Math.min(1,640*height/(448*width));
 let lane=-1;
 for(const [i,box] of boxes.entries()){
  const binding=sprites[box.textureId];
  if(box.type!==RECT_TEXTURED||binding?.dictionary!=='ld_beat')continue;
  const ring=binding.name==='cring',flash=binding.name==='chit';
  const colour=arrows[binding.name];
  if(!ring&&!flash&&!colour)continue;
  if(ring)lane=i;
  const x=232+((box.cornerA.x+box.cornerB.x)/2-target)*scale;
  const w=(colour?21:27)*aspect,h=colour?20:25;
  boxes[i]={...box,cornerA:{x:x-w,y:376-h},cornerB:{x:x+w,y:376+h},
   colour:colour?[...colour,box.colour[3]]:[255,255,255,box.colour[3]]};
 }
 // The PC dictionary lacks DANCE_BG. Use a dark scrim at its bounds.
 if(lane>=0)boxes.splice(lane,0,{...boxes[lane],type:RECT_MONOCOLOR,textureId:-1,
  cornerA:{x:10,y:337},cornerB:{x:454,y:425},colour:[9,10,15,152]});
}
