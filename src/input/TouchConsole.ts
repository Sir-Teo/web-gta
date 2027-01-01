/** Script-drawn machines use the first contact until it ends. Capture
 * keeps a drag on its original key, so hit-test the release as well. */
export class TouchConsole {
 readonly element=document.createElement('div');
 private press?:{id:number;button:HTMLButtonElement};
 constructor(name:string,private buzz:()=>void){
  this.element.className='touch-console '+name;
  this.element.hidden=true;
 }
 protected reset(hidden:boolean){
  this.press=undefined;
  this.element.hidden=hidden;
 }
 protected key(name:string,tap:()=>void){
  const button=document.createElement('button');
  button.type='button';button.setAttribute('aria-label',name);
  button.onpointerdown=e=>{
   e.preventDefault();e.stopPropagation();
   if(this.press)return;
   this.press={id:e.pointerId,button};
   try{button.setPointerCapture(e.pointerId);}catch{this.press=undefined;}
  };
  const end=(e:PointerEvent)=>{
   if(this.press?.button!==button||this.press.id!==e.pointerId)return;
   this.press=undefined;
   if(e.type!=='pointerup')return;
   const b=button.getBoundingClientRect();
   if(e.clientX<b.left||e.clientX>=b.right||e.clientY<b.top||e.clientY>=b.bottom)return;
   tap();this.buzz();
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=end;
  this.element.append(button);
  return button;
 }
}
