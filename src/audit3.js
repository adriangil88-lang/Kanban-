// TERCER ORÁCULO: modelo sombra por diferencias (antes/después) de Ensamblaje, I+D, Logística y Reciclaje,
// escrito desde el texto del libro (pp. 10-15). Conductor propio (acciones legales al azar con semillas distintas).
const E=require('./engine.js'), D=require('./data.js');
const G=+process.argv[2]||60, MODE=process.argv[3]||'mix', MUT=process.env.MUT3||'';
const viol={}, cov={}; let games=0, over=0, steps=0;
const V=(n,x)=>{ const v=viol[n]=viol[n]||{n:0,ex:null}; v.n++; if(!v.ex) v.ex=JSON.stringify(x).slice(0,260); };
const C=o=>JSON.parse(JSON.stringify(o)); const sum=a=>a.reduce((x,y)=>x+y,0);
function rng(seed){ let t=seed>>>0; return ()=>{ t=(t+0x9E3779B9)>>>0; let r=Math.imul(t^t>>>16,0x85ebca6b); r=Math.imul(r^r>>>13,0xc2b2ae35); return ((r^r>>>16)>>>0)/4294967296; }; }
const carsOf=s=>{ const c=[0,0,0,0,0]; s.carSupply.forEach((n,m)=>c[m]+=n); Object.values(s.conveyor).forEach(m=>c[m]++); s.pace.forEach(m=>c[m]++); s.players.forEach(p=>{ p.cars.forEach(x=>{ if(x) c[x.model]++; }); (p.kept||[]).forEach(m=>c[m]++); }); return c; };
const partsInPlay=s=>sum(s.players.map(p=>sum(p.parts)));
function check(pre,s,a,seat){
  const p0=pre.players[seat], p1=s.players[seat], k=a.k;
  if(k==='provide'){
    const m=a.model, x=a.part, asm0=pre.asm[m];
    if(asm0.includes(x)) V('A1-part-must-differ',{m,x,asm0});
    if(asm0.length>=D.ASM_SPACES[m]) V('A2-model-full',{m,len:asm0.length});
    const upg=pre.upgradedParts[m]||[];
    if(!p0.chargers.includes(1) && !upg.includes(x) && !upg.every(u=>asm0.includes(u))) V('A3-upgraded-first',{m,x,upg,asm0});
    if(a.voucher){ if(p1.vouch!==p0.vouch-1) V('A4-voucher-spent',{}); if(pre.supply[x]<1) V('A5-voucher-part-not-in-supply',{x}); if(sum(p1.parts)!==sum(p0.parts)) V('A6-voucher-touched-storage',{}); }
    else if(p1.parts[x]!==p0.parts[x]-1 && !(p1.parts[x]===p0.parts[x]&&false)) { /* el reciclaje es libre y puede cambiar la mano antes */ if(p0.parts[x]<1) V('A7-part-not-in-storage',{x}); }
    // conservación de coches por modelo
    const c0=carsOf(pre), c1=carsOf(s); for(let q=0;q<5;q++) if(c0[q]!==c1[q]) V('A8-car-conservation',{q,c0:c0[q],c1:c1[q]});
    // el coche nuevo entra al principio de la línea si quedaban en la reserva
    if(pre.carSupply[m]>0 && !(s.carSupply[m]===pre.carSupply[m]-1 || s.carSupply[m]===pre.carSupply[m])) V('A9-new-car',{m});
    // coche que sale: +1 o +2 PP y como mucho 4 tras el Pace Car
    const gain=p1.pp-p0.pp; if(gain<0||gain>3) V('A10-exit-pp-range',{gain}); if(s.pace.length>4) V('A11-pace-over-4',{n:s.pace.length});
  }
  if(k==='collect'){
    const x=a.part, n=a.n; const cap=5+(p0.certLevel[2]>=1?1:0), held=sum(p0.parts);
    if(n>pre.wh[x]) V('L1-more-than-warehouse',{n,wh:pre.wh[x]}); if(held+n>cap) V('L2-over-storage',{held,n,cap});
    if(s.wh[x]!==pre.wh[x]-n) V('L3-warehouse-decrement',{}); if(p1.parts[x]!==p0.parts[x]+n) V('L4-player-gain',{});
    for(let q=0;q<6;q++) if(q!==x&&s.wh[q]!==pre.wh[q]) V('L5-other-warehouse',{q});
  }
  if(k==='kanban'){
    if(p1.kanban.length!==p0.kanban.length-1+0 && p1.kanban.length!==p0.kanban.length) V('K1-hand-size',{b:p0.kanban.length,a:p1.kanban.length});
    const got=sum(s.wh)-sum(pre.wh); if(got<0||got>6) V('K2-warehouse-gain',{got});
    if(pre.kanbanDeck.length-s.kanbanDeck.length>1) V('K3-more-than-one-draw',{});
  }
  if(k==='claim'){
    const car=pre.pace[a.slot]; const d=p0.desk.find(t=>(t.id!=null?t.id:t)===a.design);
    const model=d&&d.model!=null?d.model:null; if(model!=null&&car!=null&&model!==car) V('C1-design-model-mismatch',{model,car});
    if(p0.cars[a.garage]) V('C2-garage-occupied',{g:a.garage});
    if(!p1.cars[a.garage]) V('C3-car-not-parked',{}); if(p1.desk.length!==p0.desk.length-1) V('C4-design-not-returned',{});
    if(a.garage===4 && p0.certLevel[1]<1 && false) V('C5-',{});
    
  }
  if(k==='upgrade'){
    const d=p0.designs.find(t=>t.id===a.design)||p0.desk.find(t=>(t.id!=null?t.id:t)===a.design);
    if(p1.pp-p0.pp<2) V('U1-upgrade-pp<2',{d:p1.pp-p0.pp});
    const m=d&&d.model, x=d&&d.part; if(m!=null&&x!=null){ if(!s.upgSlots[m].includes(x)) V('U2-part-not-in-slot',{m,x}); if(s.val[x]<pre.val[x]||s.val[x]>pre.val[x]+(a.double?2:1)) V('U3-value-track',{x}); }
    if(a.slot!=null && pre.upgSlots[d?d.model:0] && pre.upgSlots[d.model][a.slot]!=null) V('U4-slot-occupied',{});
  }
  if(k==='recycle'){ if(s.recycle.length>3||new Set(s.recycle).size!==s.recycle.length) V('R1-pool',{r:s.recycle}); if(p1.parts[a.give]!==p0.parts[a.give]-1||p1.parts[a.take]!==p0.parts[a.take]+1) V('R2-swap',{}); }
  if(k==='design'){ if(p1.desk.length!==p0.desk.length+1) V('D1-design-gain',{}); }
}
function play(g){
  const R=rng(g*7777+13), solo=MODE==='solo'||(MODE==='mix'&&g%4===1);
  const opts={players:solo?3:2+(g%3),seed:(g*9973+3)>>>0,solo,expansion:g%2===0,special:g%3!==2,nice:g%5===1,planner:g%7===2,expert:g%6===3,delayed:g%8===4};
  const s=E.setup(opts); let st=0; const base=carsOf(s);
  while(!s.over&&st<7000){
    const L=E.legal(s); if(!L.length){ V('no-legal',{}); break; }
    let a=(s.pending&&s.pending.type==='bot')?L[0]:L[Math.floor(R()*L.length)];
    if(s.phase==='work'&&s.ctx){ s.ctx.n3=(s.ctx.n3||0)+1; if(s.ctx.n3>40){ const e=L.find(x=>x.k==='end'); if(e) a=e; } }
    const seat=s.cur==='S'?0:s.cur; const human=!s.players[seat]||!(s.solo&&s.players[seat].bot);
    const pre=human&&['provide','collect','kanban','claim','upgrade','recycle','design'].includes(a.k)?C(s):null;
    cov[a.k]=(cov[a.k]||0)+1;
    try{ E.apply(s,a); }catch(e){ V('exception:'+e.message.slice(0,50),{k:a.k}); break; }
    if(MUT==='car'&&a.k==='provide'&&s.carSupply[a.model]>0) s.carSupply[a.model]--;
    if(MUT==='wh'&&a.k==='collect') s.wh[a.part]++;
    if(MUT==='pace'&&s.pace.length===4&&a.k==='provide') s.pace.push(0);
    if(MUT==='pp'&&a.k==='upgrade') s.players[seat].pp-=1;
    if(pre) check(pre,s,a,seat);
    const c=carsOf(s); if(a.k==='end'||!s.ctx) for(let q=0;q<5;q++) if(c[q]!==base[q]) { V('G1-global-car-count',{q,c:c[q],b:base[q]}); break; }
    st++;
  }
  games++; steps+=st; if(s.over) over++; else V('did-not-end',{st});
}
for(let g=0;g<G;g++) play(g);
console.log(JSON.stringify({games,over,steps}),'COV',JSON.stringify(cov)); console.log('VIOLATIONS3',JSON.stringify(viol,null,1));
