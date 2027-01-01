// Both scripts read Square, Circle and Cross while the driver is seated.
// Only the repeatable LOWR challenge also reads Triangle (+11911).
const story=['CASINO_LESS','CASINO_MORE','WAGER_CONFIRM'];
const challenge=[...story,'WAGER_EXIT'];
export function lowriderWagerActions(help?:string){
 return help==='S6_37'?story:help==='LOW_37'?challenge:undefined;
}
