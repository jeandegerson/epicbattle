const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const worker=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
test('worker parses',()=>assert.doesNotThrow(()=>new Function(worker)));
test('crossbow recruitment and ranged role agree',()=>{
 assert.match(worker,/crossbowman:50/);
 assert.match(worker,/role==='crossbowman'\?'archer'/);
 assert.match(html,/data-recruit="crossbowman"/);
});
test('crossbow reload persists independently of attack animation',()=>{
 assert.match(worker,/crossbowReloadUntil=battleTick\+90/);
 assert.match(worker,/battleTick<\(p.crossbowReloadUntil\|\|0\)/);
});
test('ordinary arrow damage and reload remain unchanged',()=>{
 assert.match(worker,/crossbowman'\?42:9\+Math.round\(power\*17\)/);
 assert.match(worker,/crossbowman'\?3:\.80/);
});
test('infantry renderer recognizes crossbowman',()=>{
 assert.match(html,/if\(p.unit==='crossbowman'\)\{line\(-5,0,52,0/);
});
