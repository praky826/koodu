// Portraits of the invented sample people, drawn from shapes: no real face is in them.
//   node tools/people/draw.js OUT_DIR   writes one PNG each (content/demo/people holds them as WebP)
const F={
 meera:{skin:'#c98a5e',hair:'#1d1412',style:'wavy',top:'#cfe8a6',bg:['#5f8f6c','#24402f'],bindi:1,ear:1},
 amma:{skin:'#b97850',hair:'#241815',style:'bun',top:'#b5336a',bg:['#e8a87a','#a65a44'],bindi:1,ear:1,flower:1,saree:'#f0b52c',age:1},
 appa:{skin:'#a86a43',hair:'#2b2422',style:'side',top:'#dfe6ee',bg:['#7fa9bd','#365866'],stache:'#2b2422',glasses:1,age:1,collar:1},
 paati:{skin:'#b57a52',hair:'#d9d5cf',style:'bun',top:'#6d2f7d',bg:['#e7c27c','#a2763a'],bindi:1,ear:1,flower:1,saree:'#e2662a',glasses:1,age:2,nose:1},
 thatha:{skin:'#a4683f',hair:'#e8e4de',style:'bald',top:'#f4efe2',bg:['#93b58a','#466b4b'],stache:'#eeeae4',glasses:1,age:2,tilak:1,shawl:'#c9a24a'},
 arjun:{skin:'#b0713f',hair:'#17110f',style:'quiff',top:'#2f7dbd',bg:['#f0b57a','#b2683c'],stubble:1},
 karthik:{skin:'#8f5732',hair:'#15100e',style:'curly',top:'#f0b52c',bg:['#9b86c9','#50427d']},
 ananya:{skin:'#cf9366',hair:'#20140f',style:'plait',top:'#e0607a',bg:['#8fc7c0','#3c7a76'],bindi:1,ear:1},
 rohit:{skin:'#a96c41',hair:'#18120f',style:'side',top:'#2e8f6a',bg:['#8fb7e0','#3a6494'],beard:'#18120f'},
 aditya:{skin:'#c4875a',hair:'#1c1512',style:'curly',top:'#d95b3f',bg:['#d6c48a','#8d7a3e'],glasses:1},
 nisha:{skin:'#bd8053',hair:'#1a1210',style:'bob',top:'#7a5fc0',bg:['#f0a9a0','#b0584f'],ear:1},
 varun:{skin:'#8a5431',hair:'#130e0c',style:'crop',top:'#efeadc',bg:['#86c090','#3d7a4c'],stubble:1},
 sneha:{skin:'#cb8f63',hair:'#2a1a14',style:'wavy',top:'#2a9aa0',bg:['#f3c98a','#c08436'],glasses:1,ear:1},
 priya:{skin:'#a86b43',hair:'#1a1210',style:'plait',top:'#f07f3c',bg:['#a6c98a','#567c3e'],bindi:1,ear:1},
 nithin:{skin:'#b67a4e',hair:'#1b1411',style:'quiff',top:'#4a5a7a',bg:['#e7b0c0','#a35a72'],beard:'#1b1411'},
 harish:{skin:'#925a35',hair:'#1b1512',style:'crop',top:'#c03a4a',bg:['#9ed0dc','#41808f'],stache:'#1b1512'},
 divya:{skin:'#c68a5c',hair:'#1f1512',style:'bob',top:'#e9c94a',bg:['#a89be0','#5c4f9e'],bindi:1,ear:1},
 sanjay:{skin:'#a2663d',hair:'#1a1310',style:'side',top:'#5a9a4a',bg:['#f0c0a0','#b8744a'],glasses:1,stubble:1},
 anu:{skin:'#d09a6e',hair:'#23160f',style:'bun',top:'#3a8fc0',bg:['#f5cf8f','#c78c3c'],ear:1},
 rohan:{skin:'#bb7e52',hair:'#19120f',style:'long',top:'#30343a',bg:['#9cc7b0','#47796a'],beard:'#19120f'},
 aishwarya:{skin:'#c98d60',hair:'#1c1310',style:'wavy',top:'#b8405a',bg:['#d9d08a','#93873c'],bindi:1,ear:1,nose:1},
 kabir:{skin:'#c08458',hair:'#1d1512',style:'quiff',top:'#8a6a4a',bg:['#9ab2dc','#4a659c'],glasses:1,beard:'#1d1512'},
 tanya:{skin:'#d39d72',hair:'#4a2a1a',style:'bob',top:'#3fa77c',bg:['#f0a890','#b55f47'],ear:1},
 siddharth:{skin:'#965d37',hair:'#14100d',style:'crop',top:'#e6a03a',bg:['#8dbfd8','#386e8a'],stubble:1},
}
function shade(h,k){const n=parseInt(h.slice(1),16);return '#'+[16,8,0].map(s=>Math.max(0,Math.min(255,Math.round(((n>>s)&255)*k))).toString(16).padStart(2,'0')).join('')}
function face(k){const f=F[k],H=f.hair,s=f.skin,dk=shade(s,.78),lt=shade(s,1.14),id=k
const P=(d,c,x='')=>`<path d="${d}" fill="${c}" ${x}/>`
const strands=`stroke="${shade(H,1.5)}" stroke-opacity=".35" stroke-width="1.2" fill="none"`
const back={wavy:P('M52 96C44 44 78 26 102 27c30 1 55 22 48 68 2 22 12 36 6 62-10 20-28 20-34 14H78c-10 8-30 2-34-14-4-24 8-38 8-61z',H),plait:P('M56 92C50 44 80 28 101 28c28 0 50 20 45 62l-6 40H62z',H)+P('M136 116c14 8 18 22 12 34 8 8 6 22-2 30l-10-2c2-22-6-40-10-52z',H),bun:P('M58 92C52 48 78 32 100 32s48 14 43 58l-8 26H66z',H)+`<circle cx="100" cy="27" r="17" fill="${shade(H,.9)}"/>`,bob:P('M50 98C44 44 76 27 101 28c30 0 54 20 50 70 0 20 2 30-8 36H60c-12-6-10-20-10-36z',H),long:P('M54 98C48 46 76 28 100 28c30 0 52 22 47 68l2 46c-8 6-16 4-20-2H72c-6 6-14 6-20 2z',H)}[f.style]||''
const front={wavy:P('M62 92C60 56 82 42 108 43c-10 18-26 26-38 30-4 6-6 12-8 19zM108 43c20 0 32 20 31 48-6-14-14-28-31-48z',H),plait:P('M61 90C60 54 82 41 101 42c22 0 40 14 38 48-6-20-18-34-38-46-18 12-32 26-40 46z',H),bun:P('M61 88C61 56 80 42 101 42s39 14 38 46c-6-20-20-34-38-44-18 10-34 24-40 44z',H),bob:P('M59 96C56 54 82 40 104 41c24 0 40 18 37 54-4-12-6-20-8-24-20 2-44-2-58-12-8 10-12 22-16 37z',H),long:P('M60 94C58 54 82 40 104 41c22 1 38 20 36 52-4-16-12-30-30-38-16 14-40 16-50 39z',H),side:P('M60 86C54 46 78 30 104 31c26 0 42 18 36 54-3-8-4-16-8-20-18 0-40-2-54-14-8 8-14 18-18 35z',H),quiff:P('M61 86C52 44 74 22 106 26c30 2 42 24 33 60-2-10-6-18-10-22-18-2-40-2-56-6-6 8-10 16-12 28z',H),crop:P('M61 82C58 46 78 34 100 34s42 12 39 48c-4-10-6-16-12-20-16-6-38-6-54 0-6 4-10 10-12 20z',H),curly:[[64,70],[66,54],[78,42],[92,35],[107,35],[121,41],[132,52],[137,67],[84,50],[100,47],[116,51]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="12.5" fill="${H}"/>`).join(''),bald:P('M61 92c-6-14-4-26 2-34 0 12 2 20 2 30zM139 92c6-14 4-26-2-34 0 12-2 20-2 30z',H)}[f.style]
const wr=f.age?`<g stroke="${dk}" stroke-width="1.4" stroke-opacity="${f.age>1?.65:.35}" fill="none" stroke-linecap="round"><path d="M74 118q-4 8-1 15M126 118q4 8 1 15"/>${f.age>1?'<path d="M82 66q18-5 36 0M85 73q15-4 30 0M66 96l-5-3M66 100l-5 1M134 96l5-3M134 100l5 1"/>':''}</g>`:''
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><radialGradient id="b${id}" cx=".35" cy=".25" r="1"><stop stop-color="${f.bg[0]}"/><stop offset="1" stop-color="${f.bg[1]}"/></radialGradient><linearGradient id="s${id}" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${lt}"/><stop offset=".55" stop-color="${s}"/><stop offset="1" stop-color="${dk}"/></linearGradient><linearGradient id="t${id}" x1="0" x2="1"><stop stop-color="${shade(f.top,1.08)}"/><stop offset="1" stop-color="${shade(f.top,.72)}"/></linearGradient><radialGradient id="c${id}"><stop stop-color="#d9574a" stop-opacity=".32"/><stop offset="1" stop-color="#d9574a" stop-opacity="0"/></radialGradient></defs>
<rect width="200" height="200" fill="url(#b${id})"/>${back}
${P('M20 200c4-32 26-44 58-49h44c32 5 54 17 58 49z',`url(#t${id})`)}${P('M84 128h32v26c-4 10-28 10-32 0z',dk)}${P('M78 150c8 14 36 14 44 0l-4-5c-8 8-28 8-36 0z',s)}
${f.saree?P('M20 200c4-32 26-44 58-49l10 6c-16 12-26 26-30 43zM88 157l-10-6-14 4 26 45h26z',f.saree,'fill-opacity=".92"'):''}${f.shawl?P('M20 200c4-32 26-44 56-48-10 14-14 30-14 48z',f.shawl):''}${f.collar?P('M78 148l-8 6 14 20 16-14zM122 148l8 6-14 20-16-14z','#fff','fill-opacity=".75"'):''}
<ellipse cx="60" cy="97" rx="7" ry="11" fill="${s}"/><ellipse cx="140" cy="97" rx="7" ry="11" fill="${dk}"/>
${P('M62 84c0-30 16-44 38-44s38 14 38 44c0 34-16 58-38 58S62 118 62 84z',`url(#s${id})`)}
${f.beard?P('M62 96c2 32 18 50 38 50s36-18 38-50c-4 10-8 14-12 16-8-6-14-7-26-7s-18 1-26 7c-4-2-8-6-12-16z',f.beard,'fill-opacity=".93"'):''}${f.stubble?P('M63 98c4 28 18 45 37 45s33-17 37-45c-6 14-14 12-37 12s-31 2-37-12z',H,'fill-opacity=".2"'):''}
<circle cx="76" cy="108" r="13" fill="url(#c${id})"/><circle cx="124" cy="108" r="13" fill="url(#c${id})"/>${wr}
${front}
<g fill="none" stroke="${f.age>1?shade(H,.78):H}" stroke-width="3.4" stroke-linecap="round"><path d="M74 81q9-5.500 17-1M109 80q8-4.500 17 1"/></g>
<g><ellipse cx="83" cy="93" rx="7.600" ry="5.400" fill="#fbf7f0"/><ellipse cx="117" cy="93" rx="7.600" ry="5.400" fill="#fbf7f0"/><circle cx="84" cy="93" r="4.400" fill="#2b1a12"/><circle cx="118" cy="93" r="4.400" fill="#2b1a12"/><circle cx="85.600" cy="91.400" r="1.400" fill="#fff"/><circle cx="119.600" cy="91.400" r="1.400" fill="#fff"/><path d="M75 91q8-6.500 16.500-.5M108.500 90.500q8-6 16.500 .5" fill="none" stroke="#1c110c" stroke-width="2.200" stroke-linecap="round"/></g>
<path d="M101 95q3 9 4.500 13-5 4.500-10.500 1" fill="none" stroke="${dk}" stroke-width="2.200" stroke-linecap="round"/>
${f.beard?`<path d="M86 118q14-7 28 0" stroke="${f.beard}" stroke-width="5" fill="none" stroke-linecap="round"/>`:''}
<path d="M86 121q14 11 28 0q-14 4-28 0z" fill="#fff"/><path d="M85 120.500q15 13 30 0" fill="none" stroke="${f.bindi||f.ear?'#a43c43':'#7d3f35'}" stroke-width="2.600" stroke-linecap="round"/>
${f.stache?`<path d="M100 113c-8-5-16-1-19 5 7 1 13 1 19-1 6 2 12 2 19 1-3-6-11-10-19-5z" fill="${f.stache}"/>`:''}
${f.bindi?`<circle cx="100" cy="77" r="3" fill="#c21f3a"/>`:''}${f.tilak?`<path d="M97 60h6v14h-6z" fill="#f7efe0" fill-opacity=".9"/><path d="M99 62h2v11h-2z" fill="#c23a2a"/>`:''}${f.nose?`<circle cx="94" cy="107" r="1.700" fill="#ffd86a"/>`:''}
${f.ear?`<circle cx="60" cy="110" r="3.200" fill="#f3c14b"/><circle cx="140" cy="110" r="3.200" fill="#d79f2c"/>`:''}
${f.glasses?`<g fill="#fff" fill-opacity=".10" stroke="#2a211d" stroke-width="2.400"><rect x="70.500" y="83" width="25" height="19" rx="8"/><rect x="104.500" y="83" width="25" height="19" rx="8"/><path d="M95.500 91q4.500-3 9 0M70.500 90l-9-2M129.500 90l9-2" fill="none"/></g>`:''}
${f.flower?`<g fill="#fdfaf0">${[0,1,2,3,4,5,6].map(i=>`<circle cx="${122+i*3.6}" cy="${34+i*i*.95}" r="4"/>`).join('')}</g>`:''}</svg>`}
module.exports={F,face}
if(require.main===module)(async()=>{const fs=require('fs');const out=process.argv[2];fs.mkdirSync(out,{recursive:true});const {chromium}=require('playwright');const b=await chromium.launch();const p=await b.newPage({viewport:{width:320,height:320}});
for(const k in F){await p.setContent(`<style>body{margin:0}svg{display:block}</style>${face(k)}`);await p.screenshot({path:`${out}/${k}.png`})}
await p.setViewportSize({width:1280,height:640});await p.setContent('<style>body{margin:0;background:#0d1813}svg{width:160px;height:160px;border-radius:50%;float:left}</style>'+Object.keys(F).map(face).join(''));await p.screenshot({path:out+'/_all.png'});await b.close()})()
