import {splitThrottle} from './vehiclePedals';

const isModifierButton = (code: string) => code.startsWith('Alt') || code.startsWith('Control');
/** SA's PC controls hold Alt to walk and Ctrl to fire, as plain buttons. The browser reads them as modifiers: Alt alone
 * focuses its menu, and with the keys played beside them they go back a page (Alt+←), focus the address bar (Alt+D),
 * open the find bar (Ctrl+F), save or bookmark the page (Ctrl+S, Ctrl+D) or reload it (Ctrl+R), each taking the
 * keyboard, or the game, away mid-play. Ctrl+Shift combinations stay the browser's (developer tools). */
export function takesBrowserShortcut(e: { code: string; altKey: boolean; ctrlKey: boolean; shiftKey: boolean }) {
  return isModifierButton(e.code) || e.altKey || e.ctrlKey && !e.shiftKey;
}

type VirtualSource = 'touch' | 'gamepad' | 'scriptMenu';
const MOUSE_BUTTONS = ['MouseFire', 'MouseAim', 'MouseMiddle'] as const;

export class Input {
  private physical = new Set<string>();
  private virtual = {
    touch: new Map<string, { frame: number; pendingRelease: boolean }>(),
    gamepad: new Map<string, { frame: number; pendingRelease: boolean }>(),
    scriptMenu: new Map<string, { frame: number; pendingRelease: boolean }>(),
  };
  private pressed = new Set<string>();
  lookX = 0;
  /** The phone's turn to the left and up while gyro aiming (radians, gyroAim), for the camera to take whole. */
  gyroYaw = 0; gyroPitch = 0;
  /** How much two fingers pinching through a scope have spread apart (above 1) or closed (below), for the zoom to take. */
  pinch = 1;
  lookY = 0;
  private scriptMouseX=0;private scriptMouseY=0;
  private drag = false;
  /** Left-button press point and time, to tell a click from a camera drag. */
  private press?: { at: number; moved: number; fired: boolean };
  /** Bumped by every key, button, wheel or mouse movement: CPad's last-touched time. */
  touches = 0;
  /** Letter keys in press order, for CCheat::AddToCheatString. */
  onLetter?: (letter: string) => void;
  private abort = new AbortController();
  constructor(readonly canvas: HTMLCanvasElement, readonly onPause: () => void) {
    const options = { signal: this.abort.signal };
    for (const type of ['keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove', 'wheel'] as const) window.addEventListener(type, () => { this.touches++; }, { ...options, passive: true });
    window.addEventListener('keydown', e => {
      const target = e.target as HTMLElement | null;
      if (e.isComposing || target?.isContentEditable) return;
      // Text fields and lists own Escape. Buttons and sliders can still dismiss a menu.
      if (e.code === 'Escape') {
        if (!e.repeat && !target?.closest?.('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]), select, textarea')) onPause();
        return;
      }
      if (target?.closest?.('input, select, textarea, button')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home'].includes(e.code) || takesBrowserShortcut(e)) e.preventDefault();
      // CCheat::DoCheats feeds every standard key just pressed to the cheat string: a digit, the space or a punctuation
      // key breaks a code being typed (it can match nothing itself).
      // A key held across a focus change must be released before it can start a new action.
      if (!e.repeat && !this.physical.has(e.code)) {
        this.holdPhysical(e.code);
        if (/^Key[A-Z]$/.test(e.code)) this.onLetter?.(e.code.slice(3)); else if (/^Digit[0-9]$/.test(e.code)) this.onLetter?.(e.code.slice(5)); else if (e.code === 'Space' || /^(Minus|Equal|Comma|Period|Slash|Semicolon|Quote|Backquote|BracketLeft|BracketRight|Backslash)$/.test(e.code)) this.onLetter?.(' ');
      }
    }, options);
    window.addEventListener('keyup', e => {
      this.physical.delete(e.code);
      // Releasing Alt alone shows or focuses the browser's menu bar.
      const target = e.target as HTMLElement | null;
      if (isModifierButton(e.code) && !e.isComposing && !target?.isContentEditable && !target?.closest?.('input, select, textarea, button')) e.preventDefault();
    }, options);
    window.addEventListener('blur', () => this.clear(), options);
    window.addEventListener('pagehide', () => this.clear(), options);
    canvas.addEventListener('mousedown', e => {
      if(e.button===0){this.drag=true;this.holdPhysical('MouseFire');this.press={at:performance.now(),moved:0,fired:false};}
      if(e.button===2)this.holdPhysical('MouseAim');
      if (e.button === 1) { e.preventDefault(); this.physical.add('MouseMiddle'); }
      canvas.focus();
    }, options);
    window.addEventListener('mouseup', e => {
      if(e.button===0){
        this.drag=false;this.physical.delete('MouseFire');
        // SA's left button fires. Without pointer lock it also drags the camera, so a
        // short, nearly still press is the attack.
        const p=this.press;this.press=undefined;
        if(p&&!p.fired&&document.pointerLockElement!==canvas&&p.moved<6&&performance.now()-p.at<350)this.pressed.add('MouseClick');
      }
      if(e.button===2)this.physical.delete('MouseAim');
      if (e.button === 1) this.physical.delete('MouseMiddle');
    }, options);
    window.addEventListener('pointercancel', e => {
      // Touch controls release the canceled finger in their own handlers.
      if (e.pointerType === 'touch') return;
      this.drag = false;
      this.press = undefined;
      for (const code of MOUSE_BUTTONS) {
        if (this.physical.delete(code) && !this.down(code)) this.pressed.delete(code);
      }
    }, options);
    canvas.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); }, options);
    window.addEventListener('mousemove', e => {
      if (this.press) this.press.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      // Scripts read CPad's mouse delta even when player/camera control is disabled (POOL2's cue stroke).
      if(document.pointerLockElement===canvas||this.drag||this.down('MouseAim')||e.target&&'nodeType'in e.target&&canvas.contains(e.target as Node)){
        this.scriptMouseX+=e.movementX;this.scriptMouseY+=e.movementY;
      }
      if (document.pointerLockElement === canvas || this.drag || this.down('MouseAim')) {
        this.lookX += e.movementX; this.lookY += e.movementY;
      }
    }, options);
    // Only a vertical turn of the wheel is a weapon step; a sideways scroll (a trackpad, a tilt wheel) is not.
    canvas.addEventListener('wheel',e=>{e.preventDefault();if(e.deltaY!==0)this.pressed.add(e.deltaY>0?'WheelNext':'WheelPrevious');},{...options,passive:false});
    canvas.addEventListener('contextmenu', e => e.preventDefault(), options);
  }
  /** The touch controls' tilt steering, -1 (left) to 1 (right), while it steers a vehicle; undefined otherwise. */
  tilt?: number;
  /** A touch screen's analog stick, x right and y forward in -1..1; undefined while no thumb is on it. */
  stick?: { x: number; y: number };
  /** The stick is a game controller's left stick (GamepadInput) rather than the touch screen's. */
  stickFromPad = false;
  /** The car-gun stick (CPad::GetCarGunLeftRight / UpDown) from the touch screen's Hydraulics button, x right and y down
   * in -1..1; undefined while no finger drags it. */
  carGunStick?: { x: number; y: number };
  private holdPhysical(code: string) {
    if (!this.down(code)) this.pressed.add(code);
    this.physical.add(code);
  }
  /** Each device owns its holds. A press is recorded when the combined action first goes down. */
  hold(code: string, source: VirtualSource = 'touch', recordPress = true) {
    if (recordPress && !this.down(code)) this.pressed.add(code);
    const held = this.virtual[source];
    const state = held.get(code);
    if (state) {
      state.frame = this.frames;
      state.pendingRelease = false;
    } else {
      held.set(code, { frame: this.frames, pendingRelease: false });
    }
    this.touches++;
  }
  heldBy(code: string, source: VirtualSource) { return this.virtual[source].has(code); }
  release(code: string, source: VirtualSource = 'touch') { this.virtual[source].delete(code); }
  /** A canceled gesture clears its unconsumed press unless another input still holds the action. */
  cancel(code: string, source: VirtualSource = 'touch') {
    if (this.virtual[source].delete(code) && !this.down(code)) this.pressed.delete(code);
  }
  /** Lets go of a held code once a whole game frame has run with it held: a tap quicker than a frame (a slow device's
   * frames are long) would otherwise come and go between two of the game's reads of the pad and the keys. */
  releaseAfterFrame(code: string, source: VirtualSource = 'touch') {
    const held = this.virtual[source];
    const state = held.get(code);
    if (!state) return;
    if (state.frame < this.frames) held.delete(code);
    else state.pendingRelease = true;
  }
  /** The start of a game frame (one the limiter draws): codes waiting on releaseAfterFrame whose frame has run go. */
  frameStart() {
    this.frames++;
    for (const held of Object.values(this.virtual)) {
      for (const [code, state] of held) {
        if (state.pendingRelease && state.frame <= this.frames - 2) held.delete(code);
      }
    }
  }
  private frames = 0;
  /** A single press, as a key tapped and let go within the frame. */
  tap(code: string) { this.pressed.add(code); this.touches++; }
  down(code: string) {
    return this.physical.has(code) || this.virtual.touch.has(code) || this.virtual.gamepad.has(code) || this.virtual.scriptMenu.has(code);
  }
  /** Once a drawn game frame, before the camera consumes lookX/Y. Touch/pad look controls supply the same
   * script view control when there is no physical mouse delta on that axis. This leaves camera input intact. */
  takeScriptMouseMovement(){const result={x:this.scriptMouseX||this.lookX,y:this.scriptMouseY||this.lookY};this.scriptMouseX=this.scriptMouseY=0;return result;}
  /** The left button held without dragging the camera (under 6 pixels moved): without pointer lock, the fire button. */
  stillHold() { const p = this.press; return this.physical.has('MouseFire') && !!p && p.moved < 6; }
  /** A press used as a trigger must not also become a click when released. */
  claimMouseFire() { if (this.press) this.press.fired = true; }
  /** A held press already used to fire, even if aim is released before the button is. */
  get mouseFireClaimed() { return this.press?.fired === true; }
  consume(code: string) { const value = this.pressed.has(code); this.pressed.delete(code); return value; }
  get activeStick() {
    const stick = this.stick;
    return stick && Math.hypot(stick.x, stick.y) > .12 ? stick : undefined;
  }
  private heldPedals(arrowAliases:boolean){
    return {forward:this.down('KeyW')||arrowAliases&&this.down('ArrowUp'),back:this.down('KeyS')||arrowAliases&&this.down('ArrowDown')};
  }
  vehiclePedals(){
    const stick=this.activeStick,{forward,back}=this.heldPedals(!stick&&this.tilt===undefined);
    return forward||back?{accelerate:Number(forward),reverse:Number(back)}:splitThrottle(stick?.y??0);
  }
  axes() {
    const stick = this.activeStick;
    // The touch stick reads like CPad's left stick: its deflection is the walk-to-run ratio, and a vehicle's
    // accelerate and brake buttons are the stick pushed forward or back.
    // The touch pedals (W and S held from the buttons) drive while the stick steers: forward or back whatever the
    // stick's own push, and the full throttle for the boats and bikes that read it from y.
    const {forward:gas,back:brake} = this.heldPedals(false);
    if (stick)
      return { x: stick.x, y: gas || brake ? Number(gas) - Number(brake) : stick.y,
        forward: gas || !brake && stick.y > .3, back: brake || !gas && stick.y < -.3, touchStick: !this.stickFromPad };
    // Tilt steering: the device turned like a wheel steers, and the pedals drive (a thumb on the stick takes over).
    if (this.tilt !== undefined) return { x: this.tilt, y: gas && !brake ? 1 : brake && !gas ? -1 : 0, forward: gas, back: brake };
    const {forward,back} = this.heldPedals(true);
    return {
      x: Number(this.down('KeyD') || this.down('ArrowRight')) - Number(this.down('KeyA') || this.down('ArrowLeft')),
      y: Number(forward) - Number(back),
      // The car's accelerate and brake buttons read apart (CPad::GetAccelerate / GetBrake): both can be held.
      forward, back,
    };
  }
  /** Forget presses nobody consumed (CPad's "just down" lasts one frame): a key pressed during a pause or menu does
   * not act when play resumes. Held keys stay held. */
  dropPresses() { this.pressed.clear(); }
  clear() { this.physical.clear(); for (const held of Object.values(this.virtual)) held.clear(); this.pressed.clear(); this.lookX = this.lookY = 0; this.scriptMouseX=this.scriptMouseY=0;this.gyroYaw = this.gyroPitch = 0; this.pinch = 1; this.drag = false; this.press = undefined; this.tilt = undefined; this.stick = undefined; this.stickFromPad = false; this.carGunStick = undefined; }
  dispose() { this.abort.abort(); }
}
