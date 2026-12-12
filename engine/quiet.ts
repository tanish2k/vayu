import {Session} from './session'

// The browser may not play audio before the first interaction. Run
// the same player off the UI thread and forward only the lung and
// player measurements. Terminate this worker when Web Audio takes over.
onmessage=event=>{
  const {module,seed,values}=event.data
  const model=new Session(module)
  model.send({type:'reset',seed,values})
  const a=new Float32Array(128),b=new Float32Array(128)
  let due=performance.now()
  function pump(){
    for(let k=0;k<15;k++)model.render(a,b)
    const sensors=model.read().slice()
    postMessage({sensors,frames:model.time,held:false,drops:0,replay:false,end:false},{transfer:[sensors.buffer]})
    due=Math.max(performance.now()-60,due+40)
    setTimeout(pump,Math.max(0,due-performance.now()))
  }
  pump()
}
