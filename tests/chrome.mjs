import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
export const url=process.env.SOTTO_URL||pathToFileURL(resolve('Sotto.html')).href
export async function visit(run,{width=1440,height=900,flat=false}={}){
 const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(chrome)?chrome:undefined),
 args:['--mute-audio','--enable-unsafe-swiftshader',...(flat?['--disable-webgl']:[])]})
 const page=await browser.newPage({viewport:{width,height},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
 page.on('requestfailed',req=>console.error(req.failure()))
 page.on('console',x=>{
   if(x.type()==='error'){errors.push(x.text());console.error(x.text().slice(0,300))}
   else if(!x.text().includes('GPU stall'))console.log(x.text().slice(0,300))
 })
 page.setDefaultTimeout(6500)
 const shot=async(label,region='')=>{
   await page.waitForTimeout(180)
   const target=region?page.locator(region):page
   await target.screenshot({path:resolve('build',label+'.png'),...(region?{}:{fullPage:true})})
 }
 try{
   await page.goto(url)
   await page.waitForSelector('#dial-pressure')
   await page.evaluate(()=>document.fonts.ready)
   await run(page,shot)
   if(errors.length)throw Error(errors.join('\n'))
 }finally{await browser.close()}
}
