import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import './build.js'
const worker=(await import('./dist/server/index.js')).default
const db=new DatabaseSync(':memory:')
const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first(){return db.prepare(sql).get(...args)},async run(){return {meta:db.prepare(sql).run(...args)}}}}}
http.createServer(async(req,res)=>{
 let body=''
 for await(const chunk of req)body+=chunk
 const r=await worker.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body||undefined}),{DB})
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text())
}).listen(process.env.PORT||3000,'0.0.0.0')
