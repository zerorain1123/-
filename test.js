import test from 'node:test'
import assert from 'node:assert/strict'
import {deck,start,play,view,settle,options,reach,reveal} from './game.js'
const game=n=>{const g={ps:Array.from({length:n},(_,i)=>({name:'P'+i,gold:0})),round:0};start(g);return g}
test('牌庫、保密、三輪耗盡',()=>{
 assert.equal(deck().length,118);assert.equal(deck().filter(c=>c.paths).length,70)
 for(let n=2;n<=12;n++){
  const g=game(n)
  for(let r=1;r<=3;r++){
   assert.equal(g.deck.length,108-6*n);assert.equal(g.pool.length,15-n)
   assert.equal(view(g,0).ps[1].role,undefined);assert.equal(view(g,1).ps[0].hand,undefined)
   while(g.phase==='play')play(g,g.turn,{op:'discard',ids:[0,1,2]})
   if(r<3)play(g,0,{op:'start'})
  }
  assert.equal(g.phase,'done')
 }
})
test('兩色門、監獄、地質學家、偷竊',()=>{
 const g=game(6)
 g.ps.forEach((p,i)=>p.role=[0,1,3,4,5,5][i])
 g.ps[4].bad=['監獄'];g.ps[4].steal=1;g.ps[1].steal=1
 for(let i=1;i<=7;i++)g.b[i+',0']={k:i===1?'藍門':i===2?'綠門':'水晶',paths:'13'}
 g.secrets['8,0']='金礦';reveal(g.b,g.secrets);settle(g)
 assert.deepEqual(g.ps.map(p=>p.gold),[0,0,3,2,2,2])
 assert.equal(g.turn,1);play(g,1,{op:'take',to:2});assert.equal(g.ps[2].gold,2);assert.equal(g.phase,'score')
})
test('死路、橋、梯子限制',()=>{
 const g=game(2),b=g.b
 b['1,0']={k:'死路',paths:'1/3'}
 assert(!options(b,{k:'直線',paths:'13'}).includes('2,0'))
 b['1,0']={k:'橋樑',paths:'02/13'}
 assert(!reach(b).has('1,0|02'))
 b['6,0']={k:'梯子',paths:'0123'}
 assert(!options(b,b['6,0']).includes('7,0'))
})
test('跨裝置開房、入座、同步、回桌、過期操作',async()=>{
 await import('./build.js')
 const worker=(await import('./dist/server/index.js')).default
 const {DatabaseSync}=await import('node:sqlite')
 const db=new DatabaseSync(':memory:')
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first(){return db.prepare(sql).get(...args)},async run(){return {meta:db.prepare(sql).run(...args)}}}}}
 let code
 async function act(i,op,v){
  const body=JSON.stringify({token:i.toString(16).repeat(36),op,v,name:'p'+i,code,ids:[0]})
  return (await worker.fetch(new Request('https://test/api',{method:'POST',headers:{'content-type':'application/json'},body}),{DB})).json()
 }
 code=(await act(1,'create')).code
 const j=await act(2,'join')
 assert.equal(j.ps.length,2)
 const a=await act(1,'start',j.v)
 assert.equal(a.ps[0].hand.length,6)
 assert((await act(2,'discard',a.v)).error)
 const b=await act(1,'discard',a.v)
 assert((await act(2,'discard',a.v)).error)
 const back=await act(2,'sync')
 assert.equal(back.me,1);assert.equal(back.turn,1);assert.equal(back.ps[0].hand,undefined)
 assert.equal((await act(2,'discard',b.v)).turn,0)
 code=(await act(0,"create")).code
 const joins=await Promise.all(Array.from({length:11},(_,i)=>act(i+1,"join")))
 assert.equal(new Set(joins.map(x=>x.me)).size,11)
 assert.equal((await act(0,"sync")).ps.length,12)
 assert.match((await act(12,"join")).error,/滿桌/)
})
test('雙色門封路且工頭奸商入獄時不宣告勝者',()=>{
 const g=game(2)
 g.ps.forEach((p,i)=>{p.role=3+i;p.bad=['監獄']})
 for(let i=1;i<=7;i++)g.b[i+',0']={k:i===1?'藍門':i===2?'綠門':'直線',paths:'13'}
 g.secrets['8,0']='金礦';reveal(g.b,g.secrets);settle(g)
 assert.equal(g.result.reason,'雙色門封路')
 assert.deepEqual(g.result.winners,[])
})
test('落石留下位置與牌名，補路立即移除標記',()=>{
 const g=game(2)
 g.b['1,0']={k:'梯子',paths:'0123'}
 g.ps[0].hand[0]=deck().find(c=>c.k==='落石')
 g.ps[1].hand[0]=deck().find(c=>c.k==='直線'&&c.paths==='13')
 play(g,0,{op:'use',ids:[0],tile:'1,0'})
 assert.match(g.log[0],/右1 格的梯子/)
 assert.equal(view(g,1).blast.key,'1,0')
 play(g,1,{op:'use',ids:[0],tile:'1,0',r:0})
 assert.equal(g.blast,null)
})
test('分路各走同色門，先手輪替，偷竊從結束玩家開始',()=>{
 const g=game(3)
 g.ps.forEach((p,i)=>{p.role=i;p.steal=1})
 for(const y of [-1,1]){
  for(let x=0;x<=8;x++)g.b[x+','+y]={k:x===3?(y===1?'藍門':'綠門'):'十字',paths:'0123'}
 }
 g.secrets={'8,0':'金礦','8,2':'石頭','8,-2':'石頭'}
 g.turn=2;reveal(g.b,g.secrets);settle(g)
 assert.deepEqual(g.result.winners,['P0','P1'])
 for(const i of [2,0,1]){
  assert.equal(g.turn,i);play(g,i,{op:'take',to:-1})
 }
 start(g);assert.equal(g.turn,1)
 start(g);assert.equal(g.turn,2)
})
test('跳過的人每回合代棄一張，整輪仍能結束',()=>{
 const g=game(3)
 assert.throws(()=>play(g,1,{op:'skip',to:0}))
 play(g,1,{op:'skip',to:0},1)
 assert.equal(g.turn,1);assert.equal(g.ps[0].hand.length,6);assert.match(g.log[0],/系統代棄/)
 while(g.phase==='play'){assert.notEqual(g.turn,0);play(g,g.turn,{op:'discard',ids:[0]},1)}
 assert.equal(g.phase,'score')
 play(g,1,{op:'start'},1);play(g,1,{op:'discard',ids:[0]},1)
 g.ps[0].away=true;g.ps[0].steal=1;g.ps[1].gold=2;g.turn=0;g.b['8,0'].k='石頭';settle(g)
 assert.equal(g.phase,'steal')
 play(g,1,{op:'skip',to:0},1)
 assert.equal(g.phase,'score')
})
test('同桌再玩一次保留座位，金塊歸零',()=>{
 const g=game(2);g.v=9;g.ps[0].key='K';g.ps[0].token='T';g.ps[0].gold=5
 assert.throws(()=>play(g,0,{op:'again'}))
 g.phase='done'
 assert.throws(()=>play(g,1,{op:'again'}))
 play(g,0,{op:'again'})
 assert.deepEqual(g,{v:9,phase:'lobby',round:0,ps:[{name:'P0',token:'T',key:'K',gold:0},{name:'P1',token:undefined,key:undefined,gold:0}]})
 play(g,0,{op:'start'});assert.equal(g.round,1);assert.equal(g.turn,0)
})
test('離線、房主接手、移除座位、回桌碼',async()=>{
 await import('./build.js')
 const worker=(await import('./dist/server/index.js')).default
 const {DatabaseSync}=await import('node:sqlite')
 const db=new DatabaseSync(':memory:')
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first(){return db.prepare(sql).get(...args)},async run(){return {meta:db.prepare(sql).run(...args)}}}}}
 // The worker module is shared with the test above, so its tables were created in another database.
 db.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,state TEXT,updated INTEGER,v INTEGER);CREATE TABLE IF NOT EXISTS seen(code TEXT,token TEXT,at INTEGER,PRIMARY KEY(code,token))')
 let code
 const token=i=>i.toString(16).repeat(36)
 async function act(i,op,extra={}){
  const body=JSON.stringify({token:token(i),op,name:'p'+i,code,ids:[0],...extra})
  return (await worker.fetch(new Request('https://test/api',{method:'POST',headers:{'content-type':'application/json'},body}),{DB})).json()
 }
 const leave=i=>db.prepare('UPDATE seen SET at=at-60000 WHERE token=?').run(token(i))
 code=(await act(1,'create')).code
 await act(2,'join');await act(3,'join')
 let s=await act(4,'join')
 assert.deepEqual([s.off,s.host],[[],0])
 assert.equal(s.ps[3].key.length,8);assert.equal(s.ps[0].key,undefined)
 assert((await act(2,'kick',{v:s.v,to:3})).error)
 s=await act(1,'kick',{v:s.v,to:3})
 assert.equal(s.ps.length,3);assert.equal((await act(4,'sync')).gone,true)
 // Moving to another browser takes the seat over and closes the old one.
 const key=(await act(3,'sync')).ps[2].key
 assert((await act(5,'claim',{key:'WRONG'})).error)
 assert((await act(2,'claim',{key})).error)
 s=await act(5,'claim',{key:key.toLowerCase()})
 assert.equal(s.me,2);assert.equal((await act(3,'sync')).gone,true)
 // The next online seat acts as host and skips the missing player.
 s=await act(1,'start',{v:s.v})
 assert((await act(2,'skip',{v:s.v,to:0})).error)
 leave(1)
 s=await act(2,'sync');assert.deepEqual([s.off,s.host],[[0],1])
 s=await act(2,'skip',{v:s.v,to:0});assert.equal(s.turn,1);assert.equal(s.ps[0].away,true)
 const same=await act(5,'sync',{v:s.v});assert.deepEqual(same,{same:true,off:[0],host:1})
 // Coming back restores the seat and the host role.
 s=await act(1,'sync',{v:s.v});assert.deepEqual([s.off,s.host,s.ps[0].away],[[],0,undefined])
})
