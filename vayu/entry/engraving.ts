// Built once, from the same model as the player. The little horn follows
// valve 3, the centre bypass, valve 1 and the bell return, in that order.
import {foldedTrumpet,center,type Path} from '../../engine/brass/layout'
import {trumpet} from '../../engine/hands'
const horn=foldedTrumpet(trumpet.base)
const end=horn.bell[0],height=horn.bell[1]
const n=(v:number)=>Number(v.toFixed(2))
const path=(q:Path)=>'M'+q.map(([x,y])=>n(x)+' '+n(-y)).join('L')
const line=path(horn.path([1,0,1]))
const pathA=path(horn.main.line)
const back=path(horn.rear.line)
const split=horn.wall!
const flank=(d:number)=>split.filter((p,i)=>i%3===0||i===split.length-1).map(([x,y])=>n(end+x)+' '+n(-height+y*d))
const outline=flank(-1)
const bowl='M'+outline.join('L')+'L'+flank(1).reverse().join('L')+'Z'
const pipe=(d:string,r=12.5)=>`<path d="${d}" stroke-width="${r+1}" stroke="#be8852"/><path d="${d}" stroke-width="${r-1.5}" stroke="#1d1007"/><path d="${d}" stroke-width="${r-4.1}" stroke="#82532e" opacity=".33"/><path d="${d}" transform="translate(0 ${-r*.281})" stroke="#ffcc88" opacity=".79" stroke-width="1.4"/>`
const valve=(i:number)=>{
 const x=center(i)[0]
 const top=i===1?-42:-31
 return `<g transform="translate(${x})" stroke-width="1">
    <rect x="-9" y="-20" width="18" height="112" rx="5" fill="url(#turned)"/>
    <rect x="-2.6" y="${top}" width="5.2" height="21" fill="#402017"/>
    <rect x="-9.4" y="${top-4.5}" width="18.8" height="5.9" rx="2.5" fill="#f6c88f"/>
    ${[-23,5,83].map(y=>`<rect x="-10.1" y="${y}" width="20.2" height="5.4" rx="1.8" fill="url(#turned)"/>`).join('')}
    <path d="M-7 -15V1M-7 15V79" stroke="#ffe6b7" opacity=".5"/>
 </g>`
}
export const engraving=`<svg id="intake" viewBox="-16 -104 591 216" fill="none" stroke="#daa56c" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <defs>
    <linearGradient id="turned">
       <stop stop-color="#452411"/><stop offset=".16" stop-color="#ad6838"/><stop offset=".34" stop-color="#3b2317"/><stop offset=".86" stop-color="#21120c"/><stop offset="1" stop-color="#f5b462"/>
    </linearGradient>
    <linearGradient id="mouth" x1="0" x2="0" y1="0" y2="1">
       <stop stop-color="#ffda9a"/><stop offset=".22" stop-color="#482409"/><stop offset=".44" stop-color="#7c4519"/><stop offset=".58" stop-color="#2f1607"/><stop offset=".88" stop-color="#2d1508"/><stop offset="1" stop-color="#eeac57"/>
    </linearGradient>
    <linearGradient id="shell" x1="0" x2="0" y1="0" y2="1">
       <stop stop-color="#f2ab63"/><stop offset=".27" stop-color="#3d1c0c"/><stop offset=".39" stop-color="#c57f42"/><stop offset=".45" stop-color="#4a290f"/><stop offset=".5" stop-color="#2b150c"/><stop offset=".57" stop-color="#221206"/><stop offset=".7" stop-color="#9c5327"/><stop offset="1" stop-color="#ffcf90"/>
    </linearGradient>
 </defs>
 <g class="metalwork">
    ${pipe(back,15)}
    <path d="${bowl}" fill="url(#shell)" stroke-width="1.5"/>
    <path d="M${flank(-.69).join('L')} M${flank(.84).join('L')}" stroke="#ffdfb3" opacity=".84" stroke-width="1.15"/>
    <path d="M${flank(-.32).join('L')} M${flank(.5).join('L')}" opacity=".45"/>
    <ellipse cx="546" cy="-17" rx="8.5" ry="61.9" stroke-width="3.5" fill="url(#turned)" stroke="#ecb670"/>
    <ellipse cx="546.8" cy="-17" rx="8.1" ry="60.7" stroke="#fff1be"/>
    <path d="M131 -13V-3M368 -8V6M391 12V55" stroke-width="3"/>
    <path d="M309 -4C286 -4 285 -33 308 -33" stroke-width="3.3"/>
    <path d="M316 36a10.5 10.5 0 1 1 .1 0M316 37v6" stroke-width="2.7"/>
    ${pipe(path(horn.routes[2].slide),11.7)}
    ${pipe(pathA)}
    ${[58,65,337,344,392,412].map(x=>`<rect x="${x}" y="-7" width="4" height="14" fill="url(#turned)"/>`).join('')}
    <path d="M-1 -12H6C14 -12 10 -5 22 -5H60V5H22C10 5 14 12 6 12H-1Z" fill="url(#mouth)"/>
    <path d="M5 -11V11M23 -5V5M40 -4V4"/>
    <path d="M-1 -11V11" stroke-width="4"/>
    ${[0,1,2].map(valve).join('')}
    ${pipe(path(horn.routes[0].slide),10.7)}
    <path d="M436 59q10 -3 13 -13l2 1q-3 11 -14 14Z" stroke-width="1.35"/>
 </g>
 <g id="current" stroke-linecap="round" stroke-linejoin="round">
    <path pathLength="1" d="${line}" stroke="#00d9ec" stroke-width="8" class="halo"/>
    <path pathLength="1" d="${line}" stroke="#73fcff" stroke-width="2.48"/>
 </g>
 <circle id="front" cx="0" cy="0" r="3.5" stroke="#cfffff" fill="#f5ffff"/>
</svg>`
