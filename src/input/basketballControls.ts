import type {ScmThread} from '../engine/ScmThread';

/** BASKETB's action and the action already playing are separate locals.
 * The script owns the dribble. After release it returns movement to the
 * player until they get close enough to pick up the ball again. */
export function basketballActions(owner:Pick<ScmThread,'name'|'locals'|'readInt'>|undefined,challengeOffered:boolean){
 if(owner?.name!=='BBALL')return;
 const action=owner.locals.getInt32(17*4,true),playing=owner.locals.getInt32(18*4,true);
 const actions:string[]=[];
 // Only full courts poll R3 at +4913. BBCHAL then reads the same button
 // at MAIN +104149 to leave the challenge without leaving free play.
 if(owner.readInt({type:2,value:7684}))actions.push('BALL_END');
 else if(challengeOffered)actions.push('BALL_START');
 // +19331 through +19418 accept both idle tricks on a settled dribble.
 if(action===11&&playing===11)actions.push('BALL_TRICK1','BALL_TRICK2');
 // +2343 skips Triangle during pickup, jump wind-up and dunk.
 if(action!==10&&action!==4&&action!==16&&action!==17)actions.push('BALL_EXIT');
 if(action===12)actions.push('BALL_RUN');
 // Keep the same press through the jump. +19479 reads the release
 // against the animation time even after +9022 changes 4 to 6.
 else if(action===11||action>=1&&action<=4||action===6)actions.push('BALL_SHOOT');
 return actions;
}

export function basketballHelp(key:string){
 switch(key){
  case 'BB_02':return 'Hold Shoot. Release at the top of your jump.';
  case 'BB_03':return 'Return to the court or tap Exit.';
  case 'BB_07':return 'Move to the ball to pick it up. Tap Exit to leave.';
  case 'BB_09':return 'Tap Challenge to start the timed game.';
 }
}
