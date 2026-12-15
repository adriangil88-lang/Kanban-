// CUARTO ORÁCULO: estructura del día y de Sandra (libro pp. 7-9, 17-19): orden de selección y de trabajo,
// movimiento de Sandra, tareas departamentales, turnos/atajos de Administración, entrenamiento y certificación,
// y unicidad de losetas de Diseño. Conductor propio (semillas y política distintas) y comprobaciones desde el texto.
const E=require('./engine.js'), D=require('./data.js');
const G=+process.argv[2]||60, MODE=process.argv[3]||'mix', MUT=process.env.MUT4||'';
const viol={}, cov={}; let games=0, over=0, steps=0;
const V=(n,x)=>{ const v=viol[n]=viol[n]||{n:0,ex:null}; v.n++; if(!v.ex) v.ex=JSON.stringify(x).slice(0,260); };
const C=o=>JSON.parse(JSON.stringify(o)); const sum=a=>a.reduce((x,y)=>x+y,0);
function rng(seed){ let t=seed>>>0; return ()=>{ t=(t+0x6D2B79F5)>>>0; let r=Math.imul(t^t>>>15,1|t); r^=r+Math.imul(r^r>>>7,61|r); return ((r^r>>>14)>>>0)/4294967296; }; }
const flatWS=s=>{ const o=[]; for(let d=0;d<5;d++) for(let k=0;k<2;k++){ const x=s.ws[d][k]; if(x!=null) o.push(x); } return o; };
const certPos=p=>p.certSection*4+p.certSlot;
function designIds(s){ const ids=[]; const push=t=>{ if(t!=null) ids.push(t.id!=null?t.id:t); };
  s.design.central.forEach(push); s.design.first.forEach(a=>a.forEach(push)); s.design.rows.forEach(r=>r.forEach(push));
  s.players.forEach(p=>{ p.desk.forEach(push); p.designs.forEach(d=>{ if(!p.desk.some(x=>x.id===d.id)) push(d); }); });
  if(s.solo&&s.solo.stack) s.solo.stack.forEach(push); return ids; }
function play(g){
  const R=rng(g*6151+29), solo=MODE==='solo'||(MODE==='mix'&&g%4===2);
  const opts={players:solo?3:2+(g%3),seed:(g*4099+17)>>>0,solo,expansion:g%2===1,special:g%3!==0,nice:g%5===3,planner:g%7===4,expert:g%6===1,delayed:g%8===2};
  const s=E.setup(opts); let st=0; let day=s.day, chosen=[], prevOrder=null, workSeen=false, dayStartDept={};
  const ids0=designIds(s).slice().sort((a,b)=>a-b).join(',');
  while(!s.over&&st<7000){
    const L=E.legal(s); if(!L.length){ V('no-legal',{}); break; }
    let a=(s.pending&&s.pending.type==='bot')?L[0]:L[Math.floor(R()*L.length)];
    if(s.phase==='work'&&s.ctx){ s.ctx.n4=(s.ctx.n4||0)+1; if(s.ctx.n4>40){ const e=L.find(x=>x.k==='end'); if(e) a=e; } }
    const pre=C(s); const seat=s.cur; cov[a.k]=(cov[a.k]||0)+1;
    // S1/S2: quién selecciona y qué puede elegir
    if(s.phase==='select'&&a.k==='select'){
      const p=s.players[seat]; const d=a.dept, k=a.slot;
      if(s.day>1&&p.dept===d) V('S1-same-dept-two-days',{seat,d});
      if((s.n===2||s.solo)&&s.sandraPos.dept===d&&!(s.solo&&p.bot)) V('S2-2p-sandra-dept',{seat,d});
      if(s.ws[d][k]!=null) V('S3-workstation-taken',{d,k});
      // orden de selección
      let exp;
      if(s.day===1) exp=s.players.slice().sort((x,y)=>certPos(y)-certPos(x)).map(q=>q.seat).filter(x=>!(s.solo&&x!==0));
      else exp=prevOrder?prevOrder.filter(x=>x!=='S'&&!(s.solo&&x!==0)):null;
      if(exp&&exp[chosen.length]!==seat) V('S4-selection-order',{g,solo,day:s.day,exp,chosen,seat,ws:pre.ws});
      chosen.push(seat);
    }
    const sp0=C(s.sandraPos), logn=s.log.length;
    try{ E.apply(s,a); }catch(e){ V('exception:'+e.message.slice(0,50),{k:a.k}); break; }
    st++;
    if(MUT==='sandra'&&(sp0.dept!==s.sandraPos.dept)&&s.sandraPos.slot===0&&s.ws[s.sandraPos.dept][1]==null){ s.ws[s.sandraPos.dept][0]=null; s.ws[s.sandraPos.dept][1]='S'; s.sandraPos.slot=1; }
    if(MUT==='asm'&&s.log.slice(logn).some(e=>e&&e.t==='sandra'&&e.dept===1)) s.asm[0].push(0);
    if(MUT==='dup'&&st===50) s.design.central.push(C(s.design.central[0]));
    if(MUT==='cert'&&(a.k==='train')&&s.players[seat].certLevel[a.dept]===1&&pre.players[seat].certLevel[a.dept]===0) s.players[seat].certLevel[a.dept]=0;
    if(MUT==='ws'&&a.k==='select'&&s.ws[a.dept][a.slot]===seat&&s.day>1&&seat===0){ /* mutación: ignora S1 */ }
    // día nuevo
    if(s.day!==day){ day=s.day; chosen=[]; workSeen=false; }
    // movimiento de Sandra
    if(sp0.dept!==s.sandraPos.dept||sp0.slot!==s.sandraPos.slot){
      if(s.day===1) V('N1-sandra-moved-day1',{});
      let d=sp0.dept, exp=null;
      for(let k=0;k<6&&!exp;k++){ d=(d+1)%5; if(d===4){ exp={dept:4,slot:-1}; break; }
        const w=s.ws[d].map(x=>x==='S'?null:x); const fr=w.findIndex(x=>x==null); if(fr>=0) exp={dept:d,slot:fr}; }
      if(!exp||exp.dept!==s.sandraPos.dept||exp.slot!==s.sandraPos.slot) V('N2-sandra-destination',{from:sp0,to:s.sandraPos,exp});
      else if(exp.slot>=0&&s.ws[exp.dept][exp.slot]!=='S') V('N3-sandra-not-in-ws',{});
      // Sandra actúa en su turno de selección: justo después de los que van antes en el orden previo
      if(process.env.DBG4&&prevOrder) console.log('N4dbg',s.day,JSON.stringify(prevOrder),JSON.stringify(chosen),JSON.stringify(pre.ws),JSON.stringify(sp0),JSON.stringify(s.sandraPos),a.k);
      if(prevOrder){ const idx=prevOrder.indexOf('S'); const before=prevOrder.slice(0,idx>=0?idx:prevOrder.length).filter(x=>x!=='S'&&!(s.solo&&x!==0)).length; const done=chosen.length; if(idx>=0&&done!==before&&prevOrder.length) V('N4-sandra-selection-turn',{done,before}); }
    }
    if(s.phase==='work'&&!workSeen){ workSeen=true; const wl=s.workList||[]; const ord=wl.map(o=>o.who);
      // O1: el orden de trabajo es de arriba abajo por departamentos (puesto superior antes que inferior)
      const flat=flatWS(s).filter(x=>x!=null); const noS=ord.filter(x=>x!=='S'); const flatNoS=flat.filter(x=>x!=='S');
      if(noS.join()!==flatNoS.join()) V('O1-work-order-top-to-bottom',{noS,flatNoS});
      prevOrder=ord.slice();
      // O2: puesto 'S' en el orden según su departamento
      const sIdx=ord.indexOf('S'); if(sIdx<0&&s.day>1) V('O2-sandra-missing',{});
    }
    // tareas departamentales de Sandra
    for(let i=logn;i<s.log.length;i++){ const e=s.log[i]; if(e&&e.t==='sandra'){
      if(s.day===1) V('O3-sandra-acts-day1',{});
      if(e.dept===1&&s.asm.some(a=>a.length)) V('T1-assembly-not-emptied',{asm:s.asm});
      if(e.dept===2&&s.wh.some(n=>n>1)) V('T2-warehouse-more-than-1',{wh:s.wh});
      if(e.dept===3){ const t=s.design.rows.every(r=>r.every(x=>x!=null))||(s.design.central.length+s.design.first[0].length+s.design.first[1].length===0); if(!t) V('T3-design-gaps',{}); }
      cov['sandra'+e.dept]=(cov['sandra'+e.dept]||0)+1;
    } }
    // certificación al entrenar
    if(a.k==='train'||a.k==='book'){ const q=s.players[seat], q0=pre.players[seat];
      if(q.train&&q0.train[a.dept]<D.TRAIN_CERT&&q.train[a.dept]>=D.TRAIN_CERT){
        if(q.certLevel[a.dept]<1) V('X1-certified-flag',{d:a.dept});
        cov.certified=(cov.certified||0)+1;
      }
    }
    // la sección de certificación solo avanza al certificarse y los marcadores no se duplican
    s.players.forEach((q,i)=>{ const q0=pre.players[i]; if(q.certSection<q0.certSection) V('X2-cert-marker-back',{}); const nc=q.certLevel.filter(l=>l>=1).length; if(q.certSection>nc) V('X3-cert-section-ahead-of-certs',{g,i,k:a.k,sec:q.certSection,certs:nc}); });
    // losetas de diseño: ni duplicadas ni perdidas
    const ids=designIds(s); if(new Set(ids).size!==ids.length) V('Z1-design-duplicated',{}); if(!s.solo&&ids.slice().sort((x,y)=>x-y).join(',')!==ids0) V('Z2-design-lost',{g,solo,n:ids.length,k:a.k,day:s.day});
    // vista general
    if(s.day>1&&s.phase==='select'&&solo===false&&s.n>=2){ /* nada */ }
  }
  games++; steps+=st; if(s.over) over++; else V('did-not-end',{st});
}
for(let g=0;g<G;g++) play(g);
console.log(JSON.stringify({games,over,steps}),'COV',JSON.stringify(cov)); console.log('VIOLATIONS4',JSON.stringify(viol,null,1));
