import type {ScmRuntime} from '../engine/ScmRuntime';
import type {PortLayoutFile} from '../input/TouchControls';
import {RECT_MONOCOLOR,type ScmIntroRectangle,type ScmIntroTextLine} from '../engine/ScmMessages';

type Row={line:ScmIntroTextLine;text:string};
// Android 2.11.311 WIDGET_POSITION_RACING, centered at 320 in each default layout.
const layout:Record<PortLayoutFile,readonly [number,number]>={
 TouchDefaultPhone3x2:[63,80],TouchDefaultPhoneWidescreen:[58,60],
 TouchDefaultTablet4x3:[58,80],TouchDefaultTabletWidescreen:[58,60],
};

// Android 2.11.311 shows widget 177 in CPRACE +18826, MTBIKER +12000 and TRIA +18624.
export function hasRaceDisplay(runtime:Pick<ScmRuntime,'hasNamedThread'>|undefined){
 return !!runtime&&(runtime.hasNamedThread('CPRACE')||runtime.hasNamedThread('MTBIKER')||runtime.hasNamedThread('TRIA'));
}

/** CWidgetRacing::Draw shows
 * position, lap (for a circuit) and time. Replace only the desktop panel
 * in the render copy, leaving script commands and other overlays intact. */
export function placeRaceDisplay(lines:Row[],rectangles:ScmIntroRectangle[],file:PortLayoutFile,width:number,height:number){
 const panel=lines.filter(({line:l})=>l.position.x>540&&l.position.y>300);
 const find=(key:string)=>panel.find(({line})=>line.key===key);
 const rank=find('NUMBER'),count=find('OUT_OF'),lap=find('RACES32'),time=find('TIME_0')??find('TIME');
 if(!rank||!count||!time||width<=0||height<=0)return;
 const boxes=rectangles.filter(r=>r.type===RECT_MONOCOLOR&&r.cornerA.x>540&&r.cornerA.y>300);
 if(boxes.length!==(lap?6:3))return;
 const rows=[['POSITION',rank.line.number1+'/'+count.line.number1]];
 if(lap)rows.push(['LAP',lap.line.number1+'/'+lap.line.number2]);
 rows.push(['TIME',time.text]);
 const [center,half]=layout[file],aspect=Math.min(1,640*height/(448*width));
 const top=center-35,step=70/3,left=320-half,right=320+half;
 const style=rank.line,scale={x:Math.min(.6*aspect,half/160),y:2.3};
 for(const r of boxes)rectangles.splice(rectangles.indexOf(r),1);
 for(const l of panel)if(l===rank||l===count||l===time||l===lap||['ST','ND','RD','TH'].includes(l.line.key))lines.splice(lines.indexOf(l),1);
 rows.forEach(([label,value],index)=>{
  const y=top+index*step;
  rectangles.push({...boxes[0],cornerA:{x:left,y},cornerB:{x:right,y:y+step-1},colour:[0,0,0,145]});
  const add=(text:string,x:number,rightJustify:boolean)=>lines.push({text,line:{...style,
   position:{x,y:y-1},scale,colour:[255,255,255,255],dropShadow:1,centred:false,justify:false,rightJustify,wrapX:right}});
  add(label,left+6*aspect,false);add(value,right-6*aspect,true);
 });
}
