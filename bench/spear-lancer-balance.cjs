'use strict';
const {suite}=require('./crossbow-balance.cjs');
const a=suite(process.argv[2]);
const seeds=Number(process.argv[3]||24);
for(const [scenario,l,r] of [
 ['two lancers vs six spears','LL','SSSSSS'],
 ['a lancer and two bows vs three spears and two bows','LAA','SSSAA'],
 ['a lancer and two knights vs three spears and two knights','LKK','SSSKK'],
 ['one lancer vs three spears','L','SSS'],
 ['one lancer vs one spear (not equal cost)','L','S'],
]){
 const results=[0,0,0];
 for(let i=0;i<seeds;i++)for(const mirror of [false,true])
  results[a.bout(l,r,700+i*37,mirror,{horizon:1800}).winner]++;
 console.log(JSON.stringify({scenario,lancerSideWins:results[0],spearSideWins:results[1],unfinished:results[2]}));
}
