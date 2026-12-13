import type {Reprise} from '../../engine/session'

export type Take={id:number,score:Reprise}
export class Takes{
 private db?:Promise<IDBDatabase>
 private open(){
   if(!this.db)this.db=new Promise((resolve,reject)=>{
      // Downloaded editions can share a file origin. Keep experimental
      // takes out of the release's library, even on the same machine.
      const r=indexedDB.open(VAYU_BREATH?'vayu-one-breath':'vayu-replay',1)
      r.onupgradeneeded=()=>r.result.createObjectStore('takes',{keyPath:'id'})
      r.onsuccess=()=>resolve(r.result)
      r.onblocked=r.onerror=()=>reject(Error('Local storage is unavailable'))
   })
   return this.db
 }
 async list(){
   const db=await this.open()
   return new Promise<Take[]>((resolve,reject)=>{
      const req=db.transaction('takes','readonly').objectStore('takes').getAll()
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
   })
 }
 async put(id:number,score?:Reprise){
    const db=await this.open()
    return new Promise<void>((resolve,reject)=>{
       const tx=db.transaction('takes','readwrite'),table=tx.objectStore('takes')
       tx.oncomplete=()=>resolve()
       tx.onabort=()=>reject(tx.error)
       if(score)table.add({id,score})
       else table.delete(id)
    })
 }
}
