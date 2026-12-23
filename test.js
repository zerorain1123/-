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
