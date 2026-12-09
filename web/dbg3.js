const E=require('./engine.js'),AI=require('./ai.js');
const w=AI.initWeights();
const s=E.setup({players:3,seed:5});let steps=0;
while(!s.over&&steps<3000){const L=E.legal(s);if(!L.length)break;
 if(s.phase==='work'&&s.ctx){s.ctx.n=(s.ctx.n||0)+1;if(s.ctx.n>40){E.apply(s,L.find(a=>a.k==='end'));steps++;continue;}}
 const r=AI.choose(s,L,w,2,{temp:0.5});
 if(!isFinite(r.v)){console.log('NaN at',s.phase,JSON.stringify(r.action));const f=r.f;f.forEach((x,i)=>{if(!isFinite(x))console.log('feat',i)});break;}
 E.apply(s,r.action);steps++;}
console.log(steps,s.day,s.cycle,s.week,s.over);
