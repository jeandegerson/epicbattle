const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('const outdoorAtlas='),html.indexOf('function folioField('));
const atlas=fs.readFileSync(path.resolve(__dirname,'../art/outdoors.webp'));

test('active outdoor cuttings fit in the same transparent WebP atlas',()=>{
 assert.equal(atlas.toString('ascii',8,12),'WEBP');
 assert.equal(atlas.toString('ascii',12,16),'VP8X');
 const width=atlas.readUIntLE(24,3)+1,height=atlas.readUIntLE(27,3)+1;
 const cuts=JSON.parse(html.match(/const OUTDOOR=(\{[^\n]+\});/)[1]);
 assert.equal(Object.keys(cuts).length,6);
 assert.ok(!Object.keys(cuts).some(id=>/bird|dove/.test(id)));
 for(const [id,[x,y,w,h]] of Object.entries(cuts)){
   assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height,id);
 }
 assert.ok(atlas.length<110000);
});

test('the outdoor renderer handles camera jumps, long sessions and phone aspect ratios',()=>{
 let draws=0,cases=0,depth=0;
 const g=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createPattern:()=>null,getTransform:()=>({a:1.16}),
   save(){depth++},restore(){depth--},drawImage(image,...args){
    assert.ok(args.length===8||args.length===4);
    assert.ok(args.every(Number.isFinite));
    assert.ok(args.at(-2)>0&&args.at(-1)>0);
    if(args.length===4)assert.ok(image.width>0&&image.height>0);
    draws++;
   }},{get:(o,k)=>o[k]??(()=>{})});
 const env={g,folioStamp:()=>true,Image:class {naturalWidth=1024},document:{createElement:()=>({getContext:()=>g})},performance:{now:()=>0},folioHash:n=>(Math.sin(n)*.5+.5)};
 const render=vm.runInNewContext(code+'\npaintedOutdoors',env);
 for(const [w,h] of [[672,1400],[1500,690],[1900,1300]]){
  for(const shift of [0,672,2400,4800])for(const time of [0,500000,6500000]){
   render(25,83,w-25,h-30,h*.72,shift,time);cases++;
   assert.equal(depth,0);
  }
 }
 assert.ok(draws>=cases*4);
});
