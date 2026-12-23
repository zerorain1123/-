// QR version 5-L, byte mode, mask 0, one block of 108 data + 26 parity bytes.
function qr(url){
 const data=[...new TextEncoder().encode(url)],bits=[]
 if(data.length>106)return ''
 function put(x,n){while(n--)bits.push((x>>n)&1)}
 put(4,4);put(data.length,8);for(const x of data)put(x,8);put(0,4)
 for(let i=0;bits.length<864;i++)put(i%2?17:236,8)
 function mul(a,b){
  let r=0
  while(b){if(b&1)r^=a;b>>=1;a=(a<<1)^((a&128)?285:0)}
  return r
 }
 let gen=[1],root=1
 for(let i=0;i<26;i++){
  gen.push(0)
  for(let j=gen.length-1;j;j--)gen[j]^=mul(root,gen[j-1])
  root=mul(root,2)
 }
 const parity=Array(26).fill(0)
 for(let i=0;i<864;i+=8){
  const f=parity.shift()^parseInt(bits.slice(i,i+8).join(''),2)
  parity.push(0)
  for(let j=0;j<26;j++)parity[j]^=mul(f,gen[j+1])
 }
 for(const x of parity)put(x,8)
 const m=Array.from({length:37},()=>Array(37))
 function square(x,y,n,white){
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)
   if(m[y+i]&&x+j>=0&&x+j<37)m[y+i][x+j]=!white.includes(Math.max(Math.abs(i),Math.abs(j)))
 }
 square(3,3,4,[2,4]);square(33,3,4,[2,4]);square(3,33,4,[2,4]);square(30,30,2,[1])
 for(let i=8;i<29;i++)m[6][i]=m[i][6]=!(i%2)
 for(let i=0;i<15;i++){
  const value=(0x77c4>>i)&1
  m[i<6?i:i<8?i+1:i+22][8]=value
  m[8][i<8?36-i:i===8?7:14-i]=value
 }
 m[29][8]=1
 let up=true,k=0,d=''
 for(let x=36;x>0;x-=2){
  if(x===6)x--
  for(let i=0;i<37;i++){
   let y=up?36-i:i
   for(let j=x;j>=x-1;j--)if(m[y][j]===undefined)m[y][j]=(bits[k++]||0)^((j+y+1)%2)
  }
  up=!up
 }
 m.forEach((row,y)=>row.forEach((on,x)=>{if(on)d+='M'+x+' '+y+'h1v1h-1z'}))
 return '<svg aria-label="掃碼加入" viewBox="-4 -4 45 45" shape-rendering="crispEdges" style="background:white;width:210px;border-radius:12px"><path d="'+d+'"/></svg>'
}
