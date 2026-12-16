'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
function fixture(mobileRender=true){
 const requested=[];
 const env=vm.createContext({conquest:true,awaitingConquest:false,mobileRender,navigator:{},warZoomTarget:.58,artRevision:0,Image:class{
  set src(url){this.url=url;requested.push(this);}
  finish(width,height){Object.assign(this,{naturalWidth:width,naturalHeight:height,width,height});this.onload();}
 }});
 const src=between('const swardSource=','let fullSward,');
 const {backgroundTexture,swardSource}=vm.runInContext(src+'\n({backgroundTexture,swardSource})',env);
 return {env,requested,source:swardSource,select:()=>backgroundTexture(swardSource)};
}
test('mobile opens with only the compact ground and promotes once for close-up',()=>{
 const {env,requested,select,source}=fixture();
 assert.equal(select(),null);
 const [wide]=requested;assert.match(wide.url,/sward-wide/);
 wide.finish(852,496);assert.equal(select(),wide);
 env.warZoomTarget=1.05;assert.equal(select(),wide,'retain ground while the original loads');
 assert.equal(requested.length,2);
 const full=requested[1];full.finish(1272,740);assert.equal(select(),full);
 assert.equal(source.wideImage,null);
 env.warZoomTarget=.58;assert.equal(select(),full);assert.equal(requested.length,2);
 assert.equal(env.artRevision,2);
});
test('a Conquest connection drawing before its first snapshot still starts wide on iPad',()=>{
 const {env,requested,select}=fixture(false);
 Object.assign(env,{conquest:false,awaitingConquest:true,navigator:{platform:'MacIntel',maxTouchPoints:5}});
 select();assert.match(requested[0].url,/sward-wide/);
});
test('desktop starts native and a missing compact image retries native once',()=>{
 const desktop=fixture(false);
 desktop.select();assert.match(desktop.requested[0].url,/sward\.webp/);
 const phone=fixture();
 phone.select();phone.requested[0].onerror();
 assert.equal(phone.select(),null);assert.match(phone.requested[1].url,/sward\.webp/);
 phone.select();assert.equal(phone.requested.length,2);
});
test('compact river coordinates use the same normalized manuscript cuts',()=>{
 const picture={naturalWidth:641,naturalHeight:271};
 const env=vm.createContext({backgroundTexture:()=>picture});
 const {original,cuts}=vm.runInContext(between('const riverAtlasCuts=','function riverValley(')+
 '\nprepareRiverTexture();({original:riverAtlasCuts,cuts:riverCuts})',env);
 for(let i=0;i<original.length;i++)for(let j=0;j<4;j++){
  const prior=j%2?405:956,next=j%2?271:641;
  assert.ok(Math.abs(original[i][j]/prior-cuts[i][j]/next)<1e-10);
 }
});
