import * as T from 'three'
import {metal,mesh,turned,ring,post,pipe,skin,cushion,type P,type Sculpture} from './scene'
import {clamp,idx,holes} from './instruments'

const PI=Math.PI, N=Object.keys(idx).length
const blend=(a:number,b:number,x:number)=>a+(b-a)*x

// Machine the wall on both sides of the cylinder. At each x the arc
// excludes the actual cross section of a drilled hole. Each projecting
// chimney shares its bottom edge with the remaining outside of the wall.
function drilled(group:T.Group,left:number,x:number,right:number,r:number,inside:number,hole:number,top:number,
                 wood:T.Material,core:T.Material,rim:T.Material,section:boolean){
    function subradius(u:number){
        return u<.25?blend(left,x-hole,u*4.):u>.75?blend(x+hole,right,(u-.75)*4):x-hole*Math.cos((u-.25)*2*PI)
    }
    for(const [radius,m] of [[r,wood],[inside,core]] as const){
        skin(group,m,20,section?18:36,(u,v)=>{
            const axial=subradius(u),d=(axial-x)/hole
            const alpha=Math.asin(Math.min(.998,hole*Math.sqrt(Math.max(0,1-d*d))/radius))
            const angle=blend(-alpha,section?-PI:alpha-2*PI,v)
            return [axial,radius*Math.cos(angle),radius*Math.sin(angle)]
        })
    }
    const half=section?PI:2*PI
    const diameter=hole+.015
    for(const [d,y,m] of [[hole,inside,core],[diameter,r,wood]] as const){
        skin(group,m,section?16:32,2,(u,v)=>{
            const z=-d*Math.sin(half*u)
            return [x+d*Math.cos(half*u),blend(Math.sqrt(Math.max(0,y*y-z*z)),top,v),z]
        })
    }
    skin(group,rim,section?16:32,2,(u,v)=>[x+(hole+.015*v)*Math.cos(half*u),top,-(hole+.015*v)*Math.sin(half*u)])
    if(section){
        for(const [lo,hi,ys] of [[left,x-hole,r],[x+hole,right,r],[x-hole-.015,x-hole,top],[x+hole,x+hole+.015,top]]){
            skin(group,wood,1,1,(u,v)=>[blend(lo,hi,u),blend(inside,ys,v),0])
        }
        skin(group,wood,1,1,(u,v)=>[blend(left,right,u),-blend(inside,r,v),0])
    }
}

// A hard-rubber beak, a thin blade and a ligature on the short end of the bore.
export function beak(scene:Sculpture,a:number,r:number,section:boolean){
    const g=scene.root,cap=metal(0x181819,.24,.175)
    const cane=metal(0xe6b777,.49,.05),band=scene.brass,cut=section?PI:0.
    const q=new T.Group();g.add(q)
    q.position.x=a
    const s=Math.min(1.5,r/.193)
    q.scale.set(1,s,s)
    const upper=[[-1.12,-.105],[-1.132,-.064],[-1.04,-.016],[-.745,.111],[-.648,.156],[-.51,.171],[-.216,.192],[-.155,.174]]
    const lower=(x:number)=>-.153+.087*clamp((-x-.67)/.465)**2
    const pair=(u:number)=>{
        const v=u*(upper.length-1),j=Math.min(upper.length-2,Math.floor(v))
        return [0,1].map(k=>blend(upper[j][k],upper[j+1][k],v-j))
    }
    const path=(u:number,t:number):P=>{
        const [x,y]=pair(u)
        const h=lower(x)
        const a=PI*(section?t:2*t)
        return [x,(y+h)*.5+(y-h)*.5*Math.cos(a),-(.107+.05*u)*Math.sin(a)]
    }
    skin(q,cap,36,26,path)
    if(section)skin(q,cap,36,1,(u,t)=>{const [x,y]=pair(u);return [x,y-.04*t,0]})
    turned(q,[[-.28,.166],[-.19,.186],[-.108,.185],[-.089,.195],[.024,.195],[.024,.108],[-.27,.107]],cap,0,0,cut)
    skin(q,cane,22,20,(u,t)=>{
        const b=t*2*PI
        return [-1.12+u*.819,-.152-.008*u+(.004+u*.01)*Math.cos(b),-.103*Math.sin(b)]
    })
    for(const x of [-.544,-.333]){
        turned(q,[[x-.034,.16],[x-.034,.187],[x-.029,.192],[x+.029,.192],[x+.034,.187],[x+.034,.16]],band,0,0,cut)
        post(q,[x,-.135,0],[x,-.234,0],.013,band)
        post(q,[x,-.222,-.05],[x,-.222,.04],.026,band)
    }
    turned(q,[[-.121,.186],[-.116,.201],[-.072,.201],[-.066,.186]],scene.steel,0,0,cut)
    if(!section){
        for(const z of [-.167,.167])post(q,[-.558,.015,z],[-.324,.015,z],.014,band)
    }
}

// Grain follows object space across the separately drilled spans. Warp
// the annual rings slightly to avoid the appearance of lathe grooves.
function hardwood(){
    const mat=metal(0x603121,.33,.11)
    mat.onBeforeCompile=(s)=>{
        s.vertexShader='varying vec3 woodPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n woodPoint = position;')
        s.fragmentShader='varying vec3 woodPoint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 w = woodPoint;
          w.y += .010*sin(w.x*3.3+w.y*9.)+.0025*sin(w.z*40.+w.x*6.);
          w.z += .004*sin(w.x*4.5-w.z*18.);
          float grain = length(w.yz+vec2(.55,.38))*251.;
          float stria = .5+.5*sin(grain*2.33 + .5*sin(w.x*3.));
          float wood = .965 + .138*sin(grain)+.072*sin(.358*grain+w.x)+.161*pow(stria,8.);
          diffuseColor.rgb *= vec3(wood*1.04,wood,.78*wood+.15);
        `)
    }
    return mat
}

export function willowBody(scene:Sculpture,cut:boolean){
    const b=scene.body,g=scene.root
    const r=clamp(.084+.0148*b.radius,.133,.279)
    const inside=r*.737
    const wood=hardwood(),core=metal(0x2f1b14,.68,.06),collar=metal(0x341e18,.27,.18)
    const rail=scene.steel,band=scene.brass
    const leather=metal(0xcea47c,.68,.04)
    const shell=metal(0xfbf4df,.23,.36)
    const a=-2.98,end=4.12
    const x=holes.map(i=>a+(end-a)*b['at'+i]*.01)
    const face=cut?PI:0.
    scene.pose=cut?[-.048,.042,.027,0]:[-.423,.548,.106,0]
    beak(scene,a,r,cut)
    for(const i of holes){
        const lo=i?.5*(x[i-1]+x[i]):a
        const hi=i===18?end:.5*(x[i+1]+x[i])
        const block=new T.Group();g.add(block)
        const X=x[i]
        const radius=Math.min(inside*.894,inside*b['vent'+i]/b.radius,Math.min(hi-X,X-lo)*.586)
        const h=r+.009+.0086*b['wall'+i]
        drilled(block,lo,X,hi,Math.max(.0001,r),inside,Math.max(.012,radius),h,wood,core,band,cut)
        const y=r+.068,hub=r*(cut?-.876:.98)
        const group=new T.Group()
        group.position.set(X,y,hub);block.add(group)
        const base=h-y
        const k=Math.max(.043,radius+.023)
        const cap=new T.Group();group.add(cap);cap.position.set(0,base,-hub)
        if(cut){
            post(cap,[0,0,0],[0,.023,0],k,leather)
            post(cap,[0,.021,0],[0,.043,0],k+.007,rail)
        }else{
            // The cup, leather and touchpiece rotate on the same hinge.
            post(cap,[0,.001,0],[0,.029,0],k-.002,leather)
            const c=turned(cap,[[-.007,0],[-.007,k+.009],[.018,k+.01],[.027,k],[.03,0]],rail)
            c.rotation.z=PI/2;c.position.y=.026
            const pad=mesh(cap,new T.SphereGeometry(.86*k,24,12),i===0?scene.orange:i%4===2?band:shell)
            pad.position.y=.057;pad.scale.y=.224
            ring(cap,[0,.054,0],.873*k,.0052,rail,true)
            post(group,[-.061,0,0],[.061,0,0],.034,rail)
            post(group,[0,0,.011],[0,base+.044,-hub],.022,rail)
            if(i===0||i%3===2||i===18){
                post(block,[X-.055,.075,.081],[X-.055,y,hub],.023,rail)
                ring(block,[X-.055,y,hub],.034,.0045,band)
            }
        }
        const id=184+N+i
        scene.dynamics.push(m=>{
            const amount=m?m[id]:b['lift'+i]
            group.rotation.x=amount*Math.atan((.034+.71*radius)/hub)
        })
    }
    if(!cut){
        post(g,[x[0]-.118,r+.068,r*.98],[x[18]+.117,r+.068,r*.98],.016,rail)
        for(const u of [x[0]-.107,x[18]+.103]){
            const m=mesh(g,new T.SphereGeometry(.034,20,12),band)
            m.position.set(u,r+.068,r*.98)
        }
    }
    const join=x[0]+(x[1]-x[0])*.47
    if(x[1]-x[0]>.40){
        const rim=[[join-.11,r-.005],[join-.081,r+.008],[join-.076,r+.02],
            [join-.06,r+.028],[join+.06,r+.028],[join+.076,r+.02],[join+.081,r+.008],[join+.11,r-.005]]
        turned(g,rim,collar,0,0,face)
        for(const c of [-.059,.013,.055])turned(g,[[join+c-.01,r+.024],[join+c-.01,r+.033],
            [join+c+.005,r+.033],[join+c+.005,r+.024]],Math.abs(c)<.02?rail:band,0,0,face)
    }
    // Reinforced wood at both ends. The bore itself is cylindrical.
    for(const [X,sign] of [[a,1],[end,-1]]){
        const coord=(t:number)=>X+t*sign
        turned(g,[[coord(-.018),inside],[coord(-.018),r+.025],[coord(.03),r+.047],[coord(.117),r+.045],
            [coord(.185),r+.016],[coord(.24),r+.014],[coord(.273),r-.001]],collar,0,0,face)
        for(const [loc,w,R] of [[0,.033,.045],[.073,.015,.049],[.115,.014,.049],[.221,.011,.019]]){
            const x=coord(loc)
            turned(g,[[x,r],[x,r+R],[x+w*sign,r+R],[x+w*sign,r]],loc===0?rail:band,0,0,face)
        }
    }
    if(cut){
        for(let i=0;i<128;i++)scene.wave.push([a+(end-a)*(i+.5)/128,0,.023])
        scene.field()
    }
}

const normalizedLay=[0,.008095,.032679,.074507,.13475,.21498,.317185,.44377,.59756,.78175,1.]
const loaded=[0,.00809,.03514,.08595,.165,.274,.4075,.5545,.703,.8515,1.]
const gauge=[1.58,1.37,1.158,.96,.78,.62,.49,.37,.275,.185,.095]
export function reedDetail(scene:Sculpture){
    const g=scene.root,b=scene.body
    scene.pose=[-.078,.125,-.012,2]
    const flesh=metal(0xad4539,.62,.02),pink=metal(0xcd5a47,.58,.025),palate=metal(0x7d392f,.7,.01)
    const enamel=metal(0xe8dac0,.35,.09),ebonite=metal(0x292721,.264,.19),cut=metal(0x665343,.45,.24)
    const sepia=metal(0xe6b56d,.45,.052)
    const tip=-.953,rest=1.952,scale=.366
    const gaps=[0,...holes.slice(0,10).map(i=>Math.max(0,b.facing*normalizedLay[i+1]-(b.facing-b.gap+.52*(b.jaw-.4))*loaded[i+1]))]
    const sample=(a:number[],u:number)=>{
        const p=clamp(u)*10,j=Math.min(9,Math.floor(p))
        return blend(a[j],a[j+1],p-j)
    }
    const top=(u:number)=>-.296+scale*b.facing*sample(normalizedLay,u)
    const under=(u:number)=>top(u)-scale*sample(gaps,u)
    const x=(u:number)=>blend(rest,tip,u)
    const at=(loc:number)=>(rest-loc)/(rest-tip)
    const edge=(v:number)=>under(at(v))-.115*sample(gauge,at(v))
    const wall=[[-3.84,.46],[-3.24,.85],[-2.35,1.008],[-1.82,1.02],[-1.37,.816],
      [-1.41,.654],[-1.92,.71],[-3.151,.457]]
    cushion(g,palate,[-2.49,.755],wall,.097,.93)
    cushion(g,enamel,[.212,.83],[[-.28,1.07],[.163,1.139],[.271,.936],[.273,.662],[.04,.514],[-.198,.48],[-.297,.743]],.126,1.16)
    cushion(g,flesh,[.673,.923],[[.116,1.069],[.295,1.114],[.687,1.063],[1.152,1.096],[1.391,.903],[1.268,.709],[.615,.669],[.304,.598],[.204,.826]],.25,1.22)
    // Sagittal cut through the beak, the chamber and the two rails.
    const roof=[[-.991,top(1)+.016],[-.94,top(1)+.076],[-.54,.355],[.326,.624],[1.54,.736],[2.17,.708],[2.60,.512],[3.617,.49],
      [3.615,.295],[2.296,.302],[1.76,.44],[.69,.464],[.137,.417],[-.406,.285],[-.74,.18]]
    cushion(g,ebonite,[1.39,.557],roof,.139,1.24)
    // Carry the flat reed table into the chamber outlet. In the section
    // the rear wall is visible, but does not cover the aperture or tongue.
    const chamber=skin(g,ebonite,38,30,(u,t)=>{
        const q=PI*t
        const y=blend(.462,.292,clamp((u-.4)*3.))
        return [blend(.567,3.83,u),blend(-.296,y,.5+.5*Math.cos(q)),-.538*Math.sin(q)]
    })
    chamber.obj.frustumCulled=false
    const join=turned(g,[[1.558,.295],[1.554,.387],[2.196,.457],[3.86,.46],[3.86,.294],[1.558,.295]],ebonite,0,0,PI)
    join.position.y=-.003
    skin(g,sepia,12,20,(u,t)=>[blend(rest-.004,3.49,u),-.297-.097*(1.-Math.cos(t*PI*2)),-.216+.404*Math.sin(t*PI*2)])
    for(const z of [-.672,.102]){
        const cross=skin(g,z>0?cut:ebonite,28,12,(u,t)=>[x(u),top(u)+.021+.021*Math.cos(t*2*PI),z+.048*Math.sin(t*2*PI)])
        cross.obj.frustumCulled=false
    }
    // Display the reduced beam shape measured at ten contact points.
    const blade=skin(g,sepia,80,22,(u,t)=>{
        const a=2*PI*t
        const height=.103*sample(gauge,u)+.022
        return [x(u),under(u)-.5*height*(1.-Math.cos(a)),-.216+.405*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.236]
    })
    const jaw=[[-.39,-1.07],[-.037,-.747],[.144,-.459],[.317,-.26],[.598,-.261],[.861,-.46],[.964,-.796],[.81,-1.15],[.224,-1.237]]
    const lower=cushion(g,flesh,[.433,-.789],jaw,.19,1.23)
    cushion(g,enamel,[.171,-1.094],[[-.13,-1.313],[-.057,-1.013],[.163,-.864],[.352,-.806],[.475,-.95],[.409,-1.204],[.344,-1.362]],.126,1.22)
    const arch=[[-3.72,-.563],[-3.62,-.05],[-3.19,.084],[-2.66,.081],[-2.08,-.093],[-1.728,-.214],[-1.451,-.273],
      [-1.36,-.38],[-1.47,-.563],[-1.806,-.722],[-2.46,-.939],[-3.33,-.817]]
    const tongue=cushion(g,pink,[-2.61,-.437],arch,.195,1.12)
    for(let j=0;j<128;j++)scene.wave.push([blend(tip-.11,3.62,j/127),0,.0])
    scene.field()
    scene.dynamics.push(m=>{
        if(m&&m[160+idx.source]===1)for(let i=1;i<=10;i++)gaps[i]=Math.max(0,m[169+N+i])
        blade.refresh()
        const lift=m?.[160+idx.tongue]??b.tongue
        const t=m?.[182+N]??b.tip
        const pos=(m?.[160+idx.freeSpan]??b.freeSpan)-25.
        for(let j=2;j<=5;j++){
            const p=.124+.23*(j-2)+.047*pos
            jaw[j]=[p,edge(p)-[.125,.018,.013,.157][j-2]]
        }
        lower()
        arch[2][1]=-.096+.375*lift
        arch[3][1]=-.12+.374*lift
        arch[5]=[-1.728+.363*t,-.25+.27*t]
        arch[6]=[-1.408+.457*t,blend(-.32,edge(tip)-.012,t)]
        arch[7]=[-1.336+.555*t,blend(-.443,edge(tip)-.073,t)]
        arch[8]=[-1.473+.439*t,-.567+.182*t]
        tongue()
        for(let j=0;j<128;j++){
            const u=j/127
            scene.wave[j][1]=blend(top(1)-.18*gaps[10],.026,clamp((u-.04)/.281))
        }
    })
}
