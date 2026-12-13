'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),worker=fs.readFileSync(path.join(root,'pages-battle-worker.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
function match(){
 let sim,t=0,key=0;
 const ctx=vm.createContext({Date:{now:()=>t*1000/30},crypto:{randomUUID:()=>String(++key)},self:{setInterval(fn){sim=fn},postMessage(){}}});
 vm.runInContext(worker+'\nglobalThis.a={players,commanders,castles,outposts,recruit,sharesBodyLayer,floorAt};',ctx);
 const a=ctx.a,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));a.outposts.forEach(w=>w.hp=0);
 for(const castle of a.castles)castle.towers=[];
 return {...a,step(n){while(n--){t++;sim()}},deploy(team,role,x,d,axis=0){
  a.recruit(command[team],role);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x,y:a.floorAt(x),face:d,inv:0,last:1e8,bot:false,input:{axis}});
  if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y,face:d});
  return p;
 }};
}
for(const team of [0,1])test('mounted lancer crosses anchored friendly infantry and cavalry without pushing, side '+team,()=>{
 const a=match(),dir=team===0?1:-1,x=u=>2400+dir*u;
 const rider=a.deploy(team,'cavalry',x(-120),dir,dir*.77);
 const allies=[a.deploy(team,'spearman',x(-10),dir),a.deploy(team,'knight',x(27),dir),a.deploy(team,'cavalry',x(76),dir)];
 const starts=allies.map(p=>p.x);
 for(const ally of allies)assert.equal(a.sharesBodyLayer(rider,ally),false);
 a.step(36);
 assert.ok((rider.x-allies.at(-1).x)*dir>40);
 assert.deepEqual(allies.map(p=>p.x),starts);
 assert.ok(allies.every(p=>Math.abs(p.vx)<.01&&Math.abs(p.knock)<.01));
});
test('enemy contact, walls, dismounted infantry and Arena keep their original collision layer',()=>{
 const a=match(),p=a.deploy(0,'cavalry',4320,1,.88),foe=a.deploy(1,'spearman',4550,-1),ally=a.deploy(0,'knight',4380,1);
 assert.equal(a.sharesBodyLayer(p,foe),true);
 assert.equal(a.sharesBodyLayer({...p,mounted:false},ally),true);
 assert.equal(a.sharesBodyLayer({...p,team:undefined},{...ally,team:undefined}),true);
 a.step(52);assert.ok(p.x<=a.castles[1].door-18);
 assert.equal(ally.x,4380);
});
test('only one mounted shield, carried low and raised by a bent arm when guarding',()=>{
 const code=html.slice(html.indexOf('function lancerShieldPose('),html.indexOf('function paintedPerson('));
 const pose=vm.runInNewContext(code+'\nlancerShieldPose');
 const rest=pose(0,0,.22,1,.8),half=pose(.5,0,.22,1,.8),up=pose(1,0,.22,1,.8);
 assert.ok(rest.y>0&&rest.x>14&&rest.width<.8);
 assert.ok(rest.y>half.y&&half.y>up.y&&up.x>rest.x);
 assert.ok(up.elbowX<up.handX&&up.y<up.handY+7);
 const mounted=html.slice(html.indexOf('const lean=speed*.22'),html.indexOf('if(p.horseOnly)continue;if(p.mounted)'));
 assert.ok(mounted.includes("cutting(p.team===0?'red-shield':'shield'"));
 assert.equal((mounted.match(/lodgedShield\(p\)/g)||[]).length,1);
 assert.ok(!mounted.includes('g.translate(-5,-20)'));
});

test('head-on horses tuck into separate readable silhouettes without changing combat positions',()=>{
 const code=html.slice(html.indexOf('function lancerOutline('),html.indexOf('function lancerShieldPose('));
 const pieces=[];
 const {lancerOutline,riderHorseHead}=vm.runInNewContext(code+'\n({lancerOutline,riderHorseHead})',{lancerAtlas:{naturalWidth:0},cutHinge:(...pieces_)=>pieces.push(pieces_)});
 const free=lancerOutline(Infinity,0,false,0),near=lancerOutline(84,0,false,0),strike=lancerOutline(84,0,true,0);
 assert.equal(free.setback,0);
 assert.ok(near.setback>18&&near.headReach<free.headReach);
 assert.ok(strike.setback<near.setback*.5);
 assert.ok(near.lanceRest< -1.6);
 riderHorseHead(30,-61,near.headNod,near.headReach,0);
 assert.deepEqual(pieces[0].slice(0,2),['horse-head',30]);
 assert.equal(pieces[0][4],-1);
 assert.equal(pieces[0].at(-1),0);
});
