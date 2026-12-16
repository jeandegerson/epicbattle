'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const worker = readFileSync(join(__dirname, '../pages-battle-worker.js'), 'utf8');
const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

function host() {
 let tick, seed = 0, id = 0;
 const frames = [];
 const math = Object.create(Math);
 math.random = () => seed / 2**32;
 const self = { setInterval: f => { tick = f; }, postMessage: m => frames.push(m) };
 const engine = runInNewContext(worker + `\n({
   resetConquest,floorAt,giantProps,wireGiantProps,
   setSeed: () => ({seed:terrainSeed,family:landscapeFamily,terrain,roots:landscapeTrees,castles,outposts})
 })`,{ self, Math: math, crypto: { randomUUID: () => String(++id) } });
 return { engine,
  reset(s) { seed=s; engine.resetConquest(); return plain(engine.setSeed()); },
  connect(s) {
   for(const seat of ['local','guest']){
    self.onmessage({ data:{type:'open',seat} });
    self.onmessage({ data:{type:'input',seat,data: JSON.stringify({mode:'conquest',name:'Player '+seat})} });
   }
   this.reset(s);
  },
  packet() {
   frames.length=0; tick();
   return Object.fromEntries(frames.filter(m=>m.type==='frame').flatMap(m=>{
    const decoded=JSON.parse(m.data);
    return decoded.war ? [[m.seat, decoded]] : [];
   }));
  }
 };
}

test('seeded Conquest preserves symmetric terrain, four watchtower shelves and two castles',()=>{
 const {reset} = host();
 const families = new Set();
 for (let i=0; i<104; ++i){
  const seed=Math.imul(i, 2654435761)>>>0;
  const w=reset(seed);
  families.add(w.family);
  assert.deepEqual(reset(seed),w);
  assert.equal(w.castles.length,2);
  assert.equal(w.outposts.length,4);
  for(let k=0;k<w.terrain.length-1;k++){
   const [x,y]=w.terrain[k],[nx,ny]=w.terrain[k+1];
   assert.deepEqual(w.terrain.at(-1-k),[4800-x,y]);
   assert.ok(nx>x && Math.abs(ny-y)/(nx-x) <= .325);
  }
  assert.equal(new Set(w.roots.map(r=>r[0])).size,w.roots.length);
  for(const [x] of w.roots){
   assert.ok(w.outposts.every(t=>Math.abs(x-t.x)>=80));
  }
 }
 assert.equal(families.size,6);
});

test('both seats receive identical roots and giant prop data through a rematch',()=>{
 const h=host();
 let orchardSeed;
 for(let i=1;i<=100;i++){
  const s=Math.imul(i,2654435761)>>>0;
  if(h.reset(s).family==='orchard'){orchardSeed=s;break;}
 }
 assert.notEqual(orchardSeed,undefined);
 h.connect(orchardSeed);
 const {local,guest}=h.packet();
 for(const key of ['terrainSeed','terrain','landscapeTrees','landscapeFamily']){
  assert.deepEqual(local.war[key],guest.war[key]);
 }
 const rooted=h.engine.giantProps.filter(p=>p.kind==='tree');
 assert.deepEqual(plain(rooted.map(p=>[p.root,p.h,p.oak])),local.war.landscapeTrees);
 assert.deepEqual(new Set(local.war.landscapeTrees.map(r=>r[2])),new Set([2,3]));
 for(const p of rooted) assert.equal(p.y,h.engine.floorAt(p.x));
 const a=rooted[0];
 Object.assign(a,{burnAt:1,burnLevel:78});
 const burning=h.packet();
 assert.deepEqual(burning.local.giantProps.fire,[[a.root,1,78]]);
 assert.deepEqual(burning.local.giantProps,burning.guest.giantProps);
 Object.assign(a,{x:a.x+120,state:'fallen',land:1});
 const fallen=h.packet();
 assert.deepEqual(fallen.local.giantProps,fallen.guest.giantProps);
 assert.deepEqual(fallen.local.giantProps.cut,[a.root]);
 const t=fallen.local.giantProps.draw.find(row=>row[0]===a.id);
 assert.equal(t[2],a.x);
 assert.equal(t[5],a.oak);
 assert.deepEqual(t.slice(9),[1,78]);
 h.reset(orchardSeed+178233);
 const rematch=h.packet();
 assert.notEqual(rematch.local.war.terrainSeed,local.war.terrainSeed);
 assert.deepEqual(rematch.local.war.landscapeTrees,rematch.guest.war.landscapeTrees);
 assert.equal(rematch.local.giantProps.cut.length,0);
 assert.equal(rematch.local.giantProps.fire,undefined);
});

test('rendering uses the authoritative atlas variant and matches a thrown tree',()=>{
 const render=html.slice(html.indexOf('let landscapeSeed='),html.indexOf('const terrainSections'));
 const view=runInNewContext(render+'\n({applyConquestLandscape, view:()=>({roots:folioTrees,terrain,artRevision})})',{
  terrain:[],folioTrees:[],artRevision:0
 });
 const w={terrainSeed:33,terrain:[[0,58],[4800,58]],landscapeFamily:'orchard',landscapeTrees:[[800,91,3],[4000,91,3],[902,92,2]]};
 view.applyConquestLandscape(w);
 const initial=plain(view.view());
 assert.deepEqual(initial.roots.map(({kind,flip})=>[kind,flip]),[['fig',false],['fig',true],['pomegranate',false]]);
 view.applyConquestLandscape(w);
 assert.deepEqual(plain(view.view()),initial);
 assert.match(html,/folioStamp\(treeArt\[oak\]\|\|'tree',0,h\*\.53,h,id%2===0,1,burnTick!==undefined\)/);
});

test('the river valley family is sent to both seats and keeps siege geometry',()=>{
 const h=host();
 let riverSeed;
 for(let i=1;i<80;i++){
  const s=Math.imul(i,2654435761)>>>0;
  if(h.reset(s).family==='river valley'){riverSeed=s;break}
 }
 assert.notEqual(riverSeed,undefined);
 h.connect(riverSeed);
 const {local,guest}=h.packet();
 assert.equal(local.war.landscapeFamily,'river valley');
 assert.equal(guest.war.landscapeFamily,'river valley');
 assert.deepEqual(local.war.terrain,guest.war.terrain);
 assert.deepEqual(local.war.landscapeTrees,guest.war.landscapeTrees);
 assert.ok(local.war.landscapeTrees.every(([,h])=>h>=117));
 assert.ok(local.war.landscapeTrees.some(([,h,variant])=>h>=150&&variant===4));
 assert.ok(local.war.outposts.every(t=>t.renderHeight===290));
 for(const t of local.war.outposts)
  assert.ok(Math.abs(h.engine.floorAt(t.x-60)-h.engine.floorAt(t.x+60))<2);
 assert.equal(local.war.castles.length,2);
 assert.equal(local.war.outposts.length,4);
});

test('uplands provide a mirrored pass with climbable approaches and level tower shelves',()=>{
 const h=host();
 let examples=0;
 for(let i=1;i<100;i++){
  const s=Math.imul(i,2654435761)>>>0,w=h.reset(s);
  if(w.family!=='rocky uplands')continue;
  examples++;
  const floor=h.engine.floorAt;
  assert.equal(floor(0),58);assert.equal(floor(4800),58);
  assert.ok(floor(1850)>=158&&floor(1850)<=177);
  assert.ok(floor(1155)>=119&&floor(1155)<=138);
  assert.ok(floor(2400)+40<floor(1850));
  for(const {x} of w.outposts){
   assert.ok(Math.abs(floor(x-60)-floor(x+60))<2);
  }
  assert.ok(w.terrain.every(([x,y],j)=>!j||Math.abs(y-w.terrain[j-1][1])/(x-w.terrain[j-1][0])<.24));
 }
 assert.ok(examples>=12);
});

test('woodland keeps siege clearings and wires both new tree cuttings through giant prop state',()=>{
 const h=host();let found=0,seed;
 for(let i=1;i<100;i++){
  const n=Math.imul(i,2654435761)>>>0,w=h.reset(n);
  if(w.family!=='woodland')continue;
  found++;seed??=n;
  assert.equal(w.roots.length,26);
  assert.ok(w.roots.every(([x])=>Math.abs(x-2400)>=178));
  assert.ok(w.roots.every(([x])=>w.outposts.every(t=>Math.abs(x-t.x)>=80)));
  assert.deepEqual(new Set(w.roots.map(r=>r[2])),new Set([0,1,4,5]));
  const sorted=w.roots.map(r=>r[0]).sort((a,b)=>a-b);
  assert.ok(sorted.slice(1).every((x,i)=>x-sorted[i]>=45));
 }
 assert.ok(found>=12);
 h.connect(seed);
 const trees=h.engine.giantProps.filter(t=>t.kind==='tree'&&(t.oak===4||t.oak===5));
 for(const variant of [4,5]){
  const a=trees.find(t=>t.oak===variant);
  Object.assign(a,{state:'fallen',x:a.x+90,land:1});
  const {local,guest}=h.packet();
  assert.deepEqual(local.giantProps,guest.giantProps);
  assert.ok(local.giantProps.cut.includes(a.root));
  assert.deepEqual(local.giantProps.draw.find(row=>row[0]===a.id).slice(4,7),[a.h,variant,'fallen']);
 }
 assert.match(html,/const treeArt=\['tree','oak','pomegranate','fig','chestnut','wind-tree'\]/);
});

test('meadow is a low open slope with sparse shared trees and unchanged siege foundations',()=>{
 const h=host();let examples=0,seed;
 for(let i=1;i<100;i++){
  const n=Math.imul(i,2654435761)>>>0,w=h.reset(n);
  if(w.family!=='open grassland')continue;
  examples++;seed??=n;
  assert.ok(Math.max(...w.terrain.map(([,y])=>y))<=94);
  assert.ok(w.terrain.slice(1).every(([x,y],j)=>Math.abs(y-w.terrain[j][1])/(x-w.terrain[j][0])<.08));
  assert.equal(w.roots.length,6);
  assert.equal(w.castles.length,2);
  assert.equal(w.outposts.length,4);
  for(const {x} of w.outposts)assert.equal(h.engine.floorAt(x-60),h.engine.floorAt(x+60));
 }
 assert.ok(examples>=12);
 h.connect(seed);
 const {local,guest}=h.packet();
 assert.equal(local.war.landscapeFamily,'open grassland');
 assert.deepEqual(local.war.terrain,guest.war.terrain);
 assert.deepEqual(local.war.landscapeTrees,guest.war.landscapeTrees);
});

test('village sends a distinct rolling road without introducing extra siege objects',()=>{
 const h=host();let examples=0,seed;
 for(let i=1;i<100;i++){
  const n=Math.imul(i,2654435761)>>>0,w=h.reset(n);
  if(w.family!=='village countryside')continue;
  examples++;seed??=n;
  const floor=h.engine.floorAt;
  assert.ok(floor(1850)>floor(1155));
  assert.ok(floor(1850)>floor(2400));
  assert.equal(w.castles.length,2);
  assert.equal(w.outposts.length,4);
  assert.ok(w.terrain.slice(1).every(([x,y],j)=>Math.abs(y-w.terrain[j][1])/(x-w.terrain[j][0])<.21));
 }
 assert.ok(examples>=12);
 h.connect(seed);
 const {local,guest}=h.packet();
 assert.equal(local.war.landscapeFamily,'village countryside');
 assert.deepEqual(local.war.terrain,guest.war.terrain);
 assert.deepEqual(local.war.landscapeTrees,guest.war.landscapeTrees);
 assert.deepEqual(local.war.outposts,guest.war.outposts);
});
