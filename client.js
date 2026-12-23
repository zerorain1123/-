const $=id=>document.getElementById(id),app=$('app')
let g,ids=[],r=0,pick=null,busy=false,syncing=false,discarding=false,epoch=0,timer,zoom=0,scroll=null
const token=localStorage.miner||(localStorage.miner=Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join(''))
const query=new URLSearchParams(location.search)
let room=query.get('room')||''
const btn=(text,op,value='',cls='',off=false)=>'<button class="'+cls+'" data-op="'+op+'" data-value="'+value+'" '+(off?'disabled':'')+'>'+text+'</button>'
function say(s){$('notice').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',3300)}
function home(){
 app.innerHTML=$('art').innerHTML+'<section class="home box"><p class="meta">2–12 人　 ·　 30–45 分鐘　 ·　 3 輪決勝</p><label>礦工暱稱<input maxlength="12" autocomplete="off" id="name" placeholder="輸入你的暱稱"></label>'+
 (room?'':btn('⚒　建立新房間','create','','wide gold'))+
 '<div class="row" style="margin-top:12px"><input id="code" inputmode="numeric" maxlength="6" style="width:120px;margin:0" placeholder="六位房號">'+btn('加入房間','join','',room?'gold':'')+'</div><details><summary>換了瀏覽器或手機？</summary><small>填上面的六位房號，再輸入你的回桌碼，就能接回原本的座位。</small><div class="row"><input id="key" maxlength="8" autocomplete="off" autocapitalize="characters" style="width:140px;margin:0" placeholder="8 碼回桌碼">'+btn('接回座位','claim')+'</div></details>'+(room?'<p class="center"><a style="color:#ffcf87" href="/">回首頁</a></p>':'')+'</section>'
 $('name').value=localStorage.nickname||''
 $('code').value=room
}
async function send(op,extra={}){
 const poll=op==='sync'
 if(busy||(poll&&syncing))return
 if(poll)syncing=true
 else {busy=true;epoch++}
 const generation=epoch
 try{
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,op,code:g?.code||room,v:g?.v,...extra}),signal:AbortSignal.timeout(9000)})
  const x=await res.json()
  if(generation!==epoch)return
  $('net').textContent=''
  if(x.gone&&g){room=g.code;g=null;$('secret').close();home();say('你的座位已被移除，或已在其他裝置接手');return}
  if(x.error){if(op!=='sync'||g)say(x.error);return}
  if(x.same){
   // Only presence changed: keep whatever the player has selected.
   if(g.host!==x.host||String(g.off)!==String(x.off)){g.host=x.host;g.off=x.off;render()}
   return
  }
  const old=g
  g=x
  if(!old){
   history.replaceState({},'', '/?room='+g.code)
   localStorage.nickname=g.ps[g.me].name
  }
  discarding=false;ids=[];r=0;pick=null
  if(old?.round!==g.round){scroll=null;$('secret').close()}
  render()
  if(g.ps[g.me].note&&old?.ps[g.me].note!==g.ps[g.me].note)say('收到新情報，點「我的身分」查看')
 }catch(e){if(generation!==epoch)return;$('net').textContent='連線中斷';if(op!=='sync')say('連線逾時，請重試');console.error(e)}
 finally{if(poll)syncing=false;else busy=false}
}
const symbols={地圖:'✧',落石:'◢',偷竊:'♠',監獄:'▥',打小手:'✋',解放:'⚿',換帽:'♛',換手:'⇄',偵查:'◉',雙修:'⚒'}
function road(c){
 if(!c.paths)return '<em>'+(symbols[c.k]||(c.fix?.length?'⚒':'✕'))+'</em>'
 const ends=['32 0','64 32','32 64','0 32'],points=['32 20','44 32','32 44','20 32']
 let svg='<svg viewBox="0 0 64 64">'
 for(const path of c.paths.split('/')){
 const d='M'+ends[path[0]]+(path.length===1?' L'+points[path[0]]:path.length===2?' Q32 32 '+ends[path[1]]:[...path].map(n=>'M32 32 L'+ends[n]).join(''))
 svg+='<path d="'+d+'" fill="none" stroke="#2e2023" stroke-width="19"/><path d="'+d+'" fill="none" stroke="#edbd7b" stroke-width="12"/>'
 }
 if(c.k==='水晶')svg+='<path d="M32 15L44 30 32 49 20 30Z" fill="#48e5ff" stroke="#15447c" stroke-width="3"/>'
 if(c.k.endsWith('門'))svg+='<rect x="17" y="17" width="30" height="30" rx="4" fill="'+(c.k==='藍門'?'#215dd2':'#08764c')+'"/><text x="32" y="39" font-size="20" text-anchor="middle" fill="white">'+c.k[0]+'</text>'
 return svg+'</svg>'
}
function seats(){
 return '<div class="seats">'+g.ps.map((p,i)=>'<div class="seat '+(i===g.turn?'active':'')+'">'+(i===g.host?'♛ ':'')+p.name+(i===g.me?'（我）':'')+(g.off.includes(i)?'<span class="off">離線</span>':'')+(p.bad?'<br>🪙 '+p.gold+'　▤ '+p.size+(p.steal?'　偷×'+p.steal:'')+'<div class="warn">'+p.bad.join(' ')+'</div>':'')+(g.phase==='lobby'&&g.me===g.host&&i!==g.me?btn('移除','kick',i,'mini',false):'')+'</div>').join('')+'</div>'
}
function board(c){
 const b=g.b,legal=c?.paths?options(b,rotate(c,r)):[]
 const keys=Object.keys(b).concat(g.blast?[g.blast.key]:[]).map(x=>x.split(',').map(Number)),xs=keys.map(p=>p[0]),ys=keys.map(p=>p[1])
 const l=Math.min(...xs)-1,h=Math.max(...xs)+1,u=Math.min(...ys)-1,v=Math.max(...ys)+1
 const w=zoom||Math.max(27,Math.min(62,Math.floor((app.clientWidth-16)/(h-l+1))-2))
 let html='<div class="board" id="map"><div class="grid" style="grid-template-columns:repeat('+(h-l+1)+','+w+'px)">'
 for(let y=u;y<=v;y++)for(let x=l;x<=h;x++){
  const key=[x,y].join(),a=b[key],ok=legal.includes(key)||(c?.k==='地圖'&&a?.k==='？')||(c?.k==='落石'&&a&&!a.goal&&a.k!=='起點')
  const label=a&&(a.goal||['起點','梯子'].includes(a.k))?'<span>'+a.k+'</span>':''
  const mark=g.blast?.key===key?' blast':''
  const chosen=ok&&pick===key
  const face=a?(a.k==='？'?'':road(a))+label:chosen?road(rotate(c,r)):mark?(ok?'✹＋':'✹'):ok?'+':''
  html+=ok?btn(face,'tile',key,'tile legal'+mark+(chosen?' chosen':'')):'<div class="tile '+(a?'full':'')+mark+'" title="'+(a?.k||'')+'">'+face+'</div>'
 }
 return html+'</div></div>'
}
function targets(c){
 if(!c)return ''
 const sure=pick?btn(c.paths?'確認鋪路':c.k==='地圖'?'確認查看':'確認炸掉','confirm','','gold'):''
 if(c.paths)return btn('↻ 旋轉 90°','rotate')+(sure||'<small>點亮格預覽，沒有亮格就換張牌。</small>')
 if(['落石','地圖'].includes(c.k))return sure|| '點選礦區亮格，指定'+(c.k==='地圖'?'暗牌':'要炸掉的道路')
 if(c.k==='偷竊')return btn('準備偷竊','use','','gold')
 let html=''
 g.ps.forEach((q,i)=>{
  const k=c.k
  if(c.fix.length){for(const x of c.fix)if(q.bad.includes(x))html+=btn(q.name+' · '+x,'use',i+','+x)}
  else if(k==='解放'?!q.bad.includes('監獄'):k==='打小手'?!q.steal:k==='換手'?i===g.me:k==='監獄'?q.bad.includes(k):k.startsWith('破壞')?q.bad.includes(k.slice(2)):false)return
  else html+=btn(q.name,'use',i)
 })
 return html?'指定對象 '+html:'沒有合適的對象'
}
function skip(){
 const {turn,host,me}=g
 if(!g.off.includes(turn))return ''
 return me===host?btn('跳過 '+g.ps[turn].name+'（離線）','skip',turn,'wide'):'<div class="warn">'+g.ps[turn].name+' 離線了，'+g.ps[host].name+' 可以按跳過。</div>'
}
function seatKey(){
 const key=g.ps[g.me].key
 return key?'<p class="key"><small>你的回桌碼（請勿給別人）</small><b>'+key+'</b>'+btn('複製回桌連結','copykey','','ghost')+'</p>':''
}
function render(){
 const m=$('map')
 if(m)scroll=[m.scrollLeft,m.scrollTop]
 const {ps,me,phase,turn,code,result}=g,p=ps[me],mine=turn===me
 const url=location.origin+'/?room='+code
 if(phase==='lobby'){
  app.innerHTML='<section class="box center" style="max-width:460px;margin:25px auto"><h2>等待礦工入場</h2><div class="hint">用手機相機掃碼加入同一桌</div><p>'+qr(url)+'</p><strong class="roomno">'+code+'</strong><div>'+btn('複製邀請連結','copy','','ghost')+'</div>'+seatKey()+'<h3>已入座 '+ps.length+' / 12</h3>'+seats()+(me===g.host?btn(ps.length<2?'至少 2 人才能開局':'出發挖礦','start','','wide gold',ps.length<2):'等待房主開局')+'<small>開局後鎖定座位。要換瀏覽器，請用回桌碼。</small></section>'
  return
 }
 const title='<div class="row"><strong>第 '+g.round+' / 3 輪　<small>房號 '+code+'</small></strong>'+btn('我的身分','secret','','fit ghost')+'</div>'
 if(result){
  const sorted=ps.slice().sort((a,b)=>b.gold-a.gold)
  app.innerHTML=title+'<section class="box panel"><h2>'+result.reason+'</h2><p>'+((result.winners||ps.filter(q=>q.win).map(q=>q.name)).join('、')||'本輪無人')+'取得陣營勝利</p>水晶 '+result.gems+' 顆 · '+result.count+' 人分金 · 基礎 '+result.share+' 枚'+
  (phase==='steal'?'<h3>'+ps[turn].name+' 選擇偷竊對象</h3><div class="actions">'+(mine?ps.map((q,i)=>i!==me&&q.gold?btn(q.name,'take',i):'').join('')+btn('放棄','take',-1):'等待對方選擇')+skip()+'</div>':'')+
  (phase==='done'?'<h2>🏆 '+sorted.filter(q=>q.gold===sorted[0].gold).map(q=>q.name).join('、')+' 奪冠</h2>':'')+
  sorted.map(q=>'<div class="score"><div>'+q.name+' · '+roles[q.role]+(q.win?' ✓':'')+(q.bad.includes('監獄')?'（入獄）':'')+'<br><small>前輪 '+q.base+'　分金 +'+q.gain+'　偷竊收支 '+(q.gold-q.base-q.gain)+'</small></div><b>🪙 '+q.gold+'</b></div>').join('')+
  (phase==='score'?(me===g.host?btn('進入下一輪','start','','wide gold'):'等待房主發牌'):phase==='done'?(me===g.host?btn('同一桌再玩一次','again','','wide gold'):'<p>等房主按「同一桌再玩一次」，或</p>')+btn('回首頁','home','','wide'):'')+'</section>'+board()+logs()
  return
 }
 const c=!discarding&&ids.length===1?p.hand[ids[0]]:null,blocked=c?.paths&&p.bad.length
 app.innerHTML=title+seats()+'<div class="row"><b>'+(mine?'輪到你了':ps[turn].name+' 行動中')+'</b><small>餘牌 '+g.left+'</small>'+btn(zoom?'縮小':'放大','zoom','','fit ghost')+'</div>'+skip()+board(blocked?null:c)+
 '<section class="panel"><div class="hint">'+(g.log[0]||'起點在左邊，右邊三個終點只有一個藏金！')+'</div>'+
 (p.bad.length?'<div class="warn">禁鋪路 · '+p.bad.join('、')+'</div>':'')+
 (mine?'<div class="actions">'+btn('出牌','mode','play',discarding?'':'sel')+btn('棄牌／解除','mode','discard',discarding?'sel':'')+'</div>':'')+
 '<div class="hand">'+p.hand.map((x,i)=>btn(x.paths?road(rotate(x,ids.includes(i)?r:0))+x.k:road(x)+x.k+(x.fix.length===2?'<small>'+x.fix.join('／')+'</small>':''),'card',i,ids.includes(i)?'sel':'',!mine)).join('')+'</div>'+
 (mine?'<div class="actions'+(ids.length?' bar':'')+'"><div class="choices">'+(discarding?
 (ids.length?btn('棄 '+ids.length+' 抽 '+Math.min(g.left,ids.length+(p.hand.length<6?1:0)),'discard')+
 (ids.length===2?p.bad.map(x=>btn('解除'+x+'（不抽牌）','clear',x)).join(''):''):'選 1～3 張換牌，選 2 張也可解除一項負面狀態。'):
 (blocked?'目前無法鋪路':c?targets(c):'點選一張手牌，再點另一張即可改選。'))+
 '</div>'+(ids.length?btn('取消','cancel','','fit'):'')+'</div>':'')+logs()+'</section>'
 if(scroll&&$('map'))$('map').scrollTo(...scroll)
}
function logs(){return '<details><summary>最近動態</summary>'+g.log.join('<br>')+'</details>'}
// LINE opens links carrying openExternalBrowser=1 in the phone's own browser, so the seat is kept there.
function copy(extra,done){
 const link=location.origin+'/?room='+g.code+extra+'&openExternalBrowser=1'
 navigator.clipboard.writeText(link).then(()=>say(done)).catch(()=>prompt('請複製連結',link))
}
document.onclick=e=>{
 const el=e.target.closest('button[data-op]')
 if(!el)return
 const {op,value}=el.dataset
 switch(op){
 case 'create':case 'join':return send(op,{name:$('name').value,code:$('code').value.trim()})
 case 'copy':return copy('','已複製邀請連結')
 case 'copykey':return copy('&seat='+g.ps[g.me].key,'已複製，請貼到要換用的瀏覽器')
 case 'claim':room=$('code').value.trim();return send(op,{key:$('key').value})
 case 'kick':case 'skip':return send(op,{to:+value})
 case 'home':return location.assign('/')
 case 'secret':{
  const p=g.ps[g.me]
  $('intel').textContent=roles[p.role]+'。'+['找一條沒有綠門的路！','找一條沒有藍門的路！','封住金礦直到全員無牌。','挖通就贏，少拿 1 枚。','兩邊都能贏，少拿 2 枚。','盡量讓水晶留在場上！'][p.role]+' '+p.note
  $('seatkey').innerHTML=seatKey()
  return $('secret').showModal()
 }
 case 'zoom':zoom=zoom?0:72;break
 case 'mode':discarding=value==='discard';ids=[];r=0;pick=null;break
 case 'card':if(!discarding)ids=ids[0]===+value?[]:[+value];else if(ids.includes(+value))ids=ids.filter(x=>x!==+value);else if(ids.length<3)ids.push(+value);else return say('最多選三張');r=0;pick=null;break
 case 'rotate':r=(r+1)%4;if(pick&&!options(g.b,rotate(g.ps[g.me].hand[ids[0]],r)).includes(pick))pick=null;break
 case 'cancel':ids=[];r=0;pick=null;break
 case 'tile':pick=value;break
 case 'confirm':return send('use',{ids,r,tile:pick})
 case 'use':case 'take':{const [i,bad]=value.split(',');return send(op,{ids,to:+i,bad})}
 default:return send(op,{ids,bad:value})
 }
 render()
}
home()
if(room)query.get('seat')?send('claim',{key:query.get('seat')}):send('sync')
setInterval(()=>{if(g&&!document.hidden)send('sync')},2000)
document.onvisibilitychange=()=>{if(document.hidden)$('secret').close();else if(g)send('sync')}
