const {clean:cleanDisplayName,rejected:blockedDisplayName}=require('./name-policy');
const {PROFILES,createMind,decide,incomingArrow,arrowGuardAim}=require('./bot-ai');
const {planSquad,chooseRecruit,mountedFormation,RECRUIT_COSTS:costs,ARMY_CAP}=require('./squad-ai');
const squadPlans=[null,null];
let nextSquadTick=0;
const http=require('node:http'),fs=require('node:fs'),{WebSocketServer}=require('ws'),{randomUUID}=require('node:crypto');
const artwork = new Map(['melun','gatehouse','ruling','tree','oak','sprig','initial','parchment','cuttings','outdoors','stone-cuttings','wizard-cuttings','lancer-cuttings'].map(name => [
  '/art/'+name+'.webp', [__dirname+'/art/'+name+'.webp', 'image/webp']
]));
artwork.set('/art/credits.html', [__dirname+'/art/credits.html', 'text/html; charset=utf-8']);
const server=http.createServer((req,res)=>{
  const route=req.url.split('?')[0];
  const file=route==='/' ? [__dirname+'/index.html','text/html; charset=utf-8'] : artwork.get(route);
  if(!file){res.writeHead(404);return res.end();}
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'});return res.end();}
  fs.readFile(file[0],(err,body)=>{
    if(err){res.writeHead(500);return res.end();}
    res.setHeader('Content-Type',file[1]);
    res.setHeader('Cache-Control',file[1]==='image/webp'?'public, max-age=3600':'no-cache');
    res.setHeader('Content-Length',body.length);
    res.end(req.method==='HEAD'?undefined:body);
  });
});
const wss=new WebSocketServer({server,maxPayload:2048});const players=new Map(), arrows=[], W=4800;const terrain=[[0,58],[360,58],[465,58],[535,65],[626,84],[719,120],[795,132],[874,124],[944,97],[1030,65],[1085,48],[1225,48],[1305,57],[1360,82],[1415,99],[1555,99],[1645,129],[1740,159],[1780,177],[1920,177],[1960,181],[2045,161],[2125,127],[2220,84],[2295,62],[2385,58],[2455,64],[2545,62],[2625,85],[2700,112],[2795,146],[2880,175],[3020,175],[3090,145],[3160,116],[3245,99],[3385,99],[3450,81],[3540,54],[3575,49],[3715,49],[3735,55],[3830,96],[3900,126],[3990,137],[4090,120],[4175,92],[4260,62],[4335,58],[4440,58],[4800,58]];const floorIndex=new Uint8Array(W+1);
const fightAid=new WeakMap();
for(let x=0,j=1;x<=W;x++){
 while(j<terrain.length-1&&x>terrain[j][0])j++;
 floorIndex[x]=j;
}
function floorAt(x){
 if(x>W)return 0;
 const j=floorIndex[Math.max(0,Math.ceil(x))];
 const [a,y]=terrain[j-1],[b,z]=terrain[j];
 return y+(z-y)*Math.max(0,(x-a)/(b-a));
}
const INFANTRY_HP_BONUS=12;
function baseFighterHealth(p){
 return p.unit==='wizard'?66:p.unit==='giant'?430:p.unit==='dragon'?285:p.role==='archer'?75:p.role==='spearman'?90:p.role==='axeman'?110:100;
}
function frontlineInfantry(p){
 return p.team!==undefined&&(p.unit==='knight'||p.unit==='spearman'||p.unit==='axeman');
}
function maxFighterHealth(p){
 return baseFighterHealth(p)+(frontlineInfantry(p)?INFANTRY_HP_BONUS:0);
}
const horses=Array.from({length:0},(_,i)=>{const x=900+i*2600;return {id:'horse-'+i,x,y:floorAt(x),vx:0,face:1,hp:100,rider:null}});function hurtHorse(h,damage,dir){if(!h.hp||!(damage>0))return;h.hp=Math.max(0,h.hp-varyDamage(damage));h.hit=.25;if(!h.hp){h.dead=12;const rider=[...players.values()].find(p=>p.id===h.rider);h.fallV=rider?.vx??h.vx;h.fallVy=rider?.vy||0;h.fallDir=dir;h.vx=0;if(rider){rider.mounted=false;rider.horse=null;rider.vy=155+Math.abs(h.fallV)*.12;rider.knock=h.fallV*.65+dir*90;rider.impact=.45;rider.impactDir=dir;rider.impactBounce=1}h.rider=null}}function spawn(p){fightAid.delete(p);if(p.horse)p.horse.rider=null;Object.assign(p,{lastCombatTick:battleTick,honorKills:0,honorAssists:0,honor:undefined,criticalSeq:undefined,shieldHealth:undefined,shieldBroken:undefined,bodyArrows:undefined,shieldArrows:undefined,axeParryUntil:0,axeParryReady:0,axeParryUsed:false,axeDeflectSeq:undefined,bodyPassUntil:0,bodyPassX:undefined,bodyMove:0,crowdTicks:0,archerTurnDir:0,archerTurnSince:0,archerTurnAt:-60,burn:0,x:100+Math.random()*(W-200),y:0,vy:0,vx:0,knock:0,impact:0,stagger:0,staggerDir:0,down:0,downDir:0,crouch:false,impactDir:0,impactGuard:false,jumpHeld:false,land:0,grounded:true,phase:0,hp:maxFighterHealth(p),st:100,face:1,shieldAngle:0,guardHeld:false,guardFace:1,retreatAim:false,guardExhausted:false,attack:0,attackTotal:0,windup:0,swing:0,power:0,charge:0,charging:false,struck:false,block:false,dead:0,inv:1.5,input:{}});p.y=floorAt(p.x);p.mounted=false;p.mountHeld=false;p.horse=null}
wss.on('connection',ws=>{if(players.size>=34)return ws.close(1013,'Arena full');const p={id:randomUUID(),name:'Knight',role:'knight',chosen:false,kills:0};spawn(p);players.set(ws,p);ws.send(JSON.stringify({you:p.id}));ws.on('message',raw=>{try{const m=JSON.parse(raw);if(!m||typeof m!=='object')return;if(commanders.has(ws)){const c=commanders.get(ws);if(m.recruit)recruit(c,m.recruit);if(m.restart&&victory!==null)resetConquest();return}if((m.mode==='conquest'||m.mode==='conquest-cpu')&&!p.chosen){conquestJoin(ws,p,m);return}if(typeof m.name==='string'&&!p.chosen){p.role=['archer','spearman'].includes(m.role)?m.role:'knight';const displayName=cleanDisplayName(m.name);if(blockedDisplayName(displayName)){ws.send(JSON.stringify({error:'Choose a different fighter name.'}));ws.close(1008,'Choose a different fighter name.');return}p.name=displayName||(p.role==='archer'?'Archer':p.role==='spearman'?'Spearman':'Knight');p.chosen=true;spawn(p);const other=[...players.values()].find(q=>q!==p&&q.chosen&&!q.dead&&q.team===p.team);if(other){p.x=Math.max(100,Math.min(W-100,other.x+(other.x<W/2?180:-180)));p.y=floorAt(p.x);p.face=p.x<other.x?1:-1}}if(m.addAI===true&&p.chosen){if(Date.now()-(p.lastAI||0)>700){p.lastAI=Date.now();addBot(p)}return}if(Number.isSafeInteger(m.seq)&&m.seq>(p.pendingInputSeq||0))p.pendingInputSeq=m.seq;p.input={aimX:Number.isFinite(m.aimX)?Math.max(0,Math.min(1,m.aimX)):undefined,aimY:typeof m.aimY==='number'&&Number.isFinite(m.aimY)?Math.max(-1,Math.min(1,m.aimY)):0,axis:typeof m.axis==='number'&&Number.isFinite(m.axis)?Math.max(-1,Math.min(1,m.axis)):Number(m.right===true)-Number(m.left===true),left:m.left===true,right:m.right===true,jump:m.jump===true,hit:m.hit===true,block:m.block===true,mount:m.mount===true,crouch:m.crouch===true,pass:m.pass===true};p.last=Date.now()}catch{}});ws.on('close',()=>{players.delete(ws);if(commanders.delete(ws)){commanders.delete(cpuKey);resetConquest()}});ws.on('error',()=>{players.delete(ws);if(commanders.delete(ws)){commanders.delete(cpuKey);resetConquest()}})});
// Keep the same 30 Hz simulation and compatible JSON names, but send
// presentation state only. Server bookkeeping and double precision stay here.
const PUBLIC_STATE=['burn','fire','dragonMode','dragonAge','dragonBeat','dragonOpen','dragonBreathPitch','unit','id','name','role','team','bot','temperament','chosen','inputSeq','hp','st','kills','honor','criticalSeq','x','y','vx','vy','face',
 'attack','attackTotal','block','bowAim','bowRetreat','charge','charging','clashSeq','clashX','clashY','climbing',
 'crouch','braced','dead','down','downDir','grounded','hitZone','horse','impact','impactDir','impactGuard','impactSeq',
 'impactStrength','inv','land','mounted','power','retreatAim','shieldAngle','spearAim','stagger','staggerDir',
 'struck','swing','windup','shieldHealth','shieldBroken','bodyArrows','shieldArrows','giantPhase','giantAge','giantReach','giantCarry','giantLine','giantPropHeld','giantStride','giantFootfall','giantFootX','giantThump','stompX','grabbedBy','hurled','wizardPose','wizardAge','wizardAim','wizardCaught','wizardSpin'];
const POSITION_KEYS=new Set(['x','y','vx','vy','clashX','clashY','giantStride','giantFootX']);
function wirePlayer(p){
 const result={};
 for(const key of PUBLIC_STATE){
  const value=p[key];
  if(value===undefined)continue;
  if(typeof value==='number'&&!Number.isInteger(value)){
   const scale=POSITION_KEYS.has(key)?10:1000;result[key]=Math.round(value*scale)/scale;
  }else result[key]=value;
 }
 if(p.axeParryUntil>battleTick){
  result.axeParry=(p.axeParryUntil-battleTick)*dt;
  result.axeParryHeight=Math.round(p.axeParryHeight);
 }
 if(p.axeDeflectSeq)result.axeDeflectSeq=p.axeDeflectSeq;
 return result;
}
const dt=1/30;
const commanders=new Map();const cpuKey={};let victory=null;const castles=[{x:100,door:360,gate:360,capture:0,occupants:0},{x:4700,door:4440,gate:360,capture:0,occupants:0}];function commanderName(raw){return cleanDisplayName(raw)}
function conquestJoin(ws,p,m){const name=commanderName(m.name);if(!name||blockedDisplayName(name)){const error=name?'Choose a different commander name.':'Commander name required';ws.send(JSON.stringify({error}));ws.close(1008,error);return}if(commanders.size>=2||(m.mode==='conquest-cpu'&&commanders.size)){ws.send(JSON.stringify({error:'Conquest is full'}));ws.close();return}const team=commanders.size===0?0:1-[...commanders.values()][0].team;players.delete(ws);commanders.set(ws,{team,name,gold:240,order:'advance',next:0});if(m.mode==='conquest-cpu')commanders.set(cpuKey,{team:1,name:'Computer',gold:240,order:'advance',next:0,cpu:true,think:0});ws.send(JSON.stringify({conquest:true,team,cpu:commanders.has(cpuKey),recruits:{costs,cap:ARMY_CAP}}));}function recruit(c,role){if(victory!==null||commanders.size<2||!Object.hasOwn(costs,role)||c.gold<costs[role]||armySize(c.team)>=ARMY_CAP)return;if((role==='dragon'||role==='giant'||role==='wizard')&&[...players.values()].some(p=>p.team===c.team&&p.unit===role&&!p.dead))return;c.gold-=costs[role];const p={id:randomUUID(),name:role,role:role==='cavalry'?'knight':role,unit:role,team:c.team,deployedAt:battleTick,bot:true,chosen:true,kills:0};spawn(p);if(role==='giant'){p.giantPhase='walk';p.giantAge=0}if(role==='dragon'){p.dragonMode='walk';p.dragonAge=0;p.dragonOpen=.23;}p.x=c.team===0?390:4410;p.y=floorAt(p.x);p.face=c.team===0?1:-1;if(role==='cavalry'){const horse={id:randomUUID(),team:c.team,x:p.x,y:p.y,vx:0,face:p.face,hp:100,rider:p.id};horses.push(horse);p.horse=horse;p.mounted=true}players.set(p,p);minds.set(p.id,createMind());}function cpuCommand(){const c=commanders.get(cpuKey);if(!c||battleTick<(c.think||0))return;c.think=battleTick+30+Math.floor(Math.random()*45);const own=[...players.values()].filter(p=>p.team===1&&!p.dead),enemy=[...players.values()].filter(p=>p.team===0&&!p.dead);const squad=squadPlans[1],role=chooseRecruit(own,enemy,castles[1],c.gold,.63,battleTick);
c.order=squad?.stage||'press';if(role&&c.gold>=costs[role])recruit(c,role);
}function reward(team,amount){if(team===undefined)return;const c=[...commanders.values()].find(c=>c.team===team);if(c)c.gold+=amount}function gateLimit(p,x){if(p.team===undefined)return x;const c=castles[1-p.team];if(c.gate<=0)return x;return p.team===0?Math.min(x,c.door-18):Math.max(x,c.door+18)}
const OUTPOST_HP=280,OUTPOST_PRIZE=150,GOLD_PER_SECOND=2;
function garrison(x,team,id,perch,offset=0,spread=37){
 const front=team===0?1:-1;
 return [
  {x:x-front*spread,team,id:id+'-rear',perch:perch+6,offset:offset+33},
  {x:x+front*spread,team,id:id+'-front',perch,offset},
 ];
}
// Two checkpoints on each approach, 695 units apart with a wide central field.
const outposts=[[1850,0],[2950,1],[1155,0],[3645,1]].map(([x,team],slot)=>{
 const id='watch-'+team+'-'+(slot<2?'front':'rear');
 return {id,x,team,hp:OUTPOST_HP,max:OUTPOST_HP,renderHeight:290,renderWidth:146,archers:garrison(x,team,id,134,slot*16)};
});
const WATCH_ARCHER_CAP=3;
// Recruits leave the marching roster while on duty, but still use an army slot.
const watchRecruits=new Map();
const originalWatchArchers=new Map(outposts.map(t=>[t,t.archers.slice()]));
function armySize(team){
 let n=0;
 for(const p of players.values())if(p.team===team&&!p.dead)n++;
 for(const {p} of watchRecruits.values())if(p.team===team)n++;
 return n;
}
// An empty perch is not a task. Judge pressure at each watch independently;
 // a fight at the forward watch should not pull recruits into the rear watch.
function watchRangedNeed(post,enemies){
 let nearest=Infinity,incoming=0,close=0;
 for(const q of enemies){
  if(q.dead||q.unit==='horse')continue;
  const dx=q.x-post.x,d=Math.abs(dx);
  if(d>480)continue;
  nearest=Math.min(nearest,d);
  if(d<205)close++;
  if(d<365&&(q.vx||0)*Math.sign(dx)<-24)incoming++;
 }
 const hitRecently=battleTick-(post.damaged??-9999)<75;
 const urgent=nearest<=168||(hitRecently&&nearest<=255)||close>=2;
 const threatened=urgent||incoming>=2||(hitRecently&&nearest<=365);
 return {nearest,urgent,threatened};
}
function watchArcherOrder(p,allies,enemies,needs,preview=false){
 if(!needs||(p.unit!=='archer'&&p.unit!=='crossbowman')||p.dead||p.down||p.burn||p.grabbedBy||p.hurled||p.wizardCaught||
    p.moraleRetreat||p.attack||p.charging||!p.grounded||(p.watchPerchRestUntil||0)>battleTick)return;
 const dir=p.team===0?1:-1;
 let post=null,nearest=Infinity;
 for(const t of outposts){
  const dx=t.x-p.x,d=Math.abs(dx),need=needs.get(t);
  if(t.team!==p.team||!t.hp||!need?.threatened||dir*dx< -32||d>300||d>=nearest)continue;
  const guards=t.archers.filter(a=>!a.dead).length;
  if(guards>=WATCH_ARCHER_CAP)continue;
  // Keep the only nearby ranged fighter with an advancing screen unless
  // the watch itself is in immediate danger and has lost a defender.
  const ahead=q=>q!==p&&!q.dead&&!q.down&&!q.moraleRetreat&&dir*(q.x-p.x)>12&&dir*(q.x-p.x)<450;
  const escort=allies.some(q=>ahead(q)&&q.role!=='archer'&&q.unit!=='wizard'&&q.unit!=='dragon'&&
    (dir*(q.vx||0)>14||dir*(q.x-t.x)>28));
  const cover=allies.some(q=>ahead(q)&&(q.unit==='archer'||q.unit==='crossbowman'));
  if(escort&&!cover&&(!need.urgent||guards>=2))continue;
  post=t;nearest=d;
 }
 if(!post)return;
 if(nearest>17){
  const axis=Math.sign(post.x-p.x);
  if(enemies.some(q=>!q.dead&&(q.x-p.x)*axis>=0&&(post.x-q.x)*axis>=0&&
    Math.abs(q.x-p.x)<123&&Math.abs(q.y-p.y)<82))return;
  const order={axis:axis*.86,pass:true};
  return preview?{post,distance:nearest,urgent:needs.get(post).urgent,order}:order;
 }
 return preview?{post,distance:nearest,urgent:needs.get(post).urgent}:occupyRangedPerch(p,post);
}
function occupyRangedPerch(p,post){
 const open=post.archers.findIndex(a=>a.dead);
 const pos=open>=0?post.archers[open]:{x:post.x,perch:132};
 const a={id:p.id,team:p.team,x:pos.x,perch:pos.perch,offset:46,recruited:true,unit:p.unit,
  face:p.team===0?1:-1,hp:p.hp,honor:p.honor,nextShot:Math.max(battleTick+46,p.crossbowReloadUntil||0),shot:0};
 if(open>=0)post.archers[open]=a;else post.archers.push(a);
 watchRecruits.set(p.id,{p,post,archer:a,quietSince:null});players.delete(p);
 p.input={};p.vx=0;p.vy=0;p.knock=0;
 return {};
}
// Paid reinforcements share the watchtower roster lifecycle but do not
// automatically abandon an attack just because a castle perch is empty.
function castleRangedNeed(team,allies,enemies){
 const castle=castles[team],dir=team===0?1:-1;
 let nearest=Infinity,approaching=0,target=null;
 for(const e of enemies){
  const d=Math.abs(e.x-castle.door);
  if(e.dead||e.unit==='horse'||d>810)continue;
  if(d<nearest){nearest=d;target=e;}
  if(d<510||dir*(e.vx||0)<-15)approaching++;
 }
 const emergency=nearest<225||(nearest<460&&approaching>=3);
 const underPressure=emergency||nearest<405||approaching>=2;
 const alive=castle.towers.reduce((n,t)=>n+t.archers.filter(a=>!a.dead).length,0);
 const support=allies.filter(a=>!a.dead&&(a.unit==='archer'||a.unit==='crossbowman')&&dir*(a.x-castle.door)>285).length;
 const attack=allies.some(a=>!a.dead&&dir*(a.x-castle.door)>575);
 const desired=!underPressure?0:emergency?6:attack&&support===0?0:4;
 return {castle,nearest,target,desired,alive};
}
function castleArcherOrder(p,enemies,need,preview=false){
 if(!need||need.alive>=need.desired||p.dead||p.down||p.burn||p.grabbedBy||p.hurled||p.wizardCaught||
    p.moraleRetreat||p.attack||p.charging||!p.grounded||(p.castlePerchRestUntil||0)>battleTick||
    (p.unit!=='archer'&&p.unit!=='crossbowman')||Math.abs(p.x-need.castle.door)>270)return;
 let post=null,score=Infinity;
 for(const t of need.castle.towers){
  if(!t.archers.some(a=>a.dead))continue;
  const cost=Math.abs(t.x-p.x)+Math.abs(t.x-need.target.x)*.46;
  if(cost<score){score=cost;post=t;}
 }
 if(!post)return;
 const distance=Math.abs(post.x-p.x);
 if(distance>17){
  const axis=Math.sign(post.x-p.x);
  if(enemies.some(q=>!q.dead&&(q.x-p.x)*axis>=0&&(post.x-q.x)*axis>=0&&
     Math.abs(q.x-p.x)<100&&Math.abs(q.y-p.y)<82))return;
  const order={axis:axis*.86,pass:true};
  return preview?{post,distance,urgent:need.desired===6,need,order}:order;
 }
 if(preview)return {post,distance,urgent:need.desired===6,need};
 const order=occupyRangedPerch(p,post);need.alive++;
 return order;
}
function releaseQuietReserves(castleNeeds,watchNeeds){
 for(const [id,entry] of watchRecruits){
  const {p,post,archer}=entry;
  const castle=!!post.castlePerches;
  const nearby=castle?castleNeeds[p.team].nearest<810:(watchNeeds.get(post)?.nearest??Infinity)<480;
  if(nearby){entry.quietSince=null;continue;}
  entry.quietSince??=battleTick;
  if(battleTick-entry.quietSince<300)continue;
  watchRecruits.delete(id);archer.dead=true;archer.shot=0;
  const dir=p.team===0?1:-1;
  p.x=post.x+dir*24;p.y=floorAt(p.x);p.grounded=true;p.face=dir;
  p.vx=0;p.vy=0;p.input={};p[castle?'castlePerchRestUntil':'watchPerchRestUntil']=battleTick+240;
  if(p.unit==='crossbowman')p.crossbowReloadUntil=Math.max(p.crossbowReloadUntil||0,archer.nextShot||0);
  players.set(p,p);
 }
}
function releaseWatchRecruits(post,attackingTeam){
 for(const a of post.archers){
  const entry=watchRecruits.get(a.id);
  if(!entry)continue;
  const {p}=entry;
  watchRecruits.delete(a.id);a.dead=true;a.shot=0;
  const dir=p.team===0?-1:1;
  p.x=post.x+dir*29;p.y=floorAt(p.x)+a.perch-55;
  p.vy=-135;p.knock=dir*70;p.grounded=false;p.down=.65;p.downDir=dir;p.inv=0;
  p.input={};players.set(p,p);
  applyDamage(p,24,p.x,p.y+28,dir);
  if(!p.hp)awardDefeat(p,null,attackingTeam);
 }
}
function resetWatchRecruits(){
 for(const {p} of watchRecruits.values()){minds.delete(p.id);fightAid.delete(p);}
 watchRecruits.clear();
 for(const t of outposts)t.archers.splice(0,t.archers.length,...originalWatchArchers.get(t));
 for(const c of castles)for(const t of c.towers)t.archers.splice(0,t.archers.length,...t.castlePerches);
}
function nearestEnemyWatch(p,towers){
 const dir=p.team===0?1:-1;
 let chosen=null,score=Infinity;
 for(const tower of towers){
  if(!tower.hp||tower.team!==1-p.team)continue;
  const delta=tower.x-p.x,distance=Math.abs(delta)+(delta*dir< -85?110:0);
  if(distance<score){score=distance;chosen=tower}
 }
 return chosen;
}
for(let t=0;t<castles.length;t++){
 const c=castles[t];
 c.towers=[-134,134].map((dx,i)=>{
  const x=c.door+dx,perch=i?209:225;
  const renderHeight=perch+93,renderWidth=Math.round((perch+57)*.57);
  const id='castle-'+t+'-'+i, gallery=Math.round(renderHeight*.465);
  const archers=garrison(x,t,id,gallery,i*16,36);
  archers.push({x,team:t,id:id+'-center',perch:gallery+3,offset:17+i*16});
  // Keep reset templates off the wire; the live slots are the existing archers array.
  const tower={x,team:t,perch,renderHeight,renderWidth,archers};
  Object.defineProperty(tower,'castlePerches',{value:archers.slice()});
  return tower;
 });
}
function watchHit(tower,damage,attackingTeam){
 if(!tower||!tower.hp||attackingTeam===tower.team||damage<=0)return false;
 tower.hp=Math.max(0,tower.hp-varyDamage(damage));tower.damaged=battleTick;
 if(!tower.hp){
  tower.fell=battleTick;
  releaseWatchRecruits(tower,attackingTeam);
  if(attackingTeam===1-tower.team)reward(attackingTeam,OUTPOST_PRIZE);
 }
 return true;
}
const garrisonById=new Map();
for(const post of [...castles.flatMap(c=>c.towers),...outposts]){
 for(const a of post.archers)garrisonById.set(a.id,a);
}
const towerAimTurns=new WeakMap();
function fireTower(archer,enemy,options){
 if(archer.dead)return;
 const recruit=archer.recruited?watchRecruits.get(archer.id)?.p:null;
 if(recruit)archer.honor=recruit.honor;
 const bolt=archer.unit==='crossbowman',range=bolt?Math.min(430,options.range):options.range;
 const damage=bolt?16:options.damage,delay=options.delay+(bolt?42:0);
 const t=archer.team,dir=t===0?1:-1,x=archer.x,y=floorAt(x)+(archer.perch||96);
 let target=null,closest=range,forwardTarget=null,forwardDist=range;
 const face=archer.face||dir;
 for(const p of enemy){
  const distance=Math.abs(p.x-x);
  if(distance<closest){target=p;closest=distance;}
  if((p.x-x)*face>0&&distance<forwardDist){forwardTarget=p;forwardDist=distance;}
 }
 if(!target)for(const h of runawayTargets[1-t]){
  const distance=Math.abs(h.x-x);
  if(isRunaway(h)&&distance<closest&&horsePathOpen(x,h.x)){target=h;closest=distance;}
 }
 if(!target){towerAimTurns.delete(archer);return;}

 // Similar targets either side of a tower used to swap the sprite every
 // tick. Prefer the one already in view, and confirm an actual crossing.
 if(forwardTarget&&forwardDist-closest<48)target=forwardTarget;
 const flight=Math.max(bolt?.22:.30,Math.min(.95,Math.abs(target.x-x)/(bolt?850:660)));
 const offset=target.x+(target.vx||0)*flight*.51-x,vx=offset/flight;
 const vy=(target.y+42-y+190*flight*flight)/flight;
 const wanted=Math.sign(vx)||face;
 if(wanted!==face){
  if(Math.abs(offset)<16){towerAimTurns.delete(archer);return;}
  const pending=towerAimTurns.get(archer);
  if(pending?.dir!==wanted){towerAimTurns.set(archer,{dir:wanted,since:battleTick});return;}
  if(battleTick-pending.since<5)return;
 }
 towerAimTurns.delete(archer);
 archer.aim=Math.atan2(vy,Math.max(10,Math.abs(vx)));
 archer.face=wanted;
 if(!archer.nextShot)archer.nextShot=battleTick+(archer.offset||0);
 if(battleTick<archer.nextShot)return;
 archer.nextShot=battleTick+delay+Math.floor(Math.random()*16);
 archer.shot=battleTick;
 if(bolt&&recruit)recruit.crossbowReloadUntil=battleTick+90;
 arrows.push({id:randomUUID(),owner:archer.id||'watch-'+t,team:t,x,y,vx,vy,damage,...(bolt?{bolt}:{}),honor:archer.honor||0,life:2.4});
}
function clearTowerArcher(a){
 towerAimTurns.delete(a);
 a.honorKills=0;a.honorAssists=0;delete a.honor;delete a.kills;
 a.nextShot=0;a.shot=0;a.aim=0;a.face=a.team===0?1:-1;
}
function resolveWatchStrikes(tower,enemy){
 for(const p of enemy){
  if(!p.attack){p.watchHit=false;continue;}
  if(!tower.hp||p.team===tower.team||p.watchHit||p.role==='archer'||p.unit==='dragon')continue;
  const reach=(p.mounted?120:p.role==='spearman'?103:72);
  const dx=(tower.x-p.x)*(p.face||1);
  if(dx < -15||dx>reach||Math.abs(p.y-floorAt(tower.x))>75)continue;
  if(p.attackTotal-p.attack+1e-8>=p.windup&&p.attackTotal-p.attack<=p.windup+p.swing+.04){
   p.watchHit=true;watchHit(tower,[7,11,17][p.power||0]+(p.mounted?4:0),p.team);
  }
 }
}
function arrowWatchHit(a,ox,oy){
 if(a.team===undefined||!commanders.size)return false;
 const dx=a.x-ox;if(Math.abs(dx)<.01)return false;
 let hit=null,closest=Infinity;
 // Strike whichever intact tower the arrow crossed first.
 for(const t of outposts){
  if(!t.hp||t.team===a.team)continue;
  const time=(t.x-Math.sign(dx)*23-ox)/dx;
  if(time<0||time>1||time>=closest)continue;
  const altitude=oy+(a.y-oy)*time-floorAt(t.x);
  if(altitude<48||altitude>187)continue;
  hit=t;closest=time;
 }
 return watchHit(hit,Math.max(1,Math.round(a.damage*.10)),a.team);
}
// Closed doors are solid to bodies, not to a weapon reaching past an ally.
function gateStrikeReach(p){
 if(p.role==='archer'||p.unit==='dragon')return 0;
 return p.mounted&&p.unit==='cavalry'?174:p.role==='spearman'||p.unit==='cavalry'?119:73;
}
function gateScreened(p,castle,defenders,dir){
 const reach=Math.min(110,gateStrikeReach(p)+8);
 return defenders.some(q=>{
  const depth=(q.x-castle.door)*dir,dist=(q.x-p.x)*dir;
  return depth<=-7&&depth>=-147&&dist>=-14&&dist<=reach&&Math.abs(q.y-p.y)<56&&(q.down||0)<.35;
 });
}
function resolveGateStrikes(castle,enemy,defenders,dir){
 for(const p of enemy){
  if(!p.attack){p.gateHit=false;continue;}
  if(castle.gate<=0||p.gateHit||p.down>0||p.face!==dir)continue;
  const elapsed=p.attackTotal-p.attack,dist=(castle.door-p.x)*dir,reach=gateStrikeReach(p);
  if(!reach||dist<0||dist>reach||Math.abs(p.y-floorAt(castle.door))>57)continue;
  if(elapsed+1e-8<p.windup||elapsed>p.windup+(p.swing||dt)+dt)continue;
  if(gateScreened(p,castle,defenders,dir))continue;
  hurtGate(castle,(p.role==='axeman'?[15,24,38]:[7,12,20])[p.power||0]);p.gateHit=true;
 }
}
// Passing affects only the body solver. Weapon/arrow tests, floor, and gate
// boundaries are resolved independently, so a passing fighter can still be hit.
function sharesBodyLayer(p,q){
 if((p.team===undefined)!==(q.team===undefined)||p.unit==='giant'||q.unit==='giant'||p.grabbedBy||q.grabbedBy||p.hurled||q.hurled||p.wizardCaught||q.wizardCaught)return false;
 if(p.team===undefined||p.team!==q.team)return true;
 // Conquest has one horizontal lane. A mounted lancer takes the
 // adjacent friendly lane, without separation forces or knockback.
 if(p.unit==='cavalry'&&p.mounted||q.unit==='cavalry'&&q.mounted)return false;
 const goal=castles[1-p.team];
 return !(p.role==='standard'||q.role==='standard'||(p.role==='archer')!==(q.role==='archer')||
  goal.gate<=0&&Math.abs(p.x-goal.door)<330&&Math.abs(q.x-goal.door)<330&&(p.mounted||q.mounted));
}
function bodySpacing(p,q){
 const hostile=p.team!==q.team||p.team===undefined;
 return hostile&&(p.mounted||q.mounted)?(p.mounted&&q.mounted?84:60):30;
}
function chooseBodyPasses(bodies){
 for(const p of bodies){
  const move=p.unit==='dragon'?Math.max(-1,Math.min(1,p.vx/175)):p.bodyMove||0;
  const dir=Math.sign(move),advance=(p.x-(p.bodyPassX??p.x))*dir;
  p.bodyPassX=p.x;
  if(Math.abs(move)<.15||p.down>.35){
   p.crowdTicks=0;continue;
  }
  if(p.input?.pass){
   p.bodyPassUntil=battleTick+10;p.crowdTicks=0;continue;
  }
  if(!p.bot||p.input?.gateStrike||p.attack||p.input?.block||p.input?.hit||p.stagger>.17){
   p.crowdTicks=0;continue;
  }
  if(battleTick<(p.bodyPassUntil||0)){p.crowdTicks=0;continue;}
  const trapped=bodies.find(q=>{
   if(p===q||q.down>.35||!sharesBodyLayer(p,q)||Math.abs(q.y-p.y)>49)return false;
   const dist=(q.x-p.x)*dir,span=bodySpacing(p,q);
   return dist>=-5&&dist<=span+7;
  });
  if(!trapped){p.crowdTicks=0;continue;}
  const escaping=(p.input?.aimY||0)<-.12&&move*(p.face||dir)<0;
  const dragonBreak=p.unit==='dragon'&&['peel','evade','swoop'].includes(p.dragonMode);
  if(escaping||dragonBreak||Math.abs(move)>.31&&advance<2.65){
   p.crowdTicks=(p.crowdTicks||0)+1;
   const friendly=p.team!==undefined&&p.team===trapped.team;
   if(p.crowdTicks>=(escaping||dragonBreak?3:friendly?7:10)){
    p.bodyPassUntil=battleTick+(p.mounted?16:19);
    p.crowdTicks=0;
   }
  }else p.crowdTicks=0;
 }
}
// Riderless Conquest horses are combat targets, not troops: they neither
// occupy a castle nor earn a kill bounty. Arena mounts still work as before.
const runawayTargets=[[],[]];
function isRunaway(h){return h.team!==undefined&&h.hp>0&&!h.rider;}
function refreshRunawayTargets(){
 runawayTargets[0].length=runawayTargets[1].length=0;
 for(const h of horses)if(isRunaway(h))runawayTargets[h.team].push(h);
}
function horsePathOpen(x,to){
 return !castles.some(c=>c.gate>0&&(x-c.door)*(to-c.door)<0);
}
function fleeHorse(h,field){
 const teamDir=h.team===0?1:-1,homeward=-teamDir;
 if(h.looseAt===undefined){
  h.looseAt=battleTick;h.fleeUntil=battleTick+36;
  h.fleeFace=Math.sign(h.vx)||h.face||homeward;
  if(Math.abs(h.vx)<95)h.vx=h.fleeFace*95;
 }
 const age=battleTick-h.looseAt;
 const threats=field[1-h.team];
 if(battleTick>=h.fleeUntil){
  let left=420,right=420;
  for(const q of threats){
   if(q.dead||q.y-h.y>170)continue;
   const dx=q.x-h.x;
   if(dx<0)left=Math.min(left,-dx);else right=Math.min(right,dx);
  }
  // Turn away from an approaching threat. Once clear, seek our own exit.
  const away=left<right?1:-1,tight=Math.min(left,right)<240;
  h.fleeFace=tight&&Math.abs(left-right)>36?away:homeward;
  h.fleeUntil=battleTick+(tight?27:42);
 }
 const exit=homeward<0?h.x<=36:h.x>=W-36;
 if(exit&&age>63)return false; // the mount reached the end of the battlefield
 const foeGate=castles[1-h.team];
 const probing=h.x+h.fleeFace*68;
 if(probing<30||probing>W-30||
    foeGate.gate>0&&Math.abs(h.x-foeGate.door)<76&&(foeGate.door-h.x)*h.fleeFace>0&&
    (probing-foeGate.door)*(h.x-foeGate.door)<=0){
  h.fleeFace*=-1;h.fleeUntil=battleTick+41;
 }
 const gallop=age<98?413:324;
 const speed=h.hit>.07?gallop*.56:gallop;
 const acc=(h.vx*h.fleeFace<0?760:545)*dt;
 h.vx+=Math.max(-acc,Math.min(acc,h.fleeFace*speed-h.vx));
 const nx=Math.max(25,Math.min(W-25,h.x+h.vx*dt));
 if(foeGate.gate>0&&(h.x-foeGate.door)*(nx-foeGate.door)<0){
  h.vx=0;h.fleeFace=Math.sign(h.x-foeGate.door);h.fleeUntil=battleTick+45;
 }else h.x=nx;
 h.y=floorAt(h.x);
 if(Math.abs(h.vx)>35)h.face=Math.sign(h.vx);
 return true;
}
function runawayHorseOrder(p,m,nearest){
 // An immediate troop threat or ongoing attack wins over chasing a horse.
 if(!p.grounded||p.down||p.stagger>.12||p.burn||p.attack||p.unit==='standard'||p.state==='retreat'||p.moraleRetreat||
    nearest&&Math.abs(nearest.x-p.x)<(p.role==='archer'?370:200)){m.runawayHorse=null;return null;}
 let target=null,best=p.role==='archer'?440:p.mounted?370:155;
 for(const h of runawayTargets[1-p.team]){
  if(!isRunaway(h)||Math.abs(h.y-p.y)>105||!horsePathOpen(p.x,h.x))continue;
  const gap=Math.abs(h.x-p.x),score=gap-(m.runawayHorse===h.id?14:0);
  if(score<best){target=h;best=score;}
 }
 if(!target){m.runawayHorse=null;return null;}
 m.runawayHorse=target.id;
 const gap=Math.abs(target.x-p.x),dir=Math.sign(target.x-p.x)||p.face;
 if(p.role==='archer'){
  if(p.face!==dir&&!p.charging)return {axis:dir*.38,lookDir:dir};
  const speed=650+Math.min(1,Math.max(.66,p.charge)/1.2)*650;
  let t=gap/speed;
  for(let i=0;i<3;i++)t=Math.max(.04,Math.abs(target.x+target.vx*t-p.x)/speed);
  const x=target.x+target.vx*t-p.x;
  if(x*p.face<0&&p.charging)return {axis:0,hit:false};
  const angle=Math.atan2(target.y+42-p.y-45+190*t*t,Math.max(14,Math.abs(x)));
  return {axis:0,aimX:Math.cos(angle),aimY:Math.sin(angle),hit:p.charge<.79};
 }
 const reach=p.mounted?205:p.role==='spearman'||p.unit==='cavalry'?132:77;
 if(gap>reach||p.face!==dir&&!p.charging)return {axis:dir*(p.mounted?.94:.88),pass:true,hit:!!p.charging&&p.charge<.17};
 return {axis:dir*(p.mounted?.83:.40),hit:!p.charging||p.charge<.17,pass:true};
}
function woundLooseHorse(h,damage,x,y,dir){
 if(!isRunaway(h))return;
 const before=h.hp;
 hurtHorse(h,damage,dir);
 const lost=before-h.hp;
 if(lost<=0)return;
 wounds.push({id:++woundId,team:h.team,tick:battleTick,x,y,dir,lost:Math.round(lost*100)/100,chip:false});
 if(wounds.length>48)wounds.shift();
}
function meleeLooseHorses(p,contacts){
 if(p.team===undefined||!runawayTargets[1-p.team].length)return;
 for(const h of runawayTargets[1-p.team]){
  if(!isRunaway(h)||Math.abs(h.x-p.x)>260||Math.abs(h.y-p.y)>120||p.hitIds.includes(h.id)||!horsePathOpen(p.x,h.x))continue;
  const point=contacts.find(c=>Math.abs(c.x-h.x)<38&&c.y>h.y+8&&c.y<h.y+72);
  if(!point)continue;
  p.hitIds.push(h.id);
  const base=(p.role==='axeman'?[18,34,54]:p.role==='spearman'||p.unit==='cavalry'?[14,28,40]:[12,26,46])[p.power||0];
  woundLooseHorse(h,base+mountedStrikeBonus(p,false),point.x,point.y,p.face);
 }
}

function conquestTick(){
 if(commanders.size!==2||victory!==null)return;
 for(const c of commanders.values())c.gold+=GOLD_PER_SECOND*dt;
 cpuCommand();
 const field=[[],[]];
 for(const p of players.values())if(p.team!==undefined&&!p.dead)field[p.team].push(p);
 for(let t=0;t<2;t++){
  const castle=castles[t],enemy=field[1-t];
  // Two independent bowmen build pressure without doubling a tower's old fire rate.
  for(const post of castle.towers)for(const archer of post.archers)fireTower(archer,enemy,{range:590,damage:12,delay:115});
  for(const tower of outposts)if(tower.team===t&&tower.hp){
   for(const archer of tower.archers)fireTower(archer,enemy,{range:455,damage:10,delay:110});
   resolveWatchStrikes(tower,enemy);
  }
  resolveGateStrikes(castle,enemy,field[t],t===0?-1:1);
  castle.occupants=enemy.filter(p=>{
   const depth=(p.x-castle.door)*(t===0?-1:1);
   return depth>=55&&depth<=300&&!p.grabbedBy&&!p.hurled&&p.y<=floorAt(p.x)+25;
  }).length;
  if(castle.gate<=0&&castle.occupants>=5){
   castle.capture+=dt;if(castle.capture>=10)victory=1-t;
  }else castle.capture=0;
 }
}
function resetConquest(){spearReliefPlans.fill(null);spearFallbackPlans.fill(null);resetWatchRecruits();resetGiantProps();wizardSpells.length=0;squadPlans[0]=squadPlans[1]=null;nextSquadTick=0;for(let j=horses.length-1;j>=0;j--)if(horses[j].team!==undefined)horses.splice(j,1);for(const [k,p] of players)if(p.team!==undefined){players.delete(k);minds.delete(p.id)}for(let j=arrows.length-1;j>=0;j--)if(arrows[j].team!==undefined)arrows.splice(j,1);victory=null;for(const c of castles){c.gate=360;c.capture=0;c.occupants=0;for(const post of c.towers)for(const a of post.archers)clearTowerArcher(a)}for(const t of outposts){t.hp=OUTPOST_HP;t.damaged=0;t.fell=0;for(const a of t.archers)clearTowerArcher(a)}for(const c of commanders.values()){c.gold=240;c.order='advance';c.next=0;c.think=0}}
const minds=new Map();
let nextBotRole=0,nextBotProfile=0,lastLobbySpawn=0;
const roles=['knight','archer','spearman'];
function setBotStartingPoint(p,anchor,others){
 const candidates=[-295,295,-197,197,-385,385,-465,465]
  .map(dx=>Math.max(90,Math.min(W-90,anchor.x+dx)));
 const score=x=>{
  const nearest=others.reduce((a,b)=>Math.min(a,Math.abs(b.x-x)),650);
  const height=Math.abs(floorAt(x)-anchor.y);
  const localBreak=Math.abs(floorAt(x-15)-floorAt(x+15));
  return Math.min(180,nearest)-height*.45-localBreak*3-Math.abs(x-anchor.x)*.15+Math.random()*19;
 };
 const ranked=candidates.map(x=>({x,score:score(x)})).sort((a,b)=>b.score-a.score);
 p.x=ranked[0].x;p.y=floorAt(p.x);p.face=p.x<anchor.x?1:-1;
}
function addBot(owner){
 const roster=[...players.values()].filter(p=>p.chosen&&p.team===undefined);
 const others=roster.filter(p=>!p.dead);
 if(players.size>=34||minds.size>=12||battleTick-lastLobbySpawn<8&&minds.size>0)return;
 lastLobbySpawn=battleTick;
 const existing=roles.map(role=>[role,roster.filter(p=>p.bot&&p.role===role).length]);
 const fewest=Math.min(...existing.map(v=>v[1]));
 const available=existing.filter(v=>v[1]===fewest).map(v=>v[0]);
 const role=available[nextBotRole++%available.length];
 const serial=nextBotProfile++,profileIndex=(serial+Math.floor(serial/3))%PROFILES.length,profile=PROFILES[profileIndex];
 const label=profile.name+' '+role[0].toUpperCase()+role.slice(1);
 const names=new Set(roster.map(p=>p.name));let name=label,suffix=2;
 while(names.has(name))name=label+' '+suffix++;
 const p={id:randomUUID(),name,role,
  temperament:profile.name,chosen:true,kills:0,bot:true};
 spawn(p);setBotStartingPoint(p,owner,others);
 players.set(p,p);minds.set(p.id,createMind(Math.random,profileIndex));
}
// Travel orders may move slightly on every squad update. Brake inside the
// arrival band, and require a sustained reversal before turning to follow it.
function archerMarchAxis(p,m,target,speed){
 const dx=target-p.x,sign=Math.sign(dx),distance=Math.abs(dx);
 const braking=(p.vx||0)*sign>0?(p.vx||0)**2/(2*1480):0;
 if(distance<22+braking*.65){m.archerSettled=true;m.archerReverseTicks=0;return 0;}
 if(m.archerSettled&&distance<42)return 0;
 m.archerSettled=false;
 if(m.archerMarchDir&&sign!==m.archerMarchDir&&distance<108){
  m.archerReverseTicks=(m.archerReverseTicks||0)+1;
  if(m.archerReverseTicks<6)return 0;
 }
 m.archerReverseTicks=0;m.archerMarchDir=sign;
 return sign*Math.min(speed,Math.max(.18,distance/146));
}
// Rank positions move with the front. Settle into the assigned slot rather
// than falling through to a contradictory march order inside the dead band.
function knightRankStep(p,m,target,speed,forward){
 const speedX=p.vx||0,error=target-p.x-speedX*Math.abs(speedX)/2200;
 let step=m.rankTick===battleTick-1?m.rankStep:0;
 if(Math.abs(error)<=10||step*error<0)step=0;
 if(!step&&Math.abs(error)>26)step=Math.sign(error);
 m.rankTick=battleTick;m.rankStep=step;
 if(!step)return {axis:0};
 const axis=step*Math.min(speed,Math.max(.15,Math.abs(error)/102));
 const backstep=step===-forward&&p.face===forward;
 return {axis,aimY:backstep?-.55:0,
  jump:!backstep&&p.grounded&&floorAt(p.x+step*24)>p.y+20};
}
// One wounded infantryman at a time can shelter behind an ally. Stop
// sheltering if the line moves away, the enemy reaches cover, or the unit
// has already recovered enough to return. Never interrupt an active strike.
function woundedRankOrder(p,allies,nearest,dragon,m){
 if(!frontlineInfantry(p)||p.mounted||p.burn>0||p.down||p.attack||p.charging)return null;
 const dragonClose=dragon&&Math.abs(dragon.x-p.x)<335;
 const foe=dragonClose?dragon:nearest;
 const hp=maxFighterHealth(p);
 let rally=m.woundedRally;
 if(rally&&(rally.until<=battleTick||rally.cover.dead||rally.cover.burn>0||
    (rally.cover.x-p.x)*rally.side>240||p.hp>=rally.rejoinHp||
    (p.x-rally.target)*rally.side<16&&nearest&&Math.abs(nearest.x-p.x)<105)){
  m.woundedRally=rally=null;p.woundedRallyUntil=0;
 }
 if(!rally){
  if(!foe||Math.abs(foe.x-p.x)>(dragonClose?335:185)||p.hp>hp*(dragonClose?.43:.34)||battleTick<(m.woundedReady||0)||
    allies.some(a=>a!==p&&a.woundedRallyUntil>battleTick&&Math.abs(a.x-p.x)<165))return null;
  const side=Math.sign(foe.x-p.x)||p.face;
  let cover=null,gap=Infinity;
  for(const a of allies){
   const behind=(p.x-a.x)*side;
   if(a===p||a.dead||a.down||a.burn>0||!frontlineInfantry(a)||a.hp<58||behind<28||behind>205||behind>=gap)continue;
   cover=a;gap=behind;
  }
  if(!cover)return null;
  m.woundedRally=rally={cover,side,target:cover.x-side*62,until:battleTick+258,rejoinHp:Math.min(hp*.55,p.hp+14)};
  m.woundedReady=battleTick+360;p.woundedRallyUntil=rally.until;
 }
 const {side,target}=rally,dx=target-p.x;
 const axis=dx*side< -10?-side*.82:0;
 const backstep=p.face===side&&axis!==0;
 return {axis,aimY:backstep?-.55:0,
  block:backstep&&p.role==='knight'&&p.unit!=='axeman'&&!p.shieldBroken&&p.st>18&&!!nearest&&nearest.unit!=='dragon'&&(nearest.x-p.x)*side>0&&Math.abs(nearest.x-p.x)<99};
}
// Shared by field archers and crossbowmen on both teams. These are intent
// choices, not overrides of weapon timing, projectile damage or objectives.
function rangedSupportOrder(p,allies,enemies,shots,m,squad,castleNeed,watchNeeds){
 if(!m||p.role!=='archer'||p.dead||p.down||p.wizardCaught||p.burn||p.moraleRetreat||
    commanders.size!==2||victory!==null){if(m)m.rangedIntent=null;return;}
 // Preserve the separately tuned anti-dragon bow routine in this pass.
 if(p.unit!=='crossbowman'&&enemies.some(q=>q.unit==='dragon'&&!q.dead&&Math.abs(q.x-p.x)<550)){
  m.rangedIntent=null;return;
 }
 const dir=p.team===0?1:-1,cross=p.unit==='crossbowman',range=cross?445:420;
 const watch=typeof nextEnemyWatch==='function'?nextEnemyWatch(p.team):null;
 const goal=castles[1-p.team],ready=q=>!q.dead&&!q.down&&!q.moraleRetreat&&
  !q.wizardCaught&&!q.grabbedBy&&!q.hurled&&!q.burn&&Math.abs(q.y-p.y)<100;
 const infantry=q=>q.role==='spearman'||q.role==='knight'&&!q.mounted||q.role==='axeman';
 const local=enemies.filter(q=>!q.dead&&Math.abs(q.x-p.x)<=560&&
  (!watch||!watchScreens(watch,q.x,dir)||Math.abs(q.x-p.x)<85));
 let threat=null,dangerGap=Infinity;
 for(const q of local){
  if(Math.abs(q.y-p.y)>105)continue;
  const dx=q.x-p.x,d=Math.abs(dx),closing=-(q.vx||0)*Math.sign(dx);
  const projected=d-(q.mounted?Math.max(0,closing)*.42:Math.max(0,closing)*.18);
  if(projected<dangerGap){threat=q;dangerGap=projected;}
 }
 const side=threat?(Math.sign(threat.x-p.x)||dir):dir;
 const shields=allies.filter(q=>q!==p&&ready(q)&&infantry(q)&&Math.abs(q.x-p.x)<395);
 const screenFor=target=>{
  if(!target)return false;
  const facing=Math.sign(target.x-p.x)||dir;
  return shields.some(q=>facing*(q.x-p.x)>20&&facing*(target.x-q.x)>12);
 };
 const covered=screenFor(threat);
 const shelter=shields.reduce((a,q)=>!a||Math.abs(q.x-p.x-dir*105)<Math.abs(a.x-p.x-dir*105)?q:a,null);
 const endangered=!!threat&&(dangerGap<63||!covered&&dangerGap<(threat.mounted?173:threat.role==='archer'?82:127));
 const fieldPair=shields.length>0||cross;
 // Independent bow skirmishing keeps its existing behavior in this pass.
 const prior=m.rangedIntent;
 const movingScreen=shields.filter(q=>dir*(q.x-p.x)>155&&dir*(q.x-p.x)<360&&dir*(q.vx||0)>45)
   .reduce((best,q)=>!best||dir*(q.x-best.x)<0?q:best,null);
 const mustFollow=!!movingScreen&&(squad?.stage==='press'||squad?.stage==='breach');
 const candidates=[{kind:'advance',score:30,reason:'No better local action; follow the army objective'}];
 const add=(kind,score,reason,more={})=>candidates.push({kind,score,reason,...more});
 if(fieldPair&&threat&&endangered)add('evade',105,'Immediate threat without a safe firing position',{side});
 if(fieldPair&&!endangered&&(shots.length||m.missileReaction)){
  const reaction=reactToMissile(p,shots,m,threat);
  if(reaction)add('missile',101,'An incoming projectile cannot be ignored',{reaction});
 }

 if(!endangered&&!p.attack&&(!p.charging||prior?.kind==='fire')&&p.st>=16&&
    (!cross||!(p.crossbowReloadUntil>battleTick))){
  const score=q=>{
   const d=Math.abs(q.x-p.x);
   if(q.inv||d<Math.max(55,covered?68:cross?145:115)||d>range||
      Math.abs(q.y-p.y)>(q.unit==='dragon'?315:165))return -Infinity;
   if(goal.gate>0&&(p.x-goal.door)*(q.x-goal.door)<0)return -Infinity;
   const ahead=Math.sign(q.x-p.x);
   const committed=p.charging&&prior?.kind==='fire'&&prior.target===q.id;
   // A field volley is a deliberate stop. Avoid inventing a stationary
   // volley for an unscreened formation or for a fighter trailing a push.
   if(!screenFor(q)&&!committed||mustFollow&&!committed||
     p.charging&&p.face!==ahead)return -Infinity;
   const certain=q.attack>0||q.charging;
   return 68-d*.033+(q.mounted?12:0)+(q.unit==='giant'||q.unit==='dragon'?10:0)+
     (certain?5:0)+(covered?12:0)+(prior?.target===q.id?10:0);
  };
  let best=null,bestScore=-Infinity;
  for(const q of local){const v=score(q);if(v>bestScore){best=q;bestScore=v;}}
  if(best){
   const angle=rangedShotAngle(p,best,cross);
   if(angle!==null)add('fire',bestScore,'Clear shot from the current firing position',{target:best.id,angle,side:Math.sign(best.x-p.x)});
  }
 }
 if(!p.attack&&!p.charging&&mustFollow){
  add('screen',89,'Close up with the advancing screen before stopping to shoot',
    {x:movingScreen.x-dir*(cross?112:108)});
 }else if(!p.attack&&!p.charging&&shelter&&squad?.stage!=='occupy'){
  const target=shelter.x-dir*(cross?112:108),diff=dir*(target-p.x);
  if(local.length&&(diff<-32||diff>142)){
   add('screen',diff<0?covered?55:83:48,diff<0?'Fall into cover behind the screen':'Close the gap to the screen',{x:target});
  }else if(!local.length&&diff<-48&&dir*(shelter.vx||0)>10){
   add('screen',52,'Match the advancing screen rather than overtake it',{x:target});
  }
 }
 if(!p.charging&&!p.attack){
  const castle=castleArcherOrder(p,enemies,castleNeed,true);
  const watchDuty=endangered?null:watchArcherOrder(p,allies,enemies,watchNeeds,true);
  for(const proposal of [castle,watchDuty])if(proposal){
   // An adjacent stair is cover, not a long retreat route. Never send
   // an exposed fighter across an enemy to reach it.
   const adjacentCover=proposal===castle&&proposal.urgent&&proposal.distance<=72&&threat&&
    Math.abs(threat.x-p.x)>38&&Math.abs(proposal.post.x-threat.x)>=32;
   if(endangered&&!adjacentCover)continue;
   const score=adjacentCover&&endangered?116:
    (proposal.urgent?82:54)-Math.min(24,proposal.distance*.065)-(covered?10:0);
   add('perch',score,proposal.urgent?'Reinforce a tower in immediate danger':'Reinforce a watch with credible approaching pressure',{tower:proposal.post.x,proposal});
  }
 }
 let winner=candidates[0],best=-Infinity;
 for(const c of candidates){
  const same=prior?.kind===c.kind&&prior?.target===c.target&&prior?.tower===c.tower;
  const score=c.score+(same&&battleTick<prior.until?7:0);
  if(score>best){winner=c;best=score;}
 }
 const same=prior?.kind===winner.kind&&prior?.target===winner.target&&prior?.tower===winner.tower;
 m.rangedIntent={kind:winner.kind,target:winner.target,tower:winner.tower,
  reason:winner.reason,until:same?prior.until:battleTick+9};
 if(winner.kind!=='fire'&&prior?.kind==='fire'&&p.charging){p.charging=false;p.charge=0;}
 if(winner.kind==='missile')return winner.reaction;
 if(winner.kind==='evade')return {axis:-winner.side*.8,lookDir:winner.side,aimY:-.55,pass:true};
 if(winner.kind==='screen')return {axis:archerMarchAxis(p,m,winner.x,.65),lookDir:side,pass:true};
 if(winner.kind==='fire'){
  if(!p.charging&&p.face!==winner.side)return {axis:0,lookDir:winner.side};
  return {axis:0,lookDir:winner.side,aimX:Math.cos(winner.angle),aimY:Math.sin(winner.angle),
   hit:!p.charging||p.charge<(cross?.45:.7)};
 }
 if(winner.kind==='perch'){
  const {proposal:q}=winner;
  if(q.order)return q.order;
  const order=occupyRangedPerch(p,q.post);
  if(q.need)q.need.alive++;
  return order;
 }
}
function rangedShotAngle(p,q,cross){
 const dx=q.x-p.x,side=Math.sign(dx),v=cross?1050:1030;
 if(!side)return null;
 let t=Math.abs(dx)/v,angle=0;
 for(let i=0;i<3;i++){
  const x=dx+(q.vx||0)*t,y=q.y-p.y+(q.vy||0)*t+190*t*t;
  if(x*side<36)return null;
  angle=Math.atan2(y,Math.abs(x));
  t=Math.max(.035,(Math.abs(x)-23)/(Math.max(.35,Math.cos(angle))*v));
 }
 for(const ratio of [.25,.5,.75]){
  const d=ratio*t,x=p.x+side*Math.cos(angle)*(24+v*d);
  if(p.y+45+Math.sin(angle)*v*d-190*d*d<floorAt(x)+8)return null;
 }
 return angle;
}

// Warn the next spear rank when the same rider is already bearing down
// on the front rank. Preserve active strikes; an early wind-up may be
// dropped when the rank would otherwise take the charge unbraced.
function spearScreenBrace(p,allies,enemies){
 if(p.role!=='spearman'||!p.grounded||p.attack||p.down||p.burn||p.wizardCaught||
    p.moraleRetreat||p.st<=16||p.charging&&p.charge>.38)return;
 let best=null,nearest=Infinity;
 for(const q of enemies){
  const dx=q.x-p.x,d=Math.abs(dx),side=Math.sign(dx);
  if(q.dead||!q.mounted||d>=nearest||d>326||Math.abs(q.y-p.y)>=49||
     q.face!==-side||-(q.vx||0)*side<=105)continue;
  const leading=allies.some(a=>a!==p&&!a.dead&&!a.down&&!a.moraleRetreat&&a.role==='spearman'&&
    Math.abs(a.y-p.y)<45&&side*(a.x-p.x)>14&&side*(a.x-p.x)<=100&&side*(q.x-a.x)>0&&
    Math.abs(q.x-a.x)<230&&a.face===side);
  if(d>=230&&!leading)continue;
  best=side;nearest=d;
 }
 if(best===null)return;
 if(p.charging){p.charging=false;p.charge=0;}
 return best===p.face?{axis:0,block:true,brace:true}:{axis:best*.35};
}
function armyDecision(p,allies,enemies,shots,m,squad){
 if(p.dead||!m||commanders.size<2||victory!==null)return {};
 if(p.role==='axeman'&&tryAxeParry(p,shots))return {};
 const dir=p.team===0?1:-1,castle=castles[1-p.team],home=castles[p.team],melee=allies.filter(q=>q.role!=='archer'&&q.unit!=='dragon'),archer=p.role==='archer',progress=q=>dir*q.x;
 const order=squad?.orders.get(p.id);
 const nearest=enemies.reduce((best,q)=>q.unit==='dragon'&&q.y-p.y>80&&!archer?best:!best||Math.abs(q.x-p.x)<Math.abs(best.x-p.x)?q:best,null),gap=nearest?Math.abs(nearest.x-p.x):Infinity;
 if(shots.length||m.missileReaction){
  const reaction=reactToMissile(p,shots,m,nearest);
  if(reaction)return reaction;
 }
 const horseThreat=runawayHorseOrder(p,m,nearest);if(horseThreat)return horseThreat;
 const tactical=()=>{const action=decide(p.unit==='cavalry'&&!p.mounted?{...p,role:'spearman'}:p,enemies,shots,m,dt,floorAt,W,order?.target);if(p.role==='axeman'&&action.block){action.block=false;action.hit=false;action.axis=-p.face*.45;}return action;};
 const march=(target,speed=.46)=>{const dx=target-p.x,axis=archer?archerMarchAxis(p,m,target,speed):Math.abs(dx)<18?0:Math.sign(dx)*Math.min(speed,Math.max(.19,Math.abs(dx)/110));return {axis,jump:!!axis&&p.grounded&&floorAt(p.x+Math.sign(axis)*24)>p.y+20}};
 const depth=dir*(p.x-castle.door),siege=depth>-220&&depth<330;const dragon=enemies.filter(q=>q.unit==='dragon'&&Math.abs(q.x-p.x)<600).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];if(archer&&dragon&&Math.abs(dragon.x-p.x)<550){const dx=dragon.x-p.x,dist=Math.abs(dx),d=dist<36||p.charging?p.face:Math.sign(dx)||p.face;if(!p.charging&&p.face!==d)return {axis:d*.4,lookDir:d};const v=650+Math.min(1,Math.max(.65,p.charge)/1.2)*650;let t=dist/v;for(let j=0;j<4;j++)t=Math.max(.03,Math.hypot(dx+dragon.vx*t,dragon.y+45-p.y-45+dragon.vy*t+190*t*t)/v);const angle=Math.atan2(dragon.y-p.y+dragon.vy*t+190*t*t,Math.max(15,Math.abs(dx+dragon.vx*t)));return {axis:d*Math.cos(angle),aimY:Math.sin(angle),hit:!p.attack&&p.charge<.85}}if(dragon&&dragon.fire>0&&Math.abs(dragon.x-p.x)<245&&!p.attack&&!p.charging){const courage=m.profile.pressure;if(p.mounted||courage<.75)return march(p.x+(Math.sign(p.x-dragon.x)||-dir)*150,.95);}
 if(frontlineInfantry(p)&&(p.hp<=maxFighterHealth(p)*.43||m.woundedRally)&&!(siege&&castle.gate<=0)){
  const wounded=woundedRankOrder(p,allies,nearest,dragon,m);
  if(wounded)return wounded;
 }
 // Spearmen plant the spear against a mounted charge, not a slow rider or
 // a flanker coming from behind. Give them time to bring the point around.
 const brace=p.role==='spearman'?spearScreenBrace(p,allies,enemies):null;
 if(brace)return brace;
 // Knights can cover themselves while advancing, including against tower arrows.
 if(p.role==='knight'&&p.unit!=='cavalry'&&!p.shieldBroken&&!p.attack&&!p.charging&&!p.down&&p.stagger<.16&&p.st>15){
  const incoming=shots.length?incomingArrow(p,shots,battleTick*dt,true):null;
  if(incoming&&incoming.t<.23){
   m.arrowCover={until:battleTick+Math.ceil(incoming.t/dt)+2,face:p.face,...arrowGuardAim(p,incoming.y)};
  }
  const cover=m.arrowCover;
  if(cover&&cover.until>=battleTick&&cover.face===p.face){
   return {axis:depth< -55&&gap>57&&(nearest?Math.sign(nearest.x-p.x):dir)===p.face?p.face*.8:0,block:true,aimX:cover.aimX,aimY:cover.aimY};
  }
 }
 // Occupation is a strategic objective, not a cavalry charge or formation waypoint.
 if(castle.gate<=0&&depth>=-260){
  m.rideMode=null;m.retreating=false;
  const ordered=allies.filter(q=>q.unit!=='dragon').slice().sort((a,b)=>a.id.localeCompare(b.id));
  const slot=Math.max(0,ordered.indexOf(p)),targetDepth=85+(slot%7)*28+Math.floor(slot/7)*8;
  const target=castle.door+dir*targetDepth;
  if(nearest&&gap<(archer?380:p.mounted?165:145)&&depth>=65&&depth<=265){
   const action=tactical(),axis=action.axis||0;
   if((depth<90&&axis*dir<0)||(depth>245&&axis*dir>0))action.axis=0;
   return {...action,pass:true};
  }
  const delta=target-p.x,velocity=p.vx||0;
  const stopping=velocity*Math.abs(velocity)/(2*(p.mounted?480:850));
  const error=delta-stopping;
  if(archer)return {...march(target,.57),pass:true};
  if(Math.abs(delta)<16&&Math.abs(velocity)<25)return {axis:0,pass:true};
  return {axis:Math.abs(error)<10?0:Math.sign(error)*Math.min(p.mounted?.42:.58,Math.max(.12,Math.abs(error)/105)),pass:true};
 }
 if(order?.recall&&!p.attack&&!p.charging&&gap>145&&Math.abs(order.position-p.x)>26)return march(order.position,p.mounted?1:.86);
 if(siege&&castle.gate>0&&!archer&&depth<0){
  const reach=gateStrikeReach(p),dist=-depth;
  if(gateScreened(p,castle,enemies,dir)){m.rideMode=null;return tactical();}
  // Local siege orders supersede the long march and cavalry regrouping.
  // A braced second rank attacks from where its weapon reaches the door.
  m.rideMode=null;
  if(dist<=reach&&Math.abs(p.y-floorAt(castle.door))<49){
   m.gateQueueSince=null;
   if(p.attack)return {axis:0,gateStrike:true};
   if(p.face!==dir&&!p.charging)return {axis:dir*.32};
   return {axis:0,gateStrike:true,hit:!p.charging||p.charge<.64};
  }
  if(p.attack||p.charging)return {axis:0,hit:false};
  const inQueue=allies.some(q=>q!==p&&q.unit!=='dragon'&&
   (q.x-p.x)*dir>5&&(q.x-p.x)*dir<41&&Math.abs(q.y-p.y)<52);
  if(inQueue){
   m.gateQueueSince??=battleTick;
   if(battleTick-m.gateQueueSince<18)return {axis:0};
  }else m.gateQueueSince=null;
  const approach=march(castle.door-dir*Math.max(27,reach-33),p.mounted?.53:.56);
  return inQueue?{...approach,pass:true}:approach;
 }
 const formation=mountedFormation(p,allies,nearest,dir,m,battleTick);
 if(formation){m.rideMode=null;return march(formation.position,formation.speed);}
 const homeDepth=-dir*(p.x-home.door),inHome=home.gate<=0&&homeDepth>=-35&&homeDepth<=340;
 if((siege&&castle.gate<=0||inHome)&&nearest&&(gap<(archer?490:p.role==='spearman'?245:205)||p.attack||p.charging)){
 m.rideMode=null;
 const action=tactical(),court=siege&&castle.gate<=0?castle:home, inward=court===castle?dir:-dir,local=inward*(p.x-court.door);
 if(local>55&&local<300&&action.axis*inward<0&&local<85&&gap>65&&!p.charging&&!action.hit)action.axis=0;
 if(local>275&&action.axis*inward>0)action.axis=0;
 return action;
 }
 if(siege&&castle.gate<=0){m.rideMode=null;const ordered=allies.slice().sort((a,b)=>a.id.localeCompare(b.id)),slot=ordered.indexOf(p),target=castle.door+dir*(78+slot*22);if(depth<60||Math.abs(target-p.x)>18)return march(target,p.mounted?.36:.52);return {}}
 const nearby=allies.filter(q=>q!==p&&Math.abs(q.x-p.x)<250),foes=enemies.filter(q=>Math.abs(q.x-p.x)<250),maxHP=maxFighterHealth(p);
 if(m.morale===undefined){m.courage=.85+Math.random()*.3;m.morale=.85;m.lastHP=p.hp;m.lastAllies=nearby.map(q=>q.id);m.retreating=false}
 const losses=m.lastAllies.filter(id=>!allies.some(q=>q.id===id)).length;m.lastAllies=nearby.map(q=>q.id);
 const banner=nearby.some(q=>q.role==='standard'),veteran=p.honor||0;const shock=Math.max(0,m.lastHP-p.hp)/maxHP*.65+losses*(banner?.10:.16);m.lastHP=p.hp;
 const homeBonus=Math.abs(p.x-home.door)<350?.2:0,advantage=Math.max(-.32,Math.min(.22,(nearby.length+1-foes.length)*.075));
 const dread=foes.reduce((peak,q)=>Math.max(peak,(q.honor||0)*Math.max(0,1-Math.abs(q.x-p.x)/275)),0);
 const desired=Math.max(.12,Math.min(1,.55*m.courage+.30*p.hp/maxHP+advantage+homeBonus+(banner?.19:0)+veteran*.045-dread*(banner?.033:nearby.length?.055:.085)));
 m.morale=Math.max(0,Math.min(1,m.morale+(desired-m.morale)*dt*.65-shock));p.morale=m.morale;
 if(!m.retreating&&gap<300&&m.morale<.32&&Math.abs(p.x-home.door)>100)m.retreating=true;
 if(m.retreating&&(m.morale>.62||Math.abs(p.x-home.door)<85))m.retreating=false;
 if(m.retreating&&!p.attack){const refuge=nearby.filter(q=>progress(q)<progress(p)-65&&q.hp>45).sort((a,b)=>progress(b)-progress(a))[0];const target=refuge?refuge.x-dir*85:home.door+dir*35;const action=march(target,.78);if(gap<100&&p.role==='knight'&&!p.shieldBroken&&p.face===dir){action.block=true;action.aimY=-.48}return action}
 if(p.role==='standard'&&!p.attack&&!p.charging&&gap>125){const escort=nearby.filter(q=>q.role==='knight'||q.role==='spearman');if(escort.length){const target=dir*(Math.max(...escort.map(progress))-65);if(Math.abs(target-p.x)>25)return march(target,.48);if(gap<250)return {}}}if(!archer&&!p.attack&&!p.charging&&gap>155&&gap<330){const vulnerable=nearby.filter(q=>q.role==='archer'&&enemies.some(e=>Math.abs(e.x-q.x)<150)&&progress(q)>progress(p)-100).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];if(vulnerable&&Math.abs(vulnerable.x-p.x)>45)return march(vulnerable.x+dir*45,.72)}
 if(order?.position!==undefined&&!p.attack&&!p.charging&&!p.mounted){
  const diff=order.position-p.x;
  if(p.unit==='knight'){
   if(order.escort&&gap>110)return knightRankStep(p,m,order.position,.66,dir);
   if(order.rally&&gap>142)return knightRankStep(p,m,order.position,.58,dir);
   if(order.follow&&gap>186)return knightRankStep(p,m,order.position,Math.abs(diff)>120?.74:.49,dir);
  }
  if(order.escort&&gap>110&&Math.abs(diff)>26)return march(order.position,.76);
  if(order.rally&&gap>142)return Math.abs(diff)>25?march(order.position,.61):{};
  if(order.follow&&gap>(archer?420:186)&&Math.abs(diff)>24)return march(order.position,Math.abs(diff)>120?.74:.49);
 }
 const watch=nearestEnemyWatch(p,outposts),watchDist=watch?Math.abs(watch.x-p.x):Infinity;
 if(watch&&gap>(archer?324:145)&&!p.attack&&watchDist<(archer?410:225)){
  const d=Math.sign(watch.x-p.x)||dir;
  if(archer){
   const targetY=floorAt(watch.x)+100,dx=watch.x-p.x;
   if(!p.charging){
    if(!m.watchBacking&&watchDist<132)m.watchBacking=true;
    if(m.watchBacking&&watchDist>=171)m.watchBacking=false;
    if(p.face!==d)return {axis:d*.44,lookDir:d};
    // Retreat with the bow still towards the tower. Turning to walk back
    // here caused the aim branch to turn them forwards again next tick.
    if(m.watchBacking)return {axis:-d*.67,aimY:-.55};
   }
   const flight=Math.max(.07,watchDist/990),angle=Math.atan2(targetY-p.y-47+190*flight*flight,Math.max(15,Math.abs(dx)));
   return {axis:d*Math.cos(angle),aimY:Math.sin(angle),hit:!p.charging||p.charge<.61};
  }
  const gapToStone=p.mounted?94:p.role==='spearman'?77:48;
  if(watchDist>gapToStone+19)return march(watch.x-d*gapToStone,.63);
  if(!p.charging&&p.face!==d)return {axis:d*.42};
  return {axis:0,hit:!p.charging||p.charge<.68};
 }
 m.watchBacking=false;
 const atGate=castle.gate>0&&Math.abs(p.x-castle.door)<75,inside=castle.gate<=0&&dir*(p.x-castle.door)>-90;
 if(p.mounted&&!siege&&!atGate&&nearest&&(gap<650||m.rideMode)){
 const limit=x=>Math.max(400,Math.min(W-400,x)),heading=Math.sign(nearest.x-p.x)||dir;
 if(!m.rideMode){m.rideMode='charge';m.rideDir=heading;m.rideUntil=battleTick+100}
 const run=(d,hit=false)=>({axis:d,hit,jump:p.grounded&&floorAt(p.x+d*24)>p.y+20});
 if(m.rideMode==='charge'){
 const d=m.rideDir,passed=(nearest.x-p.x)*d< -45,front=enemies.filter(q=>(q.x-p.x)*d>=-30&&(q.x-p.x)*d<230);
 if(passed&&!front.length||battleTick>m.rideUntil||p.st<15){m.rideMode='withdraw';m.rideTarget=limit(p.x+d*(180+m.random()*130));m.rideUntil=battleTick+75}
 else {const ahead=front.sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];const distance=ahead?Math.abs(ahead.x-p.x):Infinity;return run(d,!p.attack&&p.st>15&&distance<275&&(!p.charging||p.charge<.24)&&distance>105)}
 }
 if(m.rideMode==='withdraw'){const dx=m.rideTarget-p.x;if(Math.abs(dx)>25&&battleTick<m.rideUntil)return run(Math.sign(dx));m.rideMode='recover';m.rideUntil=battleTick+18+Math.floor(m.random()*35)}
 if(m.rideMode==='recover'){if(battleTick<m.rideUntil||p.st<35){if(gap<130)return run(-heading);return {}}m.rideMode='charge';m.rideDir=heading;m.rideUntil=battleTick+100;return run(heading)}
 }else if(siege||!nearest)m.rideMode=null;if(p.attack||p.charging&&!atGate||gap<(archer?115:155))return tactical();
 if(inside){if(gap<(archer?430:220))return tactical();const ordered=allies.slice().sort((a,b)=>a.id.localeCompare(b.id)),slot=ordered.indexOf(p),target=castle.door+dir*(65+slot*23);return march(target,.55)}
 const front=melee.length?Math.max(...melee.map(progress)):Math.max(...allies.map(progress)),rear=melee.length?Math.min(...melee.map(progress)):Math.min(...allies.map(progress));
 const support=allies.filter(q=>q!==p&&Math.abs(q.x-p.x)<220),age=battleTick-(p.deployedAt||0),threat=gap<230;
 const localMelee=melee.filter(q=>Math.abs(q.x-p.x)<(m.covering?240:190)&&Math.abs(q.y-p.y)<100);m.covering=archer&&localMelee.length>0;if(archer&&localMelee.length){const cover=Math.max(...localMelee.map(progress))-105,delta=cover-progress(p);if(gap<440&&delta>-45&&delta<115){const action=tactical();if(action.axis*dir>0&&delta<35)action.axis=0;return action}return march(dir*cover,delta>140?.72:.46)}
 if(archer&&gap<440)return tactical();if(archer){if(age<65&&Math.abs(p.x-home.door)<180)return {};return march(castle.gate>0?castle.door-dir*35:castle.door+dir*160,.48)}
 if(!archer&&gap<230&&support.length){const action=tactical();if(action.axis*dir>0&&gap>150)action.axis*=.6;return action}
 if(age<65&&!threat&&Math.abs(p.x-home.door)<180)return {};
 if(!support.length&&!threat&&allies.length>1&&age<360){const closest=allies.filter(q=>q!==p).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];if(progress(closest)<progress(p))return {};return march(closest.x-dir*70,.72)}
 if(allies.length===1&&!threat&&age<150)return {};
 // A deep file is not a split army just because its rear slots trail the vanguard.
 const cohesionSpan=Math.max(155,(melee.length-1)*38+46);
 if(!archer&&front-progress(p)<45&&front-rear>cohesionSpan&&!threat&&age<300)return {};
 const target=castle.gate>0?castle.door-dir*18:castle.door+dir*160;
 return march(target,front-progress(p)>110?.72:.43);
}
const dragonClamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const DRAGON_GATHER=.47, DRAGON_BREATHE=.54, DRAGON_RECOVER=.85;
// Wings and tail still register contact, but a clip is less damaging
// than piercing the head. Normal arrows and other units are unchanged.
const DRAGON_ARROW_ZONES=[
 [0,43,49,28,'body',.50],[45,58,26,30,'neck',.72],
 [81,69,26,17,'head',1],[-65,32,28,13,'tail',.28],
 [-100,38,25,12,'tail',.28],[-28,88,29,36,'wing',.37],
];
function dragonArrowContact(q,ox,oy,x,y){
 const dx=x-ox,dy=y-oy;
 for(const [lx,ly,rx,ry,zone,damageScale] of DRAGON_ARROW_ZONES){
  const scale=.75,cx=q.x+lx*scale*(q.face||1),cy=q.y+ly*scale,ux=dx/(rx*scale),uy=dy/(ry*scale),vx=(ox-cx)/(rx*scale),vy=(oy-cy)/(ry*scale);
  const t=Math.max(0,Math.min(1,-(ux*vx+uy*vy)/(ux*ux+uy*uy||1)));
  if((vx+t*ux)**2+(vy+t*uy)**2<=1)return {x:ox+dx*t,y:oy+dy*t,zone,damageScale};
 }
 return null;
}
function dragonTick(p){
 p.inv=Math.max(0,(p.inv||0)-dt);
 p.impact=Math.max(0,(p.impact||0)-dt);
 p.stagger=Math.max(0,(p.stagger||0)-dt);
 const enemyTeam=1-p.team,dir=p.team===0?1:-1,c=castles[enemyTeam];
 const foes=[];let q=null,gap=Infinity;
 const giant=e=>e?.unit==='giant';
 const flameHeight=e=>giant(e)?102:34;
 const screened=e=>c.gate>0&&(e.x-c.door)*dir>8&&(p.x-c.door)*dir<0;
 for(const foe of players.values()){
  if(foe.team===enemyTeam&&!foe.dead&&Math.abs(foe.x-p.x)<900)foes.push(foe);
 }
 for(const foe of foes){
  const distance=Math.abs(foe.x-p.x),airborne=foe.y-floorAt(foe.x)>100;
  if(distance>675)continue;
  const allies=foes.reduce((count,next)=>count+(next!==foe&&Math.abs(next.x-foe.x)<115&&Math.abs(next.y-foe.y)<65?1:0),0);
  // A worthwhile pass hits a cluster, or relieves pressure from an archer.
  // Keep a target through close crossings rather than twitch between units.
  // A giant is not just another infantryman. Intercept it before it
  // reaches our line, but don't chase an unreachable one behind masonry.
  const heavy=giant(foe)&&!foe.inv&&!screened(foe)&&distance<600?
   Math.max(0,211-distance*.26)+(foe.giantPhase==='stomp'?30:0):0;
  const score=distance+(airborne?160:0)-(foe.id===p.dragonTarget?56:0)
    -(foe.role==='archer'?58:0)-Math.min(3,allies)*52-heavy+(foe.burn>1.1?43:0)+(foe.inv?65:0);
  if(score<gap){gap=score;q=foe}
 }
 p.dragonTarget=q?.id;
 const archersOnApproach=foes.filter(e=>e.role==='archer'&&Math.abs(e.x-p.x)<510).length;
 const underVolley=archersOnApproach>=3;
 const ground=floorAt(p.x),height=Math.max(0,p.y-ground);
 const gateRange=Math.abs(c.door-p.x);
 // Exposed troops on our side of a closed gate are a more immediate
 // opportunity than the masonry. Still target the gate if it screens them.
 const exposed=e=>!screened(e)&&!e.inv&&(e.burn||0)<=1.1&&e.y-floorAt(e.x)<100;
 const tower=typeof outposts==='undefined'?null:nearestEnemyWatch(p,outposts);
 const structureNear=c.gate>0&&gateRange<355||tower?.hp&&Math.abs(tower.x-p.x)<350;
 const fieldTarget=!structureNear?null:q&&exposed(q)&&Math.abs(q.x-p.x)<(giant(q)?334:277)?q:foes.reduce((best,e)=>{
  const distance=Math.abs(e.x-p.x);
  return exposed(e)&&distance>83&&distance<(giant(e)?313:235)&&
   (!best||distance-(giant(e)?111:0)<Math.abs(best.x-p.x)-(giant(best)?111:0))?e:best;
 },null);
 const siege=!fieldTarget&&c.gate>0&&gateRange<355&&(!q||screened(q)||gateRange<Math.abs(q.x-p.x)+45);
 const watch=!fieldTarget&&!!(tower?.hp&&Math.abs(tower.x-p.x)<350&&(!q||Math.abs(tower.x-p.x)<Math.abs(q.x-p.x)+58));
 if(fieldTarget){q=fieldTarget;p.dragonTarget=q.id;}
 const target=siege?c.door:watch?tower.x:q?q.x+(underVolley?dragonClamp((q.vx||0)*.19,-34,34):dragonClamp((q.vx||0)*.24,-52,52)):c.door+dir*(c.gate<=0?140:0);
 const dx=target-p.x,dist=Math.abs(dx),attackDir=Math.sign(dx)||p.face||dir;
 const huntGiant=giant(q)&&!siege&&!watch&&!screened(q);
 const perch=c.gate<=0&&!q&&Math.abs(dx)<105;
 let mode=p.dragonMode||'travel',age=p.dragonAge||0;
 p.fire=0;
 // Judge the ground beneath us, not our altitude: the same defenders
 // should also make us reconsider landing before we reach their weapons.
 let meleeCount=0,archersNear=0,front=false,back=false,hazard=0,immediate=false,giantNear=false;
 for(const e of foes){
  if(screened(e)||e.unit==='dragon'||e.down>.35||Math.abs(e.y-ground)>76)continue;
  const offset=e.x-p.x,distance=Math.abs(offset),side=Math.sign(offset)||attackDir;
  if(e.role==='archer'){if(distance<290)archersNear++;continue;}
  if(giant(e)&&distance<217){
   giantNear=true;hazard+=side*(227-distance)*1.4;
   if(distance<91||e.giantPhase==='stomp'&&(e.giantAge||0)<.68&&distance<151)immediate=true;
  }
  if(distance<165){meleeCount++;if(side===attackDir)front=true;else back=true;hazard+=side*(170-distance);}
  const closing=(p.vx-(e.vx||0))*side;
  if(distance<66||(e.attack||e.charging)&&distance<(e.unit==='cavalry'?174:e.role==='spearman'?142:108)
   ||e.mounted&&distance<230&&closing>145){
   immediate=true;hazard+=side*140;
  }
 }
 const groundSafe=!immediate&&!giantNear&&meleeCount<3&&!(front&&back)&&archersNear<2&&!underVolley;
 const lightRangedPressure=!!q&&archersOnApproach<=1&&foes.length<=2;
 const takeOff=()=>{mode='peel';age=0;p.dragonEscape=-(Math.sign(hazard)||attackDir);p.dragonLandAfter=battleTick+75;};
 if(!groundSafe&&(mode==='walk'||mode==='land'||p.dragonLandedAttack&&(mode==='gather'||mode==='breath'))){
  // Finish a committed exhale if it is safe to do so. An imminent hit
  // can still interrupt it, consuming the usual breath cooldown.
  if(mode!=='breath'||immediate||front&&back){
   if(mode==='breath')p.dragonNext=battleTick+38;
   takeOff();
  }
 }
 if(mode==='gather'&&age>=DRAGON_GATHER){mode='breath';age=0}
 if(mode==='breath'&&age>=DRAGON_BREATHE){
  if(p.dragonLandedAttack&&!groundSafe)takeOff();
  else {mode=p.dragonLandedAttack?'walk':'recover';age=0;}
  p.dragonNext=battleTick+32+(battleTick+(p.deployedAt||0))%14;
 }
 if(mode==='recover'&&age>=(lightRangedPressure?.71:DRAGON_RECOVER)||mode==='peel'&&age>=1.06||mode==='evade'&&age>=.52){mode='travel';age=0}
 // Evaluate a short intercept window, not every arrow on every frame. A bank
 // is a visible climb with momentum and cooldown, never a free immunity.
 if((mode==='travel'||mode==='glide'||mode==='swoop')&&height>18&&(dist>(mode==='swoop'?350:295)||height>154)&&battleTick>=(p.dragonEvasionAt||0)){
  p.dragonEvasionAt=battleTick+4;
  for(const arrow of arrows){
   if(arrow.team!==enemyTeam||Math.abs(arrow.x-p.x)>420)continue;
   const relative=arrow.vx-(p.vx||0);
   if(Math.abs(relative)<40)continue;
   const t=(p.x-arrow.x)/relative;
   if(t<.07||t>.78)continue;
   const y=arrow.y+arrow.vy*t-190*t*t;
   if(Math.abs(y-(p.y+(p.vy||0)*t+36))>52)continue;
   mode='evade';age=0;p.dragonEvasionAt=battleTick+36;break;
  }
 }
 if(mode!=='gather'&&mode!=='breath'&&mode!=='recover'&&mode!=='peel'&&mode!=='evade'){
  const onFoot=height<2&&p.vy<=0;
  const mayLand=groundSafe&&battleTick>=(p.dragonLandAfter||0);
  const descend=!huntGiant&&!onFoot&&mayLand&&(mode==='land'||perch||dist>255&&dist<445&&!foes.some(e=>e.role==='archer'&&!screened(e)));
  const lowTarget=siege||watch||(q&&!screened(q)&&(q.y-floorAt(q.x))<100);
  const expectedGap=dist-dragonClamp((p.vx||0)*attackDir*.16,-28,38);
  const verticalGap=q?p.y-q.y-(huntGiant?43:0):Infinity;
  const canBegin=siege||watch||underVolley&&!huntGiant?dist>100&&dist<218&&height<124:
   q&&dist>(huntGiant?98:86)&&dist<(huntGiant?274:253)&&expectedGap>(huntGiant?86:72)&&expectedGap<(huntGiant?246:225)
    &&verticalGap>(huntGiant?-108:-54)&&(verticalGap<124||(p.vy||0)<-60&&verticalGap<172);
  if(!descend&&lowTarget&&canBegin&&(mode!=='walk'||onFoot)&&battleTick>=(p.dragonNext||0)){
   mode='gather';age=0;p.dragonAim=attackDir;p.dragonLandedAttack=onFoot;
   p.dragonFireTarget=siege||watch?null:q?.id;p.dragonWatch=watch;p.dragonWatchId=watch?tower.id:null;p.dragonBreathPitch=.58;p.dragonPassPressured=underVolley;
   p.dragonScorched=new Set();p.dragonGateHit=false;p.dragonWatchHit=false;p.dragonNextPulse=0;
  }else if(q&&!siege&&dist<96&&!onFoot&&!descend){
   mode='peel';age=0;p.dragonEscape=Math.abs(p.vx)>50?Math.sign(p.vx):-attackDir;
   p.dragonLandAfter=battleTick+75;
  }else{
   // Walk out from the castle and stalk reachable targets. Use sustained
   // flight for long transit; landing is an approach choice, not a timer.
   const longTransit=!q&&!perch&&dist>730&&mode==='walk'&&age>2.1;
   const next=descend?'land':onFoot&&mayLand&&!longTransit?'walk':
    lowTarget&&dist<415?'swoop':!q&&!siege&&height>115&&Math.abs(p.vx)>135&&((battleTick+(p.deployedAt||0))%155)<46?'glide':'travel';
   if(next!==mode){mode=next;age=0}
  }
 }
 const aim=p.dragonAim||attackDir;
 if(mode==='gather'||mode==='breath')p.face=aim;
 else if(mode==='recover')p.face=age<.25?aim:-aim;
 else if(mode==='peel')p.face=p.dragonEscape;
 else if(dist>42)p.face=attackDir;
 p.dragonMode=mode;
 p.dragonAge=age+dt;
 let focus=null,fireDepth=dist;
 const markedTower=p.dragonWatch&&typeof outposts!=='undefined'&&p.dragonWatchId?outposts.find(t=>t.id===p.dragonWatchId):tower;
 const carefulPass=underVolley||p.dragonPassPressured&&(mode==='gather'||mode==='breath');
 if(mode==='gather'||mode==='breath'){
  let aimX=p.dragonFireTarget===null?(p.dragonWatch&&markedTower?markedTower.x:c.door):p.x+aim*175;
  if(p.dragonFireTarget){
   const lead=e=>e.x+dragonClamp((e.vx||0)*(carefulPass?.10:mode==='gather'?.16:.085),-29,29);
   const fits=e=>!screened(e)&&aim*(lead(e)-p.x)>66&&aim*(lead(e)-p.x)<(giant(e)?265:241)
    &&e.y-p.y<55&&p.y-e.y<(giant(e)?229:183);
   focus=foes.find(e=>e.id===p.dragonFireTarget&&fits(e));
   // Do not turn a visible wind-up around. If the selected enemy slipped
   // behind it, aim at another exposed enemy in the same sweep.
   if(!focus&&!carefulPass)focus=foes.filter(e=>exposed(e)&&fits(e)).sort((a,b)=>Math.abs(aim*(a.x-p.x)-154)-Math.abs(aim*(b.x-p.x)-154))[0];
   if(focus){aimX=lead(focus);p.dragonFireTarget=focus.id;}
  }
  fireDepth=Math.max(0,aim*(aimX-p.x));
  if(fireDepth>64){
   const targetY=focus?focus.y+flameHeight(focus):p.dragonWatch&&markedTower?floorAt(markedTower.x)+83:floorAt(c.door)+59;
   const wanted=dragonClamp(Math.atan2(p.y+48-targetY,Math.max(28,fireDepth-59)),p.dragonLandedAttack?-.61:.11,1.30);
   const pitch=p.dragonBreathPitch??.58;
   p.dragonBreathPitch=pitch+(wanted-pitch)*Math.min(1,dt*(mode==='gather'?16:5));
  }
 }else p.dragonBreathPitch=0;
 if(mode==='breath'){
  p.fire=DRAGON_BREATHE-age;
  if(age>=.075&&battleTick>=p.dragonNextPulse){
   p.dragonNextPulse=battleTick+3;
   const gateX=(c.door-p.x)*aim;
   if(!p.dragonGateHit&&c.gate>0&&gateX>64&&gateX<239&&height<114){
    hurtGate(c,34);p.dragonGateHit=true;
   }
   if(markedTower?.hp&&!p.dragonWatchHit&&height<120&&(markedTower.x-p.x)*aim>60&&(markedTower.x-p.x)*aim<244){
    p.dragonWatchHit=true;watchHit(markedTower,31,p.team);
   }
   for(const e of foes){
    if(e.dead||p.dragonScorched.has(e.id)||giant(e)&&(e.inv||screened(e)))continue;
    const d=(e.x-p.x)*aim;
    if(d<53||d>(giant(e)?239:218))continue;
    const angle=dragonClamp(p.dragonBreathPitch??.58,p.dragonLandedAttack?-.61:.11,1.30);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    // The plume can meet a giant's head, chest or legs. It doesn't
    // have to cross the single low infantry hit point.
    const hit=(giant(e)?[102,145,49]:[35]).find(y=>{
     const dy=p.y+48-e.y-y,along=(d-59)*cos+dy*sin,off=dy*cos-(d-59)*sin;
     return along>=4&&along<=(giant(e)?174:156)&&Math.abs(off)<=27+Math.max(0,along)*.22;
    });
    if(hit===undefined)continue;
    p.dragonScorched.add(e.id);
    applyDamage(e,e.block?7:honoredDamage(16,p.honor),e.x,e.y+hit,aim,!!e.block,false,p);
    e.burn=Math.max(e.burn||0,e.block?2.5:5.5);
    e.burnOwner=p.id;e.burnTeam=p.team;e.burnNext=battleTick+12;
    e.impact=.35;e.impactDir=aim;e.impactStrength=.7;
    e.knock+=aim*95;e.stagger=.28;
    if(!e.hp)awardDefeat(e,p,p.team);
   }
  }
 }
 const groundedAttack=p.dragonLandedAttack&&(mode==='gather'||mode==='breath');
 const climb=mode==='recover'||mode==='peel'||mode==='evade',brake=mode==='gather'||mode==='breath';
 const passHeight=(foe,base)=>foe?Math.max(16,base+dragonClamp((foe.y-ground)*.55,-40,52)):base;
 const targetHeight=mode==='land'||mode==='walk'||groundedAttack?0:mode==='swoop'?passHeight(siege||watch||dist>252||underVolley?null:q,huntGiant?94:underVolley?25:48):brake?passHeight(carefulPass&&!giant(focus)?null:focus,giant(focus)?88:39):mode==='evade'?232:climb?168:146;
 const ahead=floorAt(dragonClamp(p.x+(p.vx||0)*.24,55,W-55));
 const targetY=ground+targetHeight+Math.max(0,ahead-ground)*.68;
 const goal=mode==='walk'?(perch&&!watch?dragonClamp(dx*1.35,-74,74):attackDir*dragonClamp((dist-154)*1.5,-95,129)):
  mode==='land'?(perch?dragonClamp(dx*.8,-54,54):attackDir*dragonClamp((dist-192)*1.08,-54,104)):
  groundedAttack?aim*dragonClamp((fireDepth-153)*1.5+(focus?.vx||0)*aim*.35,-76,82):
  mode==='recover'?-aim*(lightRangedPressure?97:158):mode==='peel'?p.dragonEscape*340:mode==='evade'?(Math.sign(p.vx)||attackDir)*300:
  brake?aim*(carefulPass?dragonClamp((dist-168)*1.9+(siege?0:(q?.vx||0)*aim*.60),-112,105):dragonClamp((fireDepth-153)*2.35+(focus?.vx||0)*aim*.78,-152,139)):
  mode==='swoop'?attackDir*dragonClamp((dist-169)*3.15,-90,278):
  attackDir*dragonClamp((dist-103)*2.2,-60,216);
 const beatRate=mode==='glide'?0:(mode==='land'||mode==='walk')&&height<3||groundedAttack?0:climb||height<25?9.9:mode==='swoop'?7.1:8.45;
 p.dragonBeat=(p.dragonBeat||0)+dt*beatRate;
 // Wing elevation is sin(beat). Only the falling half of that stroke produces a power pulse.
 const power=Math.max(0,-Math.cos(p.dragonBeat));
 const open=mode==='evade'?1.23:mode==='glide'?.20:(mode==='land'||mode==='walk')?dragonClamp(.23+height/94,.23,.88):groundedAttack?.25:mode==='swoop'?.72:1;
 p.dragonOpen=(p.dragonOpen??.5)+(open-(p.dragonOpen??.5))*Math.min(1,dt*6);
 const airborne=height>2||targetHeight>0;
 if(airborne){
  const settle=(mode==='land'||mode==='walk')?dragonClamp(height/78,.08,1):1;
  const lift=mode==='glide'?dragonClamp(-44+(Math.abs(p.vx)-155)*.37,-65,6):
   (mode==='land'||mode==='walk')&&height<56?(-dragonClamp(13+height*1.23,13,77)-p.vy)*6+p.dragonOpen*(power*220-70)*settle:
   dragonClamp((targetY-p.y)*8-(p.vy||0)*3.9,-330,470)+p.dragonOpen*(power*370-118);
  p.vy=dragonClamp((p.vy||0)+lift*dt,-245,290);
  const thrust=mode==='glide'?0:Math.sign(goal)*power*68*p.dragonOpen;
  p.vx+=(dragonClamp((goal-p.vx)*(mode==='glide'?.56:1.85),-440,440)+thrust)*dt;
 }else{
  p.vy=0;p.vx+=(goal-p.vx)*Math.min(1,dt*4);
 }
 const nx=dragonClamp(gateLimit(p,p.x+p.vx*dt),55,W-55),ny=floorAt(nx);
 if(Math.abs(nx-p.x)<Math.abs(p.vx*dt)*.35)p.vx*=.42;
 p.x=nx;p.y=airborne?Math.max(ny,p.y+p.vy*dt):ny;
 if(p.y===ny&&p.vy<0)p.vy=0;
 p.grounded=p.y<=ny+2;
 if(p.hp<=0)p.dead=3;
}
// Giants know only the nearest grounded threat, visible walls and the
// direction of the siege. A reach takes one committed step, never tracks mid-strike.
const GIANT_SPEED=84, GIANT_STOMP=.60, GIANT_GRAB=.47, GIANT_RELEASE=1.00;
const GIANT_STEP_LENGTH=50.5, GIANT_THROW_SPEED=455, GIANT_THROW_GRAVITY=1030;
const giantFlights=new WeakMap();
// These are the exact foreground cutouts, not the parallax trees.
const GIANT_TREES=[[626,118,0],[1170,69,0],[1775,101,1],[2142,117,0],[2612,121,0],[3095,83,1],[3536,115,1],[4054,126,1]];
const giantProps=[];
function resetGiantProps(){
 giantProps.length=0;
 const add=(kind,x,h,oak=0,tower=null)=>giantProps.push({id:giantProps.length+1,kind,root:x,x,y:floorAt(x),h,oak,tower,state:'ready'});
 for(const [x,h,oak] of GIANT_TREES)add('tree',x,h,oak);
 for(const t of outposts){add('rubble',t.x-37,36,0,t);add('rubble',t.x+44,32,0,t);}
}
function propReady(a){
 if(a.kind==='tree'&&a.state==='fallen')return battleTick-a.land>=22;
 return a.state==='ready'&&(!a.tower||!a.tower.hp&&a.tower.fell>0&&battleTick-(a.tower.fell||0)>=40);
}
function giantObjectTarget(p,from=p.x){
 let best=null,bestDist=Infinity;
 for(const q of players.values()){
  const d=(q.x-from)*p.face;
  if(d<56||d>415||d>=bestDist||!giantFoe(p,q,470,110)||gateLimit(p,q.x)!==q.x)continue;
  best=q;bestDist=d;
 }
 return best;
}
function giantObjectNear(p){
 let best=null,distance=Infinity;
 for(const a of giantProps){
  const forward=(a.x-p.x)*p.face,dist=Math.abs(forward);
  if(forward< -15||forward>91||dist>=distance||Math.abs(floorAt(a.x)-p.y)>41||gateLimit(p,a.x)!==a.x||!propReady(a))continue;
  best=a;distance=dist;
 }
 return best;
}
function dropOrThrowProp(p,throwIt){
 const a=p.giantObject;p.giantObject=null;p.giantPropHeld=undefined;
 if(!a||a.state!=='held'||a.owner!==p)return;
 a.state='air';a.hit=new Set();a.flight=0;a.dir=p.face;a.land=0;
 if(!throwIt){a.vx=0;a.vy=-35;a.safe=true;return;}
 a.vx=p.face*(a.kind==='tree'?405:470);
 const aim=giantObjectTarget(p,a.x);
 const t=aim?Math.max(.14,Math.min(.85,(aim.x-a.x)*p.face/Math.max(255,Math.abs(a.vx)-(aim.vx||0)*p.face))):.5;
 a.vy=aim?Math.max(-238,Math.min(265,(aim.y+(aim.mounted?94:37)-a.y)/t+425*t)):110;
 a.safe=false;
}
function tickGiantProps(){
 for(const a of giantProps){
  if(a.state==='held'&&(a.owner.dead||a.owner.giantObject!==a))dropOrThrowProp(a.owner,false);
  if(a.state!=='air')continue;
  const ox=a.x,oy=a.y,owner=a.owner,dir=a.dir;
  a.flight+=dt;a.vy-=850*dt;
  const nx=Math.max(25,Math.min(W-25,ox+a.vx*dt));
  a.x=gateLimit(owner,ox)===ox?gateLimit(owner,nx):nx;
  a.y+=a.vy*dt;a.turn+=dir*dt*(a.kind==='tree'?5.4:9.6);
  const dx=a.x-ox,dy=a.y-oy,r=a.kind==='tree'?25:a.h*.37;
  if(!a.safe&&victory===null&&dx*dir>0){
   const targets=[];
   for(const q of players.values()){
    if(!q.chosen||q.team===undefined||q.team===owner.team||q.dead||q.inv||q.grabbedBy||q.hurled||a.hit.has(q))continue;
    const half=q.unit==='giant'?33:15;
    if(q.x<Math.min(ox,a.x)-half-r||q.x>Math.max(ox,a.x)+half+r)continue;
    const h=q.unit==='giant'?172:q.unit==='dragon'?102:q.mounted?132:q.down>.35?25:q.crouch?52:76;
    const t=segmentBoxEntry(ox,oy,dx,dy,q.x-half-r,q.x+half+r,q.y-r,q.y+h+r);
    if(t!==Infinity)targets.push([t,q]);
   }
   targets.sort((a,b)=>a[0]-b[0]);
   for(const [t,q] of targets){
    a.hit.add(q);
    const shield=q.block&&q.face===-dir&&!q.shieldBroken;
    const damage=(a.kind==='tree'?29:38)-(shield?11:0);
    giantImpact(q,owner,damage,shield?101:165);
    q.impactDir=dir;if(q.unit!=='giant'&&q.unit!=='dragon'){q.knock=dir*(shield?101:165);q.downDir=dir;}
    if(q.down>0)q.down=Math.max(q.down,shield?.38:.67);
    if(a.kind!=='tree'||a.hit.size>=2){a.x=ox+dx*t;a.y=oy+dy*t;a.safe=true;a.vx*=.25;a.vy=Math.min(a.vy,42);break}
    a.vx*=.76;
   }
  }
  if(a.x!==nx&&Math.abs(dx)<Math.abs(a.vx*dt)*.45){a.vx=0;a.safe=true}
  if(a.y<=floorAt(a.x)+a.h*.18||a.flight>2.4){
   const floor=floorAt(a.x);
   a.land=battleTick;a.vx=0;a.vy=0;a.safe=true;
   if(a.kind==='tree'){
    // Leave the original cutout where the throw stopped. The root stays
    // empty, and future pickups reach this position, not its old root.
    const span=a.h*.32,left=floorAt(Math.max(0,a.x-span)),right=floorAt(Math.min(W,a.x+span));
    const lean=Math.atan2(left-right,span*2);
    const end=a.dir>=0?Math.PI/2:-Math.PI/2;
    a.turn=end+lean+2*Math.PI*Math.round((a.turn-end-lean)/(2*Math.PI));
    a.y=Math.max(floor,(left+right)*.5)+a.h*.29;a.state='fallen';
    a.owner=null;
   }else{a.y=floor+a.h*.18;a.state='spent';}
  }
 }
}
function wireGiantProps(){
 const cut=[],draw=[];
 for(const a of giantProps){
  if(a.kind==='tree'&&a.state!=='ready')cut.push(a.root);
  if(a.kind==='tree'&&a.state==='ready'||a.state==='ready'&&!propReady(a))continue;
  if(a.state==='spent'&&battleTick-(a.land||0)>16)continue;
  draw.push([a.id,a.kind,Math.round(a.x),Math.round(a.y),a.h,a.oak,a.state,Math.round((a.turn||0)*100),a.land||0]);
 }
 return {cut,draw};
}
const giantEase=v=>{const u=Math.max(0,Math.min(1,v));return u*u*(3-2*u)};
function giantGrip(age,reach=48,lined=false){
 const u=giantEase((age-GIANT_GRAB)/(GIANT_RELEASE-GIANT_GRAB));
 return [reach+(73-reach)*u,35+105*u-(lined?49*giantEase((age-.72)/.28):0)];
}
function giantFoe(p,q,range,height=42){
 return q!==p&&q.team!==undefined&&q.team!==p.team&&!q.dead&&!q.inv&&!q.grabbedBy&&!q.hurled&&
  Math.abs(q.x-p.x)<=range&&Math.abs(q.y-p.y)<=height;
}
function giantCanGrab(p,q,range=92){
 return giantFoe(p,q,range,40)&&!q.mounted&&q.unit!=='dragon'&&q.unit!=='giant'&&!q.wizardCaught&&
  (q.x-p.x)*p.face>=9&&!q.braced&&(q.grounded||q.down>.15);
}
function giantStep(p,target,accel=10){
 p.vx+=Math.max(-accel,Math.min(accel,target-p.vx));
 const nx=gateLimit(p,Math.max(43,Math.min(W-43,p.x+p.vx*dt)));
 if(nx===p.x&&target)p.vx=0;
 const old=(p.giantStride??11),next=old+Math.max(0,(nx-p.x)*p.face);
 const foot=Math.floor(next/GIANT_STEP_LENGTH);
 if(foot>Math.floor(old/GIANT_STEP_LENGTH)){
  // The same stride phase drives the cutout pose and this planted heel.
  const contact=nx-p.face*(next-foot*GIANT_STEP_LENGTH);
  p.giantFootX=contact+p.face*(foot%2?23:34);p.giantFootfall=battleTick;
 }
 p.giantStride=next;p.x=nx;p.y=floorAt(nx);
}
function startGiantAction(p,action,target){
 p.giantPhase=action;p.giantAge=0;p.giantDone=false;p.giantTarget=target?.id;
 p.giantReach=undefined;p.giantLine=undefined;p.giantPropGoal=undefined;
 p.giantStep=target?Math.min(31,Math.max(0,(target.x-p.x)*p.face-59)):0;
 p.giantStepOrigin=p.x;p.lastCombatTick=battleTick;
 if(action==='stomp')p.vx=0;
}
function giantImpact(q,p,dmg,impulse){
 const dir=Math.sign(q.x-p.x)||p.face;
 applyDamage(q,dmg,q.x,q.y+(q.mounted?65:28),dir,false,false,p);
 q.impactSeq=(q.impactSeq||0)+1;q.impact=.39;q.impactDir=dir;q.impactGuard=false;
 q.impactStrength=Math.min(1.25,dmg/38);q.charging=false;q.charge=0;q.attack=0;q.block=false;
 if(impulse&&q.unit!=='giant'){
  q.knock=dir*impulse;q.vy=Math.max(q.vy,120);q.stagger=.36;q.staggerDir=dir;q.grounded=false;
  if(!q.mounted&&q.unit!=='dragon')q.down=Math.max(q.down||0,.39);
 }
 if(q.hp<=0)awardDefeat(q,p,p.team);
}
function stompGiant(p){
 const cx=p.x+p.face*53;
 p.giantThump=battleTick;p.stompX=cx;p.lastCombatTick=battleTick;
 const foes=[...players.values()].filter(q=>giantFoe(p,q,151,42)&&
  (q.x-p.x)*p.face>=-31&&Math.abs(q.x-cx)<96)
  .sort((a,b)=>Math.abs(a.x-cx)-Math.abs(b.x-cx)).slice(0,5);
 for(const q of foes){
  const close=Math.abs(q.x-cx)<42;
  const brace=q.braced||q.block&&q.face===-p.face;
  giantImpact(q,p,(close?55:30)-(brace?12:0),close?225:128);
 }
 const keep=castles[1-p.team];
 if(keep.gate>0&&Math.abs(cx-keep.door)<108&&p.face===Math.sign(keep.door-p.x)){
  hurtGate(keep,29);
 }
 for(const watch of outposts)if(watch.team!==p.team&&watch.hp&&Math.abs(cx-watch.x)<102)watchHit(watch,34,p.team);
}
function hurlCanHit(v,q){
 return v!==q&&v.chosen&&v.team===q.team&&!v.dead&&!v.inv&&!v.mounted&&
  v.unit!=='dragon'&&v.unit!=='giant'&&!v.grabbedBy&&!v.hurled;
}
function giantThrowTarget(p,q){
 let best=null;
 for(const v of players.values()){
  if(!hurlCanHit(v,q)||!v.grounded||v.down>.25||Math.abs(v.y-p.y)>75)continue;
  const dx=(v.x-p.x)*p.face;
  if(dx<118||dx>395||best&&dx>=best.dx)continue;
  // Don't aim through a solid courtyard gate.
  if(Math.abs(gateLimit(p,v.x)-v.x)>1||Math.abs(gateLimit(q,v.x)-v.x)>1)continue;
  best={v,dx};
 }
 return best?.v;
}
function giantThrowImpacts(q,flight,ox,oy){
 const sign=flight.face,dx=q.x-ox,dy=q.y-oy;
 if(dx*sign<.01||flight.hit.size>=3||Math.abs(q.vx)<150||victory!==null)return;
 const lo=Math.min(ox,q.x)-32,hi=Math.max(ox,q.x)+32,contacts=[];
 for(const v of players.values()){
  if(v.x<lo||v.x>hi||!hurlCanHit(v,q)||flight.hit.has(v)||v.down>.23||
     (v.x-flight.x)*sign<29)continue;
  // Sweep the tumbling fighter's centre, rather than letting fast throws
  // cross an enemy between simulation ticks.
  const u=segmentBoxEntry(ox,oy+31,dx,dy,v.x-31,v.x+31,v.y+6,v.y+(v.crouch?55:75)+15);
  if(u!==Infinity)contacts.push([u,v]);
 }
 contacts.sort((a,b)=>a[0]-b[0]);
 for(const [,v] of contacts){
  if(flight.hit.size>=3||Math.abs(q.vx)<150)break;
  flight.hit.add(v);
  const harm=v.block&&v.face===-sign?7:12;
  giantImpact(v,flight.owner,harm,150);
  v.knock=sign*174;v.down=Math.max(v.down,.71);v.downDir=sign;v.impactDir=sign;v.vy=Math.min(v.vy,96);
  q.vx*=.78;q.vy*=.88;
 }
}
function releaseGiantGrip(p,toss){
 const q=fighterById(p.giantCarry);
 p.giantCarry=undefined;
 if(!q||q.grabbedBy!==p.id)return;
 q.grabbedBy=undefined;if(q.dead)return;
 q.grounded=false;
 if(toss){
  giantImpact(q,p,32,0);
  const dir=p.face,aim=p.giantLine?giantThrowTarget(p,q):null;
  let vy=295;
  if(aim){
   const distance=(aim.x-q.x)*dir,closing=Math.max(230,GIANT_THROW_SPEED-(aim.vx||0)*dir);
   const t=Math.max(.08,Math.min(.70,distance/closing));
   vy=Math.max(-235,Math.min(255,(aim.y+21-q.y)/t+GIANT_THROW_GRAVITY*t*.5));
  }
  q.vx=dir*GIANT_THROW_SPEED;q.vy=vy;q.knock=0;q.down=.60;q.downDir=dir;q.impactDir=dir;
  // The same throw arc carries a defeated fighter until they land.
  q.hurled=true;giantFlights.set(q,{owner:p,face:dir,x:q.x,hit:new Set()});
 }else{q.vx=0;q.vy=-45;q.knock=0;q.down=.4;q.hurled=true}
}
function tickGiantVictim(q){
 if(q.grabbedBy){
  const giant=fighterById(q.grabbedBy);
  if(giant&&!giant.dead&&giant.giantCarry===q.id){q.lastCombatTick=battleTick;return true}
  q.grabbedBy=undefined;q.hurled=true;q.vy=-45;
 }
 q.vy-=GIANT_THROW_GRAVITY*dt;
 const ox=q.x,oy=q.y,flight=giantFlights.get(q);
 const next=Math.max(25,Math.min(W-25,ox+q.vx*dt));
 let nx=gateLimit(q,next);
 if(flight&&gateLimit(flight.owner,ox)===ox)nx=gateLimit(flight.owner,nx);
 q.x=nx;q.y+=q.vy*dt;q.impact=Math.max(0,q.impact-dt);q.lastCombatTick=battleTick;
 const floor=floorAt(q.x);
 if(flight)giantThrowImpacts(q,flight,ox,oy);
 if(Math.abs(nx-ox)<Math.abs(q.vx*dt)*.2)q.vx=0;
 if(q.y<=floor){
  giantFlights.delete(q);
  q.y=floor;q.vy=0;q.vx=0;q.grounded=true;q.hurled=undefined;
  q.land=.24;q.down=.40;q.impact=.16;q.stagger=.12;
 }
 return true;
}
function giantTick(p){
 const team=p.team,keep=castles[1-team],watch=nearestEnemyWatch(p,outposts),forward=team===0?1:-1;
 p.inv=Math.max(0,p.inv-dt);p.impact=Math.max(0,p.impact-dt);p.stagger=Math.max(0,p.stagger-dt);
 p.grounded=true;p.vy=0;p.knock=0;p.down=0;
 if(victory!==null){if(p.giantCarry)releaseGiantGrip(p,false);if(p.giantObject)dropOrThrowProp(p,false);p.vx=0;return}
 p.giantAge=(p.giantAge||0)+dt;
 const mode=p.giantPhase||'walk';
 if(mode!=='walk'){
  if(mode==='stomp'){
   p.vx=0;
   if(!p.giantDone&&p.giantAge>=GIANT_STOMP){
    p.giantDone=true;stompGiant(p);
   }
   if(p.giantAge>=1.28){p.giantPhase='walk';p.giantAge=0;p.giantRest=battleTick+14}
  }else if(mode==='grab'){
   if(!p.giantDone&&p.giantAge<GIANT_GRAB){
    const remaining=p.giantStep-(p.x-p.giantStepOrigin)*p.face;
    if(remaining>2)giantStep(p,p.face*Math.min(78,remaining*7),15);
    else p.vx=0;
   }else p.vx=0;
   if(!p.giantDone&&p.giantAge>=GIANT_GRAB){
    p.giantDone=true;
    const prop=p.giantPropGoal;
    if(prop&&propReady(prop)&&Math.abs(prop.x-p.x)<=95){
     prop.state='held';prop.owner=p;p.giantObject=prop;p.giantPropHeld=true;
     p.giantLine=true;p.giantReach=Math.max(29,Math.min(87,(prop.x-p.x)*p.face));
     p.giantLiftTurn=prop.turn||0;
     p.giantPropAt=battleTick+140;
    }
    const intended=fighterById(p.giantTarget);
    const q=prop?null:intended&&giantCanGrab(p,intended)?intended:
     [...players.values()].find(q=>giantCanGrab(p,q,76));
    // A sidestep or a braced spear can spoil the reach. Retry is
    // brief after a miss, but a landed throw has a longer recovery.
    p.giantGrabAt=battleTick+(q?110:30);
    if(q){
     p.giantReach=Math.max(32,Math.min(86,(q.x-p.x)*p.face));
     p.giantLine=!!giantThrowTarget(p,q);
     p.giantCarry=q.id;q.grabbedBy=p.id;q.grounded=false;q.block=false;q.charging=false;q.attack=0;q.crouch=false;
     q.vx=0;q.vy=0;q.knock=0;q.down=0;
    }
   }
   if(p.giantCarry){
    const q=fighterById(p.giantCarry);
    if(!q||q.dead)releaseGiantGrip(p,false);
    else{
     const [x,y]=giantGrip(p.giantAge,p.giantReach,p.giantLine);
     q.x=gateLimit(q,Math.max(25,Math.min(W-25,p.x+p.face*x)));
     q.y=Math.max(floorAt(q.x),p.y+y-34);q.lastCombatTick=battleTick;
    }
   }
   if(p.giantObject){
    const a=p.giantObject,[x,y]=giantGrip(p.giantAge,p.giantReach,true);
    a.x=gateLimit(p,Math.max(25,Math.min(W-25,p.x+p.face*x)));
    a.y=Math.max(floorAt(a.x)+a.h*.18,p.y+y+(a.kind==='tree'?21:6));
    const curl=giantEase((p.giantAge-GIANT_GRAB)/.53),start=p.giantLiftTurn||0;
    const grip=p.face*1.05+2*Math.PI*Math.round((start-p.face*1.05)/(2*Math.PI));
    a.turn=start+(grip-start)*curl;
    p.lastCombatTick=battleTick;
   }
   if(p.giantAge>=GIANT_RELEASE&&p.giantCarry)releaseGiantGrip(p,true);
   if(p.giantAge>=GIANT_RELEASE&&p.giantObject)dropOrThrowProp(p,true);
   if(p.giantAge>=1.43||p.giantDone&&p.giantAge>=.68&&!p.giantCarry&&!p.giantObject&&p.giantReach===undefined){p.giantPhase='walk';p.giantAge=0;p.giantRest=battleTick+14}
  }
  return;
 }
 const foes=[...players.values()].filter(q=>giantFoe(p,q,250,42));
 const front=foes.filter(q=>(q.x-p.x)*p.face>=-8);
 const nearest=list=>list.reduce((a,q)=>!a||Math.abs(q.x-p.x)<Math.abs(a.x-p.x)?q:a,null);
 const ahead=nearest(front),closest=nearest(foes);
 const foe=ahead&&Math.abs(ahead.x-p.x)<=Math.abs(closest.x-p.x)+34?ahead:closest;
 const house=watch&&(watch.x-p.x)*forward>=0&&Math.abs(watch.x-p.x)<190?watch.x:keep.gate>0?keep.door:keep.door+forward*175;
 const goal=foe?.x??house,gap=Math.abs(goal-p.x),dir=Math.sign(goal-p.x)||p.face;
 if(dir!==p.face&&gap>13&&battleTick>=(p.giantTurnAt||0)){p.face=dir;p.giantStride=11;p.giantTurnAt=battleTick+18}
 const structure=!foe&&(house===watch?.x||keep.gate>0&&house===keep.door);
 if(dir===p.face&&battleTick>=(p.giantRest||0)){
  // Stomp crowds. Against one or two foot soldiers, try reaching first;
  // don't stop to stomp just outside grabbing range.
  const crowd=foes.filter(q=>Math.abs(q.x-p.x)<=129).length;
  const canReach=foe&&crowd<3&&battleTick>=(p.giantGrabAt||0)&&giantCanGrab(p,foe,117);
  if(canReach){startGiantAction(p,'grab',foe);return}
  const prop=gap>=111&&battleTick>=(p.giantPropAt||0)&&giantObjectTarget(p)?giantObjectNear(p):null;
  if(prop){
   startGiantAction(p,'grab',null);p.giantPropGoal=prop;
   p.giantStep=Math.max(0,Math.min(27,(prop.x-p.x)*p.face-60));
   return;
  }
  if((foe&&gap<=115)||(structure&&gap<=100)){
   startGiantAction(p,'stomp');return;
  }
 }
 giantStep(p,gap<(foe?53:structure?44:22)?0:dir*GIANT_SPEED);
}
// Conquest wizard: one shared stamina pool, a visible windup, and limited
// control. Simulation owns targeting, spell effects and rewards.
const wizardSpells=[];
let wizardSerial=0;
const WIND_RADIUS=109,WIND_TIME=79,LIGHTNING_RANGE=435,WIND_RANGE=385;
const wizardClamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function wizardOpenPath(x,y){
 return !castles.some(c=>c.gate>0&&(x-c.door)*(y-c.door)<0);
}
function wizardVisible(p,q){
 return !q.dead&&!q.inv&&!q.grabbedBy&&!q.hurled&&!q.wizardCaught&&q.team===1-p.team&&
  wizardOpenPath(p.x,q.x);
}
function wizardWindable(p,q){
 return wizardVisible(p,q)&&q.unit!=='giant'&&q.unit!=='dragon'&&!q.down&&
  battleTick>=(q.windImmune||0)&&q.y-floorAt(q.x)<61;
}
function wizardWindPlan(p,foes,allies){
 const targets=foes.filter(q=>wizardWindable(p,q));
 let best=null;
 for(const q of targets){
  const x=wizardClamp(q.x+wizardClamp((q.vx||0)*.29,-57,57),40,W-40);
  if(Math.abs(x-p.x)>WIND_RANGE||!wizardOpenPath(p.x,x)||gateLimit(p,x)!==x)continue;
  const caught=targets.filter(v=>Math.abs(v.x+wizardClamp((v.vx||0)*.29,-57,57)-x)<=WIND_RADIUS*.83);
  const protect=caught.some(v=>Math.abs(v.x-p.x)<165||allies.some(a=>a.role==='archer'&&Math.abs(a.x-v.x)<130));
  const score=caught.length*31+(protect?29:0)-Math.abs(x-p.x)*.045;
  if(caught.length>=(protect?2:3)&&(!best||score>best.score))best={kind:'wind',x,score};
 }
 return best;
}
function wizardLightningPlan(p,foes){
 let best=null;
 for(const q of foes){
  const d=Math.abs(q.x-p.x),heavy=q.unit==='dragon'||q.unit==='giant';
  if(d>LIGHTNING_RANGE||!wizardVisible(p,q))continue;
  const cap=heavy?105:138;
  const high=heavy||q.mounted||q.unit==='wizard'||q.honor>0;
  if(!high&&d>167)continue; // don't spend everything on a distant rank-and-file unit
  if(q.hp<=22&&d>148)continue; // let nearby troops finish it
  const score=(q.hp<=cap?58:27)+(q.mounted?34:0)+(heavy?31:0)+(q.honor||0)*13+
    (q.unit==='wizard'&&q.st>=97?35:0)+(d<145?44:0)-d*.072;
  if(!best||score>best.score)best={kind:'lightning',x:q.x,target:q,score};
 }
 return best;
}
function wizardStation(p,allies,foes){
 const dir=p.team===0?1:-1,home=(castles[p.team].door+dir*49)*dir,Z=q=>q.x*dir;
 const nearest=foes.filter(q=>q.y-floorAt(q.x)<190&&!q.wizardCaught).reduce((a,q)=>!a||Math.abs(q.x-p.x)<Math.abs(a.x-p.x)?q:a,null);
 const archers=allies.filter(q=>q.role==='archer').map(Z).sort((a,b)=>b-a);
 const melee=allies.filter(q=>!q.down&&['knight','spearman','axeman','cavalry','giant'].includes(q.unit)).map(Z).sort((a,b)=>b-a);
 // Use the supported rank, not a lone lancer racing half a map ahead.
 const front=melee.length>=3?melee[1]:melee[0],rear=archers[0];
 let slot=front===undefined?(rear??home)+24:front-145;
 if(front!==undefined&&rear!==undefined&&front-rear>56)
  slot=Math.min(front-63,Math.max(rear+27,front-145));
 else if(front!==undefined&&rear!==undefined)slot=Math.min(front-57,rear-12);
 if(p.st<100&&front!==undefined&&rear===undefined)slot-=38;
 if(nearest){
  const danger=nearest.unit==='giant'?223:nearest.mounted?198:nearest.role==='archer'?140:177;
  if(Z(nearest)>Z(p)-10)slot=Math.min(slot,Z(nearest)-danger);
  else if(Math.abs(nearest.x-p.x)<danger)slot=Math.max(slot,Z(nearest)+danger);
 }
 return gateLimit(p,Math.max(home-105,slot)*dir);
}
function wizardTick(p){
 p.inv=Math.max(0,p.inv-dt);
 p.impact=Math.max(0,p.impact-dt);p.stagger=Math.max(0,p.stagger-dt);
 p.down=Math.max(0,p.down-(p.grounded?dt:0));
 const all=[...players.values()],allies=all.filter(q=>q!==p&&q.team===p.team&&!q.dead);
 const foes=all.filter(q=>q.team===1-p.team&&!q.dead);
 let station=wizardStation(p,allies,foes);
 const cast=p.wizardCast;
 if(cast){
  const age=battleTick-cast.start;
  if(!cast.fired&&(p.stagger>.17||p.down>0||p.burn>0||victory!==null)){
   cast.cancelled=true;cast.fired=true;
  }
  if(!cast.fired&&age>=cast.windup){
   cast.fired=true;
   if(cast.kind==='wind'){
    wizardSpells.push({id:++wizardSerial,kind:'wind',owner:p,x:cast.x,y:floorAt(cast.x),start:battleTick,end:battleTick+WIND_TIME,victims:new Map()});
   }else{
    const q=cast.target;
    if(wizardVisible(p,q)&&Math.abs(q.x-p.x)<=LIGHTNING_RANGE+26){
     const dir=Math.sign(q.x-p.x)||p.face,heavy=q.unit==='giant'||q.unit==='dragon',y=q.y+(q.unit==='giant'?143:q.mounted?119:61);
     wizardSpells.push({id:++wizardSerial,kind:'lightning',x:q.x,y,start:battleTick,end:battleTick+13});
     applyDamage(q,heavy?105:138,q.x,y,dir,false,true,p);
     if(!q.hp)awardDefeat(q,p,p.team);
     else if(!heavy){q.attack=0;q.charging=false;q.down=Math.max(q.down,1.05);q.downDir=dir;q.stagger=.54;}
    }
   }
  }
  if(age>=cast.windup+12||cast.cancelled){p.wizardCast=null;p.wizardPose='';p.wizardAge=0;p.wizardAim=0;}
  else {p.wizardAge=age*dt;p.lastCombatTick=battleTick;station=p.x;}
 }
 if(!p.wizardCast&&!p.down&&!p.stagger&&!p.burn&&!p.inv&&p.grounded&&victory===null){
  if(battleTick>=(p.wizardRest||0))p.st=Math.min(100,p.st+dt*10);
  if(p.st>=100&&battleTick%5===0){
   const wind=wizardWindPlan(p,foes,allies),bolt=wizardLightningPlan(p,foes);
   const pick=wind&&(!bolt||wind.score>=bolt.score)?wind:bolt;
   if(pick){
    p.face=Math.sign(pick.x-p.x)||p.face;p.st=0;
    p.wizardCast={...pick,start:battleTick,windup:pick.kind==='wind'?18:23};
    p.wizardPose=pick.kind;p.wizardAge=0;p.wizardAim=pick.x;p.wizardRest=battleTick+43;p.lastCombatTick=battleTick;
    station=p.x;p.vx=0;
   }
  }
 }
 const gap=station-p.x;
 const speed=p.down||p.stagger>.15||victory!==null?0:Math.abs(gap)<12?0:wizardClamp(gap*3,-108,108);
 if(Math.abs(speed)>25&&!p.wizardCast){
  const face=Math.sign(speed);
  if(!p.wizardTurn||p.wizardTurn.face!==face)p.wizardTurn={face,tick:battleTick};
  if(battleTick>=p.wizardTurn.tick+4)p.face=face;
 }else p.wizardTurn=null;
 p.vx+=wizardClamp(speed-p.vx,-22,22);p.knock*=Math.exp(-5*dt);
 p.x=gateLimit(p,wizardClamp(p.x+(p.vx+p.knock)*dt,25,W-25));
 const floor=floorAt(p.x);
 if(p.grounded&&p.vy<=0){p.y=floor;p.vy=0;}
 else {p.vy-=1350*dt;p.y=Math.max(floor,p.y+p.vy*dt);p.grounded=p.y<=floor;if(p.grounded)p.vy=0;}
}
function tickWizardSpells(){
 for(let i=wizardSpells.length-1;i>=0;i--){
  const s=wizardSpells[i];
  if(s.kind==='lightning'){if(battleTick>=s.end)wizardSpells.splice(i,1);continue;}
  const ended=battleTick>=s.end||victory!==null;
  if(!ended&&battleTick<s.start+35&&s.victims.size<5){
   for(const q of players.values()){
    if(s.victims.size>=5)break;
    if(s.victims.has(q)||!wizardWindable(s.owner,q)||Math.abs(q.x-s.x)>WIND_RADIUS||!wizardOpenPath(q.x,s.x))continue;
    s.victims.set(q,{from:q.x,height:q.y-floorAt(q.x),angle:s.victims.size*2.39,start:battleTick});
    q.wizardCaught=true;q.wizardSpin=0;
   }
  }
  for(const [q,data] of s.victims){
   if(q.dead||!players.has(q)){q.wizardCaught=false;q.wizardSpin=0;s.victims.delete(q);continue;}
   if(ended){
    const dir=Math.sign(q.x-s.x)||s.owner.face;
    q.wizardCaught=false;q.wizardSpin=0;q.windImmune=battleTick+142;
    q.down=Math.max(q.down,1.5);q.downDir=dir;q.knock=dir*112;q.vy=-102;
    q.stagger=.53;q.impactDir=dir;q.lastCombatTick=battleTick;
    continue;
   }
   // Curl around one shared column, with staggered entry and a coherent spin.
   const age=(battleTick-data.start)*dt,turn=data.angle+age*7.1;
   const mix=Math.min(1,age*3.4),rise=Math.min(1,age*2.5),orbit=34+12*Math.sin(turn*.55);
   let next=wizardClamp(data.from+(s.x+Math.sin(turn)*orbit-data.from)*mix,25,W-25);
   for(const c of castles)if(c.gate>0&&(q.x-c.door)*(next-c.door)<0)next=c.door+(Math.sign(q.x-c.door)||1);
   q.x=gateLimit(q,next);
   q.y=floorAt(q.x)+data.height*(1-rise)+(62+22*Math.cos(turn))*rise;
   q.wizardSpin=Math.sin(turn);q.grounded=false;q.attack=0;q.charging=false;q.charge=0;
   q.braced=false;q.block=false;q.guardHeld=false;q.vx=0;q.vy=0;q.knock=0;q.lastCombatTick=battleTick;
   // Riders tumble independently so the horse can flee instead of floating.
   if(q.mounted&&q.horse){q.horse.rider=null;q.horse.vx=(q.face||1)*80;q.horse=null;q.mounted=false;}
  }
  if(ended)wizardSpells.splice(i,1);
 }
}
function wireWizardSpells(){
 if(!wizardSpells.length)return undefined;
 return wizardSpells.map(s=>({id:s.id,kind:s.kind,x:Math.round(s.x),y:Math.round(s.y),age:(battleTick-s.start)/30}));
}

const spearReliefPlans=[null,null];
function canRelieveSpear(p){
 return p&&p.role==='spearman'&&!p.dead&&p.grounded&&!p.down&&!p.burn&&!p.wizardCaught&&
   !p.grabbedBy&&!p.hurled&&!p.moraleRetreat&&!p.attack&&!p.charging&&p.st>16&&
   p.hp>maxFighterHealth(p)*.32&&Math.abs(p.knock||0)<52&&(p.stagger||0)<.13;
}
// One nearby reserve covers a newly opened gap. Never order the entire
// rank forward, or step out of cover once the charge is already close.
function planSpearRelief(team,allies,enemies,previous,tick=battleTick){
 const dir=team===0?1:-1;
 const riders=enemies.filter(q=>q.mounted&&!q.dead&&!q.down);
 if(!riders.length)return null;
 const down=allies.filter(q=>q.role==='spearman'&&!q.dead&&q.lastCombatTick>=(tick-23)&&
   (q.down>.10||!q.grounded&&(Math.abs(q.knock||0)>52||(q.vy||0)>25)));
 const guards=allies.filter(canRelieveSpear);
 let best=null;
 const offer=(p,rider,front,level,end)=>{
  const gap=(rider.x-p.x)*dir,approach=-(rider.vx||0)*dir;
  if(gap<=33||gap>335||Math.abs(p.y-rider.y)>61||Math.abs(p.y-level)>44||
    (approach< -75&&gap>175))return;
  const progress=(front-p.x)*dir;
  if(progress<=7||progress>145)return;
  // A standing spear already filling this gap is not a vacancy.
  if(guards.some(q=>q!==p&&(q.x-p.x)*dir>14&&(rider.x-q.x)*dir>30&&
     Math.abs(q.y-p.y)<46&&Math.abs(q.x-front)<75))return;
  const mustBrace=gap<=210||approach>115&&gap-approach*.28<=220;
  const x=p.x+dir*Math.min(42,progress-6,Math.max(0,gap-191));
  if(!mustBrace&&Math.abs(x-p.x)<10)return;
  const score=gap+progress*.24-(previous?.id===p.id?23:0);
  if(!best||score<best.score)best={id:p.id,rider:rider.id,front,level,until:end,x,brace:mustBrace,dir,score};
 };
 // A very short commitment survives the casualty disappearing from the
 // roster, but is invalidated immediately by a new frontline or threat.
 if(previous&&tick<=previous.until){
  const p=guards.find(q=>q.id===previous.id),rider=riders.find(q=>q.id===previous.rider);
  if(p&&rider)offer(p,rider,previous.front,previous.level,previous.until);
  if(best)return best; // Keep the selected reserve while it still can cover.
 }
 for(const q of down)for(const rider of riders)if((rider.x-q.x)*dir>22&&Math.abs(rider.x-q.x)<268){
  for(const p of guards)offer(p,rider,q.x,floorAt(q.x),tick+11);
 }
 return best;
}
function spearReliefInput(p,plan,m){
 if(!plan||plan.id!==p.id||!canRelieveSpear(p))return;
 if(m)m.spearRelief={tick:battleTick,kind:plan.brace?'cover-brace':'cover-step',rider:plan.rider};
 if(p.face!==plan.dir)return {axis:plan.dir*.32};
 if(plan.brace)return {axis:0,block:true,brace:true};
 const delta=plan.x-p.x;
 return {axis:Math.sign(delta)*.52,pass:true};
}
const spearFallbackPlans=[null,null];
// A short, shared regroup after the local spear line takes a charge.
// Keep the anchor fixed, avoid picking a new order every tick, and
// return to the normal army objective once the immediate pressure ends.
function planSpearFallback(team,allies,enemies,previous,tick=battleTick){
 const dir=team===0?1:-1;
 const ready=q=>q&&!q.dead&&!q.down&&q.grounded&&!q.burn&&!q.wizardCaught&&!q.grabbedBy&&!q.hurled;
 const riders=enemies.filter(q=>!q.dead&&q.mounted&&!q.down);
 if(previous){
  if(tick<=previous.until&&riders.some(q=>dir*(q.x-previous.anchor)>-28&&
    dir*(q.x-previous.anchor)<465&&Math.abs(q.y-floorAt(previous.anchor))<95)&&
    allies.some(q=>q.id===previous.guard&&ready(q)))return previous;
  if(tick<previous.next)return {until:-1,next:previous.next};
 }
 const shock=allies.filter(q=>q.role==='spearman'&&!q.dead&&tick-(q.lastCombatTick??-1000)<=18&&
  (q.down>.14||!q.grounded&&(Math.abs(q.knock||0)>60||(q.vy||0)>25)));
 for(const wounded of shock){
  const foe=riders.find(q=>dir*(q.x-wounded.x)>16&&dir*(q.x-wounded.x)<265&&
    Math.abs(q.y-wounded.y)<78&&(q.vx||0)*dir<65);
  if(!foe)continue;
  const local=allies.filter(q=>q!==wounded&&q.team===team&&!q.dead&&Math.abs(q.x-wounded.x)<315&&
   Math.abs(q.y-floorAt(wounded.x))<95&&(q.role==='archer'||q.role==='spearman'));
  const guards=local.filter(q=>q.role==='spearman'&&ready(q)&&!q.moraleRetreat&&q.st>18&&
    q.hp>maxFighterHealth(q)*.39&&dir*(q.x-wounded.x)<30&&dir*(q.x-wounded.x)>-225);
  const bow=local.find(q=>q.role==='archer'&&ready(q)&&dir*(q.x-wounded.x)<80);
  if(!guards.length||!bow)continue;
  const guard=guards.reduce((a,b)=>dir*(a.x-b.x)>0?a:b);
  const anchor=Math.max(32,Math.min(W-32,dir*Math.min(dir*guard.x-37,dir*wounded.x-105)));
  const ids=new Set([wounded.id,...local.map(q=>q.id)]);
  const safeGuard=guard.id,goal=castles[1-team];
  // Do not cut a successful courtyard occupation short.
  if(goal.gate<=0&&dir*(anchor-goal.door)>35)continue;
  return {dir,anchor,guard:safeGuard,ids,until:tick+52,next:tick+105,wounded:wounded.id};
 }
 return null;
}
function spearFallbackInput(p,allies,enemies,plan,m){
 if(!plan?.ids?.has(p.id)||battleTick>plan.until||p.dead||!p.grounded||p.down||
   p.grabbedBy||p.hurled||p.wizardCaught||p.burn||p.attack)return;
 const {dir,anchor}=plan,guard=allies.find(q=>q.id===plan.guard&&!q.dead);
 if(!guard)return;
 const bow=p.role==='archer';
 // Covering sentry faces out rather than running blindly through a charge.
 if(!bow&&!p.charging&&p.hp>maxFighterHealth(p)*.35){
  const brace=spearScreenBrace(p,allies,enemies);
  if(brace){if(m)m.spearFallback={tick:battleTick,kind:'cover'};return brace;}
 }
 // An archer already behind the grounded sentry can finish its shot;
 // re-use the existing bow aim, dodge and reload decision.
 if(bow&&guard.grounded&&!guard.down&&dir*(guard.x-p.x)>64)return;
 const target=anchor-dir*(bow?110:p.id===plan.guard?0:p.id===plan.wounded?72:31);
 const error=(p.x-target)*dir;
 if(error<=19){
  if(!bow&&p.id===plan.guard&&p.st>16&&p.face===dir&&!p.charging){
   if(m)m.spearFallback={tick:battleTick,kind:'anchor'};
   return {axis:0,block:true,brace:true};
  }
  return;
 }
 if(p.charging){
  if(bow&&p.charge>.5)return;
  p.charging=false;p.charge=0;
 }
 if(m)m.spearFallback={tick:battleTick,kind:bow?'cover-retreat':'regroup'};
 return {axis:-dir*(p.id===plan.guard?.62:.82),lookDir:dir,aimY:-.55,pass:true};
}
function tickBots(){
 if(!commanders.size&&![...players.values()].some(p=>p.chosen&&!p.bot)){for(const [key,p] of players)if(p.bot){players.delete(key);minds.delete(p.id)}return;}
 if(!minds.size)return;
 const contenders=[...players.values()].filter(p=>p.chosen);
 if(!commanders.size&&!contenders.some(p=>!p.bot)){
  for(const p of contenders)if(p.bot)players.delete(p);
  for(let i=arrows.length-1;i>=0;i--)if(minds.has(arrows[i].owner))arrows.splice(i,1);
  minds.clear();
  return;
 }
 const field=[contenders.filter(p=>p.team===0&&!p.dead),contenders.filter(p=>p.team===1&&!p.dead)];
 const castleNeeds=commanders.size===2&&victory===null?[0,1].map(t=>castleRangedNeed(t,field[t],field[1-t])):[];
 const watchNeeds=castleNeeds.length?new Map(outposts.filter(t=>t.hp).map(t=>[t,watchRangedNeed(t,field[1-t.team])])):null;
 if(watchNeeds&&watchRecruits.size)releaseQuietReserves(castleNeeds,watchNeeds);
 for(const team of [0,1]){
  spearFallbackPlans[team]=castleNeeds.length?planSpearFallback(team,field[team],field[1-team],spearFallbackPlans[team]):null;
  // The handoff was a failed experiment; don't stack it with fallback.
 }
 const hostileShots=[arrows.filter(a=>a.team===1),arrows.filter(a=>a.team===0)];
 const solo=contenders.filter(p=>p.team===undefined),soloShots=arrows.filter(a=>a.team===undefined);
 if(commanders.size===2&&battleTick>=nextSquadTick){
  nextSquadTick=battleTick+7;
  for(const t of [0,1])squadPlans[t]=planSquad(t,field[t],field[1-t],castles[t],castles[1-t],battleTick,squadPlans[t]);
 }
 for(const p of contenders)if(p.bot){
  p.last=Date.now();
  if(p.team===undefined){
   const mind=minds.get(p.id);
   const reaction=(soloShots.length||mind?.missileReaction)&&reactToMissile(p,soloShots,mind);
   p.input=reaction||decide(p,solo,soloShots,mind,dt,floorAt,W);
  }
  else p.input=p.unit==='dragon'||p.unit==='giant'||p.unit==='wizard'||p.grabbedBy||p.hurled||p.wizardCaught?{}:
   spearFallbackInput(p,field[p.team],field[1-p.team],spearFallbackPlans[p.team],minds.get(p.id))??rangedSupportOrder(p,field[p.team],field[1-p.team],hostileShots[p.team],minds.get(p.id),squadPlans[p.team],castleNeeds[p.team],watchNeeds)??armyDecision(p,field[p.team],field[1-p.team],hostileShots[p.team],minds.get(p.id),squadPlans[p.team]);
 }
}
resetGiantProps();
function earnedStars(kills){
 return kills>=7?3:kills>=4?2:kills>=2?1:0;
}
function honoredDamage(base,rank=0){
 return Math.round(base*(1+.06*rank));
}
// Separate rolls from recruitment, aim, and tactical AI randomness.
let criticalState=0;
function criticalRoll(){
 let seed=criticalState||((Date.now()^0x671ab98f)>>>0)||1;
 seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
 criticalState=seed>>>0;
 return criticalState/4294967296;
}
// Match-authoritative damage variation, independent of criticals and AI.
let variationState=0;
function damageVariationRoll(){
 let seed=variationState||((Date.now()^0xb5297a4d)>>>0)||1;
 seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
 variationState=seed>>>0;
 return variationState/4294967296;
}
// Scale the final damage once, after armor, criticals or chip are known.
 // Keep fractional HP internally so even a 1-point impact can vary.
function varyDamage(amount){
 return amount>0?amount*((900+Math.floor(damageVariationRoll()*201))/1000):0;
}
function hurtGate(castle,damage){
 if(castle.gate>0&&damage>0)castle.gate=Math.max(0,castle.gate-varyDamage(damage));
}
function weaponDamage(base,rank,clean,fieldBoltPower=0){
 if(!clean)return {damage:base,critical:false};
 const nominal=honoredDamage(base,rank);
 if(criticalRoll()<.06){
  // A field bolt at full power has a nominal crit of 42 + 26 = 68. The
  // extra punch falls with the existing damage reduction on tough targets.
  const bonus=fieldBoltPower>0?Math.round(26*fieldBoltPower):Math.min(18,Math.ceil(base*.40));
  return {damage:nominal+bonus,critical:true};
 }
 return {damage:nominal,critical:false};
}
function fighterById(id){
 const post=watchRecruits.get(id)?.p||garrisonById.get(id);
 if(post)return post;
 for(const p of players.values())if(p.id===id)return p;
}
const ASSIST_WINDOW=240; // eight seconds at 30 Hz
const isFrontLine=p=>p.role!=='archer'&&p.unit!=='dragon'&&p.unit!=='wizard';
function assistThreshold(victim){
 const hp=baseFighterHealth(victim);
 return Math.min(30,Math.max(16,Math.round(hp*.22)));
}
function recordFightAid(victim,helper,lost,braced=false){
 if(victim.team===undefined||!helper?.chosen||helper.dead||helper.team===undefined||helper.team===victim.team||!braced&&!(lost>0))return;
 let ledger=fightAid.get(victim);
 if(!ledger){ledger=new Map();fightAid.set(victim,ledger);}
 let recent=ledger.get(helper);
 if(!recent){recent=[];ledger.set(helper,recent);}
 while(recent.length&&recent[0].at+ASSIST_WINDOW<battleTick)recent.shift();
 recent.push({at:battleTick,lost,braced});
}
function honorAssistant(victim,finisher,team){
 const ledger=fightAid.get(victim);fightAid.delete(victim);
 if(!ledger||team===undefined||victim.team===undefined)return null;
 let winner=null,best=-Infinity;
 for(const [helper,recent] of ledger){
  if(helper===finisher||helper.dead||helper.team!==team)continue;
  let damage=0,stoppedCharge=false;
  for(const hit of recent)if(hit.at+ASSIST_WINDOW>=battleTick){
   damage+=hit.lost;stoppedCharge||=hit.braced;
  }
  if(!stoppedCharge&&damage<assistThreshold(victim))continue;
  // Melee who contributed meaningfully get first claim, then the most
  // substantial contribution in that group. One shared award per defeat.
  const score=(isFrontLine(helper)?1000:0)+(stoppedCharge?50:0)+damage;
  if(score>best){winner=helper;best=score;}
 }
 return winner;
}
function updateFighterHonor(p){
 const stars=earnedStars((p.honorKills||0)+(p.honorAssists||0)*.5);
 if(stars)p.honor=stars;
}
function awardDefeat(victim,owner,team){
 if(victim.dead)return;
 victim.dead=3;
 const helper=honorAssistant(victim,owner,team);
 if(owner&&owner!==victim){
  owner.kills=(owner.kills||0)+1;
  owner.honorKills=(owner.honorKills||0)+1;
  updateFighterHonor(owner);
 }
 if(helper){
  helper.honorAssists=(helper.honorAssists||0)+1;
  updateFighterHonor(helper);
 }
 reward(team,30+10*(victim.honor||0));
}
const wounds=[];
let battleTick=0,woundId=0;
// Record health loss in world coordinates, once, at the authoritative hit.
// Keep a short bounded tail so one delayed snapshot cannot eat a hit effect.
function applyDamage(player,damage,x,y,direction,chip=false,critical=false,attacker){
 if(!(player.hp>0&&damage>0))return;
 const lost=Math.min(player.hp,varyDamage(damage));
 if(!lost)return;
 player.hp-=lost;player.lastCombatTick=battleTick;
 if(attacker)attacker.lastCombatTick=battleTick;
 if(!chip&&attacker)recordFightAid(player,attacker,lost);
 wounds.push({id:++woundId,team:player.team,tick:battleTick,x,y,dir:direction||1,lost:Math.round(lost*100)/100,chip,...(critical?{critical:true}:{})});
 if(wounds.length>48)wounds.shift();
}
function recoverFighters(bodies){
 for(const p of bodies){
  const conquest=p.team!==undefined;
  if(p.attack||p.charging||p.impact>0||p.stagger>.12||p.burn>0||p.fire>0||p.input?.hit||
    p.dragonMode==='gather'||p.dragonMode==='breath'||p.giantPhase&&p.giantPhase!=='walk'||p.wizardCast||p.wizardCaught||p.grabbedBy||p.hurled||!conquest&&(p.guardHeld||p.input?.block)){
   p.lastCombatTick=battleTick;continue;
  }
  const max=maxFighterHealth(p),front=frontlineInfantry(p);
  const delay=conquest?(front?120:180):150;
  if(p.hp>=max||battleTick-(p.lastCombatTick||0)<delay)continue;
  if(conquest&&(!p.grounded||p.unit==='dragon'&&p.dragonMode!=='walk'||bodies.some(q=>q.team!==undefined&&q.team!==p.team&&
     Math.abs(q.x-p.x)<(q.unit==='dragon'?245:140)&&Math.abs(q.y-p.y)<(q.unit==='dragon'?220:76))))continue;
  const rate=front?3.2:p.unit==='dragon'||p.unit==='giant'?.9:1.2;
  p.hp=Math.min(max,p.hp+rate*dt);
 }
}
// First contact along this tick's arrow segment. A hit is not contingent
// on the arrow reaching the body in the same tick.
function segmentBoxEntry(x,y,dx,dy,left,right,bottom,top){
 let t0=0,t1=1;
 if(Math.abs(dx)<1e-7){if(x<left||x>right)return Infinity}
 else{
  const a=(left-x)/dx,b=(right-x)/dx;
  t0=Math.max(t0,Math.min(a,b));t1=Math.min(t1,Math.max(a,b));
 }
 if(Math.abs(dy)<1e-7){if(y<bottom||y>top)return Infinity}
 else{
  const a=(bottom-y)/dy,b=(top-y)/dy;
  t0=Math.max(t0,Math.min(a,b));t1=Math.min(t1,Math.max(a,b));
 }
 return t0<=t1?t0:Infinity;
}
// A deliberate interception, not a held guard: one small moving blade,
// one arrow, a narrow window and a stamina/cooldown cost even on a miss.
function tryAxeParry(p,shots){
 if(p.burn>0||p.attack||p.down||p.stagger>.12)return false;
 if(p.axeParryUntil>battleTick)return true;
 if(!p.grounded||p.charging||p.crouch||p.st<34||p.axeParryReady>battleTick)return false;
 const face=p.face||1,v=p.vx||0;
 let soon=.108,height;
 for(const a of shots){
  const x=(a.x-p.x)*face,closing=(v-a.vx)*face;
  if(x<=45||a.vx*face>=0||closing<160)continue;
  const t=(x-37)/closing,hit=x/closing;
  if(t<.018||t>=soon)continue;
  const bodyY=a.y+a.vy*hit-190*hit*hit-p.y;
  const bladeY=a.y+a.vy*t-190*t*t-p.y;
  if(bodyY<15||bodyY>76||bladeY<21||bladeY>79)continue;
  soon=t;height=Math.max(25,Math.min(73,bladeY));
 }
 if(height===undefined)return false;
 p.axeParryHeight=height;p.axeParryUntil=battleTick+4;p.axeParryReady=battleTick+42;p.axeParryUsed=false;
 p.st-=16;
 return true;
}
function arrowAxeEntry(q,x,y,dx,dy){
 const face=q.face||1;
 if(q.role!=='axeman'||q.axeParryUsed||!(q.axeParryUntil>battleTick)||q.attack||q.down||q.burn>0||q.stagger>.12||dx*face>=0)return Infinity;
 const forward=(x-q.x)*face,h=q.axeParryHeight;
 if(forward<30)return Infinity;
 return segmentBoxEntry(forward,y-q.y,dx*face,dy,30,45,h-11,h+11);
}
// Read actual incoming arrows, not the archer's input. Don't duck at
// waist-high shots, or spend every tick rerolling against the same arrow.
function reactToMissile(p,shots,m,near){
 if(!m||p.dead||p.inv||p.unit==='dragon'||!p.grounded||p.burn>0||
    p.attack||p.charging||p.down||p.stagger>.12){
  if(m)m.missileReaction=null;
  return null;
 }
 const rider=p.mounted&&p.role==='knight'&&!p.shieldBroken;
 const duck=!p.mounted&&(p.role!=='knight'||p.shieldBroken);
 if(!rider&&!duck)return null;
 const prior=m.missileReaction;
 if(prior&&prior.until>=battleTick&&(!rider||prior.face===p.face&&p.st>12))return prior.input;
 m.missileReaction=null;
 if(battleTick<(m.missileReady||0)||near&&(near.attack||near.charging||near.mounted&&Math.abs(near.vx)>160)&&
    Math.abs(near.x-p.x)<(near.mounted?175:100)&&Math.abs(near.y-p.y)<60)return null;
 if(rider&&p.st<20||duck&&p.st<8)return null;
 let best=null;
 for(const a of shots){
  if(a.owner===p.id||a.id===m.missileRead||(rider&&a.vx*p.face>=0))continue;
  const delta=a.x-p.x,closing=a.vx-(p.vx||0),t=-delta/closing;
  if(!Number.isFinite(t)||t<.065||t>.235||a.life<t-.035||
     Math.abs(a.vx)<180||Math.sign(delta)===Math.sign(a.vx)||best&&t>=best.t)continue;
  const y=a.y+a.vy*t-190*t*t-p.y;
  // A crouched fighter is 52 units tall. Sample both edges of the body
  // so low and steep shots don't trigger a duck that cannot clear them.
  if(duck){
   const edge=13/Math.abs(closing),height=u=>a.y+a.vy*u-190*u*u-p.y;
   if(y>76||Math.min(height(t-edge),height(t+edge))<55)continue;
   best={a,t,input:{crouch:true}};
  }else{
   if(y<76||y>132)continue;
   const u=Math.max(0,t-25/Math.abs(closing));
   const aim=arrowGuardAim(p,a.y+a.vy*u-190*u*u);
   best={a,t,input:{axis:p.face*.48,block:true,...aim}};
  }
 }
 if(!best)return null;
 m.missileRead=best.a.id;
 m.missileReady=battleTick+10;
 if(m.random()>(rider?.38+m.profile.defence*.42:.21+m.profile.defence*.43))return null;
 m.missileReaction={until:battleTick+Math.ceil(best.t/dt)+3,face:p.face,input:best.input};
 m.missileReady=m.missileReaction.until+(rider?16:20);
 return best.input;
}
// Bounded small tuples: local position on the struck part and shaft angle.
// They travel with the entity through interpolation, not as active arrows.
function pinArrow(target,key,x,y,angle,part){
 const pins=target[key]||(target[key]=[]);
 pins.push([Math.round(x),Math.round(y),Math.round(angle*100),...(part===undefined?[]:[part])]);
 if(pins.length>4)pins.shift();
}
function arrowShieldEntry(q,x,y,dx,dy){
 if(!q.block||q.shieldBroken||q.st<=5||q.role==='archer'||q.role==='spearman'||q.role==='axeman'||q.down>0)return Infinity;
 const face=q.face||1,angle=q.shieldAngle??(face>0?0:Math.PI);
 const nx=Math.cos(angle),ny=Math.sin(angle);
 // Rear shots and arrows moving away from the face of the shield do not stop.
 if(dx*face>0||dx*nx+dy*ny>=-1e-7)return Infinity;
 const sx=q.x+nx*(q.mounted?25:29);
 const sy=q.y+(q.mounted?96:q.crouch?22:39)+ny*(q.mounted?25:29);
 const rx=x-sx,ry=y-sy,u=rx*nx+ry*ny,v=-rx*ny+ry*nx;
 if(u< -7)return Infinity;
 return segmentBoxEntry(u,v,dx*nx+dy*ny,-dx*ny+dy*nx,-7,7,-23,23);
}
function resolveArrowImpact(a,ox,oy){
 const dx=a.x-ox,dy=a.y-oy,dir=Math.sign(dx)||1,length2=dx*dx+dy*dy;
 const minX=Math.min(ox,a.x),maxX=Math.max(ox,a.x);
 const enemy=p=>(p.team===undefined)===(a.team===undefined)&&(p.team===undefined||p.team!==a.team);
 let best=Infinity,target=null,kind,dragon;
 for(const h of horses){
  if(!h.hp||h.rider===a.owner||!enemy(h)||h.x<minX-38||h.x>maxX+38)continue;
  const t=segmentBoxEntry(ox,oy,dx,dy,h.x-38,h.x+38,h.y+8,h.y+72);
  if(t<best){best=t;target=h;kind='horse'}
 }
 for(const q of players.values()){
  if(!q.chosen||q.x<minX-100||q.x>maxX+100||!enemy(q)||q.id===a.owner||q.dead||q.inv)continue;
  if(q.unit==='dragon'){
   const contact=dragonArrowContact(q,ox,oy,a.x,a.y);
   if(!contact)continue;
   const t=((contact.x-ox)*dx+(contact.y-oy)*dy)/(length2||1);
   if(t<best){best=t;target=q;kind='dragon';dragon=contact}
   continue;
  }
  const base=q.y+(q.mounted?58:0);
  const giant=q.unit==='giant',half=giant?34:13;
  const body=segmentBoxEntry(ox,oy,dx,dy,q.x-half,q.x+half,base+5,base+(giant?175:q.down>.35?25:q.crouch?52:76));
  const shield=arrowShieldEntry(q,ox,oy,dx,dy);
  const axe=arrowAxeEntry(q,ox,oy,dx,dy),t=Math.min(body,shield,axe);
  if(t<best){best=t;target=q;kind=axe<=Math.min(shield,body)?'axe':shield<=body?'shield':'body'}
 }
 if(!target)return false;
 if(kind==='axe'){
  target.axeParryUsed=true;
  target.clashSeq=(target.clashSeq||0)+1;target.axeDeflectSeq=target.clashSeq;
  target.clashX=ox+dx*best;target.clashY=oy+dy*best;
  return true;
 }
 const ix=ox+dx*best,iy=oy+dy*best;
 const localAngle=(face)=>Math.atan2(-dy,dx*face);
 if(kind==='horse'){
  const face=target.face||1;
  pinArrow(target,'bodyArrows',(ix-target.x)*face,iy-target.y,localAngle(face));
  if(isRunaway(target))woundLooseHorse(target,a.damage,ix,iy,dir);
  else hurtHorse(target,a.damage,dir);
  return true;
 }
 const q=target,guard=kind==='shield',isDragon=kind==='dragon',face=q.face||1;
 if(guard){
  const angle=q.shieldAngle??(face===1?0:Math.PI),nx=Math.cos(angle),ny=Math.sin(angle);
  const radius=q.mounted?25:29,cx=q.x+nx*radius;
  const cy=q.y+(q.mounted?96:q.crouch?22:39)+ny*radius;
  const along=-( -(ix-cx)*ny+(iy-cy)*nx)*face;
  const pitch=Math.atan2(-ny,Math.abs(nx));
  pinArrow(q,'shieldArrows',0,Math.max(-18,Math.min(16,along*.78)),localAngle(face)-pitch);
 }else if(isDragon){
  pinArrow(q,'bodyArrows',(ix-q.x)*face,iy-q.y,localAngle(face),dragon.zone);
 }else{
  const height=iy-q.y-(q.mounted?58:0);
  const giant=q.unit==='giant',tall=giant?175:q.down>.35?25:q.crouch?52:76,side=giant?24:10;
  pinArrow(q,'bodyArrows',Math.max(-side,Math.min(side,(ix-q.x)*face)),giant?height:height*76/tall,localAngle(face));
 }
 const height=iy-q.y-(q.mounted?58:0);
 if(!isDragon)q.hitZone=guard?'shield':height>58?'head':height<29?'legs':'torso';
 // This large silhouette attracts far more arrows than one infantryman.
 const baseDamage=isDragon?Math.max(1,Math.round(a.damage*dragon.damageScale)):
  q.unit==='giant'&&height<136?Math.max(1,Math.round(a.damage*.83)):a.damage;
 const {damage,critical}=weaponDamage(baseDamage,a.honor,!guard&&a.honor!==undefined,a.fieldBolt&&a.damage>0?baseDamage/a.damage:0);
 const owner=!guard&&q.team!==undefined?fighterById(a.owner):undefined;
 if(!guard)applyDamage(q,damage,ix,iy,dir,false,critical,owner);
 q.impact=isDragon&&dragon.zone!=='head'?.32:guard?.26:.42;
 q.impactSeq=(q.impactSeq||0)+1;if(critical)q.criticalSeq=q.impactSeq;
 q.impactDir=dir;q.impactStrength=damage/36;
 if(q.unit==='giant')q.impactGuard=false;
 if(!isDragon&&q.unit!=='giant'){
  q.impactGuard=guard;
  q.stagger=guard?.10:.28;q.staggerDir=dir;
  if(guard){q.st=Math.max(0,q.st-12);if(q.st<=5){q.guardExhausted=true;q.block=false}}
  else{q.charging=false;q.charge=0;q.attack=0}
  holdMomentum(q,dir,guard?43:100+damage*2,guard);
  q.impactBounce=guard?0:1;q.vy=Math.max(q.vy,guard?0:95+damage*2);
 }
 if(!q.hp)awardDefeat(q,owner||fighterById(a.owner),a.team);
 return true;
}
function mountedStrikeBonus(p,guard){
 const speed=p.vx*p.face;
 if(!p.mounted)return 0;
 if(p.unit!=='cavalry')return Math.round(Math.max(0,speed)/35);
 if(guard)return Math.min(4,Math.round(Math.max(0,speed-210)/63));
 return Math.min(22,Math.round(Math.max(0,speed-175)/15));
}
// A planted spear remains a hard stop. Body contact only hurts the horse
// during the active spear stroke, not when the soldier is winding up or
// recovering. Don't charge the same spear twice for a single collision.
const horseBraceHit=new WeakMap();
function spearHitsHorse(h,spear,dir,braced=false){
 if(!h?.hp)return false;
 if(!braced){
  const elapsed=spear.attackTotal-spear.attack;
  if(!(spear.attack>0&&elapsed>=spear.windup&&elapsed<=spear.windup+spear.swing+dt))return false;
  const recent=horseBraceHit.get(h);
  if(recent?.by===spear&&battleTick<recent.until)return false;
 }else horseBraceHit.set(h,{by:spear,until:battleTick+12});
 hurtHorse(h,braced?30:10,dir);
 return true;
}
function resolveBracedCharges(){
 if(commanders.size!==2)return;
 const bracers=[],riders=[];
 for(const p of players.values()){
  if(!p.chosen||p.dead||p.team===undefined)continue;
  if(p.role==='spearman'&&p.input.brace&&p.grounded&&!p.attack&&!p.down&&!p.charging&&p.st>16&&battleTick>=(p.braceReady||0))bracers.push(p);
  if(p.mounted&&p.horse&&p.vx*p.face>160&&!p.down)riders.push(p);
 }
 for(const p of bracers)for(const r of riders){
  const gap=(r.x-p.x)*p.face;
  if(r.team===p.team||r.face===p.face||gap<12||gap>104||Math.abs(r.y-p.y)>36||r.vx*r.face<=160)continue;
  p.braceReady=battleTick+23;p.st-=16;
  if(spearHitsHorse(r.horse,p,-r.face,true))recordFightAid(r,p,0,true);
  r.vx*=.2;if(r.mounted)r.knock=-r.face*68;r.charging=false;r.attack=0;r.charge=0;
  r.input={axis:0};r.stagger=.25;r.staggerDir=-r.face;
  r.impact=.37;r.impactDir=-r.face;r.impactStrength=.72;r.impactGuard=false;r.impactSeq=(r.impactSeq||0)+1;
  const m=minds.get(r.id);
  if(m){m.rideMode='withdraw';m.rideTarget=Math.max(400,Math.min(W-400,r.x-r.face*185));m.rideUntil=battleTick+65}
  break;
 }
}
// For AI archers, a movement correction isn't necessarily a decision to
// look the other way. Real aiming turns settle sooner than travel turns.
function updateArcherFacing(p,input,axis,backstep,bowHeld){
 const mayTurn=!p.attack&&!p.guardHeld&&!bowHeld&&!p.down&&p.stagger<=.12;
 const intent=input.lookDir===1||input.lookDir===-1?input.lookDir:0;
 const wanted=mayTurn?(intent||(!backstep&&Math.abs(axis)>.12?Math.sign(axis):0)):0;
 if(!wanted||wanted===p.face){p.archerTurnDir=0;return;}
 if(p.archerTurnDir!==wanted){
  p.archerTurnDir=wanted;p.archerTurnSince=battleTick;
 }
 const wait=intent?3:6,settle=intent?8:11;
 if(battleTick-p.archerTurnSince>=wait&&battleTick-(p.archerTurnAt??-60)>=settle){
  p.face=wanted;p.archerTurnAt=battleTick;p.archerTurnDir=0;
 }
}
function axeBatterShield(attacker,defender,guard){
 if(!guard||attacker.role!=='axeman'||defender.role!=='knight'||defender.shieldBroken)return 0;
 const tier=attacker.power||0;
 defender.shieldHealth=Math.max(0,(defender.shieldHealth??100)-varyDamage([8,24,44][tier]));
 if(defender.shieldHealth===0){
  defender.shieldBroken=true;defender.shieldArrows=undefined;
  defender.block=false;defender.guardHeld=false;defender.guardExhausted=true;
 }
 return tier;
}
function holdMomentum(player,dir,impulse,guard){
 const retained=player.vx*(guard?.72:.47),carried=player.knock*.28;
 player.vx=retained;
 player.knock=Math.max(-635,Math.min(635,carried+dir*impulse));
}
function spearReach(t){
 t=Math.max(0,Math.min(1,t));
 return t<.43 ? -10+40*Math.sin(t/.43*Math.PI/2) : 30-14*((t-.43)/.57)**2;
}
function strikeDrive(player,elapsed){
 const u=(elapsed-player.windup)/Math.max(.01,player.swing);
 if(u<0||u>1)return 0;
 return [30,70,116][player.power]*Math.sin(Math.PI*u)**1.25;
}
function swordPose(power,t){const k=Math.max(0,Math.min(2,power||0)),u=Math.max(0,Math.min(1,t));const frames=[[ [0, -12,-47,-2.85, .72],[.24,2,-51,-1.65,.84],[.48,20,-49,-.25,1],[.76,23,-40,.48,.94],[1,12,-35,1.05,.82] ],[[0,-8,-65,-2.65,.9],[.22,0,-69,-1.9,.96],[.46,17,-58,-.65,1],[.72,25,-40,.65,1],[1,13,-29,1.65,.87]],[[0,-17,-57,-3.05,.65],[.25,-7,-72,-2.25,.86],[.48,12,-66,-1.1,1],[.7,25,-42,.45,1],[1,8,-28,1.95,.8]]][k];let j=0;while(j<frames.length-2&&u>frames[j+1][0])j++;const A=frames[j],B=frames[j+1],z=(u-A[0])/(B[0]-A[0]),e=z,m=n=>{const P=frames[Math.max(0,j-1)],Q=frames[Math.min(frames.length-1,j+2)],span=B[0]-A[0],v0=j===0?0:(B[n]-P[n])/(B[0]-P[0]),v1=j===frames.length-2?0:(Q[n]-A[n])/(Q[0]-A[0]);return (2*e**3-3*e**2+1)*A[n]+(e**3-2*e**2+e)*span*v0+(-2*e**3+3*e**2)*B[n]+(e**3-e**2)*span*v1};const x=m(1),y=m(2),a=m(3),length=55*m(4),sx=-7+5*Math.sin(Math.PI*u),sy=-50,dx=x-sx,dy=y-sy,d=Math.max(.01,Math.hypot(dx,dy)),bend=Math.sqrt(Math.max(0,225-Math.min(30,d)**2/4));return {a,x,y,length,sx,sy,ex:(sx+x)/2-dy/d*bend,ey:(sy+y)/2+dx/d*bend}}function weaponContacts(p,elapsed){const contacts=[];for(let sample=0;sample<=4;sample++){const t=Math.max(0,Math.min(1,(elapsed-dt+dt*sample/4-p.windup)/p.swing));let angle,inner,outer,originY,originX=0;if(p.mounted&&p.unit==='cavalry'){angle=-.30;inner=65;outer=182+18*Math.sin(Math.PI*t);originY=103;originX=18}else if(p.role==='spearman'||p.unit==='cavalry'){angle=p.spearAim||0;const extension=spearReach(t);inner=12+extension+45;outer=12+extension+(p.unit==='cavalry'?165:112);originY=p.crouch?22:43}else{const pose=swordPose(p.power,t);angle=-pose.a;inner=5;outer=p.role==='axeman'?pose.length*1.18:pose.length;originY=-pose.y-(p.crouch?21:0);originX=pose.x}const cos=Math.cos(angle),sin=Math.sin(angle);for(let d=inner;d<=outer;d+=5){const x=p.x+p.face*(originX+cos*d),y=p.y+originY+sin*d;if(y<floorAt(x))break;contacts.push({x,y})}}return contacts}function clash(p,q,c){const diff=p.power-q.power,dir=Math.sign(q.x-p.x)||p.face;for(const [v,other,sign] of [[p,q,-dir],[q,p,dir]]){const weaker=v.power<other.power;v.clashSeq=(v.clashSeq||0)+1;v.clashX=c.x;v.clashY=c.y;v.impactSeq=(v.impactSeq||0)+1;v.impact=.24;v.impactDir=sign;v.impactGuard=true;v.impactStrength=.5;v.knock+=sign*(weaker?145:65);v.stagger=weaker?.32:.12;v.staggerDir=sign;v.st=Math.max(0,v.st-(weaker?12:5));v.hitIds=v.hitIds||[];if(!v.hitIds.includes(other.id))v.hitIds.push(other.id);if(weaker||diff===0){v.attack=Math.max(.06,v.attackTotal-v.windup-v.swing-.01);v.struck=true}}}setInterval(()=>{battleTick++;refreshRunawayTargets();if(wizardSpells.length)tickWizardSpells();tickBots();conquestTick();resolveBracedCharges();while(wounds.length&&battleTick-wounds[0].tick>14)wounds.shift();for(const p of players.values()){if(p.dead){if(p.hurled){p.dead-=dt;tickGiantVictim(p);continue}if(p.giantCarry)releaseGiantGrip(p,false);if(p.giantObject)dropOrThrowProp(p,false);p.grabbedBy=undefined;p.hurled=undefined;p.mounted=false;if(p.horse){p.horse.rider=null;p.horse=null;p.mounted=false}p.dead-=dt;p.burn=Math.max(0,(p.burn||0)-dt);p.grounded=false;p.x=Math.max(25,Math.min(W-25,p.x+p.knock*dt));p.knock*=Math.exp(-7*dt);p.vy-=1350*dt;p.y=Math.max(floorAt(p.x),p.y+p.vy*dt);if(p.y<=floorAt(p.x)){p.vy=0;p.grounded=true}if(p.dead<=0){
 if(p.team!==undefined){players.delete(p);minds.delete(p.id);continue}spawn(p);
 if(p.bot){
  const others=[...players.values()].filter(q=>q!==p&&q.chosen&&!q.dead);
  const target=others.find(q=>q.id===minds.get(p.id)?.target)||
    others.find(q=>q.bot)||others[0];
  if(target)setBotStartingPoint(p,target,others);
 }
}continue}if(p.burn>0){p.burn=Math.max(0,p.burn-dt);if(battleTick>=(p.burnNext||0)){p.burnNext=battleTick+15;const owner=fighterById(p.burnOwner);applyDamage(p,9,p.x,p.y+35,p.face,false,false,owner);if(!p.hp){awardDefeat(p,owner,p.burnTeam);continue}}}if(p.unit==='dragon'){dragonTick(p);continue}if(p.unit==='giant'){giantTick(p);continue}if((p.grabbedBy||p.hurled)&&tickGiantVictim(p))continue;if(p.wizardCaught)continue;if(p.unit==='wizard'){wizardTick(p);continue}p.impact=Math.max(0,(p.impact||0)-dt);p.stagger=Math.max(0,(p.stagger||0)-dt);if(p.down>0&&p.grounded)p.down=Math.max(0,p.down-dt);if(Date.now()-(p.last||0)>1000)p.input={};if(p.pendingInputSeq!==undefined)p.inputSeq=p.pendingInputSeq;
if(p.burn>0&&p.bot&&p.unit!=='dragon'){const source=[...players.values()].find(q=>q.id===p.burnOwner);p.input={axis:source?Math.sign(p.x-source.x)||-p.face:-p.face,jump:p.grounded&&Math.random()<.025};}const i=p.down>0?{axis:0,aimY:0,hit:false,jump:false,block:false}:p.stagger>.12?{...p.input,hit:false,jump:false}:p.input;p.braced=i.brace&&p.grounded&&p.st>5&&!p.attack?true:undefined;p.crouch=!!i.crouch&&p.grounded&&!p.down&&!p.mounted;if(i.mount&&!p.mountHeld&&!p.attack){if(p.mounted&&p.horse){p.horse.rider=null;p.horse.vx=p.vx;p.mounted=false;p.horse=null;p.vx*=.3}else{const h=horses.filter(h=>h.team===p.team&&!h.rider&&h.hp>0&&Math.abs(h.y-p.y)<35&&Math.abs(h.x-p.x)<70).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];if(h){h.rider=p.id;p.horse=h;p.mounted=true;p.x=h.x;p.y=h.y;p.vx=h.vx;p.face=h.face}}}p.mountHeld=!!i.mount; p.inv=Math.max(0,p.inv-dt);p.attack=Math.max(0,p.attack-dt);const wasGuard=p.guardHeld;p.guardHeld=!!i.block&&p.role!=='axeman'&&!p.shieldBroken;if(p.guardHeld&&!wasGuard){p.guardFace=p.face;p.retreatAim=false;p.guardExhausted=false;p.shieldAngle=p.face===1?0:Math.PI}if(p.guardHeld){p.face=p.guardFace;if(p.st<=5)p.guardExhausted=true;const ax=i.axis||0,ay=i.aimY||0;if(ax*p.face<-.15)p.retreatAim=true;else if(ax*p.face>.15||Math.hypot(ax,ay)<.12)p.retreatAim=false;if(i.aimX!==undefined||Math.hypot(ax,ay)>.15&&(!p.retreatAim||Math.abs(ay)>.12))p.shieldAngle=Math.atan2(i.aimX===undefined&&p.retreatAim?-ay:ay,p.face*(i.aimX??Math.abs(ax)));}else{p.guardExhausted=false;p.retreatAim=false;p.shieldAngle=p.face===1?0:Math.PI}p.block=p.guardHeld&&!p.guardExhausted&&p.st>5&&!p.attack;if(p.guardHeld){p.charging=false;p.charge=0}const bowHeld=p.role==='archer'&&!p.guardHeld&&(i.hit||p.charging);if(bowHeld&&!p.bowLocked){p.bowFace=p.face;p.bowLocked=true;p.bowRetreat=false}if(bowHeld)p.face=p.bowFace;else p.bowLocked=false;const d=bowHeld?((i.axis||0)*p.face<-.025?i.axis:0):p.guardHeld?(Math.abs(i.axis||0)>.08?i.axis:0):i.axis||0;p.bodyMove=d;p.land=Math.max(0,p.land-dt);const backstep=!p.guardHeld&&(i.aimY||0)<(p.backstep?-.055:-.10)&&d*p.face<-.025;p.backstep=backstep;if(p.bot&&p.role==='archer')updateArcherFacing(p,i,d,backstep,bowHeld);else if(Math.abs(d)>.08&&!p.attack&&!p.guardHeld&&!backstep&&!bowHeld){const wanted=Math.sign(d);if(p.bot&&(p.role==='spearman'||p.unit==='cavalry'&&!p.mounted||p.team!==undefined&&p.unit==='knight')){const knight=p.unit==='knight';if(wanted===p.face){p.turnCandidate=0;p.turnSince=battleTick}else{if(p.turnCandidate!==wanted){p.turnCandidate=wanted;p.turnSince=battleTick}if(!p.charging&&battleTick-(p.turnSince||0)>=(knight?4:6)&&battleTick-(p.lastTurn||-100)>=(knight?10:12)){p.face=wanted;p.lastTurn=battleTick;p.turnCandidate=0}}}else p.face=wanted;}else if(!p.charging){p.turnCandidate=0;}let target=(p.down>0?0:p.stagger>.08&&p.grounded?(p.staggerDir||0)*Math.min(1,p.stagger*2):d)*(p.mounted?(p.guardHeld?220:p.charging||p.attack?430:560):(p.guardHeld?(d*p.face>0?(p.unit==='knight'?148:115):85):backstep?125:p.attack?(p.attack>p.attackTotal-p.windup?70:p.attack>p.attackTotal-p.windup-p.swing?160:95):bowHeld?145:p.charging?120:p.role==='archer'?335:p.role==='spearman'?305:p.role==='axeman'?250:290))*(p.crouch?.38:1)*(p.land>0?.65:1)*(p.stagger>.08?.65:1)*((p.impact||0)>.12?(p.impactGuard?.45:.12):1),acc=p.mounted?480:!p.grounded?480:p.attack?(p.impactGuard?1050:680):Math.abs(d)<.05?1480:Math.sign(d)!==Math.sign(p.vx)?880:1060;if(p.attack&&!p.down&&!p.block&&p.role!=='archer'&&!i.gateStrike&&(p.impact||0)<.12){
 target+=p.face*strikeDrive(p,p.attackTotal-p.attack)*(p.grounded?1:.35)*(p.crouch?.42:1);
}
const delta=target-p.vx;p.vx+=Math.sign(delta)*Math.min(Math.abs(delta),acc*dt);p.knock*=Math.exp(-(!p.grounded?1.8:p.impactGuard?8:4.8)*dt);const wasGround=p.grounded,oldX=p.x,oldFloor=floorAt(oldX);if(i.jump&&!p.jumpHeld&&wasGround&&!p.crouch&&!p.climbing&&!p.guardHeld&&!bowHeld){p.vy=440+Math.min(55,Math.abs(p.vx)*.18);p.grounded=false}p.jumpHeld=!!i.jump;const travel=(p.vx+p.knock)*dt,steps=Math.max(1,Math.ceil(Math.abs(travel)/5));p.climbing=false;for(let k=0;k<steps;k++){const nx=Math.max(25,Math.min(W-25,p.x+travel/steps)),nf=floorAt(nx),cf=floorAt(p.x);if(nf>p.y+Math.max(5,p.vy*dt)){if(!p.crouch&&!p.guardHeld&&!bowHeld&&Math.abs(d)>.15&&Math.abs(p.knock)<100){p.climbing=true;p.y=Math.min(nf,p.y+145*dt);p.vy=0}else{p.vx=0;p.knock*=-.18}break}p.x=gateLimit(p,nx);if(p.grounded&&p.vy<=0&&Math.abs(nf-cf)<6)p.y=nf;else if(nf<p.y-1)p.grounded=false}const floor=floorAt(p.x);if(!p.climbing){p.vy-=1350*dt;p.y+=p.vy*dt;if(p.y<=floor){const impact=-p.vy;p.y=floor;if(!wasGround||impact>100){p.land=Math.min(.28,.08+impact/1800);if(p.impactBounce>0&&impact>110){p.vy=impact*(p.impactGuard?.15:.38);p.impactBounce--;p.knock*=.65}else{p.vy=0;p.impactBounce=0}}else p.vy=0}}p.grounded=!p.climbing&&p.y<=floor+.001&&p.vy<=0;if(p.mounted&&p.horse){Object.assign(p.horse,{x:p.x,y:p.y,vx:p.vx,face:p.face})}p.phase+=p.vx*dt/19;p.st=Math.min(100,Math.max(0,p.st+(p.block?-(p.role==='archer'?18:p.role==='spearman'?12:8):20)*dt));if(p.role==='archer'){if(i.hit&&!p.guardHeld&&!p.attack&&p.st>=10){p.charging=true;p.charge=Math.min(1.2,p.charge+dt);const ax=i.axis||0,ay=i.aimY||0;if(ax*p.face<-.16)p.bowRetreat=true;else if(ax*p.face>.16)p.bowRetreat=false;if(i.aimX!==undefined||Math.hypot(ax,ay)>.20&&(!p.bowRetreat||Math.abs(ay)>.16)){const target=Math.atan2(i.aimX===undefined&&p.bowRetreat?-ay:ay,i.aimX??Math.abs(ax));if(Math.abs(target-(p.bowAim||0))>.035)p.bowAim=target}}else if(p.charging){const power=Math.min(1,p.charge/1.2),angle=p.bowAim||0,v=650+power*650;p.charging=false;p.charge=0;p.st=Math.max(0,p.st-10);p.attack=p.attackTotal=.42;arrows.push({id:randomUUID(),owner:p.id,team:p.team,x:p.x+p.face*Math.cos(angle)*26,y:p.y+(p.mounted?103:p.crouch?24:45)+Math.sin(angle)*26,vx:p.face*Math.cos(angle)*v,vy:Math.sin(angle)*v,damage:12+Math.round(power*24),honor:p.honor||0,life:3})}}else{if(i.hit&&!p.attack&&!p.guardHeld&&p.st>=12){p.charging=true;p.charge=Math.min(1.1,p.charge+dt);if(p.role==='spearman'||p.unit==='cavalry')p.spearAim=Math.max(-.65,Math.min(.65,(i.aimY||0)*(i.aimX===undefined&&(i.axis||0)*p.face<0?-1:1)))}else if(p.charging){const held=p.charge;p.charging=false;p.charge=0;if(!p.guardHeld&&!p.attack){const tier=held<.23?0:held<.8?1:2;const cost=(p.role==='axeman'?[18,29,43]:[12,23,38])[tier];if(p.st>=cost){p.st-=cost;p.power=tier;p.windup=(p.role==='axeman'?[.18,.25,.34]:[.055,.09,.13])[tier];p.swing=(p.role==='axeman'?[.19,.25,.32]:[.12,.18,.24])[tier];p.attackTotal=p.windup+p.swing+(p.role==='axeman'?[.32,.48,.72]:[.14,.29,.55])[tier];p.attack=p.attackTotal;p.struck=false;p.hitIds=[]}}}if(p.attack>0){const elapsed=p.attackTotal-p.attack;if(elapsed>=p.windup&&elapsed<=p.windup+p.swing+dt){if(!p.struck){p.struck=true;p.hitIds=p.hitIds||[];p.knock+=p.face*[16,32,56][p.power]*(p.grounded?1:.4)}const contacts=weaponContacts(p,elapsed);meleeLooseHorses(p,contacts);for(const q of players.values()){if(q===p||q.team!==undefined&&q.team===p.team||(q.team===undefined)!==(p.team===undefined)||q.dead||q.inv||!q.chosen||Math.abs(q.x-p.x)>290||Math.abs(q.y-p.y)>210||p.hitIds.includes(q.id))continue;if(q.role!=='archer'&&q.attack>0&&Math.abs(q.x-p.x)<290){const qe=q.attackTotal-q.attack;if(qe>=q.windup-dt&&qe<=q.windup+q.swing){const other=weaponContacts(q,qe),contact=contacts.find(c=>other.some(o=>Math.abs(c.x-o.x)<8&&Math.abs(c.y-o.y)<8));if(contact){clash(p,q,contact);if(p.power<=q.power)break;continue}}}const sx=q.x+Math.cos(q.shieldAngle)*25,sy=q.y+(q.crouch?22:43)+Math.sin(q.shieldAngle)*25;const guard=q.block&&!q.shieldBroken&&(p.x-q.x)*q.face>=0&&contacts.some(c=>Math.hypot(c.x-sx,c.y-sy)<(q.role==='archer'?10:q.role==='spearman'?15:22));const body=contacts.find(c=>Math.abs(c.x-q.x)<(q.unit==='giant'?33:q.unit==='dragon'?36:15)&&c.y>q.y+4&&c.y<q.y+(q.unit==='giant'?175:q.mounted?136:q.down>.35?25:q.crouch?52:78));if(!guard&&!body)continue;p.hitIds.push(q.id);q.hitZone=guard?'shield':body.y-q.y>(q.crouch?36:58)?'head':body.y-q.y<29?'legs':'torso';const damage=(guard?(q.role==='archer'?[8,19,35]:q.role==='spearman'?[5,12,24]:(p.role==='axeman'?[5,12,22]:[1,4,9]))[p.power]:((p.role==='spearman'||p.unit==='cavalry'&&!p.mounted)?(Math.abs(q.x-p.x)<65?[7,12,19]:[14,28,40]):p.role==='axeman'?[18,34,54]:[12,26,46])[p.power]+mountedStrikeBonus(p,guard));
const strike=weaponDamage(damage,p.honor,!guard);
applyDamage(q,strike.damage,body?.x??(q.x-p.face*5),body?.y??(q.y+(q.crouch?24:43)),p.face,guard,strike.critical,p);
const runningTransfer=Math.max(0,p.vx*p.face)*[.10,.16,.22][p.power];
const lightSpear=p.team!==undefined&&p.role==='spearman'&&q.unit==='knight'&&p.power===0;
const axeBash=axeBatterShield(p,q,guard);
const impulse=axeBash?[0,208,338][axeBash]+Math.min(26,runningTransfer):guard?(q.role==='archer'?[125,240,390]:q.role==='spearman'?[90,175,280]:[55,110,180])[p.power]:(lightSpear?104:[162,316,475][p.power])+runningTransfer;
holdMomentum(q,p.face,impulse,guard);
q.impact=axeBash?.49:guard?.30:lightSpear?.23:[.36,.53,.72][p.power];q.impactDir=p.face;q.impactGuard=guard;q.impactStrength=[.45,.75,1][p.power];q.impactBounce=guard?0:p.power===2?2:1;q.impactSeq=(q.impactSeq||0)+1;if(strike.critical){q.criticalSeq=q.impactSeq;q.impactStrength=Math.min(1.2,q.impactStrength+.28);}q.stagger=axeBash?[0,.19,.31][axeBash]:guard?.12:lightSpear?.15:[.22,.48,.75][p.power];q.staggerDir=p.face;if(!guard&&q.hitZone==='legs')q.stagger=Math.max(q.stagger,.48);if(!guard&&(p.power===2||(p.power===1&&q.hitZone==='legs'))&&!q.down){q.down=1.05;q.downDir=p.face}if(!guard){q.charging=false;q.charge=0;q.attack=0}else{p.knock=p.knock*.35-p.face*[40,67,98][p.power];p.vx*=.57;
p.impactSeq=(p.impactSeq||0)+1;p.impact=.17;p.impactGuard=true;p.impactDir=-p.face;p.impactStrength=.32;
p.stagger=.14;p.staggerDir=-p.face}q.vy=Math.max(q.vy,axeBash?[0,73,138][axeBash]:guard?[0,52,92][p.power]:lightSpear?36:[110,205,330][p.power]*(q.hitZone==='legs'?.65:q.hitZone==='head'?1.12:1));if(guard)q.st=Math.max(0,q.st-[9,20,34][p.power]*(q.role==='archer'?1.8:q.role==='spearman'?1.4:1));if(!q.hp)awardDefeat(q,p,p.team);}}}}}for(let j=arrows.length-1;j>=0;j--){
 const a=arrows[j],ox=a.x,oy=a.y;a.life-=dt;a.vy-=380*dt;a.x+=a.vx*dt;a.y+=a.vy*dt;
 if(resolveArrowImpact(a,ox,oy)||arrowWatchHit(a,ox,oy)||a.life<=0||a.y<floorAt(a.x)||a.x<0||a.x>W)arrows.splice(j,1);
}
if(commanders.size===2)tickGiantProps();
const bodies=[...players.values()].filter(p=>!p.dead&&p.chosen);recoverFighters(bodies);chooseBodyPasses(bodies);function shiftBody(p,dx){const nx=gateLimit(p,Math.max(25,Math.min(W-25,p.x+dx)));if(floorAt(nx)>p.y+5)return 0;const moved=nx-p.x;p.x=nx;return moved}for(let pass=0;pass<3;pass++)for(let a=0;a<bodies.length;a++)for(let b=a+1;b<bodies.length;b++){const p=bodies[a],q=bodies[b],dx=q.x-p.x,dy=q.y-p.y;if(Math.abs(dx)>=84||Math.abs(dy)>54||!sharesBodyLayer(p,q)||battleTick<(p.bodyPassUntil||0)||battleTick<(q.bodyPassUntil||0))continue;const hostile=p.team!==q.team||p.team===undefined,span=bodySpacing(p,q);if(Math.abs(dy)>54||Math.abs(dx)>=span||p.down>.35||q.down>.35)continue;const sign=dx>=0?1:-1,overlap=span-Math.abs(dx),pm=p.mounted?.22:p.block?.45:1,qm=q.mounted?.22:q.block?.45:1;const breakthrough=hostile&&p.mounted!==q.mounted&&((p.mounted&&p.team!==undefined)||(q.mounted&&q.team!==undefined));const mp=breakthrough?0:shiftBody(p,-sign*overlap*pm/(pm+qm)),mq=breakthrough?0:shiftBody(q,sign*overlap*qm/(pm+qm));const remaining=Math.max(0,overlap-Math.abs(mp)-Math.abs(mq));if(remaining&&!breakthrough){if(Math.abs(mp)<Math.abs(mq))shiftBody(q,sign*remaining);else shiftBody(p,-sign*remaining)}if(pass===0){const closing=((p.vx+p.knock)-(q.vx+q.knock))*sign;if(closing>0){if(hostile&&closing>170&&!p.mounted&&!q.mounted){for(const [v,d] of [[p,-sign],[q,sign]])if(battleTick-(v.lastBodyShock||-100)>12){v.lastBodyShock=battleTick;v.impactSeq=(v.impactSeq||0)+1;v.impact=.16;v.impactDir=d;v.impactStrength=Math.min(.55,closing/650);v.impactGuard=!!v.block}}const impulse=closing*(breakthrough?.12:.48);p.vx-=sign*impulse*pm;q.vx+=sign*impulse*qm;if(hostile&&p.mounted!==q.mounted&&closing>135){const rider=p.mounted?p:q,foot=p.mounted?q:p,dir=p.mounted?sign:-sign;if(rider.vx*dir>70&&battleTick-(foot.lastHorseImpact||-100)>24){foot.lastHorseImpact=battleTick;foot.knock+=dir*Math.min(240,closing*.65);foot.stagger=Math.max(foot.stagger||0,.32);foot.staggerDir=dir;foot.impactSeq=(foot.impactSeq||0)+1;foot.impact=.32;foot.impactDir=dir;foot.impactStrength=Math.min(1,closing/420);foot.impactGuard=!!foot.block;foot.vy=Math.max(foot.vy,closing*.12);rider.vx*=foot.block?.75:.94;if(foot.role==='spearman'&&foot.face===-dir&&rider.horse)spearHitsHorse(rider.horse,foot,-dir)}}if(p.knock*sign>0){q.knock+=p.knock*.22;p.knock*=.65}if(q.knock*sign<0){p.knock+=q.knock*.22;q.knock*=.65}}}}for(const p of bodies){const floor=floorAt(p.x);if(p.y<floor){p.y=floor;p.vy=Math.max(0,p.vy)}}const riders=new Set(),horseField=[[],[]];
for(const p of bodies){if(p.mounted&&p.horse)riders.add(p.id);if(p.team!==undefined)horseField[p.team].push(p);}
for(let j=horses.length-1;j>=0;j--){
 const h=horses[j];h.hit=Math.max(0,(h.hit||0)-dt);
 if(!h.hp){
  h.dead-=dt;
  if(h.dead<=0){
   if(h.team!==undefined){horses.splice(j,1);continue;}
   h.x=h.id==='horse-0'?900:3500;h.y=floorAt(h.x);h.hp=100;h.dead=0;h.vx=0;h.bodyArrows=undefined;
  }
  continue;
 }
 if(h.rider&&!riders.has(h.rider))h.rider=null;
 if(h.rider){h.looseAt=undefined;continue;}
 if(h.team!==undefined){
  if(victory===null&&!fleeHorse(h,horseField))horses.splice(j,1);
 }else{
  const nx=Math.max(25,Math.min(W-25,h.x+h.vx*dt));if(Math.abs(floorAt(nx)-h.y)<20)h.x=nx;
  h.y=floorAt(h.x);h.vx*=Math.exp(-3*dt);
 }
}
const roster=[...players.values()].filter(p=>p.chosen);
 const arenaRoster=roster.filter(p=>p.team===undefined).map(wirePlayer);
 const msg=JSON.stringify({horses:horses.filter(h=>h.team===undefined),arrows:arrows.filter(a=>a.team===undefined),wounds:wounds.filter(a=>a.team===undefined),players:arenaRoster});
 for(const ws of players.keys())if(ws.readyState===1&&ws.bufferedAmount<65536)ws.send(msg);
 if(commanders.size){
  const count=[0,0],warPlayers=[],names=[null,null];
  for(const c of commanders.values())names[c.team]=c.name;
  for(const p of roster)if(p.team!==undefined){if(!p.dead)count[p.team]++;warPlayers.push(wirePlayer(p));}
  for(const {p} of watchRecruits.values())count[p.team]++;
  const warFrame={wizardSpells:wireWizardSpells(),giantProps:wireGiantProps(),horses:horses.filter(h=>h.team!==undefined),players:warPlayers,arrows:arrows.filter(a=>a.team!==undefined),wounds:wounds.filter(a=>a.team!==undefined)};
  for(const [ws,c] of commanders)if(ws.readyState===1&&ws.bufferedAmount<65536)ws.send(JSON.stringify({...warFrame,war:{team:c.team,names,count:count[c.team],cap:ARMY_CAP,gold:Math.floor(c.gold),order:c.order,income:GOLD_PER_SECOND,towerPrize:OUTPOST_PRIZE,castles,outposts,tick:battleTick,victory,cpu:commanders.has(cpuKey),ready:commanders.size===2}}));
 }
},1000/30);server.listen(process.env.PORT||3000,'0.0.0.0');