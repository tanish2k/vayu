// An offline file embeds base64. A hosted view can feed the exact same
// bytes directly from a streamed response, with no base64 round trip.
export function bytesOf(value:string|Uint8Array<ArrayBuffer>){
   if(typeof value!=='string')return value
   const raw=atob(value)
   const a=new Uint8Array(raw.length)
   for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i)
   return a
}
