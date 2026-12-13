// Serve only the two generated editions, sampler and portable archive.
// No uploads, answers, source caches or directory listings.
import {createServer} from 'node:http'
import {open} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {fileURLToPath} from 'node:url'
import {extname,join} from 'node:path'
const portal=process.argv.includes('--portal')
const root=fileURLToPath(new URL(portal?'../../build/publish/':'../../build/breath/',import.meta.url))
const port=Number(process.env.PORT||(portal?4182:4181))
const entry=portal?'/vayu':'/vayu#breath'
const types={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.bin':'application/octet-stream','.wav':'audio/wav','.zip':'application/zip'}
const server=createServer(async(req,res)=>{
 const url=req.url.split('?')[0]
 if(url==='/'){
   res.writeHead(302,{Location:entry});res.end();return
 }
 const file=/^\/vayu\/?$/.test(url)?'vayu/index.html':
   portal&&/^\/vayu\/(listen|breath)$/.test(url)?url.slice(1)+'.html':
   !portal&&/^\/listen(?:\/|\/index\.html)?$/.test(url)?'listen/index.html':
   !portal&&(url==='/Four-comparisons.wav'||url==='/Vayu-One-Breath.zip')?url.slice(1):
   /^\/vayu\/(?:a\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(url)?url.slice(1):''
 const type=types[extname(file)]
 if(file&&type&&['GET','HEAD'].includes(req.method)){
    let input
    try{
       input=await open(join(root,file),'r')
       const {size}=await input.stat()
       const headers={'Content-Type':type,'Content-Length':size,'Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
       if(file.endsWith('.zip'))headers['Content-Disposition']='attachment; filename="Vayu-One-Breath.zip"'
       let start=0,end=size-1,code=200
       if(file.endsWith('.wav')){
          headers['Accept-Ranges']='bytes'
          const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'')
          if(range&&req.method==='GET'){
             start=Number(range[1])
             if(range[2])end=Math.min(end,Number(range[2]))
             if(start>end){
                res.writeHead(416,{'Content-Range':'bytes */'+size})
                res.end()
                return
             }
             code=206
             headers['Content-Range']='bytes '+start+'-'+end+'/'+size
             headers['Content-Length']=end-start+1
          }
       }
       res.writeHead(code,headers)
       if(req.method==='HEAD')res.end()
       else await pipeline(input.createReadStream({start,end,autoClose:false}),res)
       return
    }catch{
       if(res.headersSent){res.destroy();return}
    }finally{await input?.close()}
 }
 res.writeHead(404);res.end('This part of the experiment has not been built.')
})
server.listen(port,'127.0.0.1',()=>console.log('VĀYU is ready at http://127.0.0.1:'+port+entry))
