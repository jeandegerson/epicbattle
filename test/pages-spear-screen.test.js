'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {readFileSync}=require('node:fs'),path=require('node:path');
const s=readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
const code=s.slice(s.indexOf('function spearScreenBrace('),s.indexOf('function armyDecision('));
const brace=vm.runInNewContext(code+'\nspearScreenBrace');
for(const side of [1,-1]){
 function fixture(){
  const x=2400,p={role:'spearman',face:side,x,y:100,grounded:true,st:60};
  const lead={...p,x:x+side*78};
  const rider={mounted:true,face:-side,vx:-side*275,x:x+side*282,y:100};
  return {p,lead,rider};
 }
 test('the second rank braces before the charge reaches its own range, facing '+side,()=>{
  const {p,lead,rider}=fixture();
  assert.equal(brace(p,[p],[rider]),undefined);
  assert.equal(brace(p,[p,lead],[rider]).brace,true);
  assert.equal(brace(lead,[p,lead],[rider]).brace,true);
  assert.equal(brace(p,[p,{...lead,down:.4}],[rider]),undefined);
  assert.equal(brace(p,[p,lead],[{...rider,vx:side*220,face:side}]),undefined);
 });
 test('a charge warning cancels a fresh wind-up but never erases a strike already under way, facing '+side,()=>{
  const {p,lead,rider}=fixture();
  p.charging=true;p.charge=.15;
  assert.equal(brace(p,[p,lead],[rider]).brace,true);assert.equal(p.charge,0);assert.equal(p.charging,false);
  p.attack=.22;
  assert.equal(brace(p,[p,lead],[rider]),undefined);assert.equal(p.attack,.22);
 });
 test('an exhausted or displaced spearman does not receive free bracing, facing '+side,()=>{
  const {p,lead,rider}=fixture();
  assert.equal(brace({...p,st:15},[lead],[rider]),undefined);
  assert.equal(brace({...p,grounded:false},[lead],[rider]),undefined);
 });
}
