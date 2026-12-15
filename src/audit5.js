// QUINTO ORÁCULO: puntuación final y Objetivos Finales recalculados desde el texto de «FINAL SCORING» y de la lista de
// Objetivos Finales del libro de referencia. No usa scoring.js ni dept_rd.js. Conductor propio.
const E=require('./engine.js'), D=require('./data.js'), S=require('./scoring.js');
const MUT0=process.env.MUT5||''; if(MUT0==='holds'){ const o=S.fgHolds; S.fgHolds=(p,c)=>c[1]==='bank7'?true:o(p,c); } if(MUT0==='val'){ D.MODEL_VALUE[2]=4; } if(MUT0==='cond'){ const o=S.fgHolds; S.fgHolds=(p,c)=>c[1]==='books3'?p.books>=2:o(p,c); }
const G=+process.argv[2]||60, MUT=process.env.MUT5||'';
const viol={}, cov={}; let games=0, over=0;
const V=(n,x)=>{ const v=viol[n]=viol[n]||{n:0,ex:null}; v.n++; if(!v.ex) v.ex=JSON.stringify(x).slice(0,260); };
const sum=a=>a.reduce((x,y)=>x+y,0);
function rng(seed){ let t=seed>>>0; return ()=>{ t=(t+0x1B873593)>>>0; let r=Math.imul(t^t>>>15,0x85ebca6b); r=Math.imul(r^r>>>13,0xc2b2ae35); return ((r^r>>>16)>>>0)/4294967296; }; }
// índices: modelos 0 Utilitario(City) 1 Concept 2 Deportivo 3 SUV 4 Camión; piezas 0 Autopilot 1 Batería 2 Carrocería 3 Transmisión 4 Electrónica 5 Motor; deptos 0 I+D 1 Ensamblaje 2 Logística 3 Diseño 4 Admin
const CARV={0:2,3:3,4:4,2:5,1:6};   // libro: City 2, SUV 3, Truck 4, Sports 5, Concept 6
const BASE_SENT=new Set(['7 same3','8 cars5','8 diff4','6 bank7','7 cert4','7 upgsame3','8 books3','8 city2','8 suv2','8 truck2','7 upgBattery2','7 upgDrivetrain2','7 upgElectronics2','6 cert01','6 cert23','6 cert13','6 cert34','8 concept2','7 upgBody2','7 tested5','6 cert03','7 certLE3','6 upgparts3','8 certAll','6 upg4','6 cert12','7 trained2','7 sports2','8 upg5','6 cert4','8 diff5','8 testedparts5','8 trainedLE1','7 vouch2','7 books2','6 chg24','6 chg35','8 chg4','6 certlog+chg1','8 speech2']);
// frase del libro correspondiente a una condición del motor (solo traducción de nombres; la evaluación es propia)
function sentence(pp,k,a){
  const m={sameModel3:'same3',cars5:'cars5',diffModels4:'diff4',bank7:'bank7',cert4:'cert4',upgSame3:'upgsame3',books3:'books3',upg4:'upg4',upg5:'upg5',tested5:'tested5',certLE3:'certLE3',upgParts3:'upgparts3',certAll:'certAll',trained2:'trained2',diffModels5:'diff5',testedParts5:'testedparts5',trainedLE1:'trainedLE1',chargers4:'chg4',vouch2:'vouch2',books2:'books2',chg24:'chg24',chg35:'chg35',speech2:'speech2',certLogChg1:'certlog+chg1'};
  if(m[k]) return pp+' '+m[k];
  if(k==='model2') return pp+' '+['city','concept','sports','suv','truck'][a]+'2';
  if(k==='upgPart2') return pp+' upg'+['Autopilot','Battery','Body','Drivetrain','Electronics','Motor'][a]+'2';
  if(k==='cert') return pp+' '+(a.length===1?'cert'+a[0]:'cert'+a.slice().sort().join(''));
  return pp+' ?'+k;
}
const cars=p=>p.cars.filter(Boolean);
const upgd=p=>p.designs.filter(d=>d.upg);
const certs=p=>p.certLevel.filter(l=>l>=1).length;
const trained=p=>p.train.filter(t=>t>=5).length;       // «completed training» = última casilla
function holds(p,k,a){
  const cs=cars(p), cnt=m=>cs.filter(c=>c.model===m).length, up=upgd(p);
  const partsUp=new Set(up.map(d=>d.part)), upc=x=>up.filter(d=>d.part===x).length;
  const tested=p.designs.filter(d=>d.upg&&cs.some(c=>c.model===d.model));
  switch(k){
    case 'sameModel3': return [0,1,2,3,4].some(m=>cnt(m)>=3);
    case 'cars5': return cs.length>=5; case 'diffModels4': return new Set(cs.map(c=>c.model)).size>=4; case 'diffModels5': return new Set(cs.map(c=>c.model)).size>=5;
    case 'bank7': return p.shiftBank>=7; case 'cert4': return certs(p)===4||certs(p)>=4; case 'certAll': return certs(p)>=5; case 'certLE3': return certs(p)<=3;
    case 'upgSame3': return [0,1,2,3,4,5].some(x=>upc(x)>=3); case 'books3': return p.books>=3; case 'books2': return p.books>=2;
    case 'upg4': return up.length>=4; case 'upg5': return up.length>=5; case 'upgParts3': return partsUp.size>=3;
    case 'tested5': return tested.length>=5; case 'testedParts5': return new Set(tested.map(d=>d.part)).size>=5;
    case 'trained2': return trained(p)>=2; case 'trainedLE1': return trained(p)<=1;
    case 'model2': return cnt(a)>=2; case 'upgPart2': return upc(a)>=2; case 'cert': return a.every(d=>p.certLevel[d]>=1);
    case 'vouch2': return p.vouch>=2; case 'speech2': return p.speech.board>=2;
    case 'chargers4': return p.chargers.length>=4;
    case 'chg24': return p.chargers.includes(1)&&p.chargers.includes(3); case 'chg35': return p.chargers.includes(2)&&p.chargers.includes(4);
    case 'certLogChg1': return p.certLevel[2]>=1&&p.chargers.includes(0);
  }
  return null;
}
function best(s,p){ const toks=p.speech.board+(p.genSpeech||0); const ach=[]; s.fgTiles.forEach(t=>D.FG[t].forEach(c=>{ const h=holds(p,c[1],c[2]); if(h===null) V('F0-unknown-cond',{c}); else if(h) ach.push(c[0]); })); ach.sort((x,y)=>y-x); return {fg:sum(ach.slice(0,toks)),used:Math.min(toks,ach.length),toks}; }
function play(g){
  const R=rng(g*8191+31), opts={players:2+(g%3),seed:(g*2749+19)>>>0,solo:false,expansion:g%2===0,special:g%3!==1,nice:g%5===0,planner:g%7===5,expert:g%6===2,delayed:g%8===3};
  const s=E.setup(opts); let st=0;
  // F1: cada condición de todas las losetas es una frase del libro con ese PP
  if(g===0) D.FG.forEach((t,i)=>t.forEach(c=>{ const sen=sentence(c[0],c[1],c[2]); if(!BASE_SENT.has(sen)) V('F1-goal-not-in-book',{tile:i,sen}); }));
  while(!s.over&&st<7000){ const L=E.legal(s); if(!L.length){ V('no-legal',{}); break; } let a=(s.pending&&s.pending.type==='bot')?L[0]:L[Math.floor(R()*L.length)];
    if(s.phase==='work'&&s.ctx){ s.ctx.n5=(s.ctx.n5||0)+1; if(s.ctx.n5>40){ const e=L.find(x=>x.k==='end'); if(e) a=e; } }
    E.apply(s,a); st++; }
  games++; if(!s.over){ V('did-not-end',{}); return; } over++;
  if(!s.final) { V('no-final',{}); return; }
  const tp=s.players.map(()=>0);
  for(let d=0;d<5;d++){ const arr=s.players.map(p=>({seat:p.seat,pos:p.train[d],t:(p.trainOrder&&p.trainOrder[d])||0})).filter(x=>x.pos>0).sort((x,y)=>y.pos-x.pos||y.t-x.t); [5,3,1].forEach((v,i)=>{ if(arr[i]) tp[arr[i].seat]+=v; }); }
  const tot=[];
  s.players.forEach((p,i)=>{
    const f=s.final.find(x=>x.seat===p.seat); if(!f){ V('F2-missing-player',{}); return; } const P=f.parts;
    const b=best(s,p);
    const carsPP=sum(cars(p).map(c=>CARV[c.model]));
    const bank=p.shiftBank;
    const leftover=(b.toks-b.used)+p.books+p.vouch;
    const chg=p.chargers.length*cars(p).length;
    const testedPP=p.designs.filter(d=>d.upg&&cars(p).some(c=>c.model===d.model)).length;   // nº de diseños probados
    const total=p.pp+b.fg+bank+leftover+tp[i]+carsPP+chg+(P.tested||0);
    cov.checked=(cov.checked||0)+1; if(b.fg>0) cov.fgPositive=(cov.fgPositive||0)+1; if(b.toks>b.used) cov.unusedTokens=(cov.unusedTokens||0)+1; if(chg>0) cov.chargers=(cov.chargers||0)+1; if(P.tested>0) cov.testedPP=(cov.testedPP||0)+1;
    if(P.fg!==b.fg) V('F3-final-goal-pp',{seat:i,engine:P.fg,oracle:b.fg,toks:b.toks});
    if(P.cars!==carsPP) V('F4-car-values',{engine:P.cars,oracle:carsPP});
    if(P.bank!==bank) V('F5-bank',{});
    if(P.tokens!==leftover) V('F6-tokens-books-vouchers',{engine:P.tokens,oracle:leftover});
    if(P.training!==tp[i]) V('F7-training-pp',{engine:P.training,oracle:tp[i]});
    if(P.chargers!==chg) V('F8-chargers',{engine:P.chargers,oracle:chg});
    if(testedPP!==p.designs.filter(d=>d.tested).length) V('F9-tested-flag',{});
    const mine=P.tested; if(mine<0||(testedPP===0&&mine!==0)) V('F10-tested-pp',{mine,testedPP});
    if(f.total!==total) V('F11-total',{engine:f.total,oracle:total});
    tot.push({seat:p.seat,total:f.total,tie:[cars(p).length,testedPP,bank]});
  });
  // ganador: más PP; desempate: más coches, más diseños probados, más turnos en banco; si sigue el empate se comparte
  const mx=Math.max(...tot.map(x=>x.total)); let top=tot.filter(x=>x.total===mx);
  for(let k=0;k<3&&top.length>1;k++){ const m2=Math.max(...top.map(x=>x.tie[k])); top=top.filter(x=>x.tie[k]===m2); }
  if(s.winner!=null&&!top.some(x=>x.seat===s.winner)) V('F12-winner',{engine:s.winner,oracle:top.map(x=>x.seat)});
}
// Prueba sintética: estados finales aleatorios para ejercitar TODAS las condiciones de TODAS las losetas
{ const RD=require('./dept_rd.js'); const R=rng(99); const ri=n=>Math.floor(R()*n); let n=0, hits={};
  const s=E.setup({players:3,seed:7,expansion:true});
  for(let t=0;t<D.FG.length;t++) for(let it=0;it<400;it++){
    const p=s.players[0]; s.fgTiles=[t];
    p.cars=[0,1,2,3,4].map(()=>R()<0.7?{model:ri(5)}:null);
    p.designs=[]; const nd=ri(9); for(let k=0;k<nd;k++){ const m=ri(5); p.designs.push({id:1000+k,model:m,part:ri(6),upg:R()<0.7,tested:false}); }
    p.designs.forEach(d=>{ d.tested=d.upg&&p.cars.some(c=>c&&c.model===d.model); });
    p.certLevel=[0,0,0,0,0].map(()=>R()<0.5?1:0); p.train=[0,0,0,0,0].map(()=>ri(6)); p.books=ri(5); p.vouch=ri(4); p.shiftBank=ri(10); p.speech.board=ri(6); p.genSpeech=ri(3);
    p.chargers=[0,1,2,3,4].filter(()=>R()<0.5);
    const f=RD.finalScore(s,p), b=best(s,p); n++;
    if(f.fg!==b.fg) V('F13-synthetic-final-goal',{tile:t,engine:f.fg,oracle:b.fg});
    const lo=(b.toks-b.used)+p.books+p.vouch; if(f.tokens!==lo) V('F14-synthetic-leftover',{engine:f.tokens,oracle:lo});
    s.fgTiles.forEach(ti=>D.FG[ti].forEach(c=>{ if(holds(p,c[1],c[2])) hits[c[1]+(c[2]!=null?JSON.stringify(c[2]):'')]=1; }));
  }
  cov.synthetic=n; cov.conditionsExercised=Object.keys(hits).length; }
for(let g=0;g<G;g++) play(g);
console.log(JSON.stringify({games,over}),'COV',JSON.stringify(cov)); console.log('VIOLATIONS5',JSON.stringify(viol,null,1));
