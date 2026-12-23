const roles=['藍隊礦工','綠隊礦工','破壞者','工頭','奸商','地質學家']
const tools=['油燈','推車','十字鎬']
const repeat=(n,x)=>Array(n).fill(x)
function deck(){
 const d=[]
 function add(n,k,paths='',fix=[]){for(let i=0;i<n;i++)d.push({k,paths:paths.split(' ')[i%paths.split(' ').length],fix})}
 add(5,'十字','0123');add(10,'三岔','013 012');add(9,'轉彎','01 03');add(7,'直線','13 02')
 add(9,'死路','0 1 0/1 0/3 0/2 1/3 0/1/2 0/1/3 0/1/2/3')
 add(10,'水晶','0123 013 012 01 03 13 02 0123 013 01')
 for(const k of ['藍門','綠門'])add(3,k,'13 02 013')
 add(6,'雙彎','01/23 03/12');add(4,'橋樑','02/13');add(4,'梯子','0123')
 for(let i=0;i<3;i++){
  add(3,'破壞'+tools[i]);add(2,'修復'+tools[i],'',[tools[i]])
  add(1,'雙修','',tools.filter((_,j)=>j!==i))
 }
 for(const [k,n] of Object.entries({地圖:6,落石:3,偷竊:4,打小手:3,監獄:3,解放:4,換帽:3,偵查:2,換手:2}))add(n,k)
 return d
}
const step=(key,i)=>{let [x,y]=key.split(',').map(Number);return [x+[0,1,0,-1][i],y+[-1,0,1,0][i]].join()}
const rotate=(c,r)=>({...c,paths:c.paths.replace(/\d/g,n=>(+n+r)%4)})
// Traverse each independent track separately. An exposed dead end never continues.
function reach(b,ban){
 const seen=new Set(),todo=[]
 for(const key in b)if(['起點','梯子'].includes(b[key].k))todo.push([key,'0123'])
 for(let [key,path] of todo){
  if(seen.has(key+'|'+path))continue
  seen.add(key+'|'+path)
  for(const n of path){
   const t=step(key,+n),c=b[t]
   if(!c||c.k===ban||c.k==='？')continue
   const track=c.paths.split('/').find(p=>p.includes((+n+2)%4))
   if(track)todo.push([t,track])
  }
 }
 return seen
}
function options(b,c){
 const seen=reach(b),out=new Set()
 for(const pair of seen){
  const [key,path]=pair.split('|')
  for(const n of '0123'){
   const t=step(key,+n)
   if(b[t])continue
   const near=[0,1,2,3].map(i=>b[step(t,i)])
   if(c.k==='梯子'){
    if(!near.some(x=>x?.goal))out.add(t)
   }else if(path.includes(n)&&c.paths.includes((+n+2)%4)&&near.every((x,i)=>!x||x.goal||x.paths.includes((i+2)%4)===c.paths.includes(i)))out.add(t)
  }
 }
 return [...out]
}
function reveal(b,secrets){
 let changed
 do{
  changed=false
  for(const s of reach(b)){
   const [key,path]=s.split('|')
   for(const n of path){
    const t=step(key,+n)
    if(b[t]?.k==='？'){
     b[t]={goal:true,k:secrets[t],paths:'0123'}
     changed=true
    }
   }
  }
 }while(changed)
}
function check(x,m='這一步無效，請重新選擇'){if(!x)throw Error(m)}
function shuffle(a){
 for(let i=a.length-1;i>0;i--){let j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function draw(g,p,n){p.hand.push(...g.deck.splice(0,Math.min(n,6-p.hand.length)))}
function start(g){
 const pool=shuffle([0,1,2,3,4,5].flatMap(i=>repeat([4,4,3,1,1,2][i],i)))
 const b={'0,0':{k:'起點',paths:'0123'}},secrets={},ends=shuffle(['金礦','石頭','石頭'])
 for(const t of ['8,-2','8,0','8,2']){b[t]={goal:true,k:'？'};secrets[t]=ends.pop()}
 Object.assign(g,{b,secrets,pool,deck:shuffle(deck()).slice(10),turn:g.round%g.ps.length,phase:'play',log:[],blast:null,result:null})
 g.round++
 for(const p of g.ps){
  Object.assign(p,{role:pool.pop(),hand:[],bad:[],steal:0,note:'',base:p.gold})
  draw(g,p,6)
 }
}
const jailed=p=>p.bad.includes('監獄')
function settle(g){
 const {b,ps}=g,goal=Object.keys(b).find(t=>b[t].k==='金礦')
 const teams=['綠門','藍門'].map(k=>!!goal&&reach(b,k).has(goal+'|0123'))
 const winners=ps.filter(p=>!jailed(p)&&[...teams,!goal,!!goal,true,false][p.role])
 const gems=Object.values(b).filter(c=>c.k==='水晶').length
 const geos=ps.filter(p=>p.role===5)
 const share=Math.max(1,6-winners.length)
 for(const p of ps){
  p.win=winners.includes(p)
  p.gain=p.role===5?Math.floor(gems/geos.length):p.win?Math.max(0,share-({3:1,4:2}[p.role]||0)):0
  p.gold+=p.gain
 }
 for(const t in g.secrets)b[t].k=g.secrets[t]
 g.result={reason:!goal?'礦道未通':teams.every(Boolean)?'兩隊都能抵達金礦':teams.some(Boolean)?(teams[0]?'藍':'綠')+'隊挖通金礦':'雙色門封路',winners:winners.map(p=>p.name),gems,count:winners.length,share:winners.length?share:0}
 g.queue=ps.map((_,i)=>(i+g.turn)%ps.length).filter(i=>ps[i].steal&&!jailed(ps[i]))
 theft(g)
}
function theft(g){
 if(g.queue.length){g.phase='steal';g.turn=g.queue.shift()}
 else g.phase=g.round===3?'done':'score'
}
// host is whoever currently acts as host, which is seat 0 unless that player is offline.
function play(g,i,a,host=0){
 act(g,i,a,host)
 // Skipped players keep taking a minimal turn, so a round can still run out of cards.
 while(['play','steal'].includes(g.phase)&&g.ps[g.turn].away){
  const p=g.ps[g.turn],stealing=g.phase==='steal'
  act(g,g.turn,stealing?{op:'take',to:-1}:{op:'discard',ids:[0]},host)
  g.log[0]=p.name+(stealing?' 離線，系統代為放棄偷竊':' 離線，系統代棄 1 張牌')
 }
}
function act(g,i,a,host){
 const {ps,b}=g,p=ps[i],q=ps[a.to],t=a.tile
 if(a.op==='start'){
  check(i===host&&['lobby','score'].includes(g.phase)&&ps.length>=2)
  start(g);return
 }
 if(a.op==='again'){
  check(i===host&&g.phase==='done')
  for(const k of Object.keys(g))if(!['ps','v'].includes(k))delete g[k]
  Object.assign(g,{phase:'lobby',round:0,ps:ps.map(({name,token,key})=>({name,token,key,gold:0}))})
  return
 }
 if(a.op==='kick'){
  check(i===host&&g.phase==='lobby'&&Number.isInteger(a.to)&&q&&a.to!==i)
  ps.splice(a.to,1);return
 }
 if(a.op==='skip'){
  check(i===host&&a.to===g.turn&&a.to!==i&&['play','steal'].includes(g.phase))
  q.away=true;return
 }
 check(g.turn===i,'還沒輪到你')
 const log=s=>{g.log.unshift(p.name+' '+s);g.log.length=Math.min(12,g.log.length)}
 if(g.phase==='steal'){
  if(a.to!==-1){check(Number.isInteger(a.to)&&q&&q!==p&&q.gold>0);q.gold--;p.gold++;log('偷走 '+q.name+' 的 1 枚金塊')}
  else log('放棄偷竊')
  theft(g);return
 }
 check(g.phase==='play')
 const ids=a.ids
 check(Array.isArray(ids)&&ids.length>0&&ids.length<=3&&new Set(ids).size===ids.length&&ids.every(j=>Number.isInteger(j)&&p.hand[j]))
 const c=p.hand[ids[0]],k=c.k
 let n=1
 if(g.blast&&--g.blast.life<1)g.blast=null
 if(a.op==='discard'){n=ids.length+(p.hand.length<6?1:0);log('棄掉 '+ids.length+' 張牌')}
 else if(a.op==='clear'){
  check(ids.length===2&&p.bad.includes(a.bad))
  p.bad.splice(p.bad.indexOf(a.bad),1);n=0;log('解除'+a.bad)
 }else{
  check(a.op==='use'&&ids.length===1)
  let target=''
  if(c.paths){
   check(!p.bad.length,'先解除所有損壞與監獄')
   check([0,1,2,3].includes(a.r))
   const card=rotate(c,a.r)
   check(options(b,card).includes(t),'請選擇亮起的空位')
   if(g.blast?.key===t)g.blast=null
   b[t]=card;reveal(b,g.secrets)
  }else if(k==='落石'){check(b[t]?.paths&&!b[t].goal&&t!=='0,0');check(typeof t==='string')
   const [x,y]=t.split(',').map(Number)
   const where=(x?(x>0?'右':'左')+Math.abs(x)+' 格':'')+(y?(y>0?'下':'上')+Math.abs(y)+' 格':'')
   target='，炸掉起點'+where+'的'+b[t].k
   g.blast={key:t,life:3};delete b[t]}
  else if(k==='地圖'){check(b[t]?.k==='？');p.note=['上','中','下'][+t.split(',')[1]/2+1]+'方終點是'+g.secrets[t]}
  else if(k==='偷竊')p.steal++
  else{
   check(Number.isInteger(a.to)&&q)
   target=' → '+q.name
   if(k==='監獄'||k.startsWith('破壞')){
    const x=k==='監獄'?k:k.slice(2)
    check(!q.bad.includes(x),'同一狀態不能重複')
    q.bad.push(x)
   }else if(c.fix.length||k==='解放'){
    const x=k==='解放'?'監獄':a.bad
    check((k==='解放'||c.fix.includes(x))&&q.bad.includes(x))
    q.bad.splice(q.bad.indexOf(x),1);target+='（'+x+'）'
   }else if(k==='打小手'){check(q.steal);q.steal--}
   else if(k==='換帽'){check(g.pool.length);q.role=g.pool.pop();q.note='已換帽，新身分是'+roles[q.role]}
   else if(k==='偵查'){p.note=q.name+' 當時是'+roles[q.role];target=''}
   else if(k==='換手')check(q!==p)
  }
  log('打出'+k+target)
 }
 p.hand=p.hand.filter((_,j)=>!ids.includes(j))
 if(a.op==='use'&&k==='換手'){[p.hand,q.hand]=[q.hand,p.hand];draw(g,q,1)}
 draw(g,p,n)
 if(Object.values(b).some(x=>x.k==='金礦')||(!g.deck.length&&ps.every(x=>!x.hand.length)))settle(g)
 else {if(ps.every(x=>!x.hand.length))for(const x of ps)draw(g,x,1);do{g.turn=(g.turn+1)%ps.length}while(!ps[g.turn].hand.length)}
}
function view(g,me){
 const {phase,turn,round,b,log,result,v}=g
 return {me,phase,turn,round,b,blast:g.blast,log,result,v,left:g.deck?.length,ps:g.ps.map((p,i)=>({
 name:p.name,gold:p.gold,away:p.away,bad:p.bad,steal:p.steal,size:p.hand?.length,
 ...(result?{gain:p.gain,base:p.base,win:p.win,role:p.role}:{}),
 ...(i===me?{role:p.role,hand:p.hand,note:p.note,key:p.key}:{})
 }))}
}
export {deck,roles,rotate,options,reach,reveal,play,view,start,settle,check}
