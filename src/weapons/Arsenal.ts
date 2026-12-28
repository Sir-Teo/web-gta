import {WEAPONS} from './catalog';
import {Vector3,type Camera} from 'three';
import type {WeaponSystem} from './WeaponSystem';
export class Arsenal {
 readonly element=document.createElement('section');
 readonly readout=document.createElement('div');
 readonly crosshair=document.createElement('div');
 private readonly flightTarget=document.createElement('div');
 private readonly projected=new Vector3();
 flightSprites:Record<string,string>={};
 open=false;
 onToggle?:(open:boolean)=>void;
 onSelect?:(id:number)=>void;
 constructor(container:HTMLElement,private weapons:WeaponSystem){
  this.readout.className='weapon-readout';this.readout.setAttribute('aria-label','Equipped weapon');this.crosshair.className='weapon-crosshair';this.crosshair.hidden=true;
  // CHud::DrawCrossHairs draws a first-person crosshair raster four times, mirrored into each quarter.
  for(let i=0;i<4;i++)this.crosshair.append(document.createElement('i'));
  // CHud::Draw draws the crosshairs before the rest of the HUD, which covers them.
  this.flightTarget.className='flight-target';this.flightTarget.hidden=true;
  container.prepend(this.crosshair,this.flightTarget);container.append(this.readout);
  if(import.meta.env.DEV)this.mountMenu(container);
 }
 private mountMenu(container:HTMLElement){
  if(!import.meta.env.DEV)return;
  const weapons=this.weapons;
  this.element.className='arsenal';this.element.hidden=true;this.element.setAttribute('aria-label','Arsenal');
  this.element.innerHTML='<header><div><small>LOADOUT</small><h2>Arsenal</h2><p>All weapons unlocked · Select to equip</p></div><button class="arsenal-close">Close <kbd>[Esc]</kbd></button></header><div class="arsenal-actions"><input type="search" placeholder="Find a weapon…" aria-label="Find a weapon"><button class="refill-ammo">Refill ammunition</button></div><div class="arsenal-grid"></div><p class="arsenal-help">Right mouse: aim · Left mouse / Ctrl: fire or use · R: melee · Wheel: switch weapons, or zoom a scope</p>';
  const grid=this.element.querySelector('.arsenal-grid')!;
  for(const group of [...new Set(WEAPONS.map(w=>w.group))]){const section=document.createElement('section');section.innerHTML=`<h3>${group}</h3>`;for(const w of WEAPONS.filter(w=>w.group===group)){const button=document.createElement('button');button.dataset.weapon=String(w.id);button.textContent=w.name;button.onclick=()=>{
   const inventory=weapons.inventory;
   if(!inventory.owned.has(w.id)){
    const clip=inventory.magazine(w.id),reserve=inventory.reloadable(w.id)?Math.max(clip*8,24):0;
    inventory.give(w.id,Math.max(1,clip+reserve),false);
   }
   inventory.select(w.id);this.onSelect?.(w.id);this.toggle(false);
  };section.append(button);}grid.append(section);}
  // Escape closes; Tab and Shift+Tab move through the controls and wrap round inside the open arsenal.
  this.element.addEventListener('keydown',e=>{
   if(e.code==='Escape'){e.preventDefault();e.stopPropagation();this.toggle(false);return;}
   if(e.code!=='Tab')return;e.stopPropagation();
   const controls=[...this.element.querySelectorAll<HTMLElement>('button,input')].filter(c=>!c.hidden&&!(c.closest('[hidden]')));
   const at=controls.indexOf(document.activeElement as HTMLElement),first=controls[0],last=controls[controls.length-1];
   if(e.shiftKey&&(at<=0)){e.preventDefault();last?.focus();}else if(!e.shiftKey&&(at<0||at===controls.length-1)){e.preventDefault();first?.focus();}
  });
  this.element.querySelector('.arsenal-close')!.addEventListener('click',()=>this.toggle(false));
  this.element.querySelector('.refill-ammo')!.addEventListener('click',()=>{weapons.inventory.refill();this.update();});
  // A search hides the weapons that do not match, the groups left with none, and says so when nothing matches.
  const empty=document.createElement('p');empty.className='arsenal-empty';empty.textContent='No weapons found.';empty.hidden=true;grid.after(empty);
  this.element.querySelector('input')!.addEventListener('input',e=>{
   const query=(e.target as HTMLInputElement).value.trim().toLowerCase();let shown=0;
   for(const section of grid.querySelectorAll<HTMLElement>(':scope > section')){
    let any=false;for(const button of section.querySelectorAll<HTMLButtonElement>('[data-weapon]')){button.hidden=!button.textContent!.toLowerCase().includes(query);if(!button.hidden){any=true;shown++;}}
    section.hidden=!any;
   }
   empty.hidden=shown>0;
  });
  container.append(this.element);
 }
 /** Opening puts the keyboard in the search field; on a touch screen that would raise the on-screen keyboard over
  * the list, so the close button takes the focus instead (Escape still closes). */
 toggle(open=!this.open){if(!import.meta.env.DEV)return;this.open=open;this.element.hidden=!open;this.onToggle?.(open);this.update();if(open)this.element.querySelector<HTMLElement>(document.documentElement.classList.contains('touch')?'.arsenal-close':'input')!.focus();else (document.querySelector('canvas.world') as HTMLCanvasElement)?.focus();}
 /** hud.txd's siteM16 and siterocket as image URLs, once loaded. */
 hudSprites:Record<string,string>={};
 /** CWeaponEffects::MarkTarget in flight follows the chosen vehicle in screen space. */
 updateFlightTarget(camera:Camera){
  const el=this.flightTarget,mark=this.weapons.aircraftLock;
  if(!mark||this.open){el.hidden=true;return;}
  const p=this.projected.copy(mark.point).project(camera);
  el.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1;
  if(el.hidden)return;
  el.style.left=(p.x+1)*50+'%';el.style.top=(1-p.y)*50+'%';
  el.classList.toggle('locked',mark.locked);
  const {lockon,lockonFire}=this.flightSprites;
  if(lockon&&lockonFire&&!el.classList.contains('textured')){
   el.style.setProperty('--frame',`url("${lockon}")`);
   el.style.setProperty('--sight',`url("${lockonFire}")`);
   el.classList.add('textured');
  }
 }
 /** What update() last wrote, so a frame that changes nothing writes nothing to the document. */
 private pressedId?:number;private shownRadius?:number;
 update(error?:string,scope?:string,passengerAim=false){
  // Read only what the HUD shows: the full weapon snapshot (projectiles, shots, fires) is for the dev API, not every frame.
  const w=this.weapons.inventory.weapon;
  // The original HUD has no weapon name, skill or state line; CHud::DrawAmmo draws the ammo under the icon.
  // Only a failed weapon asset is reported here.
  {const text=!this.weapons.ready&&error?`${w.name} · Asset unavailable`:'';if(this.readout.textContent!==text)this.readout.textContent=text;}
  // CHud::DrawCrossHairs draws each raster four times, mirrored into each quarter:
  // - on Android, each CROSSHAIR quarter spans 40% (sniper) or 27.5% (camera)
  //   of the shorter screen axis. Only the sniper masks the surrounding world.
  // - the rocket's siterocket corners span 4%, offset 20 reference units from center;
  // - in the aim camera, siteM16 quarters span 64 × the weapon radius, with a dot at the 0.2 minimum, for PISTOL to
  //   COUNTRYRIFLE, the flamethrower and the minigun only.
  // DRAW_CROSSHAIR forces the aim camera's siteM16 circle whatever is held.
  // Android 0x51105c–08c and 0x51128c select cameraCrosshair for
  // SET_PHOTO_CAMERA_EFFECT even when the current weapon has no model.
  const photo=this.weapons.photoCameraEffect;
  const forced=this.weapons.forceCrosshair,mode=photo?'camera':this.weapons.firstPerson,circle=!mode&&(forced||w.id>=22&&w.id<=33||w.id===37||w.id===38);
  // Android CHud::DrawCrossHairs (0x51109c–1c0) centers siteM16 in both
  // rifle and mounted views. The 64-unit square scales with screen height.
  const fixedSite=mode==='m16'||mode==='heliCannon';
  const image=mode==='sniper'||mode==='camera'?scope:mode==='rocket'||mode==='rocketHs'?this.hudSprites.siterocket:circle||fixedSite?this.hudSprites.siteM16:undefined;
  this.crosshair.toggleAttribute('hidden',!(this.weapons.aiming||passengerAim||forced||photo)||this.open||!mode&&!circle||photo&&!image);
  const scoped=(mode==='sniper'||mode==='camera')&&!!image,rocket=(mode==='rocket'||mode==='rocketHs')&&!!image;
  this.crosshair.classList.toggle('native-scope',scoped);this.crosshair.classList.toggle('camera',scoped&&mode==='camera');
  this.crosshair.classList.toggle('native-rocket',rocket);this.crosshair.classList.toggle('native-site',(circle||fixedSite)&&!!image);
  this.crosshair.classList.toggle('mounted-site',fixedSite);
  this.crosshair.classList.toggle('scope',mode==='sniper'&&!image);this.crosshair.classList.toggle('site',!!mode&&!image&&mode!=='sniper');
  if(image&&this.crosshair.dataset.image!==image){this.crosshair.dataset.image=image;this.crosshair.style.setProperty('--scope-image',`url("${image}")`);}
  const radius=this.weapons.crosshairRadius;if(radius!==this.shownRadius){this.shownRadius=radius;this.crosshair.style.setProperty('--crosshair-radius',String(radius));}this.crosshair.classList.toggle('dot',radius<=.2&&circle);
  if(import.meta.env.DEV&&w.id!==this.pressedId){this.pressedId=w.id;for(const button of this.element.querySelectorAll<HTMLButtonElement>('[data-weapon]'))button.setAttribute('aria-pressed',String(Number(button.dataset.weapon)===w.id));}
 }
 dispose(){this.element.remove();this.readout.remove();this.crosshair.remove();}
}
