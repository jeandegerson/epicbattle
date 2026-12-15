'use strict';
// Compare two versions of the online codec against the same crowded gameplay frames.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const baseline=fs.readFileSync(process.argv[2],'utf8');
const candidate=fs.readFileSync('pages-online.js','utf8');
const worker=fs.readFileSync('pages-battle-worker.js','utf8');
let step,seed=34804,id=0,t=0,raw=[];
const rng=Object.create(Math);
rng.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const match=vm.runInNewContext(worker+'\n({commanders,recruit,players,floorAt})',
 {Math:rng,Date:{now:()=>100000+t*1000/30},crypto:{randomUUID:()=>String(++id).padStart(36,'0')},self:{postMessage(){},setInterval(f){step=f}}});
const units=['giant','dragon','wizard','knight','cavalry','archer','spearman','crossbowman','axeman'];
const seats=[0,1].map(team=>{
 const c={team,gold:8000,name:team?'Meadow':'Grove'};
 match.commanders.set({readyState:1,bufferedAmount:0,send(s){if(team===1)raw.push(s);}},c);return c;
});
for(const c of seats)for(let i=0;i<25;i++){
 match.recruit(c,units[i<3?i:3+(i-3)%6]);
 const p=[...match.players.values()].at(-1);p.x=c.team===0?1980-i*12:2820+i*12;p.y=match.floorAt(p.x);
}
for(t=0;t<540;t++)step();
const frames=raw.map(JSON.parse);
let strideCount=0;
const timeline=frames.flatMap((f,i)=>{
 const stride=raw[i].length>48000?4:raw[i].length>24000?3:2;
 return ++strideCount%stride===0?[{data:f,raw:raw[i],now:i*1000/30}]:[];
});
function oldFactory(){
 const snippet=baseline.slice(baseline.indexOf('  let peerDelta='),baseline.indexOf('  function receive('));
 const newCodec=vm.runInNewContext('(function(performance){'+snippet+';return {encodeFrame,decodeFrame};})');
 const timer={t:0,now(){return this.t;}},codec=newCodec(timer);
 return {encode(f){timer.t=f.now;return codec.encodeFrame(f.data,f.raw);}, decode:p=>codec.decodeFrame(p)};
}
const newFactory=vm.runInNewContext(candidate.replace('window.ArmedPages={socketFor,readInvite,readLobby};','window.ArmedPages={frameCodec};')+'\nwindow.ArmedPages.frameCodec',{window:{}});
function run(modern,check){
 const codec=modern?newFactory():oldFactory();
 let wire=0;
 for(const f of timeline){
  const pkt=modern?codec.encode(JSON.parse(f.raw),f.raw,f.now,2):codec.encode({...f,data:JSON.parse(f.raw)});
  const serialized=JSON.stringify({kind:'frame',...pkt});
  wire+=Buffer.byteLength(serialized);
  const parsed=JSON.parse(serialized),m=codec.decode(parsed);
  // The shipped legacy guest emitted serialized deltas for the page to parse again.
  const displayed=modern?m:JSON.parse(pkt.delta?JSON.stringify(m):pkt.data);
  if(check&&modern)assert.deepEqual(JSON.parse(JSON.stringify(displayed)),f.data);
 }
 return wire;
}
console.log({ticks:frames.length,frames:timeline.length,peakRoster:Math.max(...frames.map(f=>f.players.length))});
for(const modern of [false,true]){
 const bytes=run(modern,true),durations=[];
 for(let i=0;i<18;i++){const start=performance.now();run(modern,false);durations.push(performance.now()-start);}
 durations.sort((a,b)=>a-b);
 console.log({version:modern?'candidate':'baseline',wireBytes:bytes,medianMs:+durations[9].toFixed(1),msPerUpdate:+(durations[9]/timeline.length).toFixed(3)});
}
