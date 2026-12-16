'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('const towerFoundationTiles='),html.indexOf('const towerHiddenField='));
test('tower soil is painted once per ground pattern and stays anchored while panning',()=>{
 let groundY=75,pattern={},scale=.68,tiles=0,paints=0;
 const blits=[],tufts=[];
 const g={getTransform:()=>({a:scale}),drawImage:(...a)=>blits.push(a)};
 const env={g,camera:0,floorAt:()=>groundY,landscapeStyle:{family:'river valley'},folioSward:()=>pattern,
  folioStamp:(...a)=>tufts.push(a),document:{createElement(){
   tiles++;
   return {getContext:()=>({setTransform(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},fillRect(){paints++;}})};
  }}};
 const ctx=vm.createContext(env),paint=vm.runInContext(code+'\nfolioTowerFoundation',ctx);
 for(let i=0;i<80;i++){
  ctx.camera=i*2.25;paint(460,680+i,124);
  const [tile,x,y,w,h]=blits[i];
  assert.ok(tile.width<=160&&tile.height<=25);
  assert.equal(x+i*2.25,381);assert.equal(y-(680+i),-84);
  assert.equal(w,tile.width);assert.equal(h,tile.height);
 }
 assert.equal(tiles,1);assert.equal(paints,1);assert.equal(tufts.length,160);
 pattern={};paint(460,750,124);assert.equal(paints,2);
 groundY=76.125;paint(460,750,124);assert.equal(paints,3);
 scale=1.4;paint(460,750,124);assert.equal(paints,4);
 assert.equal(tiles,1);assert.equal(ctx.g,g);
 for(let i=0;i<32;i++)paint(11+100*i,750,124);
 assert.ok(vm.runInContext('towerFoundationTiles.size',ctx)<=16);
});
