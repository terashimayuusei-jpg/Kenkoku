const L=require('../logic.js');
function run(q,strat){const G=L.newGame();G.money=80+q;let n={};
 const sc=()=>L.clamp(q+Math.random()*24-12,0,100);
 while(!G.over){L.tick(G,.5);const at=G.ev.find(e=>e.k=='attack');G.ev=[];
  if(G.act){if(!G.act.done&&G.act.el>=G.act.dur-4){G.act.push=.6;L.resolve(G)}if(G.act.el>=G.act.dur)G.act=null;continue}
  let a;if(at)a=L.attackAction(G,at.n);else{ if(G.t%4>1)continue;
   let all=G.tiles.flatMap((_,i)=>L.actionsFor(G,i)).filter(a=>a.ok&&a.kind!='move');if(!all.length)continue;
   const v=a=>{const nn=G.nations[a.nation];const r=Math.random()*3;let s=0;
    if(a.kind=='found')s=5+(G.tiles[a.tile].ter=='gold'?8:0)+G.tiles[a.tile].prog/20;if(a.kind=='grow')s=4+(L.tileIncome(G,a.tile)>15?4:0);
    if(a.kind=='save')s=nn.crisis?9:nn.p.bond<4?7:2;if(a.kind=='lure')s=nn.p.mil>4?5:2;
    if(a.kind=='ruin')s=nn.foe&&q/10+.9+G.castle*.3>=nn.p.mil*.6+nn.p.mood*.4+2?14:-9;
    if(strat=='build'&&!['found','grow'].includes(a.kind))s=-1;if(strat=='rand')s=0;return s+r-(a.dur>15?2:0)};
   a=all.map(a=>[v(a),a]).sort((x,y)=>y[0]-x[0])[0][1]}
  n[a.kind]=(n[a.kind]||0)+1;L.begin(G,a,sc())}
 return {m:G.money,t:G.t,n,c:G.castle,s:G.stat}}
for(const q of [25,50,70,90])for(const s of ['mix','build','rand']){const R=Array.from({length:60},()=>run(q,s));const m=R.map(r=>r.m).sort((a,b)=>a-b);console.log(q,s,'med',m[30],'min',m[0],'max',m[59],JSON.stringify(R[0].n),'castle',R[0].c,JSON.stringify(R[0].s),R[0].t)}
