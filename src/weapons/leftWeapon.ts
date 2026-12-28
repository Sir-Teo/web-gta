import {Matrix4} from 'three';

/** RenderWeaponPedsForPC left gun: left-hand matrix, 180 degrees about X, then (0.04,-0.05,0). */
export const LEFT_WEAPON=new Matrix4().makeRotationX(Math.PI).multiply(new Matrix4().makeTranslation(.04,-.05,0));
