// SEGUNDO ORÁCULO (independiente de audit.js): conductor propio (acciones legales al azar, sin IA),
// reglas de la Reunión escritas desde el texto del libro (pp. 19-21) y propiedades metamórficas del motor.
const E=require('./engine.js'), D=require('./data.js');
const G=+process.argv[2]||60, MODE=process.argv[3]||'mix';
const viol={}, cov={}; let steps=0, games=0, over=0;
const V=(n,x)=>{ const v=viol[n]=viol[n]||{n:0,ex:null}; v.n++; if(!v.ex) v.ex=JSON.stringify(x).slice(0,240); };
const C=o=>JSON.parse(JSON.stringify(o));
function rng(seed){ let t=seed>>>0; return ()=>{ t=(t+0x6D2B79F5)>>>0; let r=Math.imul(t^t>>>15,1|t); r^=r+Math.imul(r^r>>>7,61|r); return ((r^r>>>14)>>>0)/4294967296; }; }
// unidades de un Objetivo de Desempeño recalculadas desde campos crudos del estado
function units(p,g){
  const cars=p.cars.filter(Boolean);
  switch(g.kind){
    case 'cars': return cars.length;
    case 'models': return new Set(cars.map(c=>c.model)).size;
    case 'model': return cars.filter(c=>c.model===g.arg).length;
    case 'upg': return p.designs.filter(d=>d.upg).length;
    case 'tested': return p.designs.filter(d=>d.tested).length;
    case 'parts2': return g.arg.reduce((a,x)=>a+p.parts[x],0);
    case 'parts': return p.parts.reduce((a,b)=>a+b,0);
    case 'gar': return g.arg.filter(i=>p.cars[i]).length;
    case 'cert': return p.certLevel[g.arg]>=1?1:0;
    case 'certs': return p.certLevel.filter(l=>l>=1).length;
    case 'desk': return p.desk.length;
    case 'books': return p.books;
    case 'bank': return p.shiftBank;
    case 'speech': return p.speech.board;
    case 'chargers': return p.chargers.length;
  }
  return null;
}
function play(g){
  const R=rng(g*104729+7);
  const solo=MODE==='solo'||(MODE==='mix'&&g%4===3);
  const opts={players:solo?3:2+(g%3),seed:(g*31337+5)>>>0,solo,expansion:g%2===1,special:g%3!==0,nice:g%5===2,planner:g%7===1,expert:g%6===4,delayed:g%8===5};
  let s=E.setup(opts); const log=[]; const init=C(s);
  let meet=null; let st=0;
  while(!s.over&&st<7000){
    const before=JSON.stringify(s); const L=E.legal(s);
    if(JSON.stringify(s)!==before) V('legal-mutates-state',{phase:s.phase});
    if(!L.length){ V('no-legal',{phase:s.phase}); break; }
    if(process.env.MUT2==='m4'&&s.phase==='meeting'){ const p=s.players[s.cur]; if(!p.bot&&p.hand.length>1&&!s.mtg.played[p.seat]) L.push({k:'mtg',play:p.hand[0],place:s.mtg.table[0]!=null?s.mtg.table[0]:p.hand[1]}); }
    let a=(s.pending&&s.pending.type==='bot')?L[0]:L[Math.floor(R()*L.length)];
    // propiedad: toda acción legal se puede aplicar (muestreo de 2 acciones más sobre clones)
    for(let k=0;k<2;k++){ const c=C(s); try{ E.apply(c,L[Math.floor(R()*L.length)]); }catch(e){ V('legal-action-throws:'+e.message.slice(0,50),{}); } }
    if(s.phase==='work'&&s.ctx){ s.ctx.n2=(s.ctx.n2||0)+1; if(s.ctx.n2>40){ const e=L.find(x=>x.k==='end'); if(e) a=e; } }
    cov[a.k]=(cov[a.k]||0)+1;
    const isM=s.phase==='meeting'&&(a.k==='mtg'||a.k==='pass');
    let pre=null;
    if(isM){ const p=s.players[s.cur]; const m=s.mtg;
      pre={seat:p.seat,pp:p.pp,hand:p.hand.slice(),played:!!m.played[p.seat],table:m.table.slice(),slots:C(m.slots),placed:C(m.placed),tok:p.speech.board,tf:!!(p.garageTiles&&p.garageTiles[4]&&p.garageTiles[4].flipped),units:{},bot:p.bot};
      m.table.forEach(id=>{ const gg=D.PERF.find(x=>x.id===id); pre.units[id]=units(p,gg); });
      if(a.play!=null){ const gg=D.PERF.find(x=>x.id===a.play); pre.units[a.play]=units(p,gg); }
      // M1 pasar solo si ya jugó un objetivo
      if(a.k==='pass'&&!pre.played) V('M1-pass-before-play',{seat:p.seat});
      // M2 solo una vez por Reunión
      if(a.play!=null&&pre.played) V('M2-played-twice',{seat:p.seat});
      // M3 se juega una carta de la mano
      if(a.play!=null&&!pre.hand.includes(a.play)) V('M3-play-not-in-hand',a);
      // M4 si juega y coloca el mismo turno, la ficha va en el objetivo jugado
      if(a.play!=null&&a.place!=null&&a.place!==a.play) V('M4-token-not-on-played',a);
      // M5 no repetir ficha en un mismo objetivo
      if(a.place!=null&&pre.placed[a.place]&&pre.placed[a.place].includes(p.seat)) V('M5-two-tokens-same-goal',a);
    }
    const MUT=process.env.MUT2||'';
    try{ E.apply(s,a); if(MUT==='pp'&&isM&&a.place!=null&&!s.players[pre.seat].bot) s.players[pre.seat].pp+=1; if(MUT==='tok'&&isM&&a.place!=null) s.players[pre.seat].speech.board++; }catch(e){ V('exception:'+e.message.slice(0,60),{k:a.k}); break; }
    log.push(a); st++;
    if(pre&&!pre.bot){ const p=s.players[pre.seat]; let exp=0;
      if(a.place!=null){
        const id=a.place; const gg=D.PERF.find(x=>x.id===id);
        const sl=(a.play===id)?gg.slots:pre.slots[id]; const mult=sl[0]; // icono libre de mayor número
        const u=pre.units[id]!=null?pre.units[id]:null;
        if(u!=null){ exp=gg.unit*Math.min(u,mult); const got=p.pp-pre.pp; if(got!==exp) V('M6-meeting-pp:goal'+id,{got,exp,u,mult}); }
        const left=(s.mtg.slots[id]||[]); if(left.length!==sl.length-1) V('M7-icon-consumed',{id,left:left.length,had:sl.length});
        const tf=!!(p.garageTiles&&p.garageTiles[4]&&p.garageTiles[4].flipped); const want=(tf&&!pre.tf)?pre.tok:pre.tok-1; if(p.speech.board!==want) V('M8-token-spend',{got:p.speech.board,want});
      } else if(p.pp!==pre.pp) V('M9-pp-without-token',{d:p.pp-pre.pp});
    }
    if(s.cycle>3||s.week>3) V('range',{c:s.cycle,w:s.week});
  }
  games++; steps+=st;
  if(!s.over){ V('did-not-end',{st}); return; } over++;
  // P1 determinismo: repetir desde el estado inicial con las mismas acciones debe dar el mismo estado final
  let r=C(init); try{ for(const a of log) E.apply(r,a); if(JSON.stringify(r)!==JSON.stringify(s)) V('P1-replay-differs',{g}); }catch(e){ V('P1-replay-throws:'+e.message.slice(0,40),{}); }
  // F1 final: la suma por jugador y el ganador (si hay) tiene el máximo
  if(s.final&&!solo){ const t=s.final.map(f=>f.total); const mx=Math.max(...t); if(s.winner!=null&&t[s.winner]!==mx) V('F1-winner-not-max',{t,w:s.winner}); }
  // F2 fin de partida: marcadores en 3.ª/2.ª posición (cuenta de pista 0..3)
  if(!s.fired&&!((s.cycle>=2&&s.week>=3)||(s.cycle>=3&&s.week>=2))) V('F2-ended-early',{c:s.cycle,w:s.week});
}
for(let g=0;g<G;g++) play(g);
console.log(JSON.stringify({games,over,steps}),'COV',JSON.stringify(cov));
console.log('VIOLATIONS2',JSON.stringify(viol,null,1));
