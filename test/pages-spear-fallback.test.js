'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
const s=source.slice(source.indexOf('const spearFallbackPlans='),source.indexOf('function tickBots('));
const ctx={W:4800,battleTick:500,castles:[{door:360,gate:360},{door:4440,gate:360}],
 floorAt:()=>80,maxFighterHealth:()=>102,spearScreenBrace:()=>undefined};
const p=vm.runInNewContext(s+'\n({planSpearFallback,spearFallbackInput})',ctx);
function fixture(team){
 const dir=team===0?1:-1,x=2400;
 const spear=(id,offset,extra={})=>({id,role:'spearman',team,x:x+dir*offset,y:80,face:dir,hp:100,st:90,grounded:true,...extra});
 const wounded=spear('wounded',70,{lastCombatTick:498,down:.35,hp:24});
 const rear=spear('rear',-30),bow=spear('bow',-85,{role:'archer',hp:68,unit:'crossbowman'});
 const spare=spear('distant',-470),enemy={id:'horse',x:x+dir*278,y:80,vx:-dir*220,mounted:true,face:-dir};
 return {dir,wounded,rear,bow,spare,enemy,allies:[wounded,rear,bow,spare]};
}
for(const team of [0,1]){
 test('a cavalry knockdown assigns a common fallback to the nearby spear and bow group, team '+team,()=>{
  const {dir,wounded,rear,bow,spare,enemy,allies}=fixture(team),plan=p.planSpearFallback(team,allies,[enemy],null,500);
  assert.ok(plan);assert.equal(plan.guard,rear.id);assert.ok(dir*(plan.anchor-rear.x)<0);
  assert.equal(plan.ids.has(spare.id),false);
  assert.equal(Math.sign(p.spearFallbackInput(rear,allies,[enemy],plan,{}).axis),-dir);
  assert.equal(Math.sign(p.spearFallbackInput(bow,allies,[enemy],plan,{}).axis),-dir);
  assert.equal(p.spearFallbackInput(wounded,allies,[enemy],plan,{}),undefined,'downed fighters are not moved by fiat');
  wounded.down=0;
  assert.equal(Math.sign(p.spearFallbackInput(wounded,allies,[enemy],plan,{}).axis),-dir);
 });
 test('the covering shot still uses existing bow logic if the archer is already screened, team '+team,()=>{
  const {dir,rear,bow,enemy,allies}=fixture(team);
  const plan=p.planSpearFallback(team,allies,[enemy],null,500);
  bow.x=rear.x-dir*95;bow.charging=true;bow.charge=.6;
  assert.equal(p.spearFallbackInput(bow,allies,[enemy],plan,{}),undefined);
  assert.equal(bow.charging,true);
 });
}
test('an unrelated casualty or a withdrawing rider does not trigger a group retreat',()=>{
 const {allies,enemy,wounded}=fixture(0);
 assert.equal(p.planSpearFallback(0,allies,[],null,500),null);
 assert.equal(p.planSpearFallback(0,allies,[{...enemy,vx:150}],null,500),null);
 wounded.lastCombatTick=400;
 assert.equal(p.planSpearFallback(0,allies,[enemy],null,500),null);
});
test('the anchor stays fixed and a finished retreat cannot immediately repeat',()=>{
 const {allies,enemy,rear}=fixture(0),plan=p.planSpearFallback(0,allies,[enemy],null,500);
 assert.equal(p.planSpearFallback(0,allies,[enemy],plan,520).anchor,plan.anchor);
 rear.hp=1;rear.dead=1;
 const lost=p.planSpearFallback(0,allies,[enemy],plan,521);
 assert.equal(lost.until,-1);
 assert.equal(p.planSpearFallback(0,allies,[enemy],lost,525).next,plan.next);
});
