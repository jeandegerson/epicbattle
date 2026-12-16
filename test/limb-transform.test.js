'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const block=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
function fixture(){
 let m=[1.3,0,0,1.3,100,-20],stack=[],calls=[];
 const record=(id,x,y,w,h,team)=>{
  const [a,b,c,d,e,f]=m;
  calls.push({id,team,points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([X,Y])=>[e+a*X+c*Y,f+b*X+d*Y])});
  return true;
 };
 const g={save(){stack.push([...m]);},restore(){m=stack.pop();},transform(a,b,c,d,e,f){
  const [A,B,C,D,E,F]=m;
  m=[A*a+C*b,B*a+D*b,A*c+C*d,B*c+D*d,E+A*e+C*f,F+B*e+D*f];
 }};
 const atlas={naturalWidth:1024};
 const pose=vm.runInNewContext(block('function cutHinge(','// The shield follows')+block('function cbLimb(','function paintedPerson(')
 +'\n({cutHinge,cutSegment,cbLimb})',{g,cutAtlas:atlas,paintedLivery:(id,team,...rect)=>record(id,...rect,team),cutting:record,cbPiece:record});
 function expected(x,y,w,h,ox,oy,angle,sx=1,sy=1){
  return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([X,Y])=>[
   100+1.3*(ox+X*sx*Math.cos(angle)-Y*sy*Math.sin(angle)),
   -20+1.3*(oy+X*sx*Math.sin(angle)+Y*sy*Math.cos(angle))
  ]);
 }
 function check(points){
  assert.equal(calls.length,1);
  for(let i=0;i<4;i++)for(let j=0;j<2;j++)assert.ok(Math.abs(calls[0].points[i][j]-points[i][j])<1e-10);
  assert.deepEqual(m,[1.3,0,0,1.3,100,-20]);assert.equal(stack.length,0);
  return calls.pop();
 }
 return {pose,expected,check,calls,atlas};
}
test('hinged manuscript cuts preserve corners, flips, dyes and the parent transform',()=>{
 const {pose,expected,check}=fixture();
 for(const angle of [0,-1.2,1.7])for(const [sx,sy] of [[1,1],[-1,.7],[.4,-1]]){
  assert.equal(pose.cutHinge('knight-head',23,-17,angle,sx,sy,31,37,.45,.62,0),true);
  assert.equal(check(expected(-31*.45,-37*.62,31,37,23,-17,angle,sx,sy)).team,0);
 }
});
test('limb matrix matches the old joint rotation in all quadrants',()=>{
 const {pose,expected,check,calls,atlas}=fixture();
 for(const [dx,dy] of [[9,17],[-9,17],[-9,-17],[9,-17],[0,19],[0,-19],[17,0],[-17,0]]){
  const d=Math.hypot(dx,dy),a=Math.atan2(dy,dx)-Math.PI/2;
  for(const mirrored of [false,true]){
   assert.equal(pose.cutSegment('mail',[12,21],[12+dx,21+dy],8,3,mirrored),true);
   check(expected(-4,-3,8,d+6,12,21,a,mirrored?-1:1));
  }
  pose.cbLimb('arm',12,21,12+dx,21+dy,8);
  check(expected(-4,0,8,d+2,12,21,a));
 }
 pose.cbLimb('arm',12,21,12,21,8);
 check(expected(-4,0,8,2,12,21,-Math.PI/2));
 assert.equal(pose.cutSegment('mail',[0,0],[.1,.1],8),false);
 atlas.naturalWidth=0;
 assert.equal(pose.cutSegment('mail',[0,0],[9,10],8),false);
 assert.equal(calls.length,0);
});
