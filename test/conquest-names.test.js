'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..'),server=fs.readFileSync(path.join(root,'server.js'),'utf8');
const code=server.slice(server.indexOf('function commanderName('),server.indexOf('function recruit(c,role)'));
function setup(){
 const commanders=new Map(),players=new Map(),cpuKey={};
 const environment=vm.createContext({commanders,players,cpuKey,costs:{},ARMY_CAP:14});
 const join=vm.runInContext(code+'\nconquestJoin',environment);
 return {commanders,cpuKey,connect(name,mode='conquest'){
  const ws={messages:[],send(e){this.messages.push(JSON.parse(e))},close(){this.closed=true}};
  join(ws,{}, {name,mode});
  return ws;
 }};
}
test('Conquest requires a real name before taking an army',()=>{
 const a=setup();
 for(const name of [undefined,'',' \t ',String.fromCodePoint(0x200b),null,{}]){
  const w=a.connect(name);
  assert.equal(w.messages[0].error,'Commander name required');
  assert(w.closed);assert.equal(a.commanders.size,0);
 }
});
test('red and blue keep their own display names; CPU gets a name too',()=>{
 const a=setup();
 const red=a.connect('  Ana  '),blue=a.connect('João');
 assert.equal(a.commanders.get(red).name,'Ana');
 assert.equal(a.commanders.get(blue).name,'João');
 assert.equal(red.messages[0].team,0);
 assert.equal(blue.messages[0].team,1);
 const b=setup(),solo=b.connect('A'.repeat(50),'conquest-cpu');
 assert.equal(b.commanders.get(solo).name.length,20);
 assert.equal(b.commanders.get(b.cpuKey).name,'Computer');
});
