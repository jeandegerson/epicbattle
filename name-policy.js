(function(factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else window.ArmedNames=factory();
})(function(){
 'use strict';
 const hidden=/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
 const lookalikes={'а':'a','е':'e','і':'i','ӏ':'l','о':'o','ѕ':'s','т':'t','һ':'h','υ':'u','ι':'i','ο':'o','η':'n','α':'a','τ':'t','ε':'e','0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s','!':'i'};
 const disallowedRoots=/(?:hitler|heilhitler|siegheil|neonazi|whitesupremac|ku?kluxklan|nigg(?:er|a)|faggot|trann(?:y|ie))/;
 const exactProfanity=/^(?:fuck(?:er|ing|you)?|motherfucker|shit|cunt|bitch)(?:\d+)?$/;
 function clean(raw){
  return typeof raw==='string'?Array.from(raw.normalize('NFKC').replace(hidden,'').trim()).slice(0,20).join('').trim():'';
 }
 function rejected(name){
  if(!name)return false;
  const folded=name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
  const mapped=Array.from(folded,c=>lookalikes[c]||c).join('');
  const compact=mapped.replace(/[^a-z]/g,'');
  if(disallowedRoots.test(compact)||exactProfanity.test(compact))return true;
  // Split only on real word separators for short entries so ordinary
  // surnames containing the same letters are not rejected.
  return mapped.split(/[^a-z0-9]+/).some(w=>/^(?:nazi|fuhrer)(?:\d+)?$/.test(w)||exactProfanity.test(w));
 }
 return {clean,rejected};
});
