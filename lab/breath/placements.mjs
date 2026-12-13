// Under an answer pattern independent of the recording side, these are
// all the ways to assign two A and two B recordings within each group.
// Keep this listener's choices fixed. A fixed-side strategy always scores
// exactly half, one reason not to use an independent binomial model.
function balanced(answers,group,first,match){
 const groups=new Map()
 for(const trial of answers){
    const key=trial.source+'-'+group(trial)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(trial)
 }
 let histogram=[1]
 for(const rows of groups.values()){
    if(rows.length!==4||rows.filter(first).length!==2)throw Error('Incomplete group')
    const next=new Array(histogram.length+4).fill(0)
    for(const order of ['AABB','ABAB','ABBA','BAAB','BABA','BBAA']){
       const hits=rows.filter((a,j)=>match(a,order[j]==='A')).length
       histogram.forEach((number,i)=>next[i+hits]+=number)
    }
    histogram=next
 }
 return histogram
}
export function placements(answers){
 const histogram=balanced(answers,a=>a.player,a=>a.human==='A',(a,A)=>(a.chosen==='A')===A)
 const correct=answers.filter(a=>a.chosen===a.human).length
 const total=histogram.reduce((a,b)=>a+b,0)
 const equalOrHigher=histogram.slice(correct).reduce((a,b)=>a+b,0)
 return {total,equalOrHigher,histogram}
}

// A separate question for the open test. Under no effect of player
// version, keep all the pitches, human sides and answers fixed. Within
// each source and human side, exactly two of the four trials use each
// player. A release hit or an experimental miss contributes +1, so
// subtracting 8 yields release hits minus experimental hits.
export function versions(answers){
 if(answers.length!==16)throw Error('Expected a complete open test')
 const hit=a=>a.chosen===a.human
 const release=a=>a.player==='release'
 const histogram=balanced(answers,a=>a.human,release,(a,old)=>hit(a)===old)
 const difference=answers.filter(a=>hit(a)===release(a)).length-8
 const total=histogram.reduce((a,b)=>a+b,0)
 const asExtreme=histogram.reduce((s,h,i)=>s+(Math.abs(i-8)>=Math.abs(difference)?h:0),0)
 return {difference,total,asExtreme,histogram}
}
