'use strict';
// Summarize one JSONL run or compare a candidate against exactly matched runs.
const fs=require('node:fs');
const id=r=>JSON.stringify([r.name,r.seed,r.cpuSide]);
function read(file){
 const out=new Map();
 for(const line of fs.readFileSync(file,'utf8').trim().split(/\r?\n/)){
  if(!line.trim())continue;
  const data=JSON.parse(line),row=data.result??data,key=id(row);
  if(out.has(key))throw new Error('Duplicate fixture '+key+' in '+file);
  out.set(key,row);
 }
 if(!out.size)throw new Error('No results in '+file);
 return out;
}
const metrics=['samples','combatIdle','blocked','overlap','retreat','softShotWindow','softShotAttempt','rapidTurns'];
function summarize(rows){
 const wins={CPU:0,script:0,timeout:0},cases={},coverage={},totals=[{},{}],roles=[{},{}];
 let violations=0;
 for(const r of rows.values()){
  wins[r.winner]++;
  (cases[r.name]??={CPU:0,script:0,timeout:0})[r.winner]++;
  violations+=r.violations;
  r.recruited.forEach(g=>{for(const [role,count] of Object.entries(g))coverage[role]=(coverage[role]||0)+count;});
  r.roles.forEach((g,side)=>{
   for(const [role,stats] of Object.entries(g)){
    const roleTotal=roles[side][role]??={};
    for(const k of metrics){
     totals[side][k]=(totals[side][k]||0)+(stats[k]||0);
     roleTotal[k]=(roleTotal[k]||0)+(stats[k]||0);
    }
    roleTotal.longestIdleTicks=Math.max(roleTotal.longestIdleTicks||0,stats.longestIdleTicks||0);
   }
  });
 }
 return {matches:rows.size,wins,cases,violations,coverage,totals,roles};
}
function compare(base,next){
 if(base.size!==next.size||[...base.keys()].some(k=>!next.has(k)))throw new Error('Baseline and candidate must have the same fixtures, seeds and sides');
 const verdicts={changed:0,unchanged:0},swings=[];
 for(const [id,b] of base){
  const n=next.get(id);
  if(b.maxTicks!==undefined&&n.maxTicks!==undefined&&b.maxTicks!==n.maxTicks)throw new Error('Different tick limits for '+id);
  if(b.winner===n.winner)verdicts.unchanged++;
  else {verdicts.changed++;swings.push({fixture:JSON.parse(id),before:b.winner,after:n.winner});}
 }
 return {before:summarize(base),after:summarize(next),verdicts,swings};
}
if(require.main===module){
 if(!process.argv[2])throw new Error('Usage: node bench/ai-report.cjs BASELINE.jsonl [CANDIDATE.jsonl]');
 const base=read(process.argv[2]),report=process.argv[3]?compare(base,read(process.argv[3])):summarize(base);
 console.log(JSON.stringify(report,null,2));
 if(report.violations||report.after?.violations)process.exitCode=1;
}
module.exports={read,summarize,compare};
