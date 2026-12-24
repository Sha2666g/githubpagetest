(function(root,f){if(typeof module==='object'&&module.exports)module.exports=f();else root.Engine=f()})(typeof self!=='undefined'?self:this,function(){
const START=[0,17,34,51],FINAL=73,SEG=new Set([0,7,17,24,34,41,51,58,12,29,46,63]),r6=()=>1+Math.floor(Math.random()*6);
const cur=G=>G.seats[G.turn];
function mk(seats,names){return{seats,names,turn:0,pcs:[0,1,2,3].map(()=>[-1,-1,-1,-1]),dice:[0,0],used:[true,true],bonus:[],dbl:0,wasDbl:false,phase:'roll',msg:'',winner:null}}
const snap=G=>JSON.parse(JSON.stringify(G));
function options(G){const o=[];G.used.forEach((u,i)=>{if(!u)o.push({sel:i,val:G.dice[i],idx:[i]})});
 (G.bonus||[]).forEach((v,k)=>o.push({sel:'b'+k,val:v,idx:[],bonus:k}));return o}
const optFor=(G,s)=>options(G).find(o=>o.sel===s)||null;
function legal(G,p,i,v){const g=G.pcs[p][i];if(g<0)return v===5;return g+v<=FINAL}
const anyLegal=(G,o)=>[0,1,2,3].some(i=>legal(G,cur(G),i,o.val));
const eligible=G=>[0,1,2,3].filter(i=>G.pcs[cur(G)][i]<=63);
const say=(G,ev,text)=>{G.msg=text;ev.push({t:'msg',text})};
const fin=(G,ev)=>{ev.push({t:'sync',state:snap(G)});return ev};
function killAt(G,p,cell){const out=[];if(SEG.has(cell))return out;
 G.seats.forEach(q=>{if(q===p)return;G.pcs[q].forEach((g,i)=>{if(g>=0&&g<=63&&(START[q]+g)%68===cell){G.pcs[q][i]=-1;out.push([q,i])}})});return out}
function endTurn(G,ev){G.turn=(G.turn+1)%G.seats.length;G.bonus=[];G.dbl=0;G.wasDbl=false;G.phase='roll';G.used=[true,true];say(G,ev,'')}
function endMove(G,ev){if(G.phase==='over')return;
 if(G.wasDbl&&G.dbl<3){G.phase='roll';G.used=[true,true];say(G,ev,(G.msg?G.msg+' ':'')+'Dobles: tira otra vez.')}else endTurn(G,ev)}
function autoExit(G,ev){const p=cur(G);
 for(;;){const j=G.pcs[p].findIndex(g=>g<0);if(j<0)return;
  const d=G.dice,k=[0,1].find(i=>!G.used[i]&&d[i]===5);let idx=null;
  if(k!==undefined)idx=[k];else if(!G.used[0]&&!G.used[1]&&d[0]+d[1]===5)idx=[0,1];
  if(!idx)return;
  idx.forEach(i=>G.used[i]=true);ev.push({t:'used',idx});
  say(G,ev,idx.length>1?'¡Los dos dados suman 5! Salió una ficha de la cárcel.':'¡Salió una ficha de la cárcel!');
  G.pcs[p][j]=0;ev.push({t:'move',p,i:j,to:0})}}
function doRoll(G,dice){if(G.phase!=='roll')return null;const ev=[];
 const d=dice||[r6(),r6()];G.dice=d;G.used=[false,false];G.wasDbl=d[0]===d[1];G.dbl=G.wasDbl?G.dbl+1:0;ev.push({t:'dice',dice:d});
 if(G.wasDbl&&G.dbl===3){
  if(!eligible(G).length){say(G,ev,'Tres dobles, pero no tienes ficha para la vuelta.');ev.push({t:'pause',ms:1100});endTurn(G,ev)}
  else{G.phase='lap';say(G,ev,'¡Tres dobles! Toca la ficha que dará la vuelta completa y barrerá a los rivales.')}
  return fin(G,ev)}
 G.phase='move';say(G,ev,G.wasDbl?'¡Dobles! Mueve y luego tiras otra vez.':'Toca el número sobre la ficha que quieres mover.');
 autoExit(G,ev);
 const l=options(G).filter(o=>anyLegal(G,o)),done=G.used[0]&&G.used[1];
 if(!l.length){if(!done)say(G,ev,'Sin movimientos posibles.');ev.push({t:'pause',ms:done?500:1000});endMove(G,ev)}
 return fin(G,ev)}
function doChoose(G,i,sel){const p=cur(G);if(G.phase!=='move'||!(i>=0&&i<4))return null;
 const opt=optFor(G,sel);if(!opt||!legal(G,p,i,opt.val))return null;const ev=[];
 opt.idx.forEach(k=>G.used[k]=true);if(opt.bonus!==undefined)G.bonus.splice(opt.bonus,1);ev.push({t:'used',idx:opt.idx});say(G,ev,'');
 const g=G.pcs[p][i],ng=g<0?0:g+opt.val;G.pcs[p][i]=ng;ev.push({t:'move',p,i,to:ng});
 if(ng<=63){const k=killAt(G,p,(START[p]+ng)%68);
  if(k.length){k.forEach(([q,j])=>ev.push({t:'kill',q,i:j}));G.bonus.push(15);say(G,ev,`¡Capturaste ${k.length} ficha${k.length>1?'s':''}! Ganas 15 pasos de bonus con cualquier ficha.`);ev.push({t:'pause',ms:650})}}
 if(ng===FINAL){G.bonus.push(10);say(G,ev,'¡Una ficha llegó al centro! Ganas 10 pasos de bonus con cualquier ficha.')}
 if(G.pcs[p].every(x=>x===FINAL)){G.phase='over';G.winner=p;say(G,ev,`🏆 ¡Ganó ${G.names[p]}!`);return fin(G,ev)}
 const l=options(G).filter(o=>anyLegal(G,o));
 if(!l.length){ev.push({t:'pause',ms:700});endMove(G,ev)}else if(!G.msg)say(G,ev,'Toca el número sobre otra ficha para usar lo que te queda.');
 return fin(G,ev)}
function doLap(G,i){const p=cur(G);if(G.phase!=='lap'||!(i>=0&&i<4)||G.pcs[p][i]>63)return null;const ev=[];
 if(G.pcs[p][i]<0){G.pcs[p][i]=0;ev.push({t:'move',p,i,to:0})}
 const c=(START[p]+G.pcs[p][i])%68,kills=[];
 for(let k=1;k<=68;k++)killAt(G,p,(c+k)%68).forEach(([q,j])=>kills.push({k,q,i:j}));
 ev.push({t:'lap',p,i,kills});say(G,ev,`¡Vuelta completa! ${kills.length} ficha${kills.length===1?'':'s'} rival${kills.length===1?'':'es'} a la cárcel.`);
 ev.push({t:'pause',ms:900});G.dbl=0;G.wasDbl=false;endTurn(G,ev);return fin(G,ev)}
return{START,FINAL,SEG,mk,snap,cur,options,optFor,legal,anyLegal,eligible,doRoll,doChoose,doLap}});
