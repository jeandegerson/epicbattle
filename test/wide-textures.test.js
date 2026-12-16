'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
test('wide textures filter once, keep their world repeat, and restore the native scan close up',()=>{
 let density=.51,paint=0,created=0,mapped=[];
 const ctx={zoomInMotion:false,DOMMatrix:class{constructor(v){this.v=Array.from(v);}},g:{getTransform(){return {a:density};},createPattern(){return {setTransform(m){mapped.push(m.v);}};}},
  document:{createElement(){created++;return {getContext(){return {drawImage(){paint++;}};}};}}};
 const f=vm.runInNewContext(slice('const wideTexturePatterns=','function folioSward(')+'\nfilteredWorldPattern',ctx);
 const source={naturalWidth:1000,naturalHeight:600},native={};
 const a=f(source,native);assert.notEqual(a,native);
 for(let i=0;i<40;i++)assert.equal(f(source,native),a);
 assert.equal(created,1);assert.equal(paint,1);
 assert.ok(Math.abs(mapped[0][0]*650-1000)<.001&&Math.abs(mapped[0][3]*390-600)<.001);
 density=1;assert.equal(f(source,native),native);
 ctx.zoomInMotion=true;density=.51;assert.equal(f(source,native),native);
 assert.equal(created,1);
});
test('wide mobile density is bounded and does not change the close or desktop view',()=>{
 const floor=vm.runInNewContext(slice('function wideDetailFloor(', 'let wideRenderFloor=')+'\nwideDetailFloor');
 assert.equal(floor(true,false,true,.45,393,844),1.125);
 assert.equal(floor(true,true,true,.45,393,844),1);
 assert.equal(floor(true,false,true,1.05,393,844),0);
 assert.equal(floor(true,false,true,.5,1800,1000),0);
 assert.equal(floor(false,false,true,.45,393,844),0);
 assert.match(html,/if\(!zoomInMotion&&!panning\)wideRenderFloor=/);
});

test('the overview ink pass respects handset pixel budget and never affects close zoom',()=>{
 const ink=vm.runInNewContext(slice('function overviewInkScale(','let wideInkScale=')+'\noverviewInkScale');
 assert.equal(ink(true,true,.58,390,844,3,false),1.625);
 assert.equal(ink(true,true,.58,390,844,2,false),1.625);
 assert.equal(ink(true,true,1.05,390,844,3,false),0);
 assert.equal(ink(true,true,.58,390,844,3,true),0);
 assert.equal(ink(true,true,.58,834,1194,2,false),0);
 assert.equal(ink(true,true,.58,390,844,1,false),0);
 assert.ok(ink(true,true,.58,390,844,3,false)**2*390*844<=1040000);
 assert.equal(ink(true,true,.58,390,844,3,false,true),1.375);
 assert.match(html,/inkCrowded=inkCrowded\?ps.length>26:ps.length>=34/);
});

test('wide ink backs off quickly during sustained stutter and does not bounce between densities',()=>{
 const allow=vm.runInNewContext(slice('function allowOverviewInk(','const overviewInkBudget=')+'\nallowOverviewInk');
 const state={cost:0,until:0};
 for(let i=0;i<8;i++)assert.equal(allow(state,40,40*i,60,true),true);
 assert.equal(allow(state,40,320,60,true),false);
 for(let t=335;t<18000;t+=16)assert.equal(allow(state,16,t,60,true),false);
 assert.equal(allow(state,16,18400,60,true),true);
 for(let i=0;i<40;i++)assert.equal(allow(state,i%3===0?50:16,18500+i*22,60,true),true);
});
