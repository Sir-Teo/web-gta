// Shared by the staged Playwright delivery checks and the campaign replay.
// This function runs in the page. Keep its control helpers self-contained.
export async function loadRyderCargo({full, route, campaign=false}: {full:boolean;route:number[];campaign?:boolean}){
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=campaign?r.active.find((a:any)=>a.thread.name==='RYDER2')?.thread:g.ryderDelivery.t;
  if(!t)throw Error('Missing RYDER2 script');
  const van=t.locals.getInt32(95*4,true),fork=t.locals.getInt32(99*4,true);
  const local=(i:number)=>t.locals.getInt32(i*4,true),objects=r.game.objects;
  const loader=m.vehicles.entity(fork),body=loader.body,truck=w.vehicleMatrix(van);
  const offset=(axis:'x'|'y'|'z')=>truck.position[axis]-2.61*truck.forward[axis]+1.04*truck.up[axis];
  const target={x:offset('x'),y:offset('y'),z:offset('z')};
  const collision=objects.at(local(93)).model;
  const originals=route.map(slot=>{
   const id=local(slot);
   return {slot,id,position:{...objects.at(id).position}};
  });
  let box=originals[0].id,load=objects.at(box),carryingAt:number|undefined;
  const sample=()=>{
   const p=body.translation(),u=body.linvel();
   return {x:p.x,y:-p.z,heading:w.vehicleHeading(fork),speed:Math.hypot(u.x,u.z),yaw:body.angvel().y,
    lift:loader.movingComponentOffset(),crate:{...load.position},attached:objects.exists(box)&&w.objectIsAttached(box),
    loaded:local(127),cutaway:local(271)};
  };
  type State=ReturnType<typeof sample>;
  // Synthetic touch pointers use the same visible controls as the CDP drive.
  // Dispatch in this frame so the approach to a crate can stop within one step.
  const buttons:Record<string,string>={KeyW:'Gas',KeyS:'Brake',KeyA:'Steer left',KeyD:'Steer right',Space:'H-brake',Numpad2:'Lift',Numpad8:'Lift'};
  const pointers=new Map<string,()=>void>();
  const touchDown=(code:string)=>{
   const el=document.querySelector<HTMLButtonElement>('.touch-controls button[aria-label="'+buttons[code]+'"]');
   if(!el)throw Error('Missing '+buttons[code]);
   const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
   if(!b.width||!el.contains(document.elementFromPoint(x,y)))throw Error('Blocked '+buttons[code]);
   const pointerId=100+Object.keys(buttons).indexOf(code);
   const dispatch=(type:string,dy=0)=>el.dispatchEvent(new PointerEvent(type,{pointerId,pointerType:'touch',clientX:x,clientY:y+dy,bubbles:true,cancelable:true}));
   dispatch('pointerdown');
   pointers.set(code,()=>dispatch('pointerup'));
   if(buttons[code]==='Lift')dispatch('pointermove',code==='Numpad2'?b.width:-b.width);
  };
  const keys=new Set<string>();
  const press=(...codes:(string|undefined)[])=>{
   const wanted=new Set(codes.filter((code):code is string=>!!code));
   for(const code of new Set([...keys,...wanted])){
    const down=wanted.has(code);
    if(keys.has(code)===down)continue;
    if(campaign){
     if(down)touchDown(code);
     else{pointers.get(code)?.();pointers.delete(code);}
    }else document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
    if(down)keys.add(code);else keys.delete(code);
   }
  };
  const until=async(label:string,done:(s:State)=>boolean,ms=campaign?8000:full?5000:6000)=>{
   const end=g.gameTimeMs()+ms;
   for(;;){
    const state=sample();
    if(carryingAt===state.loaded&&!state.attached)throw Error('Lost crate '+box+' while '+label+' '+JSON.stringify(state));
    if(done(state)){
     if(campaign)console.log('cargo',label,state.x.toFixed(2),state.y.toFixed(2),state.loaded,w.pedHealth(r.globals.getInt32(528,true)));
     return;
    }
    await new Promise(requestAnimationFrame);
    if(g.gameTimeMs()>end)throw Error(label+' for crate '+box+': '+JSON.stringify(sample()));
   }
  };
  const stop=async()=>{
   press('Space');
   await until('braking',s=>s.speed<(full?.12:.17));
  };
  // Steer toward a point in native XY, compensating for the current yaw rate.
  const direction=(error:number,threshold:number)=>error>threshold?'KeyA':error< -threshold?'KeyD':undefined;
  const aim=(s:State,x:number,y:number,stack=false)=>{
   const dest=Math.atan2(s.x-x,y-s.y)*180/Math.PI;
   return direction((dest-s.heading+540)%360-180-s.yaw*(stack?10:9),stack?3:2);
  };
  const backAim=(s:State,x:number,y:number)=>{
   const dest=Math.atan2(x-s.x,s.y-y)*180/Math.PI;
   return direction(-((dest-s.heading+540)%360-180-s.yaw*12),2);
  };
  const raise=async(height:number,retry=false)=>{
   press('Space','Numpad2');
   await until('lifting',s=>s.lift>height);
   const lifted=sample();
   if(!lifted.attached){
    if(retry)return lifted;
    throw Error('Load missed the forks '+JSON.stringify(lifted));
   }
   carryingAt=lifted.loaded;
   return lifted;
  };
  const turnInAisle=async()=>{
   press('KeyW','KeyA');await until('turning north',s=>s.heading>330||s.heading<60);await stop();
   // A diagonal pickup backs closer to the south wall. Leave three metres
   // for the reversing arc before steering the counterweight toward it.
   if(sample().y< -2417.8){
    press('KeyW');await until('clearing the south wall',s=>s.y>= -2417.55);await stop();
   }
   press('KeyS','KeyD');await until('turning west',s=>s.heading<120&&s.heading>23);await stop();
  };
  // Take the first outdoor box in the staged route around the corner and turn in the warehouse aisle.
  const firstOutdoor=async()=>{
   press('KeyW');await until('inserting forks',s=>s.crate.x-s.x<2.35);await stop();
   const lifted=await raise(.98);
   press('KeyW');await until('clearing the stack',s=>s.x>2766.35);
   press('KeyD','KeyW');await until('turning south',s=>s.heading<211);await stop();
   await until('passing the corner',s=>{
    press('KeyW',aim(s,2773,-2415.3));
    return s.y< -2411.4;
   });
   press('KeyA','KeyW');await until('turning east',s=>s.heading>246);await stop();
   await until('entering the aisle',s=>{
    press('KeyW',aim(s,2789,-2417.15));
    return s.x>2785.8;
   },8000);
   await stop();
   await turnInAisle();
   return lifted;
  };
  // Approach the outdoor boxes from the east and reverse back into the aisle.
  const fromEast=async()=>{
   press('KeyS','Numpad8');await until('clearing van',s=>s.x>2776.25);await stop();
   press('Space','Numpad8');await until('lowering',s=>!s.lift);
   press('KeyW','KeyD');await until('turning north',s=>s.heading<23||s.heading>300);await stop();
   await until('north road',s=>{
    press(s.speed>6?'Space':'KeyW',aim(s,2772.3,s.crate.y));
    return s.y>s.crate.y-4.96;
   });
   press('KeyW','KeyA');await until('turning west',s=>s.heading>60&&s.heading<130);await stop();
   const collect=async(retry:boolean)=>{
    await until('approaching outside crate',s=>{
     press(s.speed>4?'Space':'KeyW',aim(s,s.crate.x,s.crate.y));
     return s.x<s.crate.x+2.15+s.speed*s.speed/50;
    });
    await stop();
    return raise(.98,retry);
   };
   let lifted=await collect(campaign);
   if(!lifted.attached){
    // A diagonal approach can put both tines beside the box. Back
    // straight down its row, lower the empty forks and try once more.
    await until('realigning',s=>{
     press(s.speed>4?'Space':'KeyS','Numpad8',backAim(s,s.crate.x+6,s.crate.y));
     return s.x>s.crate.x+5.85;
    });
    await stop();
    press('Space','Numpad8');await until('lowering',s=>!s.lift);
    lifted=await collect(false);
   }
   press();
   press('KeyS');await until('reversing',s=>s.x>2767.65);
   press('KeyS','KeyA');
   await until('turning back',s=>{
    press(s.speed>6.1?'Space':'KeyS','KeyA');
    return s.heading<24||s.heading>310;
   });
   await stop();
   // A wider arc on the southern box can put the counterweight against
   // the warehouse corner. Pull forward to straighten before backing up.
   let retried=false;
   while(campaign&&sample().y> -2407){
    const since=g.gameTimeMs();
    await until('approaching corner',s=>{
     press(s.speed>6?'Space':'KeyS',backAim(s,2773.2,-2417));
     return s.y< -2407||(s.speed<.3&&g.gameTimeMs()-since>1100);
    });
    if(sample().y<= -2407)break;
    if(retried)throw Error('Blocked at the warehouse corner');
    retried=true;
    press('KeyW','KeyD');await until('straightening',s=>s.heading>343||s.heading<6,2000);await stop();
    press('KeyS');await until('clearing corner',s=>s.x<2772.75||s.y< -2406,2700);
   }
   await until('reversing along road',s=>{
    press(s.speed>6?'Space':'KeyS',backAim(s,2773.2,-2417));
    return s.y< -2414.1;
   });
   press('KeyS','KeyD');await until('reversing into aisle',s=>s.heading>59&&s.heading<145);await stop();
   await until('making room to turn',s=>{
    press('KeyS',backAim(s,2785,-2417.24));
    return s.x>2783.5;
   });
   await stop();
   return lifted;
  };
  const warehouse=async(first:boolean)=>{
   if(first){
    // The campaign starts further from the stack than the short test.
    press('KeyW');await until('inserting forks',s=>s.crate.x-s.x<(campaign?2.22+s.speed*s.speed/50:2.84));
   }else{
    press('KeyS','Numpad8');await until('leaving van',s=>s.x>2780);await stop();
    press('Space','Numpad8');await until('lowering',s=>!s.lift);
    press('KeyS','KeyD');await until('turning south',s=>s.heading>151);await stop();
    await until('returning to stack',s=>{
     const dx=s.crate.x-s.x;
     press(dx>6||s.speed<4?'KeyW':'Space',dx<4.5?undefined:aim(s,s.crate.x,s.crate.y,true));
     return dx<2.21+s.speed*s.speed/50;
    },9000);
   }
   await stop();
   const lifted=await raise(.97);
   press('KeyS');await until('backing clear',s=>s.x<2790);await stop();
   await turnInAisle();
   return lifted;
  };
  try{
   const delivered=[];
   for(const [i,original] of originals.entries()){
    const {slot,id}=original;
    box=local(slot);load=objects.at(box);
    const before=sample();
    if(!w.pedIsSittingInCar(1,fork)||before.attached||box!==id)throw Error('Unexpected starting state for slot '+slot);
    const lifted=await (slot===75&&!campaign?firstOutdoor():slot===82||slot===75?fromEast():warehouse(i===0));
    const turn=sample();
    if(!turn.attached)throw Error('Lost crate on turn '+slot);
    let inRange=false;
    await until('van loading',s=>{
     if(s.loaded>i)return true;
     const {x,y,z}=s.crate;
     if(Math.abs(x-target.x)<.71&&Math.abs(y-target.y)<1&&Math.abs(z-target.z)<1.12)inRange=true;
     const straight=full?s.x<2774:s.x<target.x+3.3;
     press('KeyW',straight?undefined:aim(s,target.x,target.y,!full));
     return false;
    },full?10000:9000);
    carryingAt=undefined;
    const count=local(127),index=local(272),removed=!objects.exists(box);
    if(!inRange||index!==slot-62||!removed||count!==i+1)throw Error('Unexpected acceptance for slot '+slot+' '+JSON.stringify(sample()));
    const accepted=sample();
    press();
    await until('end of loading cutaway',s=>s.cutaway===0&&m.playerControl,campaign?30000:6000);
    delivered.push({original,before,lifted,turn,accepted,inRange,count,index,removed,
     freed:!g.scriptObjectViews().bodyOf(box),seated:w.pedIsSittingInCar(1,fork)});
   }
   if(full&&!campaign)await until('six-crate completion',()=>local(35)===99);
   return {delivered,collision,target,count:local(127),step:local(35),required:local(200),faults:g.state().subsystemFaults};
  }finally{press();}
}
