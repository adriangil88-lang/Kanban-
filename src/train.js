// Self-play TD trainer. usage: node train.js <games> <out.json> [init.json]
const fs=require('fs');
const E=require('./engine.js'),AI=require('./ai.js');
const games=+process.argv[2]||50, out=process.argv[3]||'weights.json';
let w=AI.initWeights(); if(process.argv[4]&&fs.existsSync(process.argv[4])) {w=JSON.parse(fs.readFileSync(process.argv[4])).w; AI.padW(w); w[44]=Math.max(w[44],0.15); w[46]=Math.min(w[46],-0.15);}
const chk={}; const marks=[Math.floor(games*0.1),Math.floor(games*0.4)];
let alpha=0.003, lam=0.6; const clipd=x=>Math.max(-0.5,Math.min(0.5,x)); const clipw=()=>{for(let k=0;k<w.length;k++){if(!isFinite(w[k]))w[k]=0;w[k]=Math.max(-5,Math.min(5,w[k]));}};
function outcome(s,seat){const t=s.final.map(f=>f.total);const mine=t[seat];const best=Math.max(...t.filter((_,i)=>i!==seat));return Math.tanh((mine-best)/40);}
const t0=Date.now(); let wins=0;
for(let g=1;g<=games;g++){
  const n=2+(g%3);
  const s=E.setup({players:n,seed:(g*7919)>>>0,expansion:true});
  const prev=s.players.map(()=>null); const elig=s.players.map(()=>new Array(AI.NF).fill(0));
  let steps=0, turnCount=0;
  while(!s.over&&steps<4000){
    const L=E.legal(s); if(!L.length)break;
    let seat=(s.cur==='S')?0:s.cur;
    // cap micro actions: force end after many
    if(s.phase==='work'&&s.ctx){s.ctx.n=(s.ctx.n||0)+1; if(s.ctx.n>40){const e=L.find(a=>a.k==='end'); if(e){E.apply(s,e);steps++;continue;}}}
    const r=AI.choose(s,L,w,2,{temp:0.5+0.5*Math.random()});
    // TD(lambda) update with previous afterstate of this seat
    if(prev[seat]){
      const d=clipd(r.v-prev[seat].v);
      for(let k=0;k<AI.NF;k++){elig[seat][k]=lam*elig[seat][k]+prev[seat].f[k]; w[k]+=alpha*d*elig[seat][k];}
    }
    prev[seat]=r; E.apply(s,r.action); steps++;
  }
  if(s.over){
    s.players.forEach(p=>{const pr=prev[p.seat]; if(!pr)return; const target=outcome(s,p.seat); const d=clipd(target-pr.v); for(let k=0;k<AI.NF;k++){elig[p.seat][k]=lam*elig[p.seat][k]+pr.f[k]; w[k]+=alpha*d*elig[p.seat][k];}});
  }
  clipw();
  for(const m of marks) if(g===m) chk[m]=w.slice();
  if(g%10===0) console.log('game',g,'steps',steps,'day',s.day,'t',((Date.now()-t0)/1000).toFixed(0)+'s','|w|',Math.sqrt(w.reduce((a,b)=>a+b*b,0)).toFixed(2));
  if(g%25===0||g===games) fs.writeFileSync(out,JSON.stringify({w,easy:chk[marks[0]]||w,mid:chk[marks[1]]||w,hard:w,games:g}));
}
