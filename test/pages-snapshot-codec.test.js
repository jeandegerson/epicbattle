'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../pages-online.js'),'utf8');
const codec=vm.runInNewContext(source.replace('window.ArmedPages={socketFor,readInvite,readLobby};','window.ArmedPages={frameCodec};')+'\nwindow.ArmedPages.frameCodec',{window:{}});
const wire=(codec,frame,now,version=2)=>codec.encode(frame,JSON.stringify(frame),now,version);
const plain=o=>JSON.parse(JSON.stringify(o));
const frame={players:[{id:'knight',x:5,attack:1,horse:{rider:'knight'}},{id:'archer',x:12}],arrows:[],wizardSpells:[{id:1,kind:'wind'}],
 war:{ready:true,team:1,tick:12,gold:44,terrainSeed:22,terrain:Array.from({length:70},(_,i)=>[i,Math.sin(i)]),landscapeTrees:[{id:'tree-a'}],outposts:[{hp:560}]}};
test('v2 sends only changed war fields and reconstructs the exact two-seat state',()=>{
 const sender=codec(),guest=codec(),full=wire(sender,frame,0);
 assert.deepEqual(plain(guest.decode(full)),frame);
 const next={...frame,players:[{id:'knight',x:25},{id:'wizard',x:9}],war:{...frame.war,tick:13,gold:45,outposts:[{hp:0}]}};
 delete next.wizardSpells;
 const delta=wire(sender,next,100);
 assert.equal(delta.warDelta,1);
 assert.deepEqual(JSON.parse(delta.data).war,{tick:13,gold:45,outposts:[{hp:0}]});
 assert.deepEqual(plain(guest.decode(delta)),next);
 assert.deepEqual(plain(guest.decode(full)),frame); // apply never modifies keyframe
});
test('dropped deltas do not chain; loss of the keyframe recovers at the next keyframe',()=>{
 const sender=codec(),old=codec(),fresh=codec(),first=wire(sender,frame,0);
 old.decode(first);
 wire(sender,{...frame,war:{...frame.war,tick:13,gold:42}},90); // not delivered
 const later={...frame,war:{...frame.war,tick:14}},delta=wire(sender,later,180);
 assert.deepEqual(plain(old.decode(delta)),later);
 assert.equal(fresh.decode(delta),null);
 assert.deepEqual(plain(fresh.decode(wire(sender,later,1600))),later);
 sender.resetSend();
 assert.ok(wire(sender,later,1700).key);
});
test('v1 still gets the entire war object; v2 sends terrain when a rematch changes it',()=>{
 const sender=codec(),guest=codec();guest.decode(wire(sender,frame,0,1));
 const next={...frame,war:{...frame.war,tick:13}};
 const old=wire(sender,next,90,1);
 assert.equal(old.warDelta,undefined);
 assert.deepEqual(JSON.parse(old.data).war,next.war);
 assert.deepEqual(plain(guest.decode(old)),next);
 const rematch={...next,war:{...next.war,tick:14,terrainSeed:18,terrain:[[0,23],[100,24]],landscapeTrees:[]}};
 const update=wire(sender,rematch,180);
 assert.deepEqual(plain(guest.decode(update)),rematch);
});
