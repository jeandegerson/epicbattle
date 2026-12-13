'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const create=vm.runInNewContext(html.split('// BEGIN FEED TIMING')[1].split('// END FEED TIMING')[0]+'\ncreateFeedTiming');
function report(stamps){
 const t=create();
 for(const [sent,arrived] of stamps)t.add(sent,arrived);
 return JSON.parse(JSON.stringify(t.take()));
}
test('irregular arrival is distinguishable from a steady server, without synchronized clocks',()=>{
 assert.deepEqual(report([[100,7410],[133,7443],[166,7653],[199,7653]]),{sent:33,received:210,delivery:177});
});
test('actual server stalls register separately from delivery gaps',()=>{
 assert.deepEqual(report([[100,7410],[133,7443],[343,7653]]),{sent:210,received:210,delivery:0});
});
test('reconnect and backgrounding can clear the last clock observation',()=>{
 const t=create();t.add(100,100);t.add(133,133);t.reset();
 t.add(1,9000);assert.equal(t.take(),null);
 t.add(34,9033);assert.equal(t.take().delivery,0);
});
