const E=require('./engine.js'),C=require('./engine_core.js');
const s=E.setup({players:3,seed:3});let n=0;
while(!s.over&&n<20000){const L=E.legal(s);const a=L[C.ri(s,L.length)];E.apply(s,a);n++;}
console.log(JSON.stringify(s.final.map(f=>({t:f.total,p:f.parts}))));
console.log(s.players.map(p=>({pp:p.pp,bank:p.shiftBank,books:p.books,v:p.vouch,sp:p.speech,gs:p.genSpeech,cars:p.cars.filter(Boolean).length})));
console.log('days',s.day,'cycle',s.cycle,'week',s.week);
