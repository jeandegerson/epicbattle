'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.split('// BEGIN GOLD PILE')[1].split('// END GOLD PILE')[0];
test('the treasury shows an empty purse, a few coins and a bounded pile that shrinks with spending',()=>{
 let visible=Array(9).fill(false),changes=0,shadow=false;
 const api=vm.runInNewContext(source+'\n({goldCoinCount,updateGoldPile})',{
  coins:visible.map((_,i)=>({toggleAttribute(name,hidden){assert.equal(name,'hidden');visible[i]=!hidden;changes++}})),
  coinShadow:{toggleAttribute(name,hidden){assert.equal(name,'hidden');shadow=!hidden}}
 });
 for(const [amount,n] of [[0,0],[15,1],[40,2],[240,7],[1000,9],[30,2],[0,0]]){
  api.updateGoldPile(amount);
  assert.equal(visible.filter(Boolean).length,n);
  assert.equal(shadow,n>0);
 }
 api.updateGoldPile(51);const done=changes;api.updateGoldPile(52);assert.equal(changes,done);
});
test('the exact gold tally and graphic sit inside the bottom pane, not the upper army badge',()=>{
 const upper=html.slice(html.indexOf('<div id="fieldLedger"'),html.indexOf('<div id="war" style'));
 const lower=html.slice(html.indexOf('<div id="war" style'),html.indexOf('<div inert id="controls"'));
 assert.doesNotMatch(upper,/fieldGold|treasuryCoins|per kill/);
 assert.match(lower,/fieldGold/);
 assert.match(lower,/treasuryCoins/);
 assert.match(lower,/id="goldIncome"/);
 assert.doesNotMatch(html,/watchPrize|towerPrize|\/watchtower/);
});
