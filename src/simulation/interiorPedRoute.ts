interface FloorPoint {x:number;y:number;z:number}

const GRID_STEP=.6;
const SEARCH_LIMIT=1024;
const NEIGHBOURS=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]] as const;
export const INTERIOR_ROUTE_POINT_RADIUS=.18;
/** Short outdoor detours and level rooms only need one support height per cell. */
export function needsFloorLayers(from:FloorPoint,to:FloorPoint,localLimit?:number){
 return localLimit===undefined&&Math.abs(from.y-to.y)>.5;
}

interface InteriorRouteWorld {
 floor(x:number,z:number,nearY:number):number|undefined;
 clear(from:FloorPoint,to:FloorPoint):boolean;
}
interface RouteCell {
 column:number;
 row:number;
 point:FloorPoint;
 previous?:RouteCell;
 cost:number;
 estimate:number;
}
const distance=(a:FloorPoint,b:FloorPoint)=>Math.hypot(a.x-b.x,a.z-b.z);

/** A local route for interiors without loaded path nodes. Probe just the cells reached by the search, using the
 * floor and the current collision scene so a path can take a doorway that the mission has just opened. */
export function planInteriorPedRoute(world:InteriorRouteWorld,from:FloorPoint,to:FloorPoint,localLimit?:number):FloorPoint[]|undefined{
 const direct=distance(from,to);
 const layered=needsFloorLayers(from,to,localLimit);
 if(!Number.isFinite(direct)||(!layered&&direct<=INTERIOR_ROUTE_POINT_RADIUS)||world.clear(from,to))return undefined;
 // Outdoor formation recovery runs during movement. Bound it to one coarse search.
 if(localLimit!==undefined)return searchGrid(world,from,to,GRID_STEP*2,localLimit,false,true)??undefined;
 // A long return through a switchback can explore both levels before finding
 // the far corridor. Doubling the step loses narrow stair landings, so give
 // these routes the combined fine and coarse search budget at full detail.
 const fine=searchGrid(world,from,to,GRID_STEP,layered?SEARCH_LIMIT*4:SEARCH_LIMIT,layered);
 // A route through several rooms can reach the fine-grid budget before finding the passage. Try a coarser grid
 // in that case, with the same floor and capsule sweeps on every edge.
 return fine===null&&!layered?searchGrid(world,from,to,GRID_STEP*2,SEARCH_LIMIT*2,false)??undefined:fine??undefined;
}

/** Null means the frontier was cut short. Undefined means it ran out of reachable cells. */
function searchGrid(world:InteriorRouteWorld,from:FloorPoint,to:FloorPoint,step:number,limit:number,layered:boolean,shortDetour=false):FloorPoint[]|null|undefined{
 // A switchback can visit the same column and row on several floors.
 // Keep the cheap single probe per cell on level routes and outdoor detours.
 const key=(column:number,row:number,y:number)=>layered?`${column}:${row}:${Math.round(y*10)}`:`${column}:${row}`;
 const first:RouteCell={column:0,row:0,point:from,cost:0,estimate:distance(from,to)};
 const cells=new Map<string,RouteCell|null>([[key(0,0,from.y),first]]),frontier=[first];
 for(let visited=0;frontier.length&&visited<limit;visited++){
  let best=0;
  for(let i=1;i<frontier.length;i++)if(frontier[i].estimate<frontier[best].estimate)best=i;
  const current=frontier[best],last=frontier.pop()!;
  if(best<frontier.length)frontier[best]=last;
  // Outdoor recovery often clears a fence after a few sideways steps.
  // Stop expanding once the remaining leg passes the same collision checks.
  // Limit long probes on dead ends. The initial direct leg already failed.
  const probe=shortDetour&&visited>0&&visited<=4;
  if(current!==first&&(probe||distance(current.point,to)<=step*1.5)&&world.clear(current.point,to)){
   const route=[to];
   for(let cell:RouteCell|undefined=current;cell?.previous;cell=cell.previous)route.push(cell.point);
   route.reverse();
   const points:FloorPoint[]=[];
   for(let start=from,index=0;index<route.length;){
    let end=route.length-(start===from?2:1);
    while(end>index&&!world.clear(start,route[end]))end--;
    start=route[end];points.push(start);index=end+1;
   }
   return points;
  }
  for(const [dx,dz] of NEIGHBOURS){
   const column=current.column+dx,row=current.row+dz;
   const x=from.x+column*step,z=from.z+row*step;
   const level=layered?world.floor(x,z,current.point.y):current.point.y;
   if(level===undefined)continue;
   const id=key(column,row,level),cost=current.cost+(dx&&dz?step*Math.SQRT2:step);
   let cell=cells.get(id);
   if(cell===null||cell&&cell.cost<=cost)continue;
   if(!cell){
    const y=layered?level:world.floor(x,z,level);
    if(y===undefined){cells.set(id,null);continue;}
    cell={column,row,point:{x,y,z},cost:Infinity,estimate:Infinity};cells.set(id,cell);
   }
   if(!world.clear(current.point,cell.point))continue;
   // A consistent distance estimate means an expanded cell will never improve. Only open cells can be updated.
   if(cell.cost===Infinity)frontier.push(cell);
   cell.previous=current;cell.cost=cost;cell.estimate=cost+distance(cell.point,to);
  }
 }
 return frontier.length?null:undefined;
}
