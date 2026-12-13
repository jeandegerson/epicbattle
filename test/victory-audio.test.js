'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const code=html.slice(html.indexOf('function createVictoryAudio('),html.indexOf('const victoryAudio=createVictoryAudio'));
const make=vm.runInNewContext(code+'\ncreateVictoryAudio');
const turned=()=>new Promise(resolve=>setImmediate(resolve));

function soundFixture(){
 let mute=false, getData, fetches=0,decode=0;
 const starts=[], stops=[], gains=[];
 const data=new Promise(resolve=>{getData=resolve});
 const context={state:'running',decodeAudioData(bytes,resolve){decode++;resolve({duration:21.65,bytes})},
  createBufferSource(){return {connect(){},disconnect(){},start(){starts.push(this)},stop(){stops.push(this);this.onended?.()}}},
  createGain(){const node={gain:{value:1},connect(){},disconnect(){}};gains.push(node);return node}};
 const audio=make({context:()=>context,output:()=>({}),muted:()=>mute,load:()=>{fetches++;return data}});
 return {audio,starts,stops,gains,context,mute(v){mute=v},resolve(){getData(new ArrayBuffer(4))},stats:()=>[fetches,decode]};
}
test('no music during the fight, and a winning result starts exactly one new cue',async()=>{
 const a=soundFixture();
 const loaded=a.audio.preload();a.resolve();await loaded;
 for(let i=0;i<20;i++)a.audio.observe(null,0);
 assert.equal(a.starts.length,0);
 for(let i=0;i<80;i++)a.audio.observe(0,0);
 await turned();
 assert.equal(a.starts.length,1);
 assert.equal(a.starts[0].buffer.duration,21.65);
 assert.equal(a.audio.active(),true);
 assert.deepEqual(a.stats(),[1,1]);
 a.starts[0].onended();
 assert.equal(a.audio.active(),false);
 a.audio.observe(0,0);await turned();
 assert.equal(a.starts.length,1);
});
test('the other side hears the same cue once; a rematch or disconnect stops it and re-arms',async()=>{
 const a=soundFixture();a.resolve();a.audio.observe(0,1);await turned();
 assert.equal(a.starts.length,1);
 assert.ok(a.gains[0].gain.value<.78);
 a.audio.observe(null,1);
 assert.equal(a.stops.length,1);assert.equal(a.audio.active(),false);
 a.audio.observe(1,1);await turned();
 assert.equal(a.starts.length,2);assert.equal(a.gains[1].gain.value,.78);
 a.audio.reset();
 assert.equal(a.stops.length,2);
 assert.deepEqual(a.stats(),[1,1]);
});
test('Sound off or a rematch while the clip loads prevents the old result from playing later',async()=>{
 for(const end of ['mute','rematch']){
  const a=soundFixture();
  a.audio.observe(0,0);await turned();
  if(end==='mute'){a.mute(true);a.audio.cancel()}
  else a.audio.observe(null,0);
  a.resolve();await turned();
  assert.equal(a.starts.length,0);assert.equal(a.audio.active(),false);
 }
 const a=soundFixture();a.mute(true);a.audio.observe(1,1);a.resolve();await turned();
 assert.deepEqual(a.stats(),[0,0]);assert.equal(a.starts.length,0);
});
test('sound does not start from a suspended context',async()=>{
 const a=soundFixture();a.context.state='suspended';a.resolve();a.audio.observe(1,1);await turned();
 assert.equal(a.starts.length,0);assert.equal(a.audio.active(),false);
});
