// usage: node h2h.js A.json B.json games  -> A's win rate vs B (hard level, alternating seats, 2-3 players: extra seat is random)
const fs=require('fs');const E=require('./engine.js'),AI=require('./ai.js');
const ld=f=>{const j=JSON.parse(fs.readFileSync(f));return AI.padW((j.hard||j.w).slice());};
const A=ld(process.argv[2]),B=ld(process.argv[3]),G=+process.argv[4]||100;let wa=0,wb=0,tot=0;
for(let g=0;g<G;g++){const n=2+(g%2);const s=E.setup({players:n,seed:(g*104729+7)>>>0,expansion:true});const a=g%n,b=(g+1)%n;let st=0;
 while(!s.over&&st<4000){const L=E.legal(s);if(!L.length)break;const seat=s.cur==='S'?0:s.cur;
  if(s.phase==='work'&&s.ctx){s.ctx.n=(s.ctx.n||0)+1;if(s.ctx.n>40){E.apply(s,L.find(x=>x.k==='end'));st++;continue;}}
  const act=seat===a?AI.choose(s,L,A,3).action:seat===b?AI.choose(s,L,B,3).action:L[Math.floor(Math.random()*L.length)];E.apply(s,act);st++;}
 if(s.over){tot++;const t=s.final.map(f=>f.total);const m=Math.max(...t);if(t[a]===m&&t[b]<m)wa++;else if(t[b]===m&&t[a]<m)wb++;}}
console.log('A wins',wa,'B wins',wb,'of',tot);
