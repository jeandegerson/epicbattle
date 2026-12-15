'use strict';
// Isolate the same ordinary recruits on flat ground. Only their initial
// positions/motion are scripted; aiming, draw, projectile and combat are real.
const fs=require('node:fs'),vm=require('node:vm');
const inspect=`
floorAt=()=>0;criticalState=118;variationState=207;
({players,commanders,minds,recruit,arrows,outposts,
 clock:n=>{battleTick=n;},tick:()=>battleTick})
`;
function run(source,team,range,speed,cover=true){
 let state=8701,step,id=0;
 const random=Object.create(Math);random.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+inspect,{self:{setInterval:f=>{step=f},postMessage(){}},
  Date:{now:()=>14000},Math:random,crypto:{randomUUID:()=>String(++id)}});
 for(const t of a.outposts)t.hp=0;
 const d=team===0?1:-1,own={team,gold:350},other={team:1-team,gold:350};
 a.commanders.set({},own);a.commanders.set({},other);
 const add=(c,unit,x)=>{
  a.recruit(c,unit);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x,y:0,grounded:true,inv:0,face:c===own?d:-d});return p;
 };
 add(own,'spearman',1900);
 add(own,'spearman',1900-d*35);
 if(cover)add(own,'spearman',1900-d*70);
 const boltman=add(own,'crossbowman',1900-d*120);
 const rider=add(other,'cavalry',1900+d*range);
 rider.vx=-d*speed;
 const horse=rider.horse;
 a.clock(410);
 let fired=null,prepared=false,hit=null,contact=null,firstHp=horse.hp;
 for(let i=1;i<=28;i++){
  step();
  if(fired===null&&a.arrows.some(q=>q.owner===boltman.id)){
   fired=i;prepared=a.minds.get(boltman.id)?.preparedVolleyFired===a.tick();
  }
  if(hit===null&&horse.bodyArrows?.length)hit=i;
  if(contact===null&&Math.abs(rider.x-1900)<125)contact=i;
 }
 return {team,range,speed,cover,fired,prepared,hit,contact,horseLoss:Math.round(firstHp-horse.hp)};
}
for(const [variant,file] of process.argv.slice(2,4).entries()){
 const source=fs.readFileSync(file,'utf8');
 for(const team of [0,1])for(const [range,speed] of [[260,140],[265,180],[290,175],[310,150]])for(const cover of [true,false])
  console.log(JSON.stringify({variant:variant?'candidate':'baseline',...run(source,team,range,speed,cover)}));
}
