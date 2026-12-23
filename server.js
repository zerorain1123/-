import {check,play,view} from './game.js'
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
async function api(db,a,retries=11){
 const {token,op}=a
 check(typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token),'請重新整理')
 let code=a.code,g,i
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
 if(op==='join'||op==='create'){
  if(i<0){
   check(g.phase==='lobby'&&g.ps.length<12,'已開局或滿桌')
   const name=String(a.name||'').trim()
   check(name&&name.length<=12&&!/[<>&]/.test(name),'請填寫 1～12 字的暱稱')
   check(!g.ps.some(p=>p.name===name),'暱稱重複了')
   i=g.ps.push({name,token,gold:0})-1
  }else return reply({code,...view(g,i)})
 }else{
  check(i>=0,'請先加入房間')
  if(op==='sync')return reply(a.v===g.v?{same:true}:{code,...view(g,i)})
  check(g.v===a.v,'桌面已更新，請再試一次')
  play(g,i,a)
 }
 g.v++
 const args=[JSON.stringify(g),Date.now(),code,g.v]
 const r=op==='create'?await db.prepare('INSERT OR IGNORE INTO rooms(state,updated,code,v) VALUES(?,?,?,?)').bind(...args).run():
 await db.prepare('UPDATE rooms SET state=?,updated=?,v=? WHERE code=? AND v=?').bind(args[0],args[1],g.v,code,g.v-1).run()
 // Re-read the lobby after concurrent joins. Never replay a player's turn.
 if(!r.meta.changes&&op==='join'&&retries>0)return api(db,a,retries-1)
 check(r.meta.changes===1,'同時有其他操作，請再試一次')
 return reply({code,...view(g,i)})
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
  ready??=db.prepare('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,state TEXT,updated INTEGER,v INTEGER)').run().catch(e=>{ready=null;throw e})
  await ready
  if(a.op==='create')await db.prepare('DELETE FROM rooms WHERE updated<?').bind(Date.now()-86400000).run()
  return await api(db,a)
 }catch(e){if(e.message.includes('D1')||e instanceof TypeError){console.error(e);return reply({error:'礦場連線異常，請稍後重試'},503)}
 return reply({error:e.message},400)}
}}
