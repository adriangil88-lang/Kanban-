const B=require('./dept_basic.js');
const orig=B.gainPP; const src={};
B.gainPP=function(s,p,n){const f=new Error().stack.split('\n')[2].trim().split(' ')[1];src[f]=(src[f]||0)+n;return orig(s,p,n);};
const E=require('./engine.js'),C=require('./engine_core.js');
const s=E.setup({players:3,seed:3});let n=0;
while(!s.over&&n<20000){const L=E.legal(s);const a=L[C.ri(s,L.length)];E.apply(s,a);n++;}
console.log(src);
