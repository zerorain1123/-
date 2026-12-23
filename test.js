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
  const body=JSON.stringify({token:String(i).repeat(36),op,v,name:'p'+i,code,ids:[0]})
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
})
