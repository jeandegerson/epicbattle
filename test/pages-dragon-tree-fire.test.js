'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function fixture(){
 const math=Object.create(Math);math.random=()=>.22;
 let id=0;
 return vm.runInNewContext(source+`\n({giantProps,propReady,wireGiantProps,resetGiantProps,dragonScorchTrees,
 dragonTick,recruit,players,commanders,outposts,castles,floorAt,setTick:t=>battleTick=t})`,
 {self:{setInterval(){},postMessage(){}},Math:math,crypto:{randomUUID:()=>String(++id)}});
}
const tree=(id,x,y,h=102)=>({id,kind:'tree',x,root:x,y,h,state:'ready',oak:0});
const data=a=>JSON.parse(JSON.stringify(a.wireGiantProps()));
for(const aim of [1,-1])test('the released breath ignites nearby trees in its plume only, direction '+aim,()=>{
 const a=fixture(),p={x:2000,y:140};a.setTick(90);
 const hit=tree(1,p.x+132*aim,85),behind=tree(2,p.x-140*aim,85),tooFar=tree(3,p.x+290*aim,85),tooLow=tree(4,p.x+195*aim,-105),lofted=tree(5,p.x+145*aim,85);
 lofted.state='air';
 const rubble={...tree(6,p.x+133*aim,85),kind:'rubble'};
 a.giantProps.splice(0,Infinity,hit,behind,tooFar,tooLow,lofted,rubble);
 a.dragonScorchTrees(p,aim,1,0);
 assert.equal(hit.burnAt,90);
 for(const q of [behind,tooFar,tooLow,lofted,rubble])assert.equal(q.burnAt,undefined);
 assert.deepEqual(data(a).fire,[[hit.root,90,78]]);
 assert.equal(a.propReady(hit),true,'giants may still pick up scorched trees');
 a.setTick(93);a.dragonScorchTrees(p,aim,1,0);
 assert.equal(hit.burnAt,90,'additional pulses do not restart its burn');
 Object.assign(hit,{state:'held',x:hit.x+10});
 assert.equal(data(a).fire,undefined,'never paint both an upright and a carried tree');
 assert.deepEqual(data(a).draw.find(q=>q[0]===1).slice(9),[90,78]);
 a.resetGiantProps();assert.equal(data(a).fire,undefined);
});
test('a fallen trunk uses its actual position and angle',()=>{
 const a=fixture(),p={x:2000,y:63};a.setTick(27);
 const timber=tree(1,500,102);
 Object.assign(timber,{x:2110,state:'fallen',turn:Math.PI/2});
 a.giantProps.splice(0,Infinity,timber);a.dragonScorchTrees(p,1,1,0);
 assert.equal(timber.burnAt,27);assert.deepEqual(data(a).cut,[500]);
 assert.deepEqual(data(a).draw[0].slice(9),[27,78]);
});
test('normal dragon attack code leaves trees alone during windup and ignites on release',()=>{
 const a=fixture(),red={team:0,gold:300},blue={team:1,gold:300};
 a.commanders.set({},red);a.commanders.set({},blue);
 a.recruit(red,'dragon');
 const p=[...a.players.values()][0];
 for(const tower of a.outposts)tower.hp=0;
 const gate=a.castles[1].door,x=gate-170,y=a.floorAt(x)+8;
 const hit=tree(1,x+142,y-9,94);a.giantProps.splice(0,Infinity,hit);
 a.setTick(100);
 Object.assign(p,{x,y,face:1,vx:0,vy:0,dragonMode:'gather',dragonAge:.1,dragonAim:1,dragonScorched:new Set(),dragonNextPulse:0,dragonFireTarget:null,dragonBreathPitch:.1,dragonLandedAttack:true});
 a.dragonTick(p);assert.equal(hit.burnAt,undefined);
 Object.assign(p,{x,y,face:1,vx:0,vy:0,dragonMode:'breath',dragonAge:.15,dragonNextPulse:0,dragonBreathPitch:.1});
 a.setTick(110);a.dragonTick(p);
 assert.equal(hit.burnAt,110);
});
test('scorched roots invalidate static art only on state changes; transient flames are culled',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const block=html.slice(html.indexOf('const cutGiantTrees='),html.indexOf('function drawGiantProps('));
 const flames=[],trees=[{x:500,h:110},{x:1800,h:115}],g={save(){},restore(){},globalAlpha:1};
 const context={artRevision:1,g,folioTrees:trees,war:{tick:100},folioFoot:(x,ground,cam)=>({x:x-cam,y:ground-80}),manuscriptFlame:(...v)=>flames.push(v)};
 const view=vm.runInNewContext(block+'\n({readGiantProps,drawStandingTreeFire})',context);
 const received={cut:[],draw:[],fire:[[500,97,53],[1800,99,78]]};
 view.readGiantProps(received);assert.equal(context.artRevision,2);
 view.readGiantProps(received);assert.equal(context.artRevision,2);
 view.drawStandingTreeFire(600,300,500,1100);
 assert.equal(flames.length,2);
 assert.equal(flames[0][0],195);
 context.war.tick=280;view.drawStandingTreeFire(600,300,500,1600);assert.equal(flames.length,2);
 view.readGiantProps({cut:[],draw:[]});assert.equal(context.artRevision,3);
});
