'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const code=html.slice(html.indexOf('function paintedPerson('),html.indexOf('function paintedDragon('));
function pose(team,unit='archer'){
 const calls=[], ctx={g:{drawImage(...args){calls.push(['torso',...args]);},
   save(){},translate(){},rotate(){},restore(){}},
   archerTorsoAtlas:{naturalWidth:216},cutAtlas:{naturalWidth:1024},
   cutHinge(...a){calls.push(['head',...a]);},
   cbParts:{head:{naturalWidth:50},body:{naturalWidth:50}},
   cbPiece(...a){calls.push(['crossbow',...a]);}};
 const draw=vm.runInNewContext(code+'\npaintedPerson',ctx);
 assert.equal(draw({role:'archer',unit,team},0,0),true);
 return calls;
}
test('an archer draws one uninterrupted manuscript torso and just one head',()=>{
 for(const [team,atlasX] of [[undefined,1],[0,73],[1,145]]){
   const calls=pose(team);
   assert.deepEqual(calls.map(x=>x[0]),['torso','head']);
   assert.equal(calls[0][2],atlasX);
   const [, ,,, , , ,bodyY]=calls[0];
   const [,id,,headY,,,,,headHeight,,headAnchor]=calls[1];
   assert.equal(id,'archer-head');
   assert.ok(headY+headHeight*(1-headAnchor)-bodyY>4,'head overlaps collar');
 }
});
test('crossbowmen keep their own torso and head',()=>{
 assert.deepEqual(pose(1,'crossbowman').map(a=>a.slice(0,2)),[['crossbow','body'],['crossbow','head']]);
});
test('the torso atlas is a compact alpha-bearing manuscript cut; watchtower uses the shared archer renderer',()=>{
 const tex=fs.readFileSync(path.join(root,'art/archer-torso.webp'));
 assert.equal(tex.toString('ascii',8,16),'WEBPVP8L');
 assert.equal(tex[20],0x2f);
 const flags=tex.readUInt32LE(21);
 assert.equal((flags&0x3fff)+1,216);
 assert.equal(((flags>>>14)&0x3fff)+1,112);
 assert.equal((flags>>>28)&1,1);
 assert.ok(tex.length<24576);
 const tower=html.slice(html.indexOf('function folioTowerArcher('),html.indexOf('function drawHonorStars('));
 assert.match(tower,/drawCharacterTorso\(/);
 assert.match(tower,/paintRangedMotion\(crossbow,/);
 const painter=html.slice(html.indexOf('function paintRangedMotion('),html.indexOf('function folioTowerArcher('));
 assert.match(painter,/else limb\(/);
});
