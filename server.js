'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const E=require('./public/engine.js');
const PORT=process.env.PORT||3000,ROOT=path.join(__dirname,'public');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.css':'text/css; charset=utf-8'};
const server=http.createServer((req,res)=>{
 let u;try{u=decodeURIComponent(req.url.split('?')[0])}catch(e){res.writeHead(400);return res.end()}
 if(u==='/')u='/index.html';
 const f=path.join(ROOT,path.normalize(u));
 if(f!==ROOT&&!f.startsWith(ROOT+path.sep)){res.writeHead(403);return res.end('Prohibido')}
 fs.readFile(f,(e,b)=>{if(e){res.writeHead(404);return res.end('No encontrado')}
  res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(b)})});
/* ---- WebSocket mínimo (sin dependencias) ---- */
const conns=new Set();
class Conn{constructor(s){this.s=s;this.buf=Buffer.alloc(0);this.open=true;this.frag=null;this.room=null;this.pl=null;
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
/* ---- salas ---- */
const rooms=new Map();
function newCode(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ';let c;do{c=[0,1,2,3].map(()=>A[Math.random()*A.length|0]).join('')}while(rooms.has(c));return c}
const players=r=>r.players.map(p=>({id:p.id,name:p.name,color:p.color,host:p.host,on:!!p.conn}));
function lobby(r){if(!r)return;r.t=Date.now();r.players.forEach(p=>p.conn&&p.conn.send({t:'lobby',code:r.code,players:players(r)}))}
const bc=(r,m)=>{r.t=Date.now();r.players.forEach(p=>p.conn&&p.conn.send(m))};
function addPlayer(c,room,m,host){const used=room.players.map(p=>p.color);
 let col=[0,1,2,3].includes(m.color)?m.color:0;if(used.includes(col))col=[0,1,2,3].find(x=>!used.includes(x));
 const p={id:crypto.randomBytes(8).toString('hex'),name:String(m.name||'Jugador').slice(0,14),color:col,host,conn:c};
 room.players.push(p);c.room=room;c.pl=p;c.send({t:'joined',code:room.code,id:p.id});lobby(room)}
function onMsg(c,m){const r=c.room,pl=c.pl;
 switch(m.t){
 case'create':{if(rooms.size>500)return;const room={code:newCode(),players:[],G:null,t:Date.now()};rooms.set(room.code,room);addPlayer(c,room,m,true);break}
 case'join':{const room=rooms.get(String(m.code||'').toUpperCase());
  if(!room)return c.send({t:'err',text:'Sala no encontrada.',fatal:1});
  if(room.G)return c.send({t:'err',text:'Esa partida ya empezó.',fatal:1});
  if(room.players.length>=4)return c.send({t:'err',text:'La sala está llena.',fatal:1});
  addPlayer(c,room,m,false);break}
 case'rejoin':{const room=rooms.get(m.code),p=room&&room.players.find(x=>x.id===m.id);
  if(!p)return c.send({t:'err',text:'Esa sala ya no existe.',fatal:1});
  p.conn=c;c.room=room;c.pl=p;c.send({t:'joined',code:room.code,id:p.id});lobby(room);
  if(room.G)c.send({t:'start',state:E.snap(room.G)});break}
 case'color':{if(!r||r.G||!pl)return;const k=m.color;
  if(![0,1,2,3].includes(k)||r.players.some(p=>p.color===k&&p!==pl))return;pl.color=k;lobby(r);break}
 case'start':{if(!r||r.G||!pl||!pl.host||r.players.length<2)return;
  const names={};r.players.forEach(p=>names[p.color]=p.name);
  r.G=E.mk(r.players.map(p=>p.color),names);bc(r,{t:'start',state:E.snap(r.G)});break}
 case'roll':case'choose':case'lap':{if(!r||!r.G||!pl||E.cur(r.G)!==pl.color)return;
  const ev=m.t==='roll'?E.doRoll(r.G):m.t==='choose'?E.doChoose(r.G,m.i|0,m.sel):E.doLap(r.G,m.i|0);
  if(!ev)return c.send({t:'err',text:'Jugada no válida.'});bc(r,{t:'ev',events:ev});break}}}
setInterval(()=>{const now=Date.now();rooms.forEach((r,k)=>{if(now-r.t>6*3600e3||(!r.players.some(p=>p.conn)&&now-r.t>30*60e3))rooms.delete(k)})},60000);
server.listen(PORT,()=>console.log('Parqués en http://localhost:'+PORT));
