import {MIN_SECTOR,MAX_SECTOR,sector} from './sceneDirection';

const side=MAX_SECTOR-MIN_SECTOR+1;
const index=(x:number,y:number)=>x-MIN_SECTOR+(y-MIN_SECTOR)*side;

/** Upper bound on outdoor collision for each native 50 m sector. Empty and submerged sectors use
 * sea level. Round up so the table never understates a placement's height. */
export function exteriorHeights(){return new Uint16Array(side*side);}
export function includeExteriorBounds(heights:Uint16Array,minX:number,minY:number,maxX:number,maxY:number,top:number){
 if(top<=0)return;
 const height=Math.min(65535,Math.ceil(top));
 const left=Math.max(MIN_SECTOR,sector(minX)),right=Math.min(MAX_SECTOR,sector(maxX));
 const bottom=Math.max(MIN_SECTOR,sector(minY)),upper=Math.min(MAX_SECTOR,sector(maxY));
 for(let y=bottom;y<=upper;y++)for(let x=left;x<=right;x++){
  const cell=index(x,y);
  heights[cell]=Math.max(heights[cell],height);
 }
}
export function exteriorHeightAt(heights:Uint16Array,x:number,y:number){
 const sx=sector(x),sy=sector(y);
 if(sx<MIN_SECTOR||sx>MAX_SECTOR||sy<MIN_SECTOR||sy>MAX_SECTOR)return 0;
 const height=heights[index(sx,sy)];
 return height===65535?Infinity:height;
}
