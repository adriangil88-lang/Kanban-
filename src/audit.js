// Self-play audit: plays full games (AI at levels / random / solo) and checks rule invariants after every action.
const B=require('./dept_basic.js'),E=require('./engine.js'),AI=require('./ai.js'),C=require('./engine_core.js'),D=require('./data.js'),fs=require('fs');
const W=JSON.parse(fs.readFileSync(process.argv[2]||'weights5.json'));
const G=+process.argv[3]||30; const MODE=process.argv[4]||'mix';
const costs={}, viol={}, cov={}, stats={games:0,over:0,steps:0};

// ---- independent oracles (re-computed from the rulebook text, compared with engine results)
const RD=require('./dept_rd.js'), S=require('./scoring.js');
const orc={sandra:0,week:0,final:0};
const _se=RD.sandraEvaluate, _ew=RD.endOfWeek, _ft=RD.finalTotals;
RD.sandraEvaluate=function(s,dept){
  const pre=s.players.map(p=>p.pp), shifts=s.players.map(p=>p.shiftBank), nice=s.opts.nice;
  const tr=s.players.map(p=>p.train[dept]); const tgt=nice?Math.max(...tr):Math.min(...tr);
  const exp=s.players.map((p,i)=>{
    if(p.bot||tr[i]!==tgt) return 0;
    let v; switch(dept){case 0:v=p.designs.filter(d=>d.upg).length;break;case 1:v=p.cars.filter(Boolean).length;break;case 2:v=p.parts.reduce((a,b)=>a+b,0);break;case 3:v=p.desk.length;break;default:v=p.certLevel.filter(l=>l>=1).length;}
    if(!nice) return v<=2?-(1+Math.max(0,5-shifts[i])):0; return v>=2?Math.max(0,shifts[i]-5):0; });
  const hasAvoid=s.players.map(p=>p.garageTiles.some((t,gi)=>t&&t.id==='sandra'&&!t.flipped&&p.cars[gi]));
  const r=_se.call(RD,s,dept); orc.sandra++;
  s.players.forEach((p,i)=>{ if(s.solo&&p.bot) return; const e=(s.solo||exp[i]>=0)?exp[i]:-Math.min(-exp[i],pre[i]); const d=p.pp-pre[i]; if(d!==e && !(exp[i]<0&&hasAvoid[i]&&d===0)) V('sandra-eval-mismatch',s,{seat:i,d,exp:exp[i],dept}); });
  return r; };
RD.endOfWeek=function(s){
  const pre=s.players.map(p=>p.pp);
  const exp=s.players.map(p=>{ let t=0; p.cars.forEach(c=>{ if(!c) return; t+=s.upgSlots[c.model].filter(x=>x!=null).length+p.designs.filter(d=>d.tested&&d.model===c.model).length; }); return t; });
  const w0=s.week; const r=_ew.call(RD,s); orc.week++;
  s.players.forEach((p,i)=>{ if(s.solo&&p.bot) return; if(p.pp-pre[i]!==exp[i]) V('week-score-mismatch',s,{seat:i,got:p.pp-pre[i],exp:exp[i]}); });
  if(s.week!==Math.min(3,w0+1)) V('week-marker',s,[w0,s.week]);
  return r; };
RD.finalTotals=function(s){
  const r=_ft.call(RD,s); orc.final++;
  const MV=[2,3,5,4,6]; // placeholder replaced below
  s.players.forEach((p,i)=>{
    const f=r[i].parts; const carsPP=p.cars.filter(Boolean).reduce((a,c)=>a+D.MODEL_VALUE[c.model],0);
    if(f.cars!==carsPP) V('final-cars-mismatch',s,[f.cars,carsPP]);
    if(f.bank!==p.shiftBank) V('final-bank-mismatch',s,[f.bank,p.shiftBank]);
    // tested designs must correspond to a car of the same model in garage
    p.designs.forEach(d=>{ const has=p.cars.some(c=>c&&c.model===d.model); if(!!d.tested!==(!!d.upg&&has)) V('tested-flag',s,{upg:d.upg,tested:d.tested,has}); });
    const sum=p.pp+f.fg+f.bank+f.tokens+f.cars+f.chargers+f.training+f.tested; if(sum!==r[i].total) V('final-sum',s,[sum,r[i].total]);
    if(f.tokensUsed>(p.speech.board+(p.genSpeech||0))) V('speech-overspent',s,f.tokensUsed);
  });
  // training positions: independent
  for(let d=0;d<5;d++){ const arr=s.players.map(p=>({seat:p.seat,pos:p.train[d]})).filter(x=>x.pos>0); const best=Math.max(0,...arr.map(x=>x.pos)); const top=arr.filter(x=>x.pos===best); if(top.length&&!top.some(x=>r[x.seat].parts.training>=5)) V('training-first',s,{d}); }
  return r; };


// ---- oráculo de acciones (v0.6): reglas escritas desde el libro, sin código del motor
const MUT=process.env.MUT||''; const aorc={};
const sum=a=>a.reduce((x,y)=>x+y,0);
function snap(s,seat){ const p=s.players[seat]; return {seat,pp:p.pp,train:p.train.slice(),books:p.books,vouch:p.vouch,bank:p.shiftBank,desk:p.desk.length,deskIds:p.desk.map(d=>d.id!=null?d.id:d),cars:p.cars.filter(Boolean).length,parts:p.parts.slice(),designs:p.designs.map(d=>({id:d.id,model:d.model,part:d.part,upg:d.upg})),asm:s.asm.map(a=>a.length),wh:s.wh.slice(),upg:s.upgSlots.map(a=>a.filter(x=>x!=null).length),pace:s.pace.length,paceM:s.pace.map(c=>c&&c.model!=null?c.model:c),used:s.ctx?s.ctx.used:null,bu:s.ctx?s.ctx.bankUsed:0,pc:s.paceCar,cl:s.ctx?s.ctx.claimed.length:0,lg:s.log.length,ctx:s.ctx,sup:s.supply.slice()}; }
function actOracle(s,a,b){ // b = snap before; s = state after
  if(!b||s.solo&&b.seat!==0) {}
  const p=s.players[b.seat]; const k=a.k; const O=(n)=>{aorc[n]=(aorc[n]||0)+1;};
  const cost=(b.ctx&&s.ctx===b.ctx&&b.used!=null)?s.ctx.used-b.used:null;
  const exp={provide:1,train:1,design:1,kanban:1,collect:1,charger:1,voucher:1,adesign:1,book:0,recycle:0};
  if(k in exp && cost!=null){ O('cost:'+k); if(cost!==exp[k]) V('cost-'+k,s,{cost,exp:exp[k]}); }
  if(k==='claim' && cost!=null){ O('cost:claim'); const n=a.slot!=null?a.slot:a.idx; const e=[1,2,2,3][n]; if(e!=null&&cost!==e) V('cost-claim',s,{cost,exp:e,slot:n}); }
  if(k==='upgrade' && cost!=null){ O('cost:upgrade'); const e=a.free?0:1; if(cost!==e) V('cost-upgrade',s,{cost,exp:e}); }
  if(k==='train'){ O('train'); const d=a.dept; const e=Math.min(D.TRAIN_MAX,b.train[d]+1); if(p.train[d]!==e) V('train-step',s,{got:p.train[d],exp:e}); }
  if(k==='book'){ O('book'); const d=a.dept; if(p.books!==b.books-1) V('book-spend',s,[p.books,b.books]); const e=Math.min(D.TRAIN_MAX,b.train[d]+1); if(p.train[d]!==e) V('book-train',s,{got:p.train[d],exp:e}); }
  if(k==='voucher'){ O('voucher'); if(p.vouch!==b.vouch+1) V('voucher-gain',s,[p.vouch,b.vouch]); }
  if(k==='kanban'){ O('kanban'); const g=p.shiftBank-b.bank+((s.ctx===b.ctx&&b.ctx)?(s.ctx.bankUsed-b.bu):0); const okg=(g===1)||(g===2&&p.chargers&&p.chargers.includes(2)); if(!okg) V('kanban-bank',s,{gain:g}); }
  if(k==='design'){ O('design'); if(p.desk.length!==b.desk+1) V('design-desk',s,[p.desk.length,b.desk]); }
  if(k==='collect'){ O('collect'); const x=a.part; const take=p.parts[x]-b.parts[x]; const held=sum(p.parts); if(take<0||take>b.wh[x]||s.wh[x]!==b.wh[x]-take) V('collect-amount',s,{take,wh0:b.wh[x],wh:s.wh[x]}); if(held>6) V('collect-over-storage',s,held); if(a.n!=null&&take!==a.n) V('collect-n-mismatch',s,{take,n:a.n}); if(take===0) V('collect-nothing',s,{}); }
  if(k==='provide'){ O('provide'); const m=a.model; if(s.asm[m].length!==b.asm[m]+1) V('provide-asm',s,[s.asm[m].length,b.asm[m]]); if(a.voucher){ if(p.vouch!==b.vouch-1) V('provide-voucher',s,[p.vouch,b.vouch]); } else if(p.parts[a.part]!==b.parts[a.part]-1) V('provide-part',s,[p.parts[a.part],b.parts[a.part]]); }
  if(k==='claim'){ O('claim'); const d=b.designs.find(x=>x.id===a.design); const pm=b.paceM[a.slot!=null?a.slot:a.idx]; if(p.cars.filter(Boolean).length!==b.cars+1) V('claim-car',s,[p.cars.filter(Boolean).length,b.cars]); if(p.desk.length!==b.desk-1) V('claim-design-returned',s,[p.desk.length,b.desk]); if(d&&p.cars[a.garage]&&p.cars[a.garage].model!==d.model) V('claim-model-match',s,{d:d.model,c:p.cars[a.garage].model}); if(d&&pm!=null&&typeof pm==='number'&&pm!==d.model) V('claim-pace-match',s,{d:d.model,pace:pm}); }
  if(k==='upgrade'){ O('upgrade'); const tot=sum(s.upgSlots.map(x=>x.filter(y=>y!=null).length)), t0=sum(b.upg); if(tot!==t0+1) V('upgrade-slot',s,[tot,t0]); if(!a.free&&!a.supply){ if(a.voucher){ if(p.vouch!==b.vouch-1) V('upgrade-voucher',s,[p.vouch,b.vouch]); } else { const dd=b.designs.find(x=>x.id===a.design); if(dd&&p.parts[dd.part]!==b.parts[dd.part]-1) V('upgrade-part',s,[p.parts[dd.part],b.parts[dd.part]]); } } }
}

function V(name,s,extra){ (viol[name]=viol[name]||{n:0,ex:null}).n++; if(!viol[name].ex) viol[name].ex=JSON.stringify({day:s.day,phase:s.phase,extra}).slice(0,200); }
function partCount(s){
  const c=[0,0,0,0,0,0]; for(let x=0;x<6;x++){ c[x]+=s.supply[x]+s.wh[x]; }
  s.recycle.forEach(x=>c[x]++);
  s.players.forEach(p=>{ p.parts.forEach((n,x)=>c[x]+=n); });
  s.asm.forEach(a=>a.forEach(x=>c[x]++));
  s.upgSlots.forEach(a=>a.forEach(x=>{ if(x!=null) c[x]++; }));
  if(s.solo) s.solo.parts.forEach((n,x)=>c[x]+=n);
  return c;
}
function designCount(s){
  let n=s.design.central.length+s.design.first[0].length+s.design.first[1].length;
  s.design.rows.forEach(r=>r.forEach(t=>{if(t)n++;}));
  s.players.forEach(p=>{ n+=p.desk.length; });
  return n;
}
function check(s,base,pre){
  // componentes limitados (libro: «All components are limited»): 16 libros y 11 vales en total
  { const bk=s.tok.books+s.players.reduce((a,p)=>a+p.books,0), vc=s.tok.vouch+s.players.reduce((a,p)=>a+p.vouch,0); if(bk!==16) V('books-conservation',s,bk); if(vc!==11) V('vouchers-conservation',s,vc); if(s.tok.books<0||s.tok.vouch<0) V('token-supply-negative',s,s.tok); }
  const pc=partCount(s); for(let x=0;x<6;x++) if(pc[x]!==base.parts[x]) V('parts-conservation-'+x,s,{now:pc[x],base:base.parts[x]});
  if(!s.solo){ s.players.forEach(p=>{ if(p.pp<0) V('negative-pp',s,p.pp); }); }
  s.players.forEach(p=>{
    p.train.forEach((t,d)=>{ if(t<0||t>D.TRAIN_MAX) V('train-range',s,t); });
    if(p.cars.length>5) V('garage-size',s,p.cars.length);
    if(p.shiftBank<0||p.books<0||p.vouch<0) V('negative-token',s,[p.shiftBank,p.books,p.vouch]);
    if(p.chargers && new Set(p.chargers).size!==p.chargers.length) V('charger-duplicate',s,p.chargers);
    if(!p.bot && p.desk.length>D.DESK_CAP && D.DESK_CAP) V('desk-cap',s,p.desk.length);
  });
  if(s.pace.length>4) V('pace-cars>4',s,s.pace.length);
  s.asm.forEach((a,m)=>{ if(new Set(a).size!==a.length) V('asm-duplicate-part',s,{m,a}); });
  const chg=s.players.reduce((a,p)=>a+(p.chargers?p.chargers.length:0),0);
  if(s.opts.expansion && s.chargerPool+chg!==2+3*s.n) V('charger-pool',s,{pool:s.chargerPool,chg});
  // cert track slot uniqueness
  const seen={}; s.certSlots.forEach((sec,i)=>sec.forEach((seat,j)=>{ if(seat!=null){ const k=seat; seen[k]=(seen[k]||0)+1; } }));
  Object.keys(seen).forEach(k=>{ if(seen[k]>1) V('cert-marker-duplicated',s,k); });
  // phase/day sanity
  if(s.week>3||s.cycle>3) V('week/cycle-range',s,[s.week,s.cycle]);
  // workstation: one player per workstation, none twice in same dept
  if(s.ws){ const who=[]; s.ws.forEach(r=>r.forEach(x=>{ if(x!=null&&x!=='S') who.push(x); })); if(new Set(who).size!==who.length) V('worker-twice',s,who); }
  // design tiles conservation
  const dc=designCount(s); if(base.designs!=null){ const extra=s.solo?s.solo.stack.length+s.players.reduce((a,p)=>a+(p.bot?p.designs.filter(d=>d.upg).length:0),0):0; const tested=s.players.reduce((a,p)=>a+(p.designs?p.designs.filter(d=>d.upg&&!p.bot).length:0),0); }
}
function setupOracle(s,opts){ // preparación según libro (pasos 3, 22, jugadores 2/3/4) y guion del mod (cargadores 8/11/14)
  const n=opts.solo?1:opts.players; const nn=s.n; aorc.setup=(aorc.setup||0)+1;
  const parts=[0,0,0,0,0,0]; for(let x=0;x<6;x++) parts[x]=s.supply[x]+s.wh[x]+s.recycle.filter(y=>y===x).length;
  parts.forEach((c,x)=>{ if(c!==10) V('setup-parts-per-type',s,{x,c}); });
  if(s.fgTiles.length!==1) V('setup-final-goal-one-tile',s,s.fgTiles); if(!(s.design.central.length===(opts.solo?5:9)&&s.design.first.every(x=>x.length===9))) V('setup-design-stacks-9',s,{}); 
  if(s.recycle.length!==3||new Set(s.recycle).size!==3) V('setup-recycle',s,s.recycle);
  { const aw=opts.solo?1:nn>=4?3:2; s.awardsLeft.forEach((a,d)=>{ if(a.length!==aw) V('setup-awards',s,{d,len:a.length,exp:aw}); }); }
  if(opts.expansion){ const pool={2:8,3:11,4:14}[nn]; if(pool&&s.chargerPool!==pool) V('setup-chargers',s,{pool,exp:pool}); }
  const tk=opts.solo?[1]:nn===2?[1,1]:nn===3?[2,1]:[2,2]; if(opts.solo&&['claim','upg','cert'].some(g=>s.factory[g].length!==1)) V('setup-solo-one-goal-per-type',s,{}); ['claim','upg','cert'].forEach(g=>s.factory[g].forEach((f,i)=>{ if(f.tok!==tk[i]) V('setup-goal-speech',s,{g,i,tok:f.tok,exp:tk[i]}); if(f.req<2||f.req>5) V('setup-goal-req',s,f.req); }));
  s.players.forEach(p=>{ if(p.bot) return; if(p.pp!==(s.opts.nice?0:15)) V('setup-pp',s,p.pp); if(p.vouch!==1||p.speech.board!==1||p.speech.supply!==4) V('setup-tokens',s,{v:p.vouch,sp:p.speech}); if(p.kanban.length!==2||p.hand.length!==(opts.solo?4:3)) V('setup-hands',s,{k:p.kanban.length,h:p.hand.length}); if(p.train.some(x=>x!==0)||p.shiftBank!==0||p.books!==0) V('setup-track',s,p.train); });
  if(opts.solo){ if(s.players[2].train.some(x=>x!==1)||s.players[1].train.some(x=>x!==0)) V('setup-solo-colleague-track',s,[s.players[1].train,s.players[2].train]); }
  if(s.wh.reduce((a,b)=>a+b,0)!==6) V('setup-warehouse-6',s,s.wh);
}
function play(g){ let trk=null;
  const solo=(MODE==='solo')||(MODE==='mix'&&g%4===3);
  const n=solo?3:2+(g%3);
  const opts={players:n,seed:(g*7919+11)>>>0,solo,expansion:g%2===0,special:g%3!==1,nice:g%5===4,planner:g%7===3,expert:g%6===5,delayed:g%8===6};
  const s=E.setup(opts); setupOracle(s,opts); const base={parts:partCount(s),designs:designCount(s)};
  const lv=1+g%3; let st=0;
  while(!s.over&&st<6000){
    const L=E.legal(s); if(!L.length){ V('no-legal-actions',s,{phase:s.phase,cur:s.cur,pending:s.pending&&s.pending.type}); break; }
    const seat=s.cur==='S'?0:s.cur;
    if(s.phase==='work'&&s.ctx){ s.ctx.n=(s.ctx.n||0)+1; if(s.ctx.n>40){ E.apply(s,L.find(a=>a.k==='end')); st++; continue; } }
    let a;
    if(s.pending&&s.pending.type==='bot') a=L[0];
    else if(seat===0||!solo){ const key=['','easy','mid','hard'][lv]; a=(g%5===0)?L[C.ri(s,L.length)]:AI.choose(s,L,W[key]||W.w,lv).action; }
    else a=L[0];
    cov[a.k]=(cov[a.k]||0)+1;
    const u0=s.ctx?s.ctx.used:null, ck=s.ctx?s.ctx:null; const bs=(typeof a.k==='string')?snap(s,seat):null;
    try{ E.apply(s,a); }catch(e){ V('exception:'+e.message.slice(0,60),s,a.k); break; }
    if(u0!=null&&s.ctx===ck){ const key=a.k+(a.k==='claim'?(':slot'+(a.slot!=null?a.slot:a.idx)):''); const d=s.ctx.used-u0; costs[key]=costs[key]||{}; costs[key][d]=(costs[key][d]||0)+1; }
    if(MUT&&bs&&s.players[seat]){ const p=s.players[seat]; if(MUT==='train'&&a.k==='train') p.train[a.dept]=Math.min(D.TRAIN_MAX,p.train[a.dept]+1); if(MUT==='claimcost'&&a.k==='claim'&&s.ctx===ck) s.ctx.used+=1; if(MUT==='tokens'&&a.k==='book') p.books+=1; if(MUT==='voucher'&&a.k==='voucher') p.vouch-=1; if(MUT==='collect'&&a.k==='collect'&&p.parts[a.part]>0) p.parts[a.part]-=1,s.wh[a.part]+=1; }
    if(bs) actOracle(s,a,bs);
    if(a.k==='end' && bs.ctx){ aorc['pace-end']=(aorc['pace-end']||0)+1; const L=s.trackLen; const sn=s.log.slice(bs.lg).filter(l=>l&&l.t==='sandra'&&l.dept===0).length; const e=(bs.pc+bs.cl+sn)%L; if(s.paceCar!==e) V('pacecar-end',s,{got:s.paceCar,exp:e,claims:bs.cl,sandraR:sn,pc0:bs.pc,len0:bs.pace}); let cr=false; for(let q=1;q<=bs.cl+sn;q++) if(s.stripes.includes((bs.pc+q)%L)) cr=true; if(cr&&!s.meeting&&s.phase!=='meeting'&&s.phase!=='endmeeting') V('meeting-marker',s,{pc0:bs.pc,n:bs.cl+sn}); }
    if(s.ctx){ const c=s.ctx,p=s.players[c.seat]; if(c.used>c.base+c.bankUsed) V('shifts-used>available',s,[c.used,c.base,c.bankUsed]); if(c.base+c.bankUsed>B.shiftCap(p)+0) V('shifts>cap',s,[c.base,c.bankUsed,B.shiftCap(p)]); }
    st++; check(s,base);
  }
  stats.games++; stats.steps+=st;
  if(s.over){ stats.over++; if(!s.fired && !(((s.cycle>=2&&s.week>=3)||(s.cycle>=3&&s.week>=2)))) V('end-condition',s,[s.cycle,s.week]); if(!s.solo){ const t=s.final.map(f=>f.total); if(t.some(x=>x<0)) V('negative-final',s,t); } }
  else V('game-did-not-end',s,st);
}
for(let g=0;g<G;g++) play(g);
console.log(JSON.stringify(stats),JSON.stringify(orc),'ACT-ORACLE',JSON.stringify(aorc)); console.log('VIOLATIONS',JSON.stringify(viol,null,1)); console.log('COSTS',JSON.stringify(costs)); console.log('COVERAGE',JSON.stringify(cov));
