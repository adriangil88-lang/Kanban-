// usage: node evalw.js weights.json key games  -> win rate of AI (seat rotating) vs random players
const fs=require('fs');const E=require('./engine.js'),AI=require('./ai.js'),C=require('./engine_core.js');
const j=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):{w:AI.initWeights()};
const w=AI.padW(((j[process.argv[3]]||j.w)||AI.initWeights()).slice());const G=+process.argv[4]||30;const LV=+process.argv[5]||3;
let wins=0,tot=0,ppSum=0;
for(let g=0;g<G;g++){const n=2+(g%3);const s=E.setup({players:n,seed:(g*104729+3)>>>0});const me=g%n;let st=0;
 while(!s.over&&st<4000){const L=E.legal(s);if(!L.length)break;const seat=s.cur==='S'?0:s.cur;
  if(s.phase==='work'&&s.ctx){s.ctx.n=(s.ctx.n||0)+1;if(s.ctx.n>40){E.apply(s,L.find(a=>a.k==='end'));st++;continue;}}
  const a=(seat===me)?AI.choose(s,L,w,LV).action:L[Math.floor(Math.random()*L.length)];E.apply(s,a);st++;}
 if(s.over){tot++;const t=s.final.map(f=>f.total);if(t[me]===Math.max(...t))wins++;ppSum+=t[me];}}
console.log('winrate',(wins/tot).toFixed(2),'avg',(ppSum/tot).toFixed(0),'n',tot);
