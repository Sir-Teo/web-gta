/* CGangs (gta-reversed ead3051): each gang's three weapon choices. CGangs::Initialise sets the defaults; the script's
 * SET_GANG_WEAPONS overrides them (main.scm's MAIN gives the Families a Desert Eagle, an MP5 and a knife as the reward
 * for spraying all hundred tags; RYDER2 hands them a pistol and a Tec-9). CPopulation::AddPed draws by slot separately from
 * CGangInfo::GetRandomWeapon. Weapon ids are eWeaponType. */
export const WEAPON_UNARMED=0;
/** By eGangID: Ballas, Grove (Families), Vagos, Rifa, Da Nang Boys, Mafia, Triad, Aztecas, two unused. */
export const DEFAULT_GANG_WEAPONS:readonly (readonly [number,number,number])[]=[
 // CGangs::Initialise never sets Rifa (3), which stays unarmed.
 [22,28,0],[22,0,0],[22,0,0],[0,0,0],[22,28,0],[24,0,0],[22,30,0],[22,28,0],[0,0,0],[0,0,0],
];
export const GANG_WEAPON_CHANCE=33;
/** CGangs::Gang[].m_nGangWeapons: the defaults until the script changes a gang's. */
const table:[number,number,number][]=DEFAULT_GANG_WEAPONS.map(w=>[w[0],w[1],w[2]]);
export function gangWeapons(gang:number):readonly [number,number,number]{return table[gang]??[0,0,0];}
/** CGangs::SetGangWeapons (SET_GANG_WEAPONS). */
export function setGangWeapons(gang:number,first:number,second:number,third:number){
 if(!Number.isInteger(gang)||gang<0||gang>=table.length)throw new Error(`No gang ${gang}.`);
 table[gang]=[first,second,third];
}
/** CGangs::Initialise, for a new game. */
export function resetGangWeapons(){DEFAULT_GANG_WEAPONS.forEach((w,i)=>{table[i]=[w[0],w[1],w[2]];});}
/** CGangInfo::GetRandomWeapon(skipUnarmed): a uniform pick among the choices that are not unarmed; unarmed when none. */
export function randomGangWeapon(gang:number,random:()=>number){
 const choices=gangWeapons(gang).filter(w=>w!==WEAPON_UNARMED);
 if(!choices.length)return WEAPON_UNARMED;
 return choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];
}
// CGeneral::GetRandomNumberInRange(0,100) uses a 15-bit sample.
const percent=(random:()=>number)=>Math.floor(Math.floor(random()*32768)*100/32768);
export function gangMemberArmed(random:()=>number){return percent(random)<GANG_WEAPON_CHANCE;}
/** PC Population.cpp:1194-1244. AddPedInCar goes through the same
 * constructor. Slot thresholds depend on the last configured weapon. */
export function populationGangWeapon(gang:number,random:()=>number,ninja=false){
 if(ninja&&gang===6)return 8; // GANG7 always takes the katana.
 if(!gangMemberArmed(random))return WEAPON_UNARMED;
 const [first,second,third]=gangWeapons(gang),roll=percent(random);
 if(third)return roll<33?first:roll<66?second:third;
 return second&&roll>=50?second:first;
}
