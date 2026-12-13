'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {buildCpuBundle}=require('../cpu-web-bundle');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const source=buildCpuBundle({server:read('server.js'),bots:read('bot-ai.js'),squads:read('squad-ai.js')});
function start(){
 let tick,time=100000,serial=0;
 const frames=[];
 const self={postMessage(m){frames.push(typeof m==='string'?JSON.parse(m):m)}};
 const ctx=vm.createContext({self,Date:{now:()=>time},Math,
  crypto:{getRandomValues(a){a.fill(++serial);return a}},
  setInterval(f,wait){assert.ok(wait>32&&wait<35);tick=f}});
 vm.runInContext(source,ctx);
 return {frames,send(body){self.onmessage({data:JSON.stringify(body)})},
  tick(n=1){while(n--){time+=1000/30;tick()}},war(){return frames.filter(x=>x.war).at(-1)}};
}
test('portable CPU worker boots and plays the same Conquest rules without network or Node globals',()=>{
 const a=start();
 assert.equal(a.frames[0].cpuTransport,'ready');
 a.send({mode:'conquest-cpu',name:''});
 const rules=a.frames.find(m=>m.conquest);
 assert.equal(rules.team,0);assert.equal(rules.cpu,true);
 assert.equal(rules.recruits.cap,14);assert.equal(rules.recruits.costs.cavalry,90);
 a.tick(2);
 assert.equal(a.war().war.ready,true);
 a.send({recruit:'knight'});
 a.tick(92);
 const first=a.war();
 assert.equal(first.war.count,1);
 assert.ok(first.players.some(p=>p.unit==='knight'&&p.team===0));
 assert.ok(first.players.some(p=>p.team===1),'computer recruited');
 assert.ok(first.war.tick>90);
});
test('two local CPU games have independent battle state; Friend is never handled by the worker',()=>{
 const a=start(),b=start();
 a.send({mode:'conquest-cpu',name:''});
 b.send({mode:'conquest',name:''});b.tick();
 assert.equal(b.war(),undefined);
 b.send({mode:'conquest-cpu',name:''});
 a.send({recruit:'archer'});a.tick(24);b.tick(6);
 assert.equal(a.war().war.count,1);assert.equal(b.war().war.count,0);
 assert.equal(a.war().war.tick,24);assert.equal(b.war().war.tick,7);
});
