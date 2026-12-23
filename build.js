import fs from 'node:fs'
const read=f=>fs.readFileSync(f,'utf8')
const game=read('game.js').split('export {')[0]
const client=game.split('function reveal')[0]+read('qr.js')+read('client.js')
new Function(client)
const html=read('index.html').replace('/*client*/',()=>client)
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
if(fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
fs.writeFileSync('dist/server/index.js',game+'\nconst PAGE='+JSON.stringify(html)+'\n'+read('server.js').split('\n').slice(1).join('\n'))
