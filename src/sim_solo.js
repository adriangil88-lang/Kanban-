const E=require('./engine.js'),C=require('./engine_core.js');
function play(seed,diff){
  const s=E.setup({solo:true,seed,soloDiff:diff}); if(process.env.RICH) s.players[0].pp=+process.env.RICH;
  let steps=0;
  while(!s.over && steps<30000){
    const L=E.legal(s);
    if(!L.length){ return {err:'no legal',phase:s.phase,pending:s.pending&&s.pending.type,cur:s.cur,steps,day:s.day}; }
    // prefer 'end' sometimes to progress; random otherwise
    const a=L[C.ri(s,L.length)];
    E.apply(s,a); steps++;
  }
  return {over:s.over,steps,day:s.day,week:s.week,cycle:s.cycle,fired:s.fired,rank:s.soloRank,tot:s.final&&s.final.map(f=>f.total),diff:s.solo.diff,lost:s.solo.lost};
}
for(let i=1;i<=+(process.argv[2]||6);i++){ try{ console.log(JSON.stringify(play(i,process.argv[3]?JSON.parse(process.argv[3]):undefined))); }catch(e){ console.log('EXC',e.stack.split('\n').slice(0,5).join(' | ')); } }
