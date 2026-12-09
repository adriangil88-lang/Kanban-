const E=require('./engine.js'),C=require('./engine_core.js');
const V=[{delayed:true},{planner:true,expert:true},{nice:true},{expansion:false},{special:false}];
V.forEach((v,i)=>{for(let k=0;k<3;k++){const s=E.setup(Object.assign({players:2+k,seed:100+i*7+k},v));let n=0;
 try{while(!s.over&&n<20000){const L=E.legal(s);if(!L.length){console.log('STUCK',JSON.stringify(v),s.phase,JSON.stringify(s.pending));break;}E.apply(s,L[C.ri(s,L.length)]);n++;}}catch(e){console.log('EXC',JSON.stringify(v),e.stack.split('\n').slice(0,3).join('|'));break;}
 console.log(JSON.stringify(v),k+2,s.over,n);}});
