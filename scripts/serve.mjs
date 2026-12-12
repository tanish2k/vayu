import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const port=Number(process.env.PORT||Number(process.argv[2])||4178)
const file=join(root,'Sotto.html')
const server=createServer((req,res)=>{
 const path=req.url.split('?')[0]
 if (path!=='/'&&path!=='/Sotto.html'){ res.writeHead(404);res.end();return }
 try {
  const html=readFileSync(file)
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  res.end(html)
 } catch {res.writeHead(503);res.end('Build Sotto first with npm run build.')}
})
server.listen(port,'127.0.0.1',()=>console.log('Sotto is ready on http://127.0.0.1:'+port))
