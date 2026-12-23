import {check,play,view} from './game.js'
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
const OFFLINE=30000,TOUCH=10000
const KEYS='23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const newKey=()=>[...crypto.getRandomValues(new Uint8Array(8))].map(n=>KEYS[n%KEYS.length]).join('')
// Presence lives outside the room row, so polling never conflicts with a player's move.
async function presence(db,code,g,i){
 const now=Date.now(),token=g.ps[i].token
 const row=await db.prepare('SELECT json_group_object(token,at) AS seen FROM seen WHERE code=?').bind(code).first()
 const seen=JSON.parse(row?.seen||'{}')
 if(!(now-seen[token]<TOUCH))await db.prepare('INSERT OR REPLACE INTO seen(code,token,at) VALUES(?,?,?)').bind(code,token,now).run()
 const off=g.ps.flatMap((p,j)=>j===i||now-seen[p.token]<OFFLINE?[]:[j])
 return {off,host:g.ps.findIndex((_,j)=>!off.includes(j))}
}
async function api(db,a,retries=11){
 const {token,op}=a
 check(typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token),'請重新整理')
 let code=a.code,g,i,live
 if(op==='create'){
  code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
  g={ps:[],phase:'lobby',round:0,v:0}
 }else{
  check(/^\d{6}$/.test(code),'請輸入六位房號')
  const row=await db.prepare('SELECT state FROM rooms WHERE code=? AND updated>?').bind(code,Date.now()-86400000).first()
  check(row,'找不到房間或已過期')
  g=JSON.parse(row.state)
 }
 i=g.ps.findIndex(p=>p.token===token)
 if(op==='claim'){
  const key=String(a.key||'').trim().toUpperCase()
  const seat=g.ps.findIndex(p=>p.key&&p.key===key)
  check(seat>=0,'回桌碼不正確')
  check(i<0||i===seat,'這個瀏覽器已經坐在同一桌的其他座位')
  if(i===seat)return reply({code,...view(g,i),...await presence(db,code,g,i)})
  i=seat;g.ps[i].token=token;delete g.ps[i].away
 }else if(op==='join'||op==='create'){
  if(i<0){
   check(g.phase==='lobby'&&g.ps.length<12,'已開局或滿桌')
   const name=String(a.name||'').trim()
   check(name&&name.length<=12&&!/[<>&]/.test(name),'請填寫 1～12 字的暱稱')
   check(!g.ps.some(p=>p.name===name),'暱稱重複了')
   i=g.ps.push({name,token,key:newKey(),gold:0})-1
  }else return reply({code,...view(g,i),...await presence(db,code,g,i)})
 }else{
  if(i<0)return reply({error:'請先加入房間',gone:true},400)
  live=await presence(db,code,g,i)
  const back=g.ps[i].away
  delete g.ps[i].away
  if(op==='sync'){
   if(!back)return reply(a.v===g.v?{same:true,...live}:{code,...view(g,i),...live})
  }else{
   check(g.v===a.v,'桌面已更新，請再試一次')
   if(op==='skip')check(live.off.includes(a.to),'這位玩家已經回來了')
   play(g,i,a,live.host)
   if(op==='kick')i=g.ps.findIndex(p=>p.token===token)
  }
 }
 g.v++
 const args=[JSON.stringify(g),Date.now(),code,g.v]
 const r=op==='create'?await db.prepare('INSERT OR IGNORE INTO rooms(state,updated,code,v) VALUES(?,?,?,?)').bind(...args).run():
 await db.prepare('UPDATE rooms SET state=?,updated=?,v=? WHERE code=? AND v=?').bind(args[0],args[1],g.v,code,g.v-1).run()
 // Re-read the room after concurrent joins or claims. Never replay a player's turn.
 if(!r.meta.changes&&['join','claim'].includes(op)&&retries>0)return api(db,a,retries-1)
 check(r.meta.changes===1,'同時有其他操作，請再試一次')
 // Seats may have moved or changed hands, so work out who is online again.
 return reply({code,...view(g,i),...await presence(db,code,g,i)})
}
let ready
export default {async fetch(req,env){
 const path=new URL(req.url).pathname
 if(req.method==='GET'&&path==='/')return new Response(PAGE,{headers:{'content-type':'text/html;charset=utf-8','referrer-policy':'no-referrer','cache-control':'no-cache'}})
 if(req.method!=='POST'||path!=='/api'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},404)
 try{
  const body=await req.text()
  check(body.length<1500)
  const a=JSON.parse(body)
  const db=env.DB
  ready??=(async()=>{
   await db.prepare('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,state TEXT,updated INTEGER,v INTEGER)').run()
   await db.prepare('CREATE TABLE IF NOT EXISTS seen(code TEXT,token TEXT,at INTEGER,PRIMARY KEY(code,token))').run()
  })().catch(e=>{ready=null;throw e})
  await ready
  if(a.op==='create')for(const sql of ['DELETE FROM rooms WHERE updated<?','DELETE FROM seen WHERE at<?'])await db.prepare(sql).bind(Date.now()-86400000).run()
  return await api(db,a)
 }catch(e){if(e.message.includes('D1')||e instanceof TypeError){console.error(e);return reply({error:'礦場連線異常，請稍後重試'},503)}
 return reply({error:e.message},400)}
}}
