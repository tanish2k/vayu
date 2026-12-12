const paths:Record<string,string>={
 down:'<path d="m5 9 7 7 7-7"/>',
 play:'<path d="M6.2 4.4Q6.2 2 8.5 3.5L20 10.7Q22 12 20 13.3L8.5 20.5Q6.2 22 6.2 19.6Z" fill="currentColor" stroke="none"/>',
 stop:'<rect x="4.5" y="4.5" width="15" height="15" rx="2" fill="currentColor" stroke="none"/>',
 pause:'<path d="M8 5V19M16 5V19" stroke-width="3"/>',
 next:'<path d="m5 5 11 7-11 7Z" fill="currentColor" stroke="none"/><path d="M18 5v14"/>',
 volume:'<path d="M3 9v6h4l5 4V5L7 9ZM16 8q4 4 0 8M19 5q7 7 0 14"/>',
 sliders:'<path d="M3 5h4m4 0h10M3 12h10m4 0h4M3 19h5m4 0h9"/><circle cx="9" cy="5" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="19" r="2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 minus:'<path d="M5 12h14"/>',
 center:'<path d="M9 4H4v5m11-5h5v5m-5 11h5v-5m-16 0v5h5"/><circle cx="12" cy="12" r="2"/>',
 help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.7 2.7 0 1 1 4 2.3q-1.3.7-1.3 2M12 17v-.1"/>',
 reset:'<path d="M3 9a9 9 0 1 1 .9 7M3 3v6h6"/>',
 close:'<path d="M5 5l14 14M5 19 19 5"/>',
 open:'<path d="M2 19V5h7l2 3h10v3M2 19l4-8h16l-4 8Z"/>',
 save:'<path d="M4 16v4h16v-4M12 3v12M7 10l5 5 5-5"/>',
 air:'<path d="M2 8h9a2.9 2.9 0 1 0-2.9-2.9M2 12h17a2.6 2.6 0 1 0-2.6-2.6M3 16h10a2.6 2.6 0 1 1-2.6 2.6"/>',
 check:'<path d="M4 13l5 5L20 6"/>'
}
export function icon(name:string,size=18){return '<svg aria-hidden="true" stroke-width="1.8" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" fill="none" width="'+size+'" height="'+size+'" viewBox="0 0 24 24">'+paths[name]+'</svg>'}
export function mark(id:string){
 const graphic=id==='willow'?'<path d="M2 18l6-3h29v6H8l-6-2ZM10 15v6m23-6v6M14 15v-3m5 3v-3m5 3v-3m5 3v-3M12.6 12h2.8m2.2 0h2.8m2.2 0h2.8m2.2 0h2.8M16 18h1m4 0h1m4 0h1"/>':id==='bb'?'<path d="M3 14h24q4 0 4 4a4 4 0 0 1-4 4H11a4 4 0 0 1 0-8M11 14h21l6-4v12l-6-5h-8M13 10v15M17 10v15M21 10v15M12 10h2m2 0h2m2 0h2"/>':
 '<path d="M2 13h4l4 2h28v5H10l-4 2H2zM6 13v9m6-7v5m23-5v5M20 10h10M24 25h6"/>'
 return '<svg viewBox="0 0 40 35" width="39" height="35" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round">'+graphic+'</svg>'
}
