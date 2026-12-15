'use strict';

// Bots use the same input packet as a person. No extra damage, stamina,
// movement, or access to another player's input.
const PROFILES = [
  { name:'Bold', pressure:.78, defence:.55, patience:.78, range:.92 },
  { name:'Patient', pressure:.49, defence:.78, patience:1.24, range:1.07 },
  { name:'Unruly', pressure:.65, defence:.49, patience:1.04, range:1.02 },
  { name:'Impulsive', pressure:.92, defence:.32, patience:.67, range:.85 },
  { name:'Cunning', pressure:.61, defence:.82, patience:.91, range:1.12 },
  { name:'Resolute', pressure:.74, defence:.68, patience:1.12, range:.98 },
];
const BAND = { axeman:[45,85], knight:[40,79], spearman:[83,139], archer:[180,430] };
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const duration = (r,a,b) => a+(b-a)*r();
const busy = q => !!(q.charging || q.attack > 0);

function createMind(random=Math.random, profileIndex=Math.floor(random()*PROFILES.length)){
  const profile = PROFILES[profileIndex % PROFILES.length];
  return { random,profile,mode:'observe',until:0,nextLook:0,nextPick:0,now:0,seen:null,target:null,
    edgeJumpAt:0,counterAt:0,readyAt:0,chargeTo:0,started:0,aimError:0,
    guardRead:0,chargeRead:0,hadAttack:false,wasDead:false,
    desired:(duration(random,.92,1.08)*profile.range) };
}

function chooseTarget(p, contenders, m, preferred){
  const hostile = contenders.filter(q=>q!==p&&q.chosen&&!q.dead);
  if(!hostile.length)return null;
  const locked=hostile.find(q=>q.id===m.target);
  if(locked&&(p.attack||p.charging))return locked;
  const danger=hostile.find(q=>q!==locked&&(p.role!=='archer'||!locked||Math.abs(locked.x-p.x)>130)&&busy(q)&&Math.abs(q.x-p.x)<82&&q.face===Math.sign(p.x-q.x));
  if(danger)return danger;
  if(locked&&m.now<m.nextPick&&Math.abs(locked.x-p.x)<450)return locked;
  const score=q=>{
    const gap=Math.abs(q.x-p.x);
    const third=hostile.some(c=>c!==q&&Math.abs(c.x-q.x)<78&&busy(c));
    const closing=Math.sign(p.x-q.x)*q.vx>90;
    return gap+Math.abs(q.y-p.y)*.85+(q.inv?145:0)+(third?82:0)
      +(!q.bot&&!busy(q)&&!closing&&hostile.some(h=>h.bot&&Math.abs(h.x-p.x)<260)?65:0)
      -(q.id===m.target?48:0)-(q.id===preferred&&gap<380?78:0)-(closing&&gap<190?56:0)-(q.attack&&gap<155?33:0);
  };
  let best=hostile[0];for(const q of hostile)if(score(q)<score(best))best=q;
  m.nextPick=m.now+duration(m.random,.72,1.5);
  return best;
}

function arrowGuardAim(p,y){
 const center=p.y+(p.mounted?96:p.crouch?22:39);
 const ay=clamp((y-center)/27,-.95,.95);
 return {aimX:Math.sqrt(1-ay*ay),aimY:ay};
}
function incomingArrow(p,arrows,now,shieldOnly=false){
 let soonest=null;
 for(const a of arrows){
  if(a.owner===p.id||Math.abs(a.vx)<1||(shieldOnly&&a.vx*p.face>=0))continue;
  const rider=p.mounted?58:0, shieldX=p.x+p.face*(p.mounted?25:29);
  const t=(p.x-a.x)/a.vx;
  if(t<.035||t>.29)continue;
  const y=a.y+a.vy*t-190*t*t,lo=p.y+rider+(p.crouch?8:9);
  if(y<lo||y>p.y+rider+(p.crouch?49:75))continue;
  const ts=clamp((shieldX-a.x)/a.vx,0,t),targetY=a.y+a.vy*ts-190*ts*ts;
  if(!soonest||t<soonest.t)soonest={t,y:targetY,dir:-Math.sign(a.vx),arrives:now+t};
 }
 return soonest;
}

function decide(p,contenders,arrows,m,dt,floorAt,width,preferred){
  const r=m.random,profile=m.profile;
  m.now+=dt;
  if(p.dead){m.wasDead=true;return {}}
  if(m.wasDead){
    Object.assign(m,{target:null,seen:null,nextLook:0,nextPick:0,mode:'observe',until:m.now+.34,
      readyAt:m.now+.30,hadAttack:false,guardRead:0,chargeRead:0,wasDead:false});
  }
  if(p.down>0||p.stagger>.16){
    m.until=m.now;m.readyAt=Math.max(m.readyAt,m.now+.13);
    return {};
  }
  const archer=p.role==='archer',spear=p.role==='spearman',unshielded=!!p.shieldBroken;
  const [min,max]=BAND[p.role]||BAND.knight;
  const set=(mode,seconds,args={})=>{
    m.mode=mode;m.until=m.now+seconds;m.started=m.now;Object.assign(m,args);
  };
  let refreshed=false,incoming=null;
  if(m.now>=m.nextLook||!m.seen){
    refreshed=true;m.nextLook=m.now+duration(r,.07,.14)*profile.patience;
    const q=chooseTarget(p,contenders,m,preferred);
    if(!q){m.seen=null;return {}}
    if(q.id!==m.target){
      m.target=q.id;m.bowFlankTarget=null;m.guardRead=.1;m.chargeRead=.1;m.lastDanger=false;m.openUntil=0;
      m.readyAt=Math.max(m.readyAt,m.now+duration(r,.06,.17));m.until=m.now;
    }
    m.seen={x:q.x,y:q.y,vx:q.vx,vy:q.vy,face:q.face,role:q.role,charging:q.charging,
      attack:q.attack,total:q.attackTotal,wind:q.windup,swing:q.swing,struck:q.struck,block:q.block,crouch:q.crouch,down:q.down,inv:q.inv,honor:q.honor||0};
    m.guardRead=.86*m.guardRead+.14*Number(q.block);
    m.chargeRead=.86*m.chargeRead+.14*Number(q.charging);
    incoming=incomingArrow(p,arrows,m.now);
  }
  const q=m.seen;if(!q)return {};
  const dx=q.x-p.x,gap=Math.abs(dx),dir=p.role==='archer'&&gap<31?p.face:Math.sign(dx)||p.face;
  // Facing is locked during the draw. Only a fresh, credible flank
  // justifies lowering the bow instead of firing in the old direction.
  if(refreshed&&p.unit==='archer'&&p.team!==undefined&&p.charging&&dir!==p.face&&
    gap>=60&&gap<440&&Math.abs(q.y-p.y)<90&&!q.inv){
    p.charging=false;p.charge=0;m.bowFlankTarget=m.target;set('turn',.16);
    return {axis:dir*.32,lookDir:dir};
  }
  const wariness=Math.max(0,(q.honor||0)-(p.honor||0));
  const low=clamp(min*m.desired,min*.85,min*1.20)+wariness*(archer?8:3);
  const high=clamp(max*m.desired,max*.86,max*1.12)+wariness*(archer?8:2.5);
  const nextGap=gap-clamp((p.vx-q.vx)*dir*.15,-35,42);
  const dy=q.y-p.y,nearWall=(dir>0?p.x<115:p.x>width-115);
  const crossing=gap<32&&p.face!==dir;
  const active=q.attack>0,elapsed=(q.total||0)-q.attack;
  const recover=active&&(q.role==='archer'||elapsed>(q.wind||0)+(q.swing||0)+.025);
  const atRisk=q.face===-dir&&Math.abs(dy)<57&&
    (q.role==='archer'?q.charging&&nextGap<122:
      nextGap<(q.role==='spearman'?158:104)&&(q.charging||active&&!recover));
  const canAct=m.now>=m.readyAt&&!p.inv;
  const woundOpening=q.down>.16||recover;
  if(refreshed){
    if(m.lastDanger&&!atRisk&&woundOpening&&nextGap<high+42)m.openUntil=m.now+.24;
    m.lastDanger=atRisk;
  }
  const riposte=(m.openUntil||0)>m.now&&canAct&&p.st>21&&nextGap<high+19&&Math.abs(dy)<49;
  if(riposte&&!archer&&!p.charging&&['brace','give ground','probe','observe','advance','recover'].includes(m.mode))m.until=m.now;
  const backedOff=(mode)=>mode==='give ground'||mode==='probe'||mode==='regroup'||mode==='kite';
  let axis=0,aimY=0,aimX,hit=false,block=false,jump=false;

  if(p.attack>0){
    if(!m.hadAttack){m.hadAttack=true;m.until=m.now;m.mode='recover';m.openUntil=0}
    // Never interrupt the attack by generating another held input. The
    // momentum system carries it through; ranged fighters step away.
    axis=archer&&gap<245&&!nearWall?-dir*.75:!archer&&recover&&gap>high?dir*.35:0;
    if(axis*dir<0)aimY=-.57;
    return {axis,aimY};
  }
  if(m.hadAttack){
    m.hadAttack=false;m.readyAt=m.now+duration(r,.075,.31)*profile.patience;
    set('recover',duration(r,.09,.24));
  }
  if(refreshed&&!p.charging&&m.now>=m.counterAt&&p.face===dir&&p.st>18){
    const guardChance=profile.defence+(m.chargeRead>.35?.13:0)+wariness*.10;
    if(incoming&&incoming.dir===p.face&&!archer&&!spear&&!unshielded&&p.role!=='axeman'&&r()<guardChance){
      set('catch',incoming.t+.11,{intercept:incoming});
      m.counterAt=m.now+.32;
    }else if(atRisk&&r()<guardChance&&m.mode!=='catch'){
      set(archer||unshielded?'give ground':r()<.73-wariness*.07?'brace':'give ground',duration(r,.14,.31));
      m.counterAt=m.now+duration(r,.27,.42);
    }
  }
  if(m.mode==='commit'){
    const preparing=m.now-m.started<.19;
    if((preparing||p.charging)&&m.now<m.until&&p.face===dir&&!q.inv&&
      (archer||nextGap<high+35) && (!archer||nextGap>83||p.charge<.17)){
      hit=p.charge<m.chargeTo;
      if(!archer){
        axis=p.role==='knight'&&nextGap>high-11?dir*.62:spear&&nextGap<low-16?-dir*.42:0;
        aimY=spear?clamp(dy/96,-.61,.61):axis*dir<0?-.55:0;
      }
    }
    if(!hit){
      set('spent',.13);
      m.readyAt=m.now+duration(r,.13,.27);
    }
  }else if(m.now>=m.until || crossing || m.mode==='observe'&&recover&&canAct){
    if(p.face!==dir){set('turn',duration(r,.09,.16))}
    else if(archer){
      if(nextGap<118) {
        if(nearWall&&p.grounded&&m.now>=m.edgeJumpAt){
          set('cross',.48);m.edgeJumpAt=m.now+1.15;jump=true;
        }else set('kite',duration(r,.22,.48));
      }else if(nextGap>high+70||Math.abs(dy)>95){set('advance',duration(r,.22,.42))}
      else if(canAct&&p.st>=17&&!q.inv&&(recover||r()<profile.pressure)){
        const charge=nextGap>360?duration(r,.61,.95):nextGap<220?duration(r,.23,.44):duration(r,.38,.68);
        set('commit',charge+.20,{chargeTo:charge,aimError:(r()-.5)*.09});
        hit=true;
      }else set(r()<.64&&!nearWall?'kite':'observe',duration(r,.16,.37));
    }else if(nextGap>high+18||Math.abs(dy)>56){
      set('advance',duration(r,.20,.46));
    }else if(spear&&nextGap<low-12&&!nearWall){
      set('give ground',duration(r,.18,.36));
    }else if(nextGap<low-16&&!nearWall&&r()<.55){
      set('give ground',duration(r,.13,.28));
    }else if(p.st<16){
      set(nearWall?'observe':'regroup',duration(r,.23,.48));
    }else if(canAct&&!q.inv&&nextGap<=high+18&&(recover||q.down>.2||r()<profile.pressure)){
      const poke=riposte||recover||atRisk||q.down>.2||spear&&gap<low;
      const charge=poke?duration(r,.08,.18):r()<.18&&p.st>42?duration(r,.82,1.03):m.guardRead>.37&&p.st>45?
        (r()<.6?duration(r,.82,.94):duration(r,.08,.18)):duration(r,.24,.51);
      set('commit',charge+.18,{chargeTo:charge});
      hit=gap<high+28;
    }else if(gap>low+4&&r()<.48){
      // Brief pressure without a swing, followed by a short withdrawal.
      set('bait',duration(r,.11,.23));
    }else if(canAct&&gap<high+15&&r()<.22){set('feint',duration(r,.12,.25));}else set(r()<.63?'probe':'observe',duration(r,.13,.31));
  }

  switch(m.mode){
    case 'turn': axis=dir*.63;break;
    case 'advance': axis=dir*(gap>high+80?.98:.77);break;
    case 'bait': axis=dir*.84;if(!unshielded&&atRisk&&profile.defence>.6)block=true;break;
    case 'feint': axis=m.now-m.started<.10?dir*.9:-dir*.65;aimY=axis*dir<0?-.6:0;break;
    case 'probe':
      axis=gap>high-2?dir*.40:nearWall?0:-dir*.48;
      break;
    case 'cross': axis=p.face;break;
    case 'brace': block=true;axis=gap>high?dir*.47:0;break;
    case 'catch':
      if(m.intercept&&m.now<=m.intercept.arrives+.11){
        block=true;axis=dir*.35;
        if(spear)aimY=clamp((m.intercept.y-p.y-43)/31,-.8,.8);
        else ({aimX,aimY}=arrowGuardAim(p,m.intercept.y));
      }break;
    case 'kite':
    case 'give ground':
    case 'regroup':
      axis=nearWall?0:-dir*(archer?.91:.6);
      break;
    case 'commit':
      if(!archer&&spear)aimY=clamp(dy/96,-.6,.6);
      break;
  }
  if(backedOff(m.mode)&&axis*dir<0)aimY=-.56;
  if(m.mode==='commit'&&archer&&hit){
    const estimatedSpeed=p.unit==='crossbow'?1500:650+Math.min(1,m.chargeTo/1.2)*650;
    const flight=clamp(gap/estimatedSpeed,.04,.58);
    const lead=Math.max(29,gap+(q.vx||0)*dir*flight*.52);
    const aim=clamp(Math.atan2(dy+(q.vy||0)*flight*.30+190*flight*flight,lead)+m.aimError,-.95,.95);
    axis=dir*Math.cos(aim)*(gap<272&&!nearWall?-1:1);
    aimY=Math.sin(aim)*(axis*dir<0?-1:1);
  }
  // Avoid endlessly pressing into a ledge. A hop is a pulse like the joystick
  // input, not a jump on every simulation tick.
  if(axis&&p.grounded&&!p.climbing&&!block&&!hit&&m.now>=m.edgeJumpAt&&
     floorAt(clamp(p.x+Math.sign(axis)*24,25,width-25))>p.y+21){
    jump=true;m.edgeJumpAt=m.now+duration(r,.62,.93);
  }
  const action={axis,aimY,aimX,hit,block:block&&!unshielded,jump};
  if(archer&&m.mode==='turn')action.lookDir=dir;
  if(p.unit==='archer'&&p.team!==undefined&&p.face===dir&&m.bowFlankTarget===m.target&&dir!==(p.team===0?1:-1)&&
     gap>=60&&gap<440&&contenders.some(e=>e.id===m.target&&!e.dead&&
      (e.x-p.x)*dir>=60&&Math.abs(e.y-p.y)<90))action.lookDir=dir;
  return action;
}

module.exports={PROFILES,createMind,decide,incomingArrow,arrowGuardAim};
