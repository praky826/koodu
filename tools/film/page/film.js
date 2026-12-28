const V=id=>TT.v[id][0],VE=id=>TT.v[id][1],ST=id=>TT.st[id],BT=TT.beat,talk=(t,...ids)=>ids.some(id=>t>=V(id)&&t<VE(id))?1:0
const keys=Object.keys(TT.st),NX=id=>{const n=keys[keys.indexOf(id)+1];return n?ST(n):TT.dur}
/** A feature's own name, as the app calls it. */
const title=(s,x,y,name,sub,t0,{size=128,ink='#fff',hl='#a8502a',mute}={})=>{const w=words(s,name.split(' ').map(q=>`*${q}*`).join(' ').replace(/\* \*/g,'~'),`left:${x}px;top:${y}px;font-size:${size}px;color:${ink};white-space:nowrap`,t0,.16,{hl}),e=el(s,`left:${x+4}px;top:${y+size*1.27}px;font:650 37px/1.25 var(--f);color:${mute||ink};white-space:nowrap`,sub);sfx('name',t0,1);return t=>{w(t);const k=out(P(t,t0+.35,t0+.9));tf(e,{y:(1-k)*18,o:k})}}
const swap=(t,at,...e)=>e.forEach(x=>x.style.opacity=1-P(t,at-.28,at-.02))
const yardBg=(p,f='yard-dusk.webp',css='')=>img(p,IMG.p(f),`left:-60px;top:-420px;width:2040px;height:1852px;${css}`)
const blob=(p,x,y,r,c)=>el(p,`left:${x-r}px;top:${y-r}px;width:${2*r}px;height:${2*r}px;border-radius:50%;background:${c}`)
const glow=(p,x,y,r,c)=>el(p,`left:${x-r}px;top:${y-r}px;width:${2*r}px;height:${2*r}px;border-radius:50%;background:radial-gradient(circle,${c},#0000 68%)`)
const S1=(id,bg,kind,build,o)=>scene(ST(id),NX(id),bg,kind,build,o)
const LF="'Fraunces Variable','Baloo Thambi 2 Variable','Baloo 2 Variable','Baloo Tamma 2 Variable','Anek Bangla Variable','Anek Gurmukhi Variable','Anek Telugu Variable','Anek Malayalam Variable','Anek Gujarati Variable','Anek Odia Variable','Anek Devanagari Variable','Noto Sans Ol Chiki','Noto Sans Meetei Mayek','Noto Naskh Arabic'"
const LG=[['कूडु','हिन्दी'],['কুডু','বাংলা'],['ਕੂਡੂ','ਪੰਜਾਬੀ'],['కూడు','తెలుగు'],['കൂടു','മലയാളം'],['કૂડુ','ગુજરાતી'],['ಕೂಡು','ಕನ್ನಡ'],['କୂଡୁ','ଓଡ଼ିଆ'],['कूडू','मराठी'],['কুডু','অসমীয়া'],['ᱠᱩᱰᱩ','ᱥᱟᱱᱛᱟᱲᱤ'],['کوڈو','اردو'],['कुडु','नेपाली'],['ꯀꯨꯗꯨ','ꯃꯩꯇꯩꯂꯣꯟ'],['कुडू','कोंकणी'],['ڪوڊو','سنڌي'],['कूडु','मैथिली'],['کوڈو','کٲشُر'],['कूडू','डोगरी'],['कुडु','बड़ो'],['कूडु','संस्कृतम्'],['கூடு','தமிழ்'],['Koodu','English']]

{const e=LG.findIndex(x=>x[1]==='தமிழ்'),x=LG.splice(e,1)[0];LG.push(x)}

/* 1. One word, every language: they fly past, and the Tamil one lands. */
S1('lang','radial-gradient(1200px 900px at 50% 50%,#20402f,#0b140f 75%)','cut',(s,t0,t1)=>{
  const ink=[C.go,C.ink,C.clay,'#ffe2a8',C.bloom],n=LG.length,m=motes(s,26,'#ffe2a8',3);sfx('riser',0,1)
  const kc=el(s,'inset:0','<canvas width=1920 height=1080></canvas>').firstChild,g=kc.getContext('2d')
  const L=LG.map(([w,nm],i)=>{const last=i===n-1,at=last?1.46:i/(n-1)*1.5,e=el(s,'inset:0;display:grid;place-content:center;text-align:center',`<div style="font:600 ${last?430:330}px/1.25 ${LF};color:${last?'#fff':ink[i%5]};white-space:nowrap">${w}</div><div style="font:650 44px/1.4 var(--f),${LF};color:#ffffffb8">${nm}</div>`);sfx('tick',at,.35+i/45);last&&sfx('whoosh',2.0,.8);return{e,at,last,dx:last?0:Math.cos(i*2.4)*420,dy:last?0:Math.sin(i*2.4)*235}})
  return t=>{m(t);g.clearRect(0,0,1920,1080);g.strokeStyle='#fff5dc';g.lineWidth=3;for(let j=0;j<7;j++){const u=((t*.62+j/7)%1),r=60+u*u*1500;g.globalAlpha=Math.sin(Math.PI*u)*.33;for(const sd of[1,-1]){g.beginPath();for(let i=0;i<=360;i++){const l=i/12,a=l/30*Math.PI*2+t*.25+j,o=r*(1+sd*.06*Math.sin(l*Math.PI));g.lineTo(960+Math.cos(a)*o,540+Math.sin(a)*o)}g.stroke()}}
    L.forEach((l,i)=>{const u=(t-l.at+.16)/(l.last?.5:.44);if(l.last){const v=(t-1.3)/1.3,z=.17*Math.pow(24,v);l.e.style.visibility=v>0&&v<1?'visible':'hidden';l.e.style.zIndex=9;tf(l.e,{s:z,o:P(v,.06,.3)*(1-P(v,.88,1))});return}const on=u>0&&u<1;l.e.style.visibility=on?'visible':'hidden';if(on){const z=.16*Math.pow(22,u);tf(l.e,{x:l.dx*z*.55,y:l.dy*z*.55,s:z*.62,o:P(u,.12,.42)*(1-P(u,.66,1))})}})}
})

/* 2. The line. */
S1('tag',C.cream,'iris',(s,t0,t1)=>{
  const b1=blob(s,1700,1010,430,C.go),b2=blob(s,190,70,260,'#f7c9ae'),cam=el(s,'inset:0'),m=mark(cam,'left:640px;top:170px;width:180px;height:180px',t0-.1,'#4f8a4a','#e0703d'),w=el(cam,`left:845px;top:176px;font:560 160px/1 var(--head);color:${C.dk};letter-spacing:-.025em`,'Koodu')
  const l=words(cam,'A little closer to the people\nwho feel like *home.*',`left:0;right:0;top:480px;text-align:center;font-size:122px;color:${C.dk}`,V('tag')+.02,.27,{hl:'#cfe8a6'})
  return t=>{m(t);l(t);const k=spring(t,t0+.12,1.9,6);tf(w,{x:(1-k)*-70,o:cl(k*1.6)});tf(b1,{s:out(P(t,t0-.3,t0+.8))+(t-t0)*.05});tf(b2,{s:out(P(t,t0-.2,t0+.9))+(t-t0)*.04});tf(cam,{s:1+(t-t0)*.012})}
})

/* 3. Two fullbacks invert into midfield; the ball leaves for the sky. */
S1('team','#1b5a37','leaves',(s,t0,t1)=>{
  const pitch=el(s,'left:0;top:0;width:1920px;height:1080px;transform-origin:50% 60%',`<svg width="1920" height="1080">${Array.from({length:8},(_,i)=>`<rect x="0" y="${i*135}" width="1920" height="135" fill="${i%2?'#1f6640':'#1a5937'}"/>`).join('')}<g fill="none" stroke="#ffffffb0" stroke-width="6"><rect x="120" y="-300" width="1680" height="1330"/><path d="M120 330H1800"/><circle cx="960" cy="330" r="190"/><path d="M560 1030V800H1360V1030M760 1030V930H1160V1030"/></g></svg>`)
  const ar=el(s,'inset:0',`<svg width="1920" height="1080" fill="none" stroke="${C.go}" stroke-width="12" stroke-linecap="round"><path class="a" pathLength="1" d="M310 780C330 670 420 610 560 580"/><path class="a" pathLength="1" d="M1610 780C1590 670 1500 610 1360 580"/></svg>`),pa=[...ar.querySelectorAll('.a')]
  const mk=(f,n,css)=>{const e=el(s,'left:0;top:0;width:0;height:0'),r=el(e,`left:-130px;top:-130px;width:260px;height:260px;border-radius:50%;overflow:hidden;background:#888;box-shadow:0 0 0 8px ${C.go},0 26px 50px #0009`);img(r,`../../../data/film/team/${f}.png`,css);el(e,`left:-200px;width:400px;top:148px;text-align:center`,`<span style="display:inline-block;background:${C.dk};color:#fff;font:700 40px var(--f);padding:.22em .8em;border-radius:99px">${n}</span>`);return e}
  const a=mk('prakyath','Prakyath','width:333px;height:333px;left:-40px;top:-19px'),b=mk('saswat','Saswat','width:645px;height:645px;left:-192px;top:-172px'),c=mk('rohit','Rohit','width:343px;height:343px;left:-46px;top:-16px')
  const ball=el(s,'width:54px;height:54px;margin:-27px','<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#fff" stroke="#111" stroke-width="1.5"/><path d="M20 12l7 5-3 8h-8l-3-8zM20 1v7M38 17l-7 2M31 36l-5-7M9 36l5-7M2 17l7 2" fill="#111" stroke="#111" stroke-width="2"/></svg>')
  const top=words(s,'Built by the',`left:0;right:0;top:50px;text-align:center;font-size:62px;color:#fff;text-shadow:0 4px 20px #0006`,t0+.02,.07)
  const big=el(s,`left:0;right:0;top:116px;text-align:center;font:560 132px/1.1 var(--head);letter-spacing:-.022em;color:${C.go};text-shadow:0 6px 24px #0008;white-space:nowrap`,'<span id="inv" style="display:inline-block">Inverted</span> Fullstack'),inv=big.querySelector('#inv')
  s.appendChild(ball);const bk=[...ball.querySelectorAll('path')],bc=ball.querySelector('circle');sfx('kick',t0+.5,1);sfx('kick1',t0+1.5,1);sfx('whoosh',t0+1.72,1);const K=t1-.5
  return t=>{top(t);const u=t-t0,r=io(P(u,.42,1.1)),z=inn(P(t,K,t1));tf(pitch,{s:1.02+u*.03+z*.6});const L=bezier([[290,790],[310,680],[430,610],[600,650]],r),R=bezier([[1630,790],[1610,680],[1490,610],[1320,650]],r)
    const lean=Math.sin(Math.PI*r)*16,p1=spring(u,-.1,2.4,8),p2=spring(u,-.04,2.4,8),p3=spring(u,.02,2.4,8);tf(a,{x:L[0],y:L[1],s:p1,r:lean});tf(b,{x:R[0],y:R[1],s:p2,r:-lean});tf(c,{x:960,y:lp(830,770,r),s:p3})
    pa.forEach(p=>{p.style.strokeDasharray=`${out(P(u,.3,.95))} 2`;p.style.opacity=(1-P(u,1.2,1.5))*.85});const k1=P(u,.5,.83),k2=P(u,.88,1.18),k3=P(u,1.22,1.5);let bx=k3>0?lp(1320,960,out(k3)):k2>0?lp(600,1320,out(k2)):lp(960,600,out(k1)),by=(k3>0?lp(500,600,out(k3)):500)-Math.sin(Math.PI*(k3||k2||k1))*70;bx=lp(bx,1480,out(P(t,K,t1)));by=lp(by,250,out(P(t,K,t1)));tf(ball,{x:bx,y:by,r:bx*1.2+z*160,o:P(u,.3,.4),s:1+z*85});bk.forEach(p=>p.style.opacity=1-P(z,.02,.3));bc.style.stroke=z>.02?'none':'#111';bc.style.fill=z>.05?'#fdf6e0':'#fff'
    const k=spring(u,.02,2.2,7);tf(big,{s:.7+.3*k,o:cl(k*2)});inv.style.transform=`rotate(${180*(1-spring(u,.55,1.5,6.5))}deg)`}
})

const keyShape=0
/* 4. The problem, in three shots: the city, the nights, and home going quiet. */
S1('p','#070d1c','cut',(s,t0,t1)=>{
  const a=V('p1'),b=V('p2'),c=V('p3')
  sfx('city',t0,b-t0+3.4);sfx('land',t0+.02,.45);sfx('glide',t0+.5,1)
  // inside
  const world=el(s,'inset:0;transform-origin:0 0'),room=el(world,'left:0;top:0;width:1920px;height:1080px;overflow:hidden;background:#0b1526')
  el(room,'inset:0;background:radial-gradient(900px 700px at 26% 66%,#2b4a72,#0b1526 75%)');const win=el(room,'left:60px;top:110px;width:430px;height:470px;border-radius:26px;overflow:hidden;border:14px solid #16263c;background:linear-gradient(#0b1230,#2a2f5d)',Array.from({length:7},(_,i)=>`<div style="position:absolute;left:${i*62-10}px;bottom:0;width:56px;height:${130+(i*71)%170}px;background:#0a1020">${Array.from({length:8},(_,j)=>`<i style="position:absolute;left:${9+(j%2)*22}px;top:${16+(j>>1)*32}px;width:12px;height:15px;background:${(i*3+j*5)%4?'#1b2745':'#ffd98a'}"></i>`).join('')}</div>`).join(''))
  const aadi=person(room,'aadi','left:150px;top:410px;width:700px;height:700px;filter:saturate(.75) brightness(.85)');el(room,'left:-20px;top:995px;width:1100px;height:110px;background:#0a0f1c');el(room,'left:640px;top:830px;width:280px;height:178px;background:#1d2c45;border-radius:16px 16px 0 0;transform:skewX(-8deg);box-shadow:-60px -20px 150px #6ea5ec66')
  // the city around his window: the room sits in it at one sixth
  const WX=1060,WY=560,Q=6,city=el(s,'inset:0;transform-origin:0 0')
  const bl=(n,y0,col,lit,seed)=>{let h='';for(let i=0;i<n;i++){const x=i*(2100/n)-90,w=2100/n+6,top=y0+rnd(i+seed)*230;h+=`<rect x="${x}" y="${top}" width="${w}" height="${1300-top}" fill="${col}"/>`;for(let r=0;r<22;r++)for(let q=0;q<4;q++){const X=x+18+q*(w-30)/4,Y=top+24+r*34;if(X>WX-30&&X<WX+350&&Y>WY-30&&Y<WY+210)continue;if(rnd(i*97+r*13+q*7+seed)<lit)h+=`<rect x="${X}" y="${Y}" width="${(w-30)/4-12}" height="17" rx="2" fill="${['#ffd98a','#ffc46b','#9fc4f3'][Math.floor(rnd(r+q+i)*3)]}" opacity="${.35+rnd(r*3+q+i)*.6}"/>`}}return h}
  const back=el(city,'inset:0',`<svg width="1920" height="1080" style="overflow:visible"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0a1130"/><stop offset=".7" stop-color="#28305f"/><stop offset="1" stop-color="#4a3a68"/></linearGradient><mask id="hole"><rect x="-100" y="-100" width="2300" height="1500" fill="#fff"/><rect x="${WX}" y="${WY}" width="320" height="180" rx="4" fill="#000"/></mask></defs><g mask="url(#hole)"><rect x="-100" y="-100" width="2200" height="1400" fill="url(#sky)"/>${Array.from({length:70},(_,i)=>`<circle cx="${rnd(i)*1920}" cy="${rnd(i+90)*480}" r="${1+rnd(i+30)*2}" fill="#fff" opacity="${.2+rnd(i+7)*.6}"/>`).join('')}<circle cx="1480" cy="250" r="300" fill="#fff" opacity=".05"/><circle cx="1480" cy="250" r="190" fill="#fff" opacity=".07"/><circle cx="1480" cy="250" r="112" fill="#fdf6e0"/><g fill="#e9dfc4"><circle cx="1445" cy="225" r="20"/><circle cx="1510" cy="285" r="27"/><circle cx="1515" cy="205" r="12"/></g>${bl(15,470,'#141a3a',.22,1)}${bl(9,610,'#0c1129',.34,40)}<rect x="${WX-34}" y="${WY-230}" width="388" height="900" fill="#0a0e22"/><rect x="${WX-10}" y="${WY-10}" width="340" height="200" rx="8" fill="#1d2748"/></g></svg>`)
  const rain=el(s,'inset:0','<canvas width=1920 height=1080></canvas>').firstChild,rg=rain.getContext('2d')
  const nm=words(s,'This is Aadi.','left:1060px;top:300px;font-size:120px;color:#fff',a+.12,.14),h1=words(s,'New city.\nFirst job.',`left:1062px;top:470px;font-size:84px;color:#a9c4ea`,a+1.5,.32)
  const A1=[...s.children].slice(-2)
  // the nights
  const clock=el(s,`left:1010px;top:150px;font:540 200px/1 var(--head);color:#cfe0f7;letter-spacing:-.03em`,''),day=el(s,`left:1020px;top:362px;font:700 48px var(--f);color:#7f97bb`)
  const ph=phone(s,[],[],{w:300}),o=ph.over;o.style.background='linear-gradient(#1a2438,#0d1424)';const am=badge(o,'amma',150,'#ffffff55');tf(am.e,{x:195,y:300});el(o,'left:0;right:0;top:400px;text-align:center;font:540 50px var(--head);color:#fff','Amma');const la=el(o,'left:0;right:0;top:470px;text-align:center;font:650 25px var(--f);color:#94a8c8','Last call: 9 days ago');const cb=el(o,'left:140px;top:610px;width:110px;height:110px;border-radius:50%;background:#3c8f55',`<svg viewBox="0 0 78 78" width="110" height="110">${GL.call.replace('#0d1f16','#fff')}</svg>`);const dim=el(o,'inset:0;background:#05080f')
  const notes=['Call Amma','Call Thatha','Call home'].map((n,i)=>{sfx('pop',b+1.15+i*.62,.5);sfx('tock',b+1.15+i*.62,.5);return el(s,`left:${1015+i*30}px;top:${470+i*122}px;background:#ffffff14;box-shadow:inset 0 0 0 2px #ffffff2e;color:#fff;border-radius:28px;padding:20px 32px;font:650 42px var(--f);white-space:nowrap`,`${n} <span style="color:#ffab84">· tomorrow</span>`)})
  // home
  const hm=el(s,'inset:0;overflow:hidden;background:#1a0e08'),hb=yardBg(hm);const lampG=glow(hm,960,520,900,'#ffb45a55'),pl=tulsi(hm,960,1000,520),th=person(hm,'thatha','left:110px;top:400px;width:720px;height:720px'),pt=person(hm,'paati','left:1100px;top:410px;width:700px;height:700px'),shade=el(hm,'inset:0;background:radial-gradient(1000px 800px at 50% 62%,#0a0e1c55,#070b18f2)'),qt=words(hm,'And home goes quiet.','left:0;right:0;top:130px;text-align:center;font-size:112px;color:#fff;text-shadow:0 6px 40px #000',c+.05,.24)
  const moon=el(s,'left:1480px;top:250px;width:0;height:0;z-index:30'),md=el(moon,'left:-112px;top:-112px;width:224px;height:224px;border-radius:50%;background:#fdf6e0');const lf=el(s,'width:90px;height:130px;margin:-65px -45px;z-index:20',`<svg viewBox="-40 -55 80 110" width="100%" height="100%"><path d="${LEAF}" fill="${C.go}"/><path d="M0-42V44" stroke="#0d1f1655" stroke-width="3"/></svg>`)
  sfx('crickets',c-.35,3);sfx('heart',c+.1,1);sfx('leafup',c+1.35,1)
  return t=>{const u=t-t0;{const mk=out5(P(u,0,.62));moon.style.display=u<.7?'block':'none';md.style.transform=`scale(${lp(18,1,mk)})`;md.style.opacity=1-P(u,.5,.68)}
    // push in through the window, slow then sure
    const zk=io(P(t,t0+.35,a+1.05)),z=Math.pow(Q,zk),cx=lp(WX+160,960,0),px=lp(960,WX+160,cl(zk*1.15)),py=lp(540,WY+90,cl(zk*1.15)),X=960-px*z,Y=540-py*z
    const show=t<b+3.95;world.style.display=show&&t<c?'block':'none';city.style.display=t<a+1.1?'block':'none'
    const drift=1+Math.max(0,t-a-.95)*.012;const sl=-110*io(P(t,b-.25,b+.6));world.style.transform=`translate(${X+WX*z+sl}px,${Y+WY*z}px) scale(${z/Q*drift})`;city.style.transform=`translate(${X}px,${Y}px) scale(${z})`
    rain.style.opacity=(1-P(t,a+.6,a+1.15))*.6;rg.clearRect(0,0,1920,1080);rg.strokeStyle='#bcd3f5';rg.lineWidth=2;rg.beginPath();for(let i=0;i<150;i++){const v=1500+rnd(i)*900,x=(rnd(i+7)*2100-t*160+6000)%2000,y=(rnd(i+70)*1200+t*v)%1200-60;rg.moveTo(x,y);rg.lineTo(x-6,y+34+rnd(i)*30)}rg.stroke()
    const k=P(t,b,c-.2);aadi.up(t,{sad:t>b+.2?1:.0,tilt:lp(0,9,k),nod:lp(0,9,k),look:[t<b?.7:.8,lp(.1,1,k)]})
    nm(t);h1(t);const fo=1-P(t,b-.3,b+.05);A1.forEach(e=>e.style.opacity=fo);A1.forEach(e=>e.style.display=t<b+.1?'block':'none')
    const co=P(t,b-.05,b+.35)*(1-P(t,c-.3,c));clock.style.opacity=day.style.opacity=co;const N=3,nn=Math.min(N-1,Math.floor((t-b)/1.05)),f=cl((t-b-nn*1.05)/.85),mins=lp(21*60+40,24*60+7,io(cl(f)))
    const hh=Math.floor(mins/60)%24,mm=Math.floor(mins%60);clock.textContent=`${hh%12||12}:${String(mm).padStart(2,'0')}`;day.textContent=(hh>=12?'pm':'am')+' · '+(hh>=12?['Monday','Tuesday','Wednesday']:['Tuesday','Wednesday','Thursday'])[Math.max(0,nn)]
    const pk=spring(t,b-.05,1.7,6);ph.up(t,{x:845,y:lp(1500,640,pk),rx:4,ry:-14,r:-5,s:.96,o:1-P(t,c-.3,c)});am.up(t,{});dim.style.opacity=lp(0,.82,io(P(t,b+2.6,b+3.4)));tf(cb,{s:1+.06*Math.sin(t*7)});la.textContent=`Last call: ${9+Math.max(0,nn)} days ago`
    notes.forEach((e,i)=>{const q=spring(t,b+1.15+i*.62,2,7);tf(e,{s:.6+.4*q,o:cl(q*1.5)*(1-P(t,c-.35,c))})})
    const hk=io(P(t,c-.45,c+.25));hm.style.display=hk>0?'block':'none';hm.style.opacity=hk;const d=P(t,c+.3,t1-.35);tf(hb,{s:1.12-.05*P(t,c-.4,t1)});pl.up(t,3,{});th.up(t,{sad:1,look:[1,.7],tilt:3,nod:4});pt.up(t,{sad:1,look:[-1,.6],tilt:-4,nod:4});lampG.style.opacity=1-d*.85;shade.style.opacity=.55+.45*d;qt(t)
    const lk=P(t,c+1.3,t1),lx=lp(960,960,lk)+Math.sin(lk*7)*130*(1-lk),ly=lp(800,400,io(lk));tf(lf,{x:lx,y:ly,s:lp(.35,1.5,io(lk)),r:lp(80,-26,io(lk))+Math.sin(lk*9)*20,o:P(lk,0,.12)});lf.style.filter=`drop-shadow(0 0 ${30*lk}px #cfe8a6)`}
},{bars:1})

/* 5. That leaf becomes the logo. */
S1('sol','#0b1610','glow',(s,t0,t1)=>{
  const a=V('s1'),b=V('s2');sfx('hit',t0+.05,1);sfx('strum',t0+.1,1)
  const g0=glow(s,960,430,1000,'#3f7a4aaa'),rays=el(s,'left:-540px;top:-1070px;width:3000px;height:3000px;opacity:.5',`<svg viewBox="-1500 -1500 3000 3000">${Array.from({length:18},(_,i)=>`<path d="M0 0L${Math.cos(i*Math.PI/9)*2200} ${Math.sin(i*Math.PI/9)*2200}L${Math.cos(i*Math.PI/9+.12)*2200} ${Math.sin(i*Math.PI/9+.12)*2200}Z" fill="#cfe8a6" opacity=".09"/>`).join('')}</svg>`),mo=motes(s,34,'#ffe9b8',9)
  const kn=el(s,'inset:0','<canvas width=1920 height=1080></canvas>').firstChild,kg=kn.getContext('2d')
  const cam=el(s,'inset:0;transform-origin:50% 50%'),m=mark(cam,'left:780px;top:130px;width:360px;height:360px',t0+.02),ta=el(cam,'left:0;right:0;top:520px;text-align:center;font:600 250px/1.2 var(--head);color:#fff','கூடு'),en=el(cam,'left:0;right:0;top:530px;text-align:center;font:560 230px/1.2 var(--head);letter-spacing:-.025em;color:#fff','Koodu')
  const nest=words(cam,'Tamil for *nest*','left:0;right:0;top:830px;text-align:center;font-size:84px;color:#cfe8a6',a+1.95,.3,{hl:'#a8502a'})
  const fam=['thatha','paati','amma','appa','arjun','ananya','aadi','karthik'].map((n,i)=>badge(s,n,150,[C.go,C.clay,C.bloom][i%3])),pos=[[230,300],[1690,300],[170,620],[1750,620],[300,900],[1620,900],[480,130],[1440,130]]
  const by=el(s,'left:0;right:0;top:700px;text-align:center;font:600 46px var(--f);color:#b2c3b6','powered by'),sv=wordmark(s,128,'left:574px;top:790px'),sw=el(s,'left:0;top:760px;width:220px;height:200px;background:linear-gradient(100deg,#0000,#ffffffd0,#0000);mix-blend-mode:overlay')
  sfx('shine',b+.35,1)
  return t=>{mo(t);m(t);rays.style.transform=`rotate(${t*5}deg)`;tf(g0,{s:.8+.2*out(P(t,t0,t0+1))+Math.sin(t*2)*.02});nest(t)
    const x=io(P(t,a+1.7,a+2.1));const kk=spring(t,a+1.05,1.8,6);tf(ta,{s:.7+.3*kk,o:cl(kk*2)*(1-x),blur:x*14});tf(en,{o:x,blur:(1-x)*14,s:lp(1.05,1,x)})
    const mv=io(P(t,b-.3,b+.3));tf(cam,{y:-165*mv,s:1-.28*mv});nest&&(cam.lastChild.style.opacity=1-mv)
    fam.forEach((f,i)=>{const q=out(P(t,a+2.2+i*.07,a+2.9+i*.07)),o=io(P(t,b-.25,b+.25));f.up(t,{look:[pos[i][0]<960?1:-1,0],laugh:t>a+2.4?1:0});tf(f.e,{x:lp(pos[i][0]+(pos[i][0]<960?-500:500),pos[i][0],q),y:pos[i][1]+Math.sin(t*1.8+i)*9,s:q*(1-.15*o)})})
    kg.clearRect(0,0,1920,1080);kg.lineWidth=4;kg.lineCap='round';kg.setLineDash([3,15]);kg.lineDashOffset=-t*40;pos.forEach(([X,Y],i)=>{const q=out(P(t,a+2.4+i*.06,a+3.3));kg.globalAlpha=q*.7*(1-mv*.6);kg.strokeStyle=[C.go,C.clay,C.bloom][i%3];kg.beginPath();const yy=lp(330,250,mv);kg.moveTo(X,Y);kg.quadraticCurveTo((X+960)/2,Y*.5+yy*.5-90,lp(X,X<960?800:1120,q),lp(Y,yy,q));kg.stroke()})
    const q=out(P(t,b+.05,b+.45));tf(by,{y:(1-q)*30,o:q});const z=out(P(t,b+.4,b+1));tf(sv,{x:(1-z)*-60,o:z});tf(sw,{x:lp(300,1700,P(t,b+.75,b+1.7)),o:Math.sin(Math.PI*P(t,b+.75,b+1.7))})}
},{from:[960,400]})

/* 6. The first minute with Koodu */
S1('onb',C.bg,'iris',(s,t0,t1)=>{
  const a=V('o1'),x1=a+1.42,x2=a+2.85;glow(s,960,620,980,'#2c5a40aa');const mo=motes(s,18,C.go,5)
  const ph=phone(s,[['n2-lang',0],['n11-interests',x1-.12,'left'],['n9b',x2-.1,'left'],['n8-plant',t1-.72,'left']],[[x1-.25,130,694],[x1+.35,210,144],[x1+.75,110,196],[x2-.22,195,784],[t1-.14,195,731]],{w:438})
  const H=['Pick your\n*language.*','Share what\nyou *love.*','Bring your\n*people* in.'].map((h,i)=>words(s,h,'left:110px;top:130px;font-size:104px',[a,x1,x2][i]+.02,.13,{hl:['#3f7a40','#a8502a','#3f7a40'][i]})),HE=[...s.children].slice(-3)
  const tl=tool(s,110,470,'globe','Sarvam 105B','sarvam-105b-conversations','Put the app into 10 languages',a+.45,{to:[740,560]})
  const LN=['हिन्दी','தமிழ்','বাংলা','ಕನ್ನಡ','తెలుగు','മലയാളം','मराठी','ગુજરાતી','ਪੰਜਾਬੀ','ଓଡ଼ିଆ'].map((n,i)=>el(s,`left:${1270+(i%2)*300}px;top:${120+(i>>1)*175}px;font:600 78px/1.4 ${LF};color:${[C.go,C.ink,C.clay,C.bloom][i%4]};white-space:nowrap`,n))
  const IN=['Cricket','Music','Movies','Cooking','Travel','Festivals','History','Fitness'].map((n,i)=>pill(s,n,`left:${1270+(i%2)*290}px;top:${170+(i>>1)*175}px`,i%3===1?C.clay:C.c2,i%3===1?'#2b0f05':C.go,46))
  const FM=['amma','appa','paati','arjun','ananya','karthik'].map((n,i)=>({b:badge(s,n,190,[C.go,C.clay,C.bloom][i%3],['Amma','Appa','Paati','Arjun','Ananya','Karthik'][i]),x:[1390,1690][i%2],y:[220,530,840][i>>1]}));sfx('pops',x1+.1,1);sfx('pops',x2+.1,1)
  return t=>{mo(t);tl(t);const p=t<x1-.1?0:t<x2-.1?1:2;H.forEach((h,i)=>{h(t);HE[i].style.opacity=i===p?1:0});ph.up(t,{x:960,y:lp(1400,548,out5(P(t,t0-.35,t0+.6))),rx:3,ry:lp(-14,6,P(t,t0,t1)),r:-1,s:1.04})
    LN.forEach((e,i)=>{const k=spring(t,a+.1+i*.06,1.9,7),o=1-P(t,x1-.3,x1);tf(e,{s:k*lp(.7,1,o),o,y:Math.sin(t*1.8+i)*9})});IN.forEach((e,i)=>{const k=spring(t,x1+.05+i*.06,1.9,7),o=1-P(t,x2-.3,x2);tf(e,{s:k*lp(.7,1,o),o,y:Math.sin(t*1.8+i)*9})});FM.forEach((f,i)=>{f.b.up(t,{look:[-1,0],laugh:i%2&&t>x2+.6?1:0});tf(f.b.e,{x:f.x,y:f.y+Math.sin(t*1.8+i)*8,s:spring(t,x2+.05+i*.08,1.9,7)})})}
},{from:[960,250]})

/* 7. The tulsi */
S1('tul','#2a160e','dive',(s,t0,t1)=>{
  const a=V('t1'),q=V('t2')-.12,bg=yardBg(s);el(s,'inset:0;background:linear-gradient(90deg,#0d1813ee 0,#0d181380 42%,#0000 68%),linear-gradient(#0000 60%,#0d181399)');const lamp=glow(s,1420,700,760,'#ffb45a40'),mo=motes(s,30,'#ffe2a8',21);sfx('bell',t0+.35,1);sfx('birds',t0+.2,1);sfx('growlong',q+.05,1)
  const cam=el(s,'inset:0;transform-origin:74% 70%'),p=tulsi(cam,1420,960,860),big=words(s,'Then plant\na *tulsi.*','left:640px;top:120px;font-size:112px',a+.05,.2,{hl:'#4f8a4a'}),sub=words(s,'The heart of so many\nIndian homes.','left:644px;top:400px;font-size:54px;color:#f4d9b4',a+1.35,.16),two=words(s,'You talk.\n*It~grows.*','left:640px;top:120px;font-size:124px',q+.1,.3,{hl:'#4f8a4a'}),K=[...s.children].slice(-3)
  const ph=phone(s,[['n8-plant',0],['yard',a+.55,'fade']],[[q+.05,48,428]],{w:432}),dl=el(s,`left:648px;top:455px;font:540 92px var(--head);color:${C.go}`,''),no=pill(s,'Grown by you, not by AI','left:646px;top:600px','#0d1f16e0',C.go,38),fam=['amma','appa','paati','arjun','ananya'].map((n,i)=>badge(s,n,142,i%2?C.clay:C.go)),pos=[[1085,860],[1200,640],[1290,350],[1670,330],[1810,600]]
  return t=>{mo(t);tf(bg,{s:1.03+(t-t0)*.016});tf(cam,{s:lp(1.12,1,out(P(t,t0,a+2)))+Math.max(0,t-q)*.018});big(t);sub(t);two(t);const x=io(P(t,q-.2,q+.05));K[0].style.opacity=K[1].style.opacity=1-x;K[2].style.opacity=x;const g=P(t,q+.35,t1-.35),day=lp(1,16,io(g)),rv=P(t,t0,a+.6);p.up(t,t<q-.05?30:day,{bloom:t<q?1:0,pulse:t<q?.25*Math.sin(t*2)**2:Math.sin(Math.PI*g)*.8});if(t>q-.35&&t<q+.12)p.e.style.opacity=Math.abs(P(t,q-.35,q-.1)-1)+P(t,q-.08,q+.12);else p.e.style.opacity=1
    dl.textContent='Day '+Math.round(day);dl.style.opacity=P(t,q+.3,q+.6);tf(no,{s:spring(t,q+.95,1.9,7)});ph.up(t,{x:330,y:548,rx:3,ry:lp(4,14,P(t,t0,t1)),r:-2});lamp.style.opacity=.7+.3*Math.sin(t*3);fam.forEach((f,i)=>{const k=spring(t,q+.2+i*.14,2,7);tf(f.e,{x:pos[i][0],y:pos[i][1]+Math.sin(t*1.8+i)*8,s:k});f.up(t,{talk:k>0&&(Math.floor(t*2.2)+i)%2?.9:0,laugh:(Math.floor(t*2.2)+i)%2?0:1,look:[pos[i][0]<1400?1:-1,.2]})})}
},{from:[960,300]})

/* 8. A photo */
S1('pho',C.cream,'aperture',(s,t0,t1)=>{
  const a=V('f1'),m=a+1.35;sfx('shutter',m+.12,1);blob(s,1570,560,600,'#f7c9ae');const tA=tool(s,96,400,'mic','Dictate','dictate','Turns spoken words into text',m+.75,{to:[790,640]}),tB=tool(s,96,574,'eye','Gemma 4','gemma4','Describes it for Thatha’s call',m+1.3,{to:[790,700],c:C.clay})
  const ph=phone(s,[['camera',0],['cam-share',m+.3,'left'],['cam-done',m+2.0,'left']],[[m+.1,195,715],[m+1.86,195,739]],{w:436}),q=words(s,'Something new\nhappened?',`left:96px;top:92px;font-size:88px;color:${C.dk}`,a+.02,.16),h=hud(s,96,812,16,17,m+2.05,'You shared.<br>It grew a day.')
  const HE=[...s.children].filter(e=>e.textContent.startsWith('Something')),nm=title(s,96,96,'Photos','Share it the moment it happens',a+2.62,{size:140,ink:C.dk,hl:C.go,mute:'#4d6355'})
  const who=person(s,'aadi','left:1290px;top:470px;width:640px;height:640px'),pol=el(s,'left:1360px;top:90px;width:370px;height:450px;background:#fff;padding:18px;border-radius:14px;box-shadow:0 30px 60px #0006');img(pol,IMG.d('terrace'),'left:18px;top:18px;width:334px;height:345px;object-fit:cover');el(pol,`left:0;right:0;bottom:22px;text-align:center;font:520 38px var(--head);color:${C.dk}`,'my terrace');const am=badge(s,'amma',150,C.clay),fl=el(s,'inset:0;background:#fff;pointer-events:none')
  return t=>{q(t);nm(t);swap(t,a+2.62,...HE);h(t);tA(t);tB(t);ph.up(t,{x:1010,y:548,rx:3,ry:lp(-14,-4,P(t,t0,t1)),r:2,s:1.03});who.up(t,{look:[-1,-.1],laugh:t>m+1.9?1:0});const k=spring(t,m+.35,1.8,6.5);tf(pol,{s:k,r:lp(-30,6,cl(k))});tf(am.e,{x:1790,y:470,s:spring(t,m+1.95,2,7)});am.up(t,{laugh:1,look:[-1,-.4]});fl.style.opacity=t>m+.12?(1-P(t,m+.12,m+.42))*.5:0}
})

/* 9. A story: her voice, his language. */
S1('sto',C.bg,'bars',(s,t0,t1)=>{
  const a=V('f2'),d=a+5.62,x=a+7.95;glow(s,360,700,820,'#6d2f7d66');const mo=motes(s,16,C.bloom,33);sfx('radio',a+.3,1)
  const q=words(s,'Remembered\nsomething?','left:1290px;top:92px;font-size:98px',a+.02,.16),r=words(s,'*Just~say~it.*','left:1290px;top:92px;font-size:118px',a+1.2,.16,{hl:'#a8502a'}),HE=[...s.children].slice(-2),nm=title(s,1290,92,'Echoes','Family stories, in their own voice',a+2.6,{size:146})
  const tA=tool(s,1290,400,'mic','Dictate','dictate','Writes down her words',d,{to:[1206,560],w:570}),tB=tool(s,1290,574,'globe','Sarvam Translate','sarvam-translate:v1','Carries it into his language',x,{to:[1206,700],w:570,c:C.bloom})
  const ph=phone(s,[['recording',0],['story',d+.25,'left'],['story-tr',x+.55,'fade']],[[d+.05,195,395],[x+.4,240,489]],{w:436}),pa=person(s,'paati','left:60px;top:500px;width:600px;height:600px')
  const VN=[['appa','A second-hand scooter',C.go],['paati','காலை வானொலி',C.clay]].map(([n,tx,c],i)=>{const y=410+i*150,e=el(s,`left:1290px;top:${y}px;width:570px;height:128px;border-radius:64px;background:#17271f;box-shadow:0 20px 44px -14px #000b,inset 0 0 0 2px ${c}55`),b=badge(e,n,100,c);tf(b.e,{x:66,y:64});el(e,'left:136px;top:18px;font:540 36px/1.25 var(--head);white-space:nowrap',tx);const w=Array.from({length:34},(_,j)=>el(e,`left:${138+j*12}px;top:86px;width:6px;height:36px;margin-top:-10px;border-radius:4px;background:${c}`));sfx('pop',a+3.35+i*.35,.6);return{e,b,w,i}})
  const bars=Array.from({length:22},(_,i)=>el(s,`left:${592+i*7}px;top:0;width:0;height:0`)),wv=el(s,'inset:0','<canvas width=1920 height=1080></canvas>').firstChild,g=wv.getContext('2d')
  const b=bubble(s,'காலையில் ஐந்து மணிக்கு<br>என் அப்பா வானொலியைப் போடுவார்.','left:56px;top:130px',a+.55,{size:32,bg:C.clay,ink:'#2b0f05'}),c=bubble(s,'“At five in the morning my father<br>would switch on the radio.”','left:56px;top:292px',x+.5,{size:36,bg:C.bloom,ink:'#241033'}),h=hud(s,1290,812,17,18,x+.95,'A story kept.<br>It grew a day.')
  return t=>{mo(t);q(t);r(t);const z=io(P(t,a+1.0,a+1.2));HE[0].style.opacity=1-z;HE[1].style.opacity=z*(1-P(t,a+2.32,a+2.58));nm(t);VN.forEach(v=>{const k=spring(t,a+3.35+v.i*.35,2,7),o=io(P(t,d-.45+v.i*.08,d-.05+v.i*.08));tf(v.e,{s:.75+.25*k,x:o*620,o:cl(k*1.6)*(1-o)});v.b.up(t,{talk:.9});const pr=(t-a-3.6-v.i*.3)/2.2;v.w.forEach((e,j)=>{e.style.transform=`scaleY(${.2+.8*Math.abs(Math.sin(j*1.9+v.i)*Math.sin(j*.7+2))})`;e.style.opacity=j/34<pr?1:.3})});h(t);b(t);c(t);tA(t);tB(t);ph.up(t,{x:990,y:548,rx:3,ry:lp(12,-4,P(t,t0,t1)),r:-1,s:1.03});pa.up(t,{talk:t<d+1&&t>a+.4?1:0,laugh:t>x+.6?1:0,look:[1,0]})
    g.clearRect(0,0,1920,1080);const on=P(t,a+.5,a+.9)*(1-P(t,d+.9,d+1.3));for(let i=0;i<30;i++){const k=i/30,X=510+k*250,Y=800-Math.sin(k*2.2)*70,A=(6+60*Math.abs(Math.sin(t*8-i*.55)*Math.sin(t*3.1+i*.3)))*on*Math.sin(Math.PI*k);g.fillStyle=i%3?C.go:C.clay;g.globalAlpha=.95*on;g.beginPath();g.roundRect(X,Y-A,5,A*2+4,3);g.fill()}}
})

/* 10. A quest */
S1('que',C.clay,'flip',(s,t0,t1)=>{
  const a=V('f3'),m=a+2.5;blob(s,1570,520,600,'#f6b48f');const q=words(s,'Nothing\nto say?',`left:96px;top:92px;font-size:120px;color:#2b0f05`,a+.02,.18)
  const tA=tool(s,96,400,'mind','Sarvam 105B','sarvam-105b-conversations','Writes four ideas for your family',m+.1,{to:[790,420],w:620}),tB=tool(s,96,574,'check','Sarvam Prism','sarvam-prism','Picks the one that suits you today',m+1.75,{to:[790,560],w:620,c:'#ffd9c4'}),h=hud(s,96,812,18,19,m+3.05,'A quest done.<br>It grew a day.')
  const ph=phone(s,[['yard2',0],['quest',m+1.95,'up']],[[m+1.8,220,205]],{w:436})
  const HE=[...s.children].filter(e=>e.textContent.startsWith('Nothing')),nm=title(s,96,96,'Today’s Quest','One small thing to do together',a+1.42,{size:98,ink:'#2b0f05',hl:'#ffd9a8',mute:'#5a2614'})
  const CD=['Swap one song\neach','Cook Paati’s\nrasam together','Ask Thatha about\nhis favourite game','Find the oldest\nphoto you have'].map((n,i)=>{sfx('card',m+.55+i*.16,.7);return el(s,`left:${1290+(i%2)*300}px;top:${110+(i>>1)*210}px;width:280px;height:188px;border-radius:28px;background:#fff8ef;color:#2b0f05;box-shadow:0 24px 44px -12px #0007;display:grid;place-content:center;text-align:center;font:540 32px/1.15 var(--head);padding:8px`,n.replace('\n','<br>'))})
  const who=person(s,'aadi','left:1270px;top:500px;width:600px;height:600px'),th=badge(s,'thatha',180,C.go);sfx('ding',m+2,1)
  return t=>{q(t);nm(t);swap(t,a+1.42,...HE);h(t);tA(t);tB(t);ph.up(t,{x:1010,y:548,rx:3,ry:lp(-12,-2,P(t,t0,t1)),r:1,s:1.03});const pk=io(P(t,m+1.85,m+2.25));CD.forEach((e,i)=>{const k=spring(t,m+.55+i*.16,1.9,7),w=i===2;tf(e,{x:w?lp(0,150,pk):0,y:Math.sin(t*2+i)*5+(w?lp(0,-190,pk):0),s:k*(w?1+pk*.22:1-pk*.25),ry:(1-cl(k))*90,o:w?1:1-pk*.96});e.style.zIndex=w?5:1;e.style.background=w&&pk>.4?C.go:'#fff8ef'});who.up(t,{look:t<m+2?[-.4,-1]:[.1,-1],talk:0,laugh:t>m+2.3?1:0});tf(th.e,{x:1790,y:470,s:spring(t,m+2.4,2,7)});th.up(t,{laugh:1,look:[-1,.2]})}
})

/* 11. A group call. One place in the ring stays empty. */
S1('cal','#0f1b29','tiles',(s,t0,t1)=>{
  const a=V('f4'),m=a+1.35;sfx('ring',a+.1,.7);sfx('ring',a+.55,.7);sfx('join',m+.1,1);glow(s,1010,560,900,'#28507699');const q=words(s,'Missing\neveryone?','left:96px;top:92px;font-size:112px',a+.02,.16),HE=[...s.children].slice(-1),r=title(s,96,96,'Group Call','Video, voice, or text the group',a+1.8,{size:120})
  const tl0=tool(s,96,470,'globe','Sarvam Translate','sarvam-translate:v1','Texts, in your own language',m+.75,{to:[790,620]}),h=hud(s,96,812,19,21,m+1.35,'You talked.<br>It grew two days.')
  const out4=[['paati',1420,180],['appa',1720,270],['karthik',1790,570],['ananya',1690,860],['arjun',1400,900]].map(([n,x,y],i)=>({b:badge(s,n,200,[C.go,C.clay,C.bloom][i%3]),x,y}))
  const rays=el(s,'inset:0;z-index:0',`<svg width="1920" height="1080" stroke="${C.go}" stroke-width="5" stroke-dasharray="4 18" stroke-linecap="round">${out4.map(o=>`<path d="M1010 548L${o.x} ${o.y}"/>`).join('')}</svg>`);s.insertBefore(rays,s.children[1])
  const ph=phone(s,[['yard',0],['groupcall',m-.02,'up']],[[m-.14,48,428]],{w:436}),g=el(ph.over,`left:0;top:72px;width:390px;height:612px;background:#0d1813`),nm=[['amma','Amma'],['arjun','Arjun'],['ananya','Ananya'],['aadi','You']],bgs=['#a65a44','#b2683c','#3c7a76','#24402f'],tl=nm.map(([n,l],i)=>{const e=el(g,`left:${10+(i%2)*189}px;top:${8+(i>>1)*306}px;width:181px;height:298px;border-radius:18px;overflow:hidden;background:linear-gradient(${bgs[i]},#1c2a22)`),p=person(e,n,'left:-22px;top:66px;width:225px;height:225px');el(e,'left:9px;bottom:9px;background:#000a;color:#fff;border-radius:9px;padding:3px 9px;font:650 14px var(--f)',l);return{e,p}})
  return t=>{q(t);r(t);swap(t,a+1.8,...HE);h(t);tl0(t);ph.up(t,{x:1010,y:548,rx:2,ry:lp(10,-4,P(t,t0,t1)),r:-1,s:1.04+Math.sin(t*50)*(t<m-.1?.005:0)});g.style.opacity=t>m+.28?1:0;tl.forEach((x,i)=>{const w=(i+Math.floor(t*2.4))%2;x.p.up(t,{talk:w?.9:0,laugh:w?0:1});tf(x.e,{s:spring(t,m+.28+i*.09,2,8)})});rays.style.opacity=out(P(t,m+.2,m+.7))*.8;out4.forEach((o,i)=>{tf(o.b.e,{x:o.x,y:o.y+Math.sin(t*1.9+i)*9,s:spring(t,m+.25+i*.1,2,7)});const w=(i+Math.floor(t*2))%2;o.b.up(t,{laugh:w,talk:w?0:1,look:[-1,0]})})}
})

/* 12. The weekly wrap */
S1('wra',C.go,'whip',(s,t0,t1)=>{
  const a=V('f5');blob(s,1250,1130,820,'#b5d684');const q=words(s,'Every\n_Saturday…_',`left:96px;top:92px;font-size:92px;color:${C.dk}`,a+.02,.3,{co:'#a43d16'}),at=[0,a+1.75,a+2.75,a+3.75];at.slice(1).forEach(x=>sfx('card',x,.8))
  const HE=[...s.children].slice(-1),nm=title(s,96,96,'Weekly Wrapped','Your family’s week, to relive together',a+1.42,{size:94,ink:C.dk,hl:'#f6b48f',mute:'#3d5a35'})
  const tA=tool(s,96,400,'mind','Sarvam 105B','sarvam-105b-conversations','Writes the story of your week',a+2.0,{to:[1030,470],w:590}),tB=tool(s,96,574,'voice','Bulbul v4','bulbul:v4-flash','Reads it to you, in your language',a+3.1,{to:[1030,640],w:590,c:C.clay}),tags=['Most laughs','Most loved','Story of the week','What you did'].map((n,i)=>pill(s,n,`left:${[100,390,100,470][i]}px;top:${[800,800,900,900][i]}px`,i%2?C.clay:C.dk,i%2?'#2b0f05':C.go,40))
  const side=['wrap1','wrap3','wrap2'].map(n=>{const e=el(s,'width:370px;height:800px;margin:-400px 0 0 -185px;border-radius:46px;overflow:hidden;box-shadow:0 40px 70px #0007;border:9px solid #0a0d0b');img(e,IMG.s(n),'inset:0;width:100%;height:100%');return e})
  const ph=phone(s,[['wrap0',0],['wrap1',at[1],'left'],['wrap3',at[2],'left'],['wrap4',at[3],'left']],[[at[1]-.1,343,784],[at[2]-.1,343,784],[at[3]-.1,343,784]],{w:436}),wv=el(s,'inset:0;pointer-events:none','<canvas width=1920 height=1080></canvas>').firstChild,g=wv.getContext('2d')
  return t=>{q(t);nm(t);swap(t,a+1.42,...HE);tA(t);tB(t);const k=out(P(t,t0,t0+.8));side.forEach((e,i)=>tf(e,{x:1290+[-255,285,480][i]*k,y:575+[30,20,60][i],r:[-9,8,15][i]*k,s:[.92,.92,.84][i]}));ph.up(t,{x:1290,y:548,rx:3,ry:lp(-10,8,P(t,t0,t1)),s:1.03});tags.forEach((e,i)=>tf(e,{s:spring(t,a+3.3+i*.25,2,7),r:i%2?2:-2}))}
})

/* The keypad phone: a make of no one's. */
const KEYPAD=`<svg viewBox="0 0 220 470" width="100%" height="100%"><rect x="6" y="6" width="208" height="458" rx="46" fill="#22292b"/><rect x="6" y="6" width="208" height="458" rx="46" fill="none" stroke="#5b676a" stroke-width="5"/><rect x="82" y="22" width="56" height="8" rx="4" fill="#0b0f10"/><rect x="26" y="44" width="168" height="142" rx="14" fill="#0b0f10"/><rect x="33" y="51" width="154" height="128" rx="9" fill="${C.go}"/><rect x="30" y="204" width="46" height="30" rx="14" fill="#2f8f49"/><rect x="144" y="204" width="46" height="30" rx="14" fill="#c53b2d"/><rect x="84" y="200" width="52" height="42" rx="18" fill="#4a5659"/>${['1','2','3','4','5','6','7','8','9','*','0','#'].map((n,i)=>`<rect x="${28+(i%3)*57}" y="${256+Math.floor(i/3)*48}" width="50" height="39" rx="14" fill="#e9e4d6"/><text x="${53+(i%3)*57}" y="${285+Math.floor(i/3)*48}" text-anchor="middle" font-family="Nunito Variable" font-weight="800" font-size="26" fill="#22292b">${n}</text>`).join('')}</svg>`
const keypad=(p,w,css='')=>{const e=el(p,`width:${w}px;height:${w*470/220}px;margin:${-w*235/220}px 0 0 ${-w/2}px;filter:drop-shadow(0 34px 34px #0009);${css}`,KEYPAD),l=el(e,`left:15%;width:70%;top:10.8%;height:27.3%;display:grid;place-content:center;text-align:center;color:${C.dk};font:750 ${w*.105}px/1.15 var(--f)`,'');return{e,l}}
const arcs=(p,x,y,c=C.go)=>{const a=[0,1,2].map(()=>el(p,`left:${x-130}px;top:${y-130}px;width:260px;height:260px;border-radius:50%;border:9px solid ${c}`));return(t,on)=>a.forEach((e,i)=>{const k=((t*1.5+i/3)%1);tf(e,{s:.6+k*2.1,o:on*(1-k)*.85})})}

const simulated=s=>el(s,`right:44px;bottom:96px;padding:9px 20px;border-radius:99px;background:#0d1813c9;color:#f3d9a4;font:650 26px var(--f)`,'Simulated call, sample family')

/* 13. One empty place in the ring: Thatha. */
S1('e1','#150b06','dip',(s,t0,t1)=>{
  const a=V('e1'),CX=1290,CY=560;sfx('strum2',t0+.1,1);sfx('land',a+.5,.6);sfx('crickets',t0,3);const bg=yardBg(s,'yard-dusk.webp'),dk=el(s,'inset:0;background:linear-gradient(90deg,#130a05f0,#130a0560 60%,#0000)'),lamp=glow(s,CX,CY,760,'#ffb45a55'),mo=motes(s,22,'#ffd08a',61)
  const q=words(s,'But Thatha has\na *button~phone.*','left:110px;top:330px;font-size:108px',a+.03,.2,{hl:'#a8502a'}),no=pill(s,'No apps. No smartphone.','left:114px;top:620px','#0d1813d9','#fff',44)
  const ring=el(s,`left:${CX-330}px;top:${CY-330}px;width:660px;height:660px;border-radius:50%;border:7px dashed #ffd9a0;box-shadow:0 0 90px #ffb45a66`),fam=['amma','appa','paati','aadi','arjun','ananya','karthik'].map((n,i)=>badge(s,n,150,[C.go,C.clay,C.bloom][i%3])),clip=el(s,`left:${CX-490}px;top:${CY-450}px;width:980px;height:980px`),th=person(clip,'thatha','inset:0'),k=keypad(s,250);k.l.textContent='7:30 pm'
  return t=>{mo(t);q(t);tf(bg,{s:1.06+(t-t0)*.02});lamp.style.opacity=.5+.5*P(t,a,a+1);const o=io(P(t,a+.1,a+.75));ring.style.transform=`rotate(${t*14}deg) scale(${lp(.36,1,o)})`;ring.style.opacity=1-P(t,a+.7,a+1.1)
    fam.forEach((f,i)=>{const an=-Math.PI/2+(i+.5)/7*Math.PI*2+t*.1,R=lp(330,900,o);tf(f.e,{x:CX+Math.cos(an)*R,y:CY+Math.sin(an)*R*.98,s:lp(1,.7,o)*spring(t,t0-.2,2,8),o:1-P(o,.45,.9)});f.up(t,{look:[-Math.cos(an),-Math.sin(an)]})})
    th.up(t,{look:[-.7,1],tilt:-4,nod:4});tf(clip,{s:lp(.8,1,o),y:(1-o)*50,o});const z=spring(t,a+.65,1.8,6);tf(k.e,{x:CX-255,y:lp(1500,790,z),r:-9+Math.sin(t*2)*1.5});tf(no,{s:spring(t,a+1.25,1.9,7)})}
},{bars:1})

/* 14. Koodu calls him, and tells him the news. */
scene(ST('e2'),ST('e4'),'#2a160d','whip',(s,t0,t1)=>{
  const a=V('e2'),pick=V('k1')-.22,n=V('e3');const g=V('e2b'),ge=VE('e2b');sfx('phone',a+1.9,.3);sfx('phone',a+2.7,.3);sfx('phone',ge+.04,1);sfx('phone',ge+.52,1);sfx('phone',ge+1.0,.8);sfx('click',pick,1);sfx('crickets',t0,8)
  const bg=yardBg(s,'yard-dusk.webp','filter:brightness(.68)');el(s,'inset:0;background:linear-gradient(90deg,#0d1813 20%,#0d181300 66%)');const lamp=glow(s,1540,600,800,'#ffb45a50'),mo=motes(s,20,'#ffd08a',77)
  const wire=el(s,'inset:0',`<svg width="1920" height="1080" fill="none"><path class="w0" pathLength="1" stroke="${C.go}55" stroke-width="5" stroke-dasharray="1 2"/><path class="w1" pathLength="100" stroke="${C.go}" stroke-width="10" stroke-linecap="round" stroke-dasharray="1.6 3.2"/></svg>`),w0=wire.querySelector('.w0'),w1=wire.querySelector('.w1')
  const ph=phone(s,[['elder',0]],[[a+.62,195,608]],{w:420}),q=words(s,'So Koodu *calls~him.*','left:620px;top:160px;font-size:112px',a+.05,.2,{hl:'#4f8a4a'}),w2=words(s,'The family’s news,\nin _his_ _language._','left:620px;top:150px;font-size:88px',n,.22,{co:C.go}),W=[...s.children].slice(-2),nm=title(s,620,160,'The Grandparent Call','Family news, on any phone that rings',g+.1,{size:104,hl:'#4f8a4a',mute:'#dfe9cf'}),NM=[...s.children].slice(-2)
  const ar=arcs(s,1440,650),th=person(s,'thatha','left:1140px;top:300px;width:830px;height:830px'),k=keypad(s,240)
  const cards=[['terrace','Aadi’s terrace'],['dosa','Amma’s dosa'],['carrom','Arjun’s carrom']].map(([d,nm],i)=>{const e=el(s,'width:270px;height:310px;margin:-155px 0 0 -135px;background:#fff;border-radius:16px;box-shadow:0 26px 50px #0008');img(e,IMG.d(d),'left:12px;top:12px;width:246px;height:226px;object-fit:cover;border-radius:8px');el(e,`left:0;right:0;bottom:16px;text-align:center;color:#0d1f16;font:540 31px var(--head)`,nm);sfx('card',n+.6+i*.75,.7);return e})
  const tV=tool(s,560,800,'call','Voice Agents','voice agents','Places the call to him',a+1.05,{w:480}),b=bubble(s,'<span style="font-family:var(--head);font-weight:600">வணக்கம் தாத்தா! நான் கூடு.</span><br><span style="font-size:.7em;color:#3f5a48">Hello Thatha! I am Koodu.</span>','left:620px;top:325px;z-index:5',V('k1'),{size:58,bg:C.go})
  const tN=tool(s,560,672,'mind','Sarvam 105B','sarvam-105b-conversations','Writes the family’s news',n+.25,{w:560}),tP=tool(s,560,832,'check','Sarvam Prism','sarvam-prism','Checks what he will hear',n+1.0,{w:560,c:C.clay}),tB=tool(s,1290,832,'voice','Bulbul v4','bulbul:v4-flash','Speaks to him in Tamil',V('k1')+.35,{w:500,c:C.go});simulated(s).style.top='92px';s.lastChild.style.bottom='auto'
  return t=>{mo(t);tf(bg,{s:1.1+(t-t0)*.012,x:-20});const x=io(P(t,n-.3,n));W[0].style.opacity=1-P(t,g-.18,g+.08);W[1].style.opacity=x;q(t);w2(t);nm(t);NM[0].style.opacity=1-x;NM[1].style.opacity*=1-P(t,V('k1')-.2,V('k1'));b(t,n-.25);const ring=t>a+1.6&&t<pick
    ph.up(t,{x:310,y:548,rx:3,ry:13,r:-2,s:1.02});const up=io(P(t,pick,pick+.5)),sh=ring?Math.sin(t*75)*5:0,ex=lp(1190,1500,up),ey=lp(720,640,up),D=`M540 600C760 430 940 700 ${ex} ${ey}`;w0.setAttribute('d',D);w1.setAttribute('d',D);const wk=io(P(t,a+.7,a+1.6));w0.style.strokeDashoffset=1-wk;w1.style.opacity=P(t,a+1.4,a+1.7);w1.style.strokeDashoffset=-t*26
    ar(t,ring?1:0);k.l.innerHTML=t<=pick?(t>a+1.55?'Koodu<br>calling…':'7:30 pm'):'Koodu<br>0:0'+Math.min(9,Math.floor(t-pick));tf(k.e,{x:lp(1200,1795,up)+sh,y:lp(790,690,up),r:lp(-8,14,up)+sh*.7,s:lp(1.1,.86,up)})
    const tw=1-P(t,V('k1')-.1,V('k1')+.2);tV(t);tV.e;TVE.style.opacity=t>a+1.05?tw:0;tB(t);tN(t);tP(t)
    th.up(t,{look:t<pick?[-1,1]:[-.3,-.2],tilt:lp(-4,5,up),laugh:t>n+1.7&&t<n+3.3?1:0,talk:0});lamp.style.opacity=.75+.25*Math.sin(t*3)
    cards.forEach((e,i)=>{const c=P(t,n+.55+i*.75,n+2.35+i*.75),xx=lp(480,1560,io(c)),y=610-Math.sin(c*Math.PI)*90;tf(e,{x:xx,y,r:lp(-12,12,c),s:c<=0||c>=1?0:lp(.6,.95,Math.sin(Math.PI*c)),o:cl(c*7)*(1-P(c,.82,1))})})}
},{bars:1})
let TVE=[...document.querySelectorAll('#stage>div')].at(-1);TVE=[...TVE.querySelectorAll('div')].find(e=>e.textContent.startsWith('Voice Agents')&&e.style.width==='480px')

/* 15. He answers. */
S1('e4','#170f0a','ring',(s,t0,t1)=>{
  const a=V('e4'),h=V('th'),bg=glow(s,440,640,900,'#8a441f99');sfx('ding',h+1.55,1);const mo=motes(s,18,C.clay,88),cam=el(s,'inset:0')
  const th=person(cam,'thatha','left:40px;top:270px;width:860px;height:860px'),k=keypad(cam,215),ar=arcs(cam,680,520,C.clay),q=words(s,'He answers.','left:110px;top:118px;font-size:112px',a+.03,.2)
  const b=bubble(s,'<span style="font-family:var(--head);font-weight:600">ராத்திரி ஏழு மணிக்கு<br>மேல கூப்பிடு.</span>','left:70px;top:112px;z-index:6',h+.02,{size:51,bg:C.clay,ink:'#2b0f05'}),tr=bubble(s,'Call me after seven in the evening.','left:70px;top:300px;z-index:7',h+.75,{size:36})
  const tS=tool(s,800,130,'mic','Saaras v4','saaras:v4','Hears his everyday Tamil',a+.75,{w:500,to:[1340,420]}),tP=tool(s,800,790,'mind','Sarvam Prism','sarvam-prism','Knows that he wants a call',a+1.45,{w:500,to:[1340,640],c:C.clay})
  const ph=phone(s,[['home',0]],[],{w:436}),card=el(ph.over,'left:20px;top:93px;width:350px;height:171px;border-radius:22px;box-shadow:0 0 0 5px #ee9468,0 0 60px #ee9468'),who=person(s,'aadi','left:1590px;top:690px;width:400px;height:400px');simulated(s).style.right='1400px'
  const wv=el(s,'inset:0;pointer-events:none','<canvas width=1920 height=1080></canvas>').firstChild,g=wv.getContext('2d'),HQ=[...s.children].find(e=>e.textContent.replace(/\s/g,'').startsWith('Heanswers'))
  return t=>{mo(t);q(t);HQ.style.opacity=1-P(t,h-.25,h);b(t);tr(t);tS(t);tP(t);tf(cam,{s:1+(t-t0)*.012});const sp=talk(t,'th');th.up(t,{talk:sp||(t>a+.2&&t<a+.9?.8:0),tilt:3,look:[.8,-.1],laugh:t>VE('th')+.1?1:0});tf(k.e,{x:700,y:690,r:14});ar(t,sp?.8:.25)
    ph.up(t,{x:1560,y:548,rx:3,ry:-10,r:1,s:1.02+Math.sin(Math.PI*P(t,h+1.55,h+1.95))*.05});card.style.opacity=t>h+1.55?.55+.45*Math.sin(t*9):0;who.up(t,{look:[-1,-.2],laugh:t>h+1.7?1:0});tf(who.e,{y:(1-out(P(t,h+.9,h+1.5)))*460})
    g.clearRect(0,0,1920,1080);if(sp){for(let i=0;i<40;i++){const kk=i/40,X=810+kk*510,Y=600-Math.sin(kk*3)*30,A=(5+44*Math.abs(Math.sin(t*8-i*.5)*Math.sin(t*3.3+i*.3)))*Math.sin(Math.PI*kk);g.fillStyle=i%3?C.clay:C.go;g.beginPath();g.roundRect(X,Y-A,5,2*A+4,3);g.fill()}}}
},{from:[1560,600],bars:1})

/* 16. One tap, and home. */
S1('e5','#2a160e','dive',(s,t0,t1)=>{
  const a=V('e5'),h=V('th2'),e6=V('e6');sfx('phone',a+.5,.5);sfx('click',h-.12,.8);sfx('growlong',e6,.8);sfx('strum',h-.05,.9);const bg=yardBg(s,'yard-dusk.webp','filter:brightness(.92)');el(s,'inset:0;background:linear-gradient(90deg,#0d1813ee 0,#0d181370 38%,#0d181300 62%)');const lamp=glow(s,1230,620,980,'#ffb45a66'),mo=motes(s,34,'#ffe2a8',101)
  const cam=el(s,'inset:0;transform-origin:64% 60%'),p=tulsi(cam,1230,1010,600),w=el(cam,'inset:0',`<svg width="1920" height="1080" fill="none"><path pathLength="100" d="M860 560C1010 430 1450 430 1600 540" stroke="${C.go}" stroke-width="12" stroke-linecap="round" stroke-dasharray="3 3"/></svg>`),wp=w.querySelector('path'),A=badge(cam,'aadi',320,C.go),B=badge(cam,'thatha',360,C.clay)
  const q=words(s,'One *tap.*','left:620px;top:120px;font-size:140px',a+.03,.2,{hl:'#a8502a'}),q2=words(s,'And home feels *close* again.','left:600px;top:128px;font-size:98px;text-shadow:0 5px 30px #000a',e6,.24,{hl:'#4f8a4a'}),HE=[...s.children].slice(-2)
  const ph=phone(s,[['ring',0],['after',a+.55,'fade'],['grew',e6-.1,'up']],[[a+.42,195,692]],{w:432}),b=bubble(s,'<span style="font-family:var(--head);font-weight:600">எப்படி இருக்க கண்ணா?</span><br><span style="font-size:.7em;color:#5a3a1c">How are you, my dear?</span>','left:1080px;top:112px;z-index:6',h,{size:56,bg:C.clay,ink:'#2b0f05',tail:'right'}),tag=pill(s,'You talked. The tulsi grew.','left:978px;top:300px',C.go,C.dk,40)
  return t=>{mo(t);tf(bg,{s:1.04+(t-t0)*.014});tf(cam,{s:1+(t-t0)*.012});q(t);q2(t);HE[0].style.opacity=1-P(t,h-.3,h);HE[1].style.opacity=P(t,e6-.1,e6);b(t,e6-.25);const g=io(P(t,e6,t1-.2));p.up(t,lp(21,30,g),{pulse:Math.sin(Math.PI*g),bloom:P(g,.7,1)});ph.up(t,{x:325,y:548,rx:3,ry:12,r:-2})
    tf(A.e,{x:lp(800,860,P(t,h,t1)),y:640,s:spring(t,a+.1,1.9,7)});tf(B.e,{x:lp(1690,1600,P(t,h,t1)),y:620,s:spring(t,h-.25,1.9,7)});A.up(t,{laugh:t>h+.9?1:0,look:[1,0]});B.up(t,{talk:talk(t,'th2'),laugh:t>VE('th2')+.15?1:0,look:[-1,0]});w.style.opacity=P(t,h-.3,h);wp.style.strokeDashoffset=-t*22;tf(tag,{s:spring(t,e6+1.1,1.9,7)});lamp.style.opacity=.5+.5*g}
},{from:[1560,320],bars:1})

/* 17. Eight tools, one family. */
S1('r1','#0b1610','iris',(s,t0,t1)=>{
  const a=V('r1');glow(s,960,540,1100,'#2f6a45aa');const mo=motes(s,30,C.go,120),kn=el(s,'inset:0','<canvas width=1920 height=1080></canvas>').firstChild,g=kn.getContext('2d'),H=words(s,'Eight Sarvam tools. *One~family.*','left:0;right:0;top:46px;text-align:center;font-size:84px',a,.22,{hl:'#a8502a'})
  const TL=[['mic','Saaras v4','Understands Thatha'],['voice','Bulbul v4','Speaks in his language'],['mic','Dictate','Writes down stories'],['globe','Sarvam Translate','Crosses languages'],['mind','Sarvam 105B','Quests, news, weekly story'],['check','Sarvam Prism','Checks and chooses'],['eye','Gemma 4','Photos, on Token Factory'],['call','Voice Agents','Places the call']]
  const P8=[[70,210],[70,410],[70,610],[70,810],[1350,210],[1350,410],[1350,610],[1350,810]],cs=[C.go,C.clay,C.bloom,'#ffe2a8'],cd=TL.map(([gl,n,l],i)=>{const c=cs[i%4],e=el(s,`left:${P8[i][0]}px;top:${P8[i][1]}px;width:500px;height:150px;border-radius:34px;background:#0d1f16f5;box-shadow:0 26px 60px -16px #000a,inset 0 0 0 2px ${c}77`),ic=el(e,`left:22px;top:25px;width:100px;height:100px;border-radius:28px;background:${c}`),gg=glyph(ic,gl,78,'left:11px;top:11px');el(e,'left:144px;top:26px;font:560 41px/1.1 var(--head);white-space:nowrap',n);el(e,`left:145px;top:84px;font:600 27px/1.2 var(--f);color:${C.mute};white-space:nowrap`,l);sfx('tool',a+.05+i*.13,.5+i*.05);return{e,gg,c}})
  const p=tulsi(s,960,960,430),fam=['thatha','paati','amma','appa','aadi','arjun'].map((n,i)=>badge(s,n,130,[C.go,C.clay,C.bloom][i%3]))
  return t=>{mo(t);H(t);const f=inn(P(t,t1-.45,t1+.35));cd.forEach((c,i)=>{const k=spring(t,a+.05+i*.13,1.9,7),L=i<4;tf(c.e,{x:(1-k)*(L?-240:240)+(L?1:-1)*f*640,y:(540-P8[i][1]-75)*f,s:(.8+.2*k)*(1-f*.85),o:cl(k*1.6)*(1-f)});c.gg(t)})
    g.clearRect(0,0,1920,1080);cd.forEach((c,i)=>{const k=out(P(t,a+.3+i*.13,a+.9+i*.13)),L=i<4,X=L?572:1348,Y=P8[i][1]+75;g.strokeStyle=c.c;g.lineWidth=5;g.lineCap='round';g.setLineDash([3,14]);g.lineDashOffset=-t*46;g.globalAlpha=.8*(1-f);const ex=L?800:1120,ey=lp(500,760,(i%4)/3);g.beginPath();g.moveTo(X,Y);g.bezierCurveTo(lp(X,ex,.5),Y,lp(X,ex,.5),ey,lp(X,ex,k),lp(Y,ey,k));if(k>.02)g.stroke()})
    p.up(t,30,{bloom:1,pulse:.5+.5*Math.sin(t*5)});fam.forEach((b,i)=>{const an=Math.PI+(i+.5)/6*Math.PI,k=spring(t,a+1.15+i*.07,1.9,7);tf(b.e,{x:960+Math.cos(an)*300,y:560+Math.sin(an)*300+Math.sin(t*2+i)*5,s:k});b.up(t,{laugh:t>a+1.7?1:0,look:[-Math.cos(an),.6]})})}
},{from:[1230,800]})

/* 18. Home. */
S1('end','#2a160e','glow',(s,t0,t1)=>{
  const a=V('end');sfx('hit',t0+.1,1);sfx('strumEnd',t0+.12,1);sfx('birds',t0+.6,.7);const bg=yardBg(s);el(s,'inset:0;background:radial-gradient(1000px 700px at 50% 74%,#0000,#0d1813d9 100%)');const lamp=glow(s,960,760,800,'#ffb45a66'),mo=motes(s,44,'#ffe2a8',150),cam=el(s,'inset:0;transform-origin:50% 78%'),names=['thatha','paati','amma','aadi','appa','arjun','ananya','karthik'],p=tulsi(cam,960,1000,560),ps=names.map((n,i)=>badge(cam,n,172,[C.go,C.clay,C.bloom][i%3]))
  const m=mark(s,'left:600px;top:92px;width:185px;height:185px',t0+.05),w=el(s,'left:806px;top:98px;font:560 176px/1 var(--head);letter-spacing:-.025em','Koodu'),l=words(s,'Call home more often.',`left:0;right:0;top:300px;text-align:center;font-size:78px;color:${C.go}`,a+.75,.2),tg=el(s,'left:0;right:0;top:404px;text-align:center;font:650 36px var(--f);color:#fff;text-shadow:0 3px 14px #000','A little closer to the people who feel like home.')
  const pos=[[300,850],[520,920],[230,630],[470,700],[1620,850],[1400,920],[1690,630],[1450,700]],bk=el(s,'inset:0;background:#000;opacity:0')
  return t=>{mo(t);tf(bg,{s:1.1-.05*P(t,t0,t1)});tf(cam,{s:1.05-.05*out(P(t,t0,t1))});m(t);l(t);const k=spring(t,t0+.25,1.8,6.5);tf(w,{x:(1-k)*-60,o:cl(k*1.6)});p.up(t,30,{pulse:.5+.5*Math.sin(t*3),bloom:1});ps.forEach((b,i)=>{const z=spring(t,t0+.3+i*.08,1.9,7);tf(b.e,{x:pos[i][0],y:pos[i][1]+Math.sin(t*1.8+i)*6,s:z});b.up(t,{laugh:(i+Math.floor(t))%2,look:[i<4?1:-1,0]})});tg.style.opacity=P(t,a+1.7,a+2.3);lamp.style.opacity=.7+.3*Math.sin(t*2.6);bk.style.opacity=P(t,t1-.4,t1-.02)}
},{from:[960,540],bars:1})

fxInit()
document.querySelectorAll('#stage img').forEach(i=>i.decoding='sync')
window.ready=(async()=>{const all=[...document.images,...Object.values(PL),BLOOM];await Promise.all(all.map(i=>i.decode().catch(()=>{window.bad=(window.bad||[]).concat(i.src)})));SC.forEach(s=>{s.e.style.display='block'});for(const w of[520,540,560,600])await document.fonts.load(`${w} 50px 'Fraunces Variable'`);for(const [w,n] of LG)for(const f of LF.split(','))await document.fonts.load(`600 50px ${f}`,w+n);for(const f of [600,650,700])await document.fonts.load(`${f} 30px 'Nunito Variable'`);for(const f of['Anek Tamil Variable','Baloo Thambi 2 Variable'])await document.fonts.load(`600 30px '${f}'`,'கூடு வணக்கம்');await document.fonts.ready;seek(0);return{bad:window.bad||[],ev:EV}})()
