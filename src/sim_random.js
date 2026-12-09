const E=require('./engine.js'),C=require('./engine_core.js');
function play(seed,n){
  const s=E.setup({players:n,seed});
  let steps=0;
  while(!s.over && steps<20000){
    const L=E.legal(s);
    if(!L.length){ return {err:'no legal',phase:s.phase,pending:s.pending,cur:s.cur,steps}; }
    const a=L[C.ri(s,L.length)];
    E.apply(s,a); steps++;
  }
  return {over:s.over,steps,day:s.day,final:s.final&&s.final.map(f=>f.total)};
}
for(let i=1;i<=5;i++){ try{ console.log(JSON.stringify(play(i,2+(i%3)))); }catch(e){ console.log('EXC',e.stack.split('\n').slice(0,4).join(' | ')); } }
