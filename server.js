'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const E=require('./public/engine.js');
const PORT=process.env.PORT||3000,ROOT=path.join(__dirname,'public');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.webp':'image/webp','.css':'text/css; charset=utf-8'};
const server=http.createServer((req,res)=>{
 let u;try{u=decodeURIComponent(req.url.split('?')[0])}catch(e){res.writeHead(400);return res.end()}
 if(u==='/')u='/index.html';
 const f=path.join(ROOT,path.normalize(u));
 if(f!==ROOT&&!f.startsWith(ROOT+path.sep)){res.writeHead(403);return res.end('Prohibido')}
 fs.readFile(f,(e,b)=>{if(e){res.writeHead(404);return res.end('No encontrado')}
  res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(b)})});
/* ---- WebSocket mínimo (sin dependencias) ---- */
const conns=new Set();
class Conn{constructor(s){this.user=null;this.fails=0;this.s=s;this.buf=Buffer.alloc(0);this.open=true;this.frag=null;this.room=null;this.pl=null;
 s.on('data',d=>{this.buf=Buffer.concat([this.buf,d]);this.parse()});s.on('close',()=>this.end());s.on('error',()=>this.end());s.setNoDelay(true);conns.add(this)}
 parse(){for(;;){const b=this.buf;if(b.length<2)return;const fin=b[0]&128,op=b[0]&15,masked=b[1]&128;let len=b[1]&127,off=2;
  if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);off=4}else if(len===127){if(b.length<10)return;len=Number(b.readBigUInt64BE(2));off=10}
  if(len>1e6){this.s.destroy();return}
  const need=off+(masked?4:0)+len;if(b.length<need)return;
  let p=b.subarray(off+(masked?4:0),need);if(masked){const m=b.subarray(off,off+4);p=Buffer.from(p);for(let i=0;i<p.length;i++)p[i]^=m[i&3]}
  this.buf=b.subarray(need);
  if(op===8){this.close();return}
  if(op===9)this.frame(10,p);
  else if(op===1||op===0){this.frag=op===1?[p]:[...(this.frag||[]),p];
   if(fin){const t=Buffer.concat(this.frag).toString('utf8');this.frag=null;try{onMsg(this,JSON.parse(t))}catch(e){}}}}}
 frame(op,p){if(!this.open)return;const n=p.length;let h;
  if(n<126)h=Buffer.from([128|op,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=128|op;h[1]=126;h.writeUInt16BE(n,2)}
  else{h=Buffer.alloc(10);h[0]=128|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}
  this.s.write(Buffer.concat([h,p]))}
 send(o){this.frame(1,Buffer.from(JSON.stringify(o)))}
 close(){if(this.open){this.frame(8,Buffer.alloc(0));this.s.end()}this.end()}
 end(){if(!this.open)return;this.open=false;conns.delete(this);
  const pl=this.pl,r=this.room;if(pl&&pl.conn===this){pl.conn=null;lobby(r)}}}
server.on('upgrade',(req,socket)=>{const key=req.headers['sec-websocket-key'];
 if(!key||String(req.headers.upgrade).toLowerCase()!=='websocket'){socket.destroy();return}
 const acc=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+acc+'\r\n\r\n');
 new Conn(socket)});
setInterval(()=>conns.forEach(c=>c.frame(9,Buffer.alloc(0))),25000);
/* ---- usuarios y estadísticas ---- */
// Para cambiar usuarios/contraseñas sin tocar el código: variable de entorno PARQUES_USERS="usuario:clave,otro:clave"
const USERS=process.env.PARQUES_USERS?Object.fromEntries(process.env.PARQUES_USERS.split(',').map(s=>s.trim().split(':'))):
 {yarollorena:'cyro',dairopayares:'cyro',dairopayares2:'cyro',dairopayares3:'cyro'};
const DATA=process.env.DATA_DIR||path.join(__dirname,'data'),SF=path.join(DATA,'stats.json');
// Respaldo opcional gratis (Upstash Redis): en Render gratis el disco se borra al reiniciar, y así las estadísticas no se pierden.
const KV_URL=process.env.UPSTASH_REDIS_REST_URL,KV_TOKEN=process.env.UPSTASH_REDIS_REST_TOKEN,KV_KEY='parques-stats';
async function kv(cmd){const r=await fetch(KV_URL,{method:'POST',headers:{Authorization:'Bearer '+KV_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(cmd)});return (await r.json()).result}
let stats={};
function fixStats(){Object.keys(USERS).forEach(u=>{
 if(!stats[u]||typeof stats[u]!=='object')stats[u]={wins:0,losses:0};
 if(!Number.isFinite(stats[u].wins))stats[u].wins=0;
 if(!Number.isFinite(stats[u].losses))stats[u].losses=0;
 if(typeof stats[u].displayName!=='string')stats[u].displayName='';
})}
async function loadStats(){
 try{stats=JSON.parse(fs.readFileSync(SF,'utf8'))}catch(e){}
 if(KV_URL&&KV_TOKEN){try{const v=await kv(['GET',KV_KEY]);if(v)stats=JSON.parse(v);console.log('Estadísticas cargadas desde Upstash')}catch(e){console.log('No pude leer Upstash:',e.message)}}
 fixStats()}
function saveStats(){try{fs.mkdirSync(DATA,{recursive:true});fs.writeFileSync(SF,JSON.stringify(stats))}catch(e){}
 if(KV_URL&&KV_TOKEN)kv(['SET',KV_KEY,JSON.stringify(stats)]).catch(e=>console.log('No pude guardar en Upstash:',e.message))}
const displayName=u=>(stats[u]&&stats[u].displayName)||u;
const rows=()=>Object.keys(USERS).map(u=>({user:displayName(u),wins:stats[u].wins,losses:stats[u].losses})).sort((a,b)=>b.wins-a.wins||a.losses-b.losses||a.user.localeCompare(b.user));
const sessions=new Map();
const sameStr=(a,b)=>{const x=crypto.createHash('sha256').update(String(a)).digest(),y=crypto.createHash('sha256').update(String(b)).digest();return crypto.timingSafeEqual(x,y)};
function logged(c,u,token){c.user=u;c.send({t:'logged',user:u,displayName:displayName(u),token,rows:rows()})}
function recordResult(r){if(r.rec||!r.G||r.G.phase!=='over')return;r.rec=true;
 r.players.forEach(p=>{if(!p.user||!stats[p.user])return;if(p.color===r.G.winner)stats[p.user].wins++;else stats[p.user].losses++});
 saveStats();conns.forEach(k=>k.user&&k.send({t:'stats',rows:rows()}))}
/* ---- salas ---- */
const rooms=new Map();
function newCode(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ';let c;do{c=[0,1,2,3].map(()=>A[Math.random()*A.length|0]).join('')}while(rooms.has(c));return c}
const players=r=>r.players.map(p=>({id:p.id,name:p.name,user:p.user,color:p.color,avatar:p.avatar||0,host:p.host,on:!!p.conn}));
function lobby(r){if(!r)return;r.t=Date.now();r.players.forEach(p=>p.conn&&p.conn.send({t:'lobby',code:r.code,players:players(r)}))}
const bc=(r,m)=>{r.t=Date.now();r.players.forEach(p=>p.conn&&p.conn.send(m))};
function addPlayer(c,room,m,host){const used=room.players.map(p=>p.color);
 let col=[0,1,2,3].includes(m.color)?m.color:0;if(used.includes(col))col=[0,1,2,3].find(x=>!used.includes(x));
 const p={id:crypto.randomBytes(8).toString('hex'),name:displayName(c.user),user:c.user,color:col,avatar:[0,1,2].includes(m.avatar)?m.avatar:0,host,conn:c};
 room.players.push(p);c.room=room;c.pl=p;c.send({t:'joined',code:room.code,id:p.id});lobby(room)}
function onMsg(c,m){const r=c.room,pl=c.pl;
 if(m.t==='login'){const u=String(m.user||'').trim().toLowerCase();
  if(Object.prototype.hasOwnProperty.call(USERS,u)&&sameStr(USERS[u],m.pass||'')){const token=crypto.randomBytes(16).toString('hex');sessions.set(token,u);return logged(c,u,token)}
  if(++c.fails>5){c.close();return}return c.send({t:'autherr',text:'Usuario o contraseña incorrectos.'})}
 if(m.t==='resume'){const u=sessions.get(String(m.token||''));if(u)return logged(c,u,m.token);return c.send({t:'autherr',text:'Tu sesión venció, entra de nuevo.',expired:1})}
 if(m.t==='logout'){sessions.delete(String(m.token||''));c.user=null;return}
 if(m.t==='setname'){
  if(!c.user||!stats[c.user])return c.send({t:'profileerr',text:'Inicia sesión de nuevo.'});
  const name=String(m.name||'').trim().replace(/\s+/g,' ');
  if(name.length<2||name.length>20||!/[\p{L}\p{N}]/u.test(name))return c.send({t:'profileerr',text:'El nombre debe tener entre 2 y 20 caracteres.'});
  stats[c.user].displayName=name;saveStats();
  if(c.pl){c.pl.name=name;if(c.room&&c.room.G){c.room.G.names[c.pl.color]=name;bc(c.room,{t:'renamed',color:c.pl.color,name})}else if(c.room)lobby(c.room)}
  c.send({t:'nameok',displayName:name,rows:rows()});
  conns.forEach(k=>k.user&&k.send({t:'stats',rows:rows()}));
  return;
 }
 if((m.t==='create'||m.t==='join')&&!c.user)return c.send({t:'autherr',text:'Inicia sesión primero.',expired:1});
 switch(m.t){
 case'create':{if(rooms.size>500)return;const room={code:newCode(),players:[],G:null,t:Date.now()};rooms.set(room.code,room);addPlayer(c,room,m,true);break}
 case'join':{const room=rooms.get(String(m.code||'').toUpperCase());
  if(!room)return c.send({t:'err',text:'Sala no encontrada.',fatal:1});
  if(room.G)return c.send({t:'err',text:'Esa partida ya empezó.',fatal:1});
  if(room.players.length>=4)return c.send({t:'err',text:'La sala está llena.',fatal:1});
  if(room.players.some(x=>x.user===c.user))return c.send({t:'err',text:'Ya estás en esa sala desde otra pestaña.',fatal:1});
  addPlayer(c,room,m,false);break}
 case'rejoin':{const room=rooms.get(m.code),p=room&&room.players.find(x=>x.id===m.id);
  if(!p)return c.send({t:'err',text:'Esa sala ya no existe.',fatal:1});
  p.conn=c;c.user=p.user;c.room=room;c.pl=p;c.send({t:'joined',code:room.code,id:p.id});lobby(room);
  if(room.G)c.send({t:'start',state:E.snap(room.G)});break}
 case'chat':{if(!r||!r.G||!pl)return;
  const msg=String(m.text||'').trim().slice(0,180);if(!msg)return;
  const now=Date.now();if(now-(pl.lastChat||0)<600)return;pl.lastChat=now;
  bc(r,{t:'chat',id:pl.id,name:pl.name,color:pl.color,avatar:pl.avatar||0,text:msg});break}
 case'color':{if(!r||r.G||!pl)return;const k=m.color;
  if(![0,1,2,3].includes(k)||r.players.some(p=>p.color===k&&p!==pl))return;pl.color=k;lobby(r);break}
 case'start':{if(!r||r.G||!pl||!pl.host||r.players.length<2)return;
  const names={};r.players.forEach(p=>names[p.color]=p.name);
  r.G=E.mk(r.players.map(p=>p.color),names);bc(r,{t:'start',state:E.snap(r.G)});break}
 case'roll':case'choose':case'lap':{if(!r||!r.G||!pl||E.cur(r.G)!==pl.color)return;
  const ev=m.t==='roll'?E.doRoll(r.G):m.t==='choose'?E.doChoose(r.G,m.i|0,m.sel):E.doLap(r.G,m.i|0);
  if(!ev)return c.send({t:'err',text:'Jugada no válida.'});bc(r,{t:'ev',events:ev});recordResult(r);break}}}
setInterval(()=>{const now=Date.now();rooms.forEach((r,k)=>{if(now-r.t>6*3600e3||(!r.players.some(p=>p.conn)&&now-r.t>30*60e3))rooms.delete(k)})},60000);
loadStats().then(()=>server.listen(PORT,()=>console.log('Parqués en http://localhost:'+PORT)));
