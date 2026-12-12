import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname,join} from 'node:path'
const root=fileURLToPath(new URL('../build/web/vayu/',import.meta.url))
const port=Number(process.env.PORT||Number(process.argv[2])||4179)
const types={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.svg':'image/svg+xml','.bin':'application/octet-stream'}
createServer(async(req,res)=>{
 const url=req.url.split('?')[0]
 const file=['/','/vayu','/vayu/'].includes(url)?'index.html':/^\/vayu\/(?:a\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(url)?url.slice(6):''
 if(file&&types[extname(file)])try{
    const data=await readFile(join(root,file))
    res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':data.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
    res.end(data)
    return
 }catch{}
 res.writeHead(404);res.end('Build VĀYU first with npm run web.')
}).listen(port,'127.0.0.1',()=>console.log('VĀYU is ready on http://127.0.0.1:'+port+'/vayu'))
