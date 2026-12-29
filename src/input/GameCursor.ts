/** The game owns its pointer in menus; Escape temporarily restores the browser's cursor. */
export class GameCursor {
 private readonly element=document.createElement('div');
 private readonly observer:MutationObserver;
 private mouseMoved=false;
 private reveal=false;
 private menu=false;
 private disposed=false;

 constructor(private readonly mainMenu:HTMLElement,private readonly hud:HTMLElement){
  this.element.className='game-cursor';
  this.element.setAttribute('aria-hidden','true');
  this.element.hidden=true;
  document.body.append(this.element);
  this.observer=new MutationObserver(()=>this.update());
  this.observer.observe(this.mainMenu,{attributes:true,attributeFilter:['hidden']});
  this.observer.observe(this.hud,{attributes:true,attributeFilter:['class']});
  this.observer.observe(document,{attributes:true,attributeFilter:['class','hidden','open'],subtree:true});
  window.addEventListener('pointermove',this.pointerMove,{passive:true});
  window.addEventListener('mousemove',this.mouseMove,{passive:true});
  window.addEventListener('pointerdown',this.pointerDown,{passive:true,capture:true});
  window.addEventListener('pointerup',this.pointerUp,{passive:true,capture:true});
  window.addEventListener('keydown',this.keyDown,{passive:true,capture:true});
  window.addEventListener('keyup',this.keyUp,{passive:true,capture:true});
  window.addEventListener('blur',this.clearReveal);
  document.addEventListener('visibilitychange',this.clearReveal);
  document.documentElement.addEventListener('mouseleave',this.leave,{passive:true});
  document.documentElement.addEventListener('mouseenter',this.enter,{passive:true});
  this.update();
 }

 private readonly pointerMove=(event:PointerEvent)=>{
  if(event.pointerType==='mouse')this.move(event.clientX,event.clientY);
 };
 private readonly mouseMove=(event:MouseEvent)=>this.move(event.clientX,event.clientY);
 private move(x:number,y:number){
  this.mouseMoved=true;
  this.element.style.setProperty('--cursor-x',`${x}px`);
  this.element.style.setProperty('--cursor-y',`${y}px`);
  this.update();
 }
 private readonly pointerDown=(event:PointerEvent)=>{
  if(event.pointerType==='mouse')this.element.classList.add('click');
 };
 private readonly pointerUp=(event:PointerEvent)=>{
  if(event.pointerType==='mouse')this.element.classList.remove('click');
 };
 private readonly keyDown=(event:KeyboardEvent)=>{
  if(event.code==='Escape'){this.reveal=true;document.body.classList.add('game-cursor-reveal');this.update();}
 };
 private readonly keyUp=(event:KeyboardEvent)=>{
  if(event.code==='Escape')this.clearReveal();
 };
 private readonly clearReveal=()=>{this.reveal=false;document.body.classList.remove('game-cursor-reveal');this.update();};
 private readonly leave=()=>{this.element.hidden=true;};
 private readonly enter=()=>this.update();

 private menuVisible(){
  return !this.mainMenu.hidden||this.hud.classList.contains('paused')||
   this.hud.classList.contains('school-menu')||
   !!this.hud.querySelector('.script-menus:not([hidden])')||
   !!document.querySelector('dialog[open], .arsenal:not([hidden]), .world-map-panel:not([hidden])');
 }
 private update(){
  if(this.disposed)return;
  this.menu=this.menuVisible();
  document.body.classList.toggle('game-cursor-menu',this.menu&&!this.reveal);
  this.element.hidden=!this.menu||this.reveal||!this.mouseMoved;
 }

 dispose(){
  if(this.disposed)return;
  this.disposed=true;
  this.observer.disconnect();
  window.removeEventListener('pointermove',this.pointerMove);
  window.removeEventListener('mousemove',this.mouseMove);
  window.removeEventListener('pointerdown',this.pointerDown,{capture:true});
  window.removeEventListener('pointerup',this.pointerUp,{capture:true});
  window.removeEventListener('keydown',this.keyDown,{capture:true});
  window.removeEventListener('keyup',this.keyUp,{capture:true});
  window.removeEventListener('blur',this.clearReveal);
  document.removeEventListener('visibilitychange',this.clearReveal);
  document.documentElement.removeEventListener('mouseleave',this.leave);
  document.documentElement.removeEventListener('mouseenter',this.enter);
  document.body.classList.remove('game-cursor-menu','game-cursor-reveal');
  this.element.remove();
 }
}
