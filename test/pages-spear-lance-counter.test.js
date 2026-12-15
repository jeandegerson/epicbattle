'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {contact}=require('../bench/spear-lance-contact.cjs');
for(const team of [0,1]){
 test('planted spear checks a frontal rider while keeping rear and tired cases vulnerable, side '+team,()=>{
  for(const kind of ['front','rear','tired']){
   const r=contact(team,0,kind,false);
   assert.equal(r.outcome,kind==='front'?'brace':'none');
   assert.equal(r.horse,kind==='front'?116:160);
   assert.equal(r.charge,kind!=='front');
  }
 });
 test('true head-on charge is checked across starting positions, slopes and speeds, side '+team,()=>{
  let stopped=0;
  for(let i=0;i<24;i++){
   const r=contact(team,i,'front',true);
   if(r.outcome==='brace')stopped++;
  }
  assert.ok(stopped>=20,JSON.stringify({stopped}));
 });
}
