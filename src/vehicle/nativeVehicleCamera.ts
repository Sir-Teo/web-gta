/** CCamera::GetArrPosForVehicleType receives appearance cast to vehicle type, swapping boat and plane.
 * Android 2.11.311, ZOOM_ONE_DISTANCE through ZmThreeAlphaOffset at 0x8792d0–0x879347. */
const columns=[-1,0,1,2,4,3];
const distances=[[-1,-.2,-3.2,.05,-2.41],[1,1.4,.65,1.9,6.49],[6,6,15.9,15.9,15]];
const angles=[[.08,.08,.15,.08,.08],[.07,.08,.3,.08,.08],[.055,.05,.15,.06,.08]];
const f=Math.fround;

/** SET_CAMERA_ZOOM uses a zero-based row. The live car view uses one through three. */
export function vehicleZoomOffset(row:number,appearance:number){
 const value=distances[row]?.[columns[appearance]];
 return value===undefined?undefined:f(value);
}

export interface VehicleCameraTweak {model:number;distance:number;altitude:number;angle:number}

// InitCameraVehicleTweaks (0x468694) enables only the RC Goblin. Slots 1–3
// have model -1. ApplyVehicleCameraTweaks takes the first nonnegative match,
// so even a script naming 501 in slot 4 cannot replace slot 0.
const goblin:Readonly<VehicleCameraTweak>={model:501,distance:1,altitude:1,angle:f(.178997)};
function vehicleFraming(model:number,column:number,row:number,minY:number,trailerExtension:number,
 script?:VehicleCameraTweak,scriptZoom?:number){
 const active=model===goblin.model?goblin:model>=0&&script?.model===model?script:undefined;
 const length=f(f(2*Math.abs(minY))+f(trailerExtension));
 const offset=scriptZoom??f(distances[row][column]);
 const distance=f(f(1+offset)+f(length*f(active?.distance??1)));
 const pitch=f(f(angles[row][column])+f(active?.angle??0));
 return {distance:Math.max(.25,distance),pitch,altitude:active?.altitude??1};
}

/** Both remote helicopters select CARCAM_SET row 6 (0x4541a4–200).
 * Status 8 uses the medium helicopter angle independently of the player
 * zoom setting. CRemote asks for zoom row 1 on GIVE and TAKE. */
export function remoteHeliCameraFraming(model:number,minY:number,tweak?:VehicleCameraTweak){
 if(model!==465&&model!==501)return;
 return vehicleFraming(model,columns[3],1,minY,0,tweak);
}

/** CCam::Process_FollowCar_SA (0x45420c–0x454594), for the road car and bike CARCAM_SET rows.
 * The renderer supplies the medium-view pitch, including the player's vertical look.
 * Only the change from that row and the model tweak belong on top of that pitch. */
export function roadCameraFraming(model:number,appearance:number,minY:number,trailerExtension:number,zoom:number,
 tweak?:VehicleCameraTweak,scriptZoom?:number){
 const column=columns[appearance];
 if(column!==0&&column!==1)return;
 const row=zoom>=1&&zoom<=3&&Number.isInteger(zoom)?zoom-1:1;
 const frame=vehicleFraming(model,column,row,minY,trailerExtension,tweak,scriptZoom);
 frame.pitch-=f(angles[1][column]);
 return frame;
}
