const A='../assets/',IMG={s:n=>`${A}screens/${n}.webp`,d:n=>`${A}demo/${n}.webp`,p:n=>`${A}plants/${n}`}
const C={bg:'#0d1813',soft:'#17271f',c2:'#21382c',ink:'#f3f5ec',go:'#cfe8a6',clay:'#ee9468',bloom:'#d3b0ec',cream:'#f6f3e6',dk:'#0d1f16',mute:'#b2c3b6'}
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lp=(a,b,k)=>a+(b-a)*k,P=(t,a,b)=>cl((t-a)/(b-a))
const out=k=>1-Math.pow(1-k,3),out5=k=>1-Math.pow(1-k,5),io=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,inn=k=>k*k*k
const spring=(t,t0,f=3.1,d=6.5)=>{const u=t-t0;return u<=0?0:1-Math.exp(-d*u)*Math.cos(f*Math.PI*u)}
const EV=[];const sfx=(k,t,v=1)=>EV.push([k,+t.toFixed(3),v])
const el=(parent,css='',html='',tag='div')=>{const e=document.createElement(tag);e.style.cssText='position:absolute;'+css;e.innerHTML=html;parent.appendChild(e);return e}
const img=(parent,src,css='')=>{const e=el(parent,css,'','img');e.src=src;return e}
const tf=(e,{x=0,y=0,s=1,r=0,rx=0,ry=0,sx,sy,o,blur}={})=>{e.style.transform=`translate(${x}px,${y}px) rotate(${r}deg) rotateX(${rx}deg) rotateY(${ry}deg) scale(${sx??s},${sy??s})`;if(o!==undefined)e.style.opacity=o;if(blur!==undefined)e.style.filter=blur>.3?`blur(${blur}px)`:'none'}

const SC=[]
const bezier=(p,k)=>{const q=1-k;return[0,1].map(i=>q*q*q*p[0][i]+3*q*q*k*p[1][i]+3*q*k*k*p[2][i]+k*k*k*p[3][i])}
const rnd=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)}
/** How one scene becomes the next. The change is centred on t0, on the beat, and lasts d seconds. */
const DD={cut:0,iris:.8,leaves:1.0,aperture:.62,bars:.8,flip:.7,tiles:.75,whip:.5,dive:.8,dip:.9,ring:.85,glow:.9}
function scene(t0,t1,bg,kind,build,{from=[960,540],to=[960,540],bars=0}={}){
  const e=el(document.getElementById('stage'),`inset:0;overflow:hidden;background:${bg};z-index:${SC.length+1}`),inner=el(e,'inset:0')
  const up=build(inner,t0,t1);SC.push({t0,t1,e,inner,up,kind,from,to,d:DD[kind],bars});const s={iris:'iris',leaves:'leaves',aperture:'aperture',bars:'barswipe',flip:'flip',tiles:'tiles',whip:'whip',dive:'dive',dip:'dip',ring:'iris',glow:'glow'}[kind];if(s)sfx(s,t0,1)
}
const LEAF='M0 -50C26 -34 34 8 0 50C-34 8 -26 -34 0 -50Z'
let FX,G,GR,VG,LB=[]
function fxInit(){const st=document.getElementById('stage');VG=el(st,'inset:0;z-index:900;pointer-events:none;background:radial-gradient(1350px 900px at 50% 48%,#0000 55%,#0006 100%)')
  FX=el(st,'inset:0;z-index:950;pointer-events:none','','canvas');FX.width=1920;FX.height=1080;G=FX.getContext('2d')
  GR=document.createElement('canvas');GR.width=GR.height=512;const g=GR.getContext('2d'),d=g.createImageData(512,512);for(let i=0;i<512*512;i++){const v=rnd(i*.731)*255;d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=v;d.data[i*4+3]=11}g.putImageData(d,0,0)
  LB=[el(st,'left:0;right:0;top:0;height:0;background:#000;z-index:940'),el(st,'left:0;right:0;bottom:0;height:0;background:#000;z-index:940')]}
const LP=new Path2D(LEAF)
function leaf(x,y,s,r,c,a=1,sq=1){G.save();G.translate(x,y);G.rotate(r);G.scale(s*sq,s);G.globalAlpha=a;G.fillStyle=c;G.fill(LP);G.strokeStyle='#0d1f1640';G.lineWidth=2.5;G.beginPath();G.moveTo(0,-42);G.lineTo(0,44);G.stroke();G.restore()}
function kring(x,y,r,al,c='#fff8e6'){if(r<4)return;G.save();G.translate(x,y);G.globalAlpha=al;G.strokeStyle=c;G.fillStyle=c;G.lineCap='round';G.shadowColor='#ffe9b8';G.shadowBlur=26;G.lineWidth=Math.min(11,4+r*.008);for(const sd of[1,-1]){G.beginPath();for(let i=0;i<=600;i++){const l=i/20,a=l/30*Math.PI*2,o=r+sd*Math.min(60,r*.09)*Math.sin(l*Math.PI);G.lineTo(Math.cos(a)*o,Math.sin(a)*o)}G.stroke()}for(let n=0;n<30;n++){const a=(n+.5)/30*Math.PI*2;G.beginPath();G.arc(Math.cos(a)*r,Math.sin(a)*r,Math.min(11,4+r*.009),0,7);G.fill()}G.restore()}
function seek(t){
  G.clearRect(0,0,1920,1080);let lb=0,mbx=0
  SC.forEach((s,i)=>{const n=SC[i+1],a=s.t0-s.d/2,b=n?n.t0+n.d/2:999,on=t>=a-1e-6&&t<b-1e-6;if(!on){s.e.style.display='none';return}
    const e=s.e;e.style.display='block';e.style.clipPath='none';e.style.opacity=1;e.style.zIndex=i+1;let x=0,y=0,z=1,ry=0,fl='none',org='50% 50%'
    const k=s.d?P(t,a,a+s.d):1,q=n&&n.d?P(t,n.t0-n.d/2,n.t0+n.d/2):0
    if(k<1){
      if(s.kind==='iris'||s.kind==='ring'){const r=Math.pow(io(k),1.15)*1500;e.style.clipPath=`circle(${r}px at ${s.from[0]}px ${s.from[1]}px)`;kring(...s.from,r+6,cl((1-k)*4)*(s.kind==='ring'?.9:1),s.kind==='ring'?C.clay:undefined)}
      if(s.kind==='leaves'){const X=lp(-620,2560,io(k));e.style.clipPath=`polygon(-10px 0,${X+190}px 0,${X-190}px 1080px,-10px 1080px)`
        for(let j=0;j<210;j++){const u=rnd(j),v=rnd(j+500),w=rnd(j+900),yy=-80+1240*((j+.5)/210+ (v-.5)*.06),xx=X+190-380*yy/1080+(u-.5)*560+Math.sin(t*9+j)*26;leaf(xx,yy,1.5+w*1.9,t*(3+v*4)+j,[C.go,'#8fbf6d','#5d9153','#cfe8a6',C.clay,'#a9d487'][j%6],1,.55+.45*Math.sin(t*8+j))}}
      if(s.kind==='bars'){let d='';for(let j=0;j<32;j++){const g=cl(io(k)*2.1-1.1*(.25+.75*Math.abs(Math.sin(j*1.7)*Math.cos(j*.6)))-0),h=out(g)*560;d+=`M${j*60-.5} ${540-h}h61v${2*h}h-61Z`}e.style.clipPath=`path('${d}')`}
      if(s.kind==='tiles'){let d='';for(let r=0;r<3;r++)for(let c=0;c<4;c++){const g=out(cl(k*1.9-((r+c)*.17))),w=481*g,h=361*g,cx=240+c*480,cy=180+r*360;d+=`M${cx-w/2} ${cy-h/2}h${w}v${h}h${-w}Z`}e.style.clipPath=`path('${d}')`}
      if(s.kind==='aperture'&&k<.5||s.kind==='flip'&&k<.5)e.style.opacity=0
      if(s.kind==='flip'&&k>=.5){const u=out((k-.5)*2);ry=(1-u)*88;z=lp(.72,1,u)}
      if(s.kind==='aperture')z=lp(1.12,1,out(k))
      if(s.kind==='whip'){x=(1-io(k))*1920;mbx=Math.sin(Math.PI*k)*70;fl='url(#mb)'}
      if(s.kind==='dive'){e.style.zIndex=i-.5|0;z=lp(.72,1,out(k));e.style.opacity=1}
      if(s.kind==='dip'){e.style.opacity=io(P(k,.42,1))}
      if(s.kind==='glow'){e.style.opacity=io(P(k,.35,.8))}
    }
    if(q>0&&q<1){const nk=n.kind
      if(nk==='flip'){if(q<.5){const u=inn(q*2);ry=-u*88;z=lp(1,.72,u)}else e.style.opacity=0}
      if(nk==='whip'){x=-io(q)*1920;mbx=Math.sin(Math.PI*q)*70;fl='url(#mb)'}
      if(nk==='dive'){e.style.zIndex=i+3;org=`${n.from[0]}px ${n.from[1]}px`;z=1+Math.pow(q,2.6)*7;const u=io(q);x=(960-n.from[0])*u;y=(540-n.from[1])*u;e.style.opacity=1-io(P(q,.45,.92))}
      if(nk==='dip')e.style.opacity=1-io(P(q,0,.5));if(nk==='iris'||nk==='ring')z=1+io(q)*.06
      if(nk==='aperture'){z=lp(1,1.08,q);if(q>=.5)e.style.opacity=0}
      if(nk==='glow'){z=1+io(q)*.1}
      
      if(nk==='aperture'){const R=1250*Math.pow(Math.abs(1-2*q),1.4);G.save();G.fillStyle='#0a0d0b';G.beginPath();G.rect(0,0,1920,1080);for(let h=7;h>=0;h--){const an=h*Math.PI/4+q*2.4;G[h===7?'moveTo':'lineTo'](960+Math.cos(an)*R,540+Math.sin(an)*R)}G.closePath();G.fill('evenodd');G.strokeStyle='#ffffff26';G.lineWidth=3;for(let h=0;h<8;h++){const an=h*Math.PI/4+q*2.4;G.beginPath();G.moveTo(960+Math.cos(an)*R,540+Math.sin(an)*R);G.lineTo(960+Math.cos(an+.9)*1700,540+Math.sin(an+.9)*1700);G.stroke()}G.restore()}
      if(nk==='glow'){const u=Math.sin(Math.PI*q),g=G.createRadialGradient(n.from[0],n.from[1],0,n.from[0],n.from[1],200+1500*u);g.addColorStop(0,`rgba(255,244,214,${u*.95})`);g.addColorStop(.5,`rgba(255,214,150,${u*.75})`);g.addColorStop(1,'rgba(255,200,130,0)');G.fillStyle=g;G.fillRect(0,0,1920,1080)}
    }
    e.style.transformOrigin=org;e.style.transform=`translate(${x}px,${y}px) rotateY(${ry}deg) scale(${z})`;e.style.filter=fl
    const prev=SC[i-1];if(t>=s.t0||!prev)lb=Math.max(lb,s.bars*(n&&!n.bars?1-io(P(t,n.t0-.5,n.t0)):1)*(prev&&prev.bars?1:io(P(t,s.t0,s.t0+.7))))
    s.up(t)})
  document.getElementById('mbg').setAttribute('stdDeviation',`${mbx.toFixed(1)} 0`);LB.forEach(b=>b.style.height=lb*78+'px')
  const o=Math.floor(t*24);G.globalAlpha=1;for(let a=-1;a<4;a++)for(let b=-1;b<3;b++)G.drawImage(GR,a*512+(rnd(o)*512|0),b*512+(rnd(o+9)*512|0))
}

/** Words that arrive one by one. *word* is underlined, _word_ is coloured. */
function words(parent,text,css,t0,step=.075,{hl=C.go,co=C.clay}={}){
  const box=el(parent,`font-family:var(--head);font-weight:520;letter-spacing:-.018em;line-height:1.08;${css}`);const w=[]
  text.split('\n').forEach((line,li)=>{if(li)box.appendChild(document.createElement('br'));line.split(' ').forEach(x=>{const u=/^\*/.test(x),c=/^_/.test(x);x=x.replace(/[*_~]/g,m=>m==='~'?' ':'');const s=document.createElement('span');s.style.cssText='position:relative;display:inline-block;margin-right:.25em;white-space:nowrap';s.innerHTML=(u?`<i style="position:absolute;left:-.06em;right:-.06em;bottom:.02em;height:.3em;background:${hl};border-radius:.1em;transform-origin:0 50%;z-index:0"></i>`:'')+`<b style="position:relative;font-weight:inherit;${c?`color:${co}`:''}">${x}</b>`;box.appendChild(s);w.push([s,u])})})
  return t=>w.forEach(([s,u],i)=>{const a=t0+i*step,k=out(P(t,a,a+.5));s.style.opacity=k;s.style.filter=k<.98?`blur(${(1-k)*9}px)`:'none';s.style.transform=`translateY(${(1-k)*.38}em)`;if(u)s.firstChild.style.transform=`scaleX(${out5(P(t,a+.3,a+.85))})`})
}

const MARK=(a=C.go,b=C.clay)=>`<svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" style="overflow:visible"><path class="l1" d="M32 38C20 37 14 27 16 11c11 1 17 9 16 27z" fill="${a}"/><path class="l2" d="M32 38c12-1 18-11 16-27-11 1-17 9-16 27z" fill="${a}" opacity=".62"/>${['M5 35c5 13 12 15 18 9s12-6 18 0 13 4 18-9','M8 46c8 7 13 5 18 0s8-5 12 0 10 7 18 0','M17 55c10 4 20 4 30 0'].map(d=>`<path class="n" pathLength="1" d="${d}" stroke="${b}" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="1 1.2"/>`).join('')}</svg>`
/** The logo draws itself: the nest is woven, then two leaves open. */
function mark(parent,css,t0,a,b){const e=el(parent,css,MARK(a,b)),n=[...e.querySelectorAll('.n')],l=[e.querySelector('.l1'),e.querySelector('.l2')]
  return Object.assign(t=>{n.forEach((p,i)=>{const k=io(P(t,t0+i*.09,t0+.34+i*.09));p.style.strokeDashoffset=1-k;p.style.opacity=k>0.01?1:0});l.forEach((p,i)=>{const k=spring(t,t0+.26+i*.09,2.6,6);const sway=Math.sin(t*2.6+i)*2.2;p.style.transformOrigin='32px 38px';p.style.transform=`rotate(${(i?1:-1)*(1-cl(k,0,1.3))*50+sway}deg) scale(${Math.max(0,k)})`})},{e})}

/** A drawn person who blinks, talks, nods and waves. */
let uid=0
function person(parent,name,css,opt={}){
  let s=face(name).replace(/<rect width="200" height="200"[^>]*\/>/,'');const id='z'+(uid++);s=s.replace(/id="([bstc])[a-z]+"/g,(m,x)=>`id="${x}${id}"`).replace(/url\(#([bstc])[a-z]+\)/g,(m,x)=>`url(#${x}${id})`)
  const skin=F[name].skin
  const b0=s.indexOf('</defs>')+7,b1=s.indexOf('<path d="M20 200c4-32 26-44 58-49h44'),h0=s.indexOf('<ellipse cx="60" cy="97"')
  let back=s.slice(b0,b1),body=s.slice(b1,h0),head=s.slice(h0,s.lastIndexOf('</svg>'))
  head=head.replace(/(<circle cx="84" cy="93" r="4\.400"[^>]*\/><circle cx="118" cy="93"[^>]*\/><circle cx="85\.600"[^>]*\/><circle cx="119\.600"[^>]*\/>)/,'<g class="pup">$1</g>')
  head=head.replace(/<path d="M86 121q14 11[\s\S]*?stroke-width="2\.600" stroke-linecap="round"\/>/,m=>`<g class="lid" fill="${skin}"><ellipse cx="83" cy="93" rx="9" ry="7"/><ellipse cx="117" cy="93" rx="9" ry="7"/><path d="M75 95q8 5 16 0M109 95q8 5 16 0" fill="none" stroke="#1c110c" stroke-width="2.2" stroke-linecap="round"/></g><g class="smile">${m}</g><path class="flat" d="M89 125q11 -5 22 0" fill="none" stroke="#7d3f35" stroke-width="3" stroke-linecap="round"/><g class="open"><ellipse cx="100" cy="124" rx="11" ry="9" fill="#54191c"/><path d="M91 119q9-5 18 0v2q-9 3-18 0z" fill="#fff"/><ellipse cx="100" cy="130" rx="6" ry="3" fill="#c9545a"/></g>`)
  const e=el(parent,css,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="100%" height="100%" style="overflow:visible">${s.slice(s.indexOf('<defs>'),b0)}${opt.bg?`<rect width="200" height="200" fill="url(#b${id})"/>`:''}<g class="hb">${back}</g>${body}<g class="hf">${head}</g></svg>`)
  const q=c=>e.querySelector(c),H=[q('.hb'),q('.hf')],lid=q('.lid'),pup=q('.pup'),sm=q('.smile'),fl=q('.flat'),op=q('.open'),ph=(uid*1.37)%3
  H.forEach(g=>g.style.transformOrigin='100px 150px');op.style.transformOrigin='100px 121px'
  return {e,up(t,{talk=0,sad=0,look=[0,0],tilt=0,nod=0,laugh=0}={}){
    const bl=((t+ph)%2.6)<.11||laugh>.9?1:0;lid.style.opacity=bl;pup.style.transform=`translate(${look[0]*2.6}px,${look[1]*2.2}px)`
    const m=talk?Math.abs(Math.sin(t*17+ph)*.6+Math.sin(t*27)*.4)*talk:laugh?.75+.25*Math.sin(t*22):0
    sm.style.opacity=sad||m>.18?0:1;fl.style.opacity=sad&&m<.18?1:0;op.style.opacity=m>.18?1:0;op.style.transform=`scale(1,${cl(m,.25,1)})`
    const a=tilt+Math.sin(t*1.7+ph)*1.3+(laugh?Math.sin(t*20)*1.6:0)+(talk?Math.sin(t*9)*1.4:0),dy=nod+Math.sin(t*2+ph)*.6
    H.forEach(g=>g.style.transform=`translateY(${dy}px) rotate(${a}deg)`)}}
}
/** A person in a ring. */
function badge(parent,name,size,ring=C.go,label){const w=el(parent,`width:${size}px;height:${size}px;margin:${-size/2}px 0 0 ${-size/2}px`),c=el(w,`inset:0;border-radius:50%;overflow:hidden;box-shadow:0 0 0 ${size*.035}px ${ring},0 ${size*.1}px ${size*.25}px #0007`),p=person(c,name,'inset:0',{bg:1});if(label)el(w,`left:-40%;right:-40%;top:${size+14}px;text-align:center;font-weight:800;font-size:${Math.max(26,size*.19)}px;white-space:nowrap`,label);return{e:w,up:p.up}}

/** The phone in every scene. Screens: [name, from, how]. Taps: [t, x, y] in the app's own 390 x 844. */
function phone(parent,screens,taps=[],{w=430}={}){
  const h=w*844/390,k=w/390,box=el(parent,`left:0;top:0;width:${w}px;height:${h}px;margin:${-h/2}px 0 0 ${-w/2}px`,'')
  const fr=el(box,`inset:-13px;border-radius:${66*k}px;background:linear-gradient(135deg,#5a625d,#1a1f1c 22%,#0a0d0b 70%,#474e49);box-shadow:0 60px 110px -20px #000a,0 0 0 2px #0008`)
  const v=el(box,`inset:0;border-radius:${54*k}px;overflow:hidden;background:#0d1813`)
  const sc=screens.map(([n,t,how])=>{const i=img(v,n.includes('/')?n:IMG.s(n),'inset:0;width:100%;height:100%');return{i,t,how}})
  const over=el(v,'inset:0;transform-origin:0 0');over.style.transform=`scale(${k})`;over.style.width='390px';over.style.height='844px'
  const rip=el(box,'width:0;height:0'),r1=el(rip,'left:-46px;top:-46px;width:92px;height:92px;border-radius:50%;border:6px solid #fff;box-sizing:border-box'),r2=el(rip,`left:-30px;top:-30px;width:60px;height:60px;border-radius:50%;background:#ffffff88`)
  const hand=el(box,'width:96px;height:96px;filter:drop-shadow(0 8px 10px #0009);z-index:9','<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M22 6c3 0 5 2 5 5v17l2-1c2-3 7-2 8 1 2-2 7-1 7 2 3-1 7 0 7 4v10c0 9-6 15-15 15-8 0-12-4-15-10L12 35c-2-4 3-7 6-4l-1-20c0-3 2-5 5-5z" fill="#fff" stroke="#0d1813" stroke-width="3" stroke-linejoin="round"/></svg>')
  taps.forEach(p=>sfx('tap',p[0],.8))
  return{box,over,k,h,up(t,o){tf(box,o);
    sc.forEach((s,i)=>{const a=P(t,s.t,s.t+.34),n=sc[i+1];s.i.style.display=t>=s.t&&!(n&&t>n.t+.36)?'block':'none';if(i===0){s.i.style.transform='none';return}const q=out(a);s.i.style.opacity=1;s.i.style.transform=s.how==='up'?`translateY(${(1-q)*100}%)`:s.how==='fade'?'none':`translateX(${(1-q)*100}%)`;if(s.how==='fade')s.i.style.opacity=q})
    if(!taps.length){hand.style.opacity=rip.style.opacity=0;return}
    let i=taps.findIndex(p=>t<p[0]+.16);if(i<0)i=taps.length-1;const to=taps[i],fr0=i?taps[i-1]:[to[0]-.55,330,980],m=io(P(t,Math.max(fr0[0]+.14,to[0]-.5),to[0]-.05));const x=lp(fr0[1],to[1],m)*k,y=lp(fr0[2],to[2],m)*k
    const press=1-.18*Math.sin(Math.PI*P(t,to[0]-.06,to[0]+.12));hand.style.opacity=P(t,taps[0][0]-.55,taps[0][0]-.4)*(1-P(t,taps.at(-1)[0]+.35,taps.at(-1)[0]+.5));hand.style.transformOrigin='33% 9%';hand.style.transform=`translate(${x-32}px,${y-9}px) scale(${press})`
    const near=taps.filter(p=>t>=p[0]&&t<p[0]+.45)[0];if(near){const a=P(t,near[0],near[0]+.45);rip.style.opacity=1;rip.style.transform=`translate(${near[1]*k}px,${near[2]*k}px)`;r1.style.transform=`scale(${.3+out(a)*1.3})`;r1.style.opacity=1-a;r2.style.transform=`scale(${.4+out(a)})`;r2.style.opacity=(1-a)*.8}else rip.style.opacity=0}}
}

/** The tulsi with its thirty-loop kolam, on a canvas. */
const PL={};for(let d=1;d<=30;d++){PL[d]=new Image();PL[d].src=IMG.p(`tulsi/day-${String(d).padStart(2,'0')}.webp`)}
const BLOOM=new Image();BLOOM.src=IMG.p('tulsi/bloom-day-29.webp')
function tulsi(parent,x,y,w,{kolam=true,hi=1}={}){ // x,y: the foot of the pot; w: the picture's width
  const W=w*1.7,H=w*1.7,c=el(parent,`left:${x-W/2}px;top:${y-w*1.35}px;width:${W}px;height:${H}px`,'','canvas');c.width=W*hi;c.height=H*hi;const g=c.getContext('2d'),per=w/720
  return{e:c,up(t,day,{pulse=0,bloom=0}={}){g.setTransform(hi,0,0,hi,0,0);g.clearRect(0,0,W,H);const cx=W/2,fy=w*1.35
    if(kolam){const r=320*1.42*per,line=Math.max(2.4,r*.024);g.save();g.translate(cx,fy-26*per);g.scale(1,.34);g.lineCap=g.lineJoin='round'
      const wave=(side,a,b)=>{g.beginPath();for(let s=Math.floor(a*20);s<=Math.ceil(b*20);s++){const l=cl(s/20,a,b),an=Math.PI/2+l/30*Math.PI*2,o=r*(1+pulse*.05)+side*r*.13*Math.sin(l*Math.PI);g.lineTo(Math.cos(an)*o,Math.sin(an)*o)}g.stroke()}
      g.lineWidth=line*.6;g.strokeStyle='rgba(255,250,235,.26)';wave(1,0,30);wave(-1,0,30);g.lineWidth=line*(1+pulse*.5);g.strokeStyle='rgba(255,250,238,.97)';g.shadowColor=pulse>.05?'rgba(207,232,166,.95)':'rgba(255,244,214,.7)';g.shadowBlur=line*(3.2+pulse*9);if(day>0){wave(1,0,Math.min(30,day));wave(-1,0,Math.min(30,day))}g.shadowBlur=0
      for(let n=0;n<30;n++){const an=Math.PI/2+(n+.5)/30*Math.PI*2;g.fillStyle=n+.5<=day?'#fff8e6':'rgba(255,250,235,.4)';g.beginPath();g.arc(Math.cos(an)*r,Math.sin(an)*r,line*1.15,0,7);g.fill()}g.restore()}
    const d=cl(day,1,30),a=Math.floor(d),b=Math.min(30,a+1),f=d-a,x0=cx-w/2,y0=fy-.892*w*1.25,h=w*1.25,cut=.66
    const put=(im,al)=>{g.globalAlpha=al;g.drawImage(im,0,im.naturalHeight*cut,im.naturalWidth,im.naturalHeight*(1-cut),x0,y0+h*cut,w,h*(1-cut));g.save();g.beginPath();g.rect(0,0,W,y0+h*cut+.6);g.clip();g.translate(cx,y0+h*cut);g.transform(1,0,Math.sin(t*1.8)*.022+pulse*Math.sin(t*16)*.018,1+pulse*.05,0,0);g.translate(-cx,-(y0+h*cut));g.drawImage(im,x0,y0,w,h);g.restore()}
    put(PL[a],1);if(f>.02)put(PL[b],f);if(bloom>.02)put(BLOOM,bloom);g.globalAlpha=1}}
}
/** The little plant that keeps count at the corner of every feature. */
function hud(parent,x,y,from,to,at,label,dark=true){
  const box=el(parent,`left:${x}px;top:${y}px;width:520px;height:220px;border-radius:44px;background:${dark?'#17271fee':'#0d1813'};box-shadow:0 24px 50px -14px #0008,inset 0 0 0 2px #ffffff1c;overflow:hidden;transform-origin:20% 80%`)
  const p=tulsi(box,140,196,205),d=el(box,`left:276px;top:34px;font:520 62px var(--head);color:${C.go};white-space:nowrap`),l=el(box,`left:278px;top:114px;width:240px;font:700 27px/1.2 var(--f);color:#fff`,label);sfx('grow',at,.8)
  return t=>{const a=spring(t,at-.75,2.4,7),k=out(P(t,at,at+.5)),pu=Math.sin(Math.PI*P(t,at,at+.6));tf(box,{s:Math.max(0,a)*(1+pu*.05),r:(1-a)*-14});const day=lp(from,to,k);p.up(t,day,{pulse:pu});d.textContent='Day '+Math.round(day)}
}
function bubble(parent,html,css,t0,{bg='#fff',ink='#0d1f16',tail='left',size=36,quiet}={}){const e=el(parent,`background:${bg};color:${ink};font:700 ${size}px/1.25 var(--f);white-space:nowrap;padding:.62em .9em;border-radius:1.05em;box-shadow:0 18px 40px -10px #0006;transform-origin:${tail==='left'?'0':'100%'} 100%;border-bottom-${tail}-radius:.25em;${css}`,html);if(!quiet)sfx('pop',t0,.7);return (t,t1=99)=>{const k=spring(t,t0,2.8,8);tf(e,{s:Math.max(0,k)*(1-out(P(t,t1,t1+.15))),r:(1-k)*8})}}
const pill=(parent,txt,css,bg=C.c2,ink=C.go,size=32)=>el(parent,`padding:.45em .95em;border-radius:99px;background:${bg};color:${ink};font:700 ${size}px var(--f);white-space:nowrap;${css}`,txt)

/** Which Sarvam product is at work. The glyph moves; a thread carries it to the phone. */
const GL={mic:'<g stroke="#0d1f16" stroke-width="6" stroke-linecap="round">'+[14,24,34,44,54,64].map(x=>`<path class="b" d="M${x} 22V56" style="transform-origin:${x}px 39px"/>`).join('')+'</g>',
 voice:'<path d="M14 32v14h10l14 11V21L24 32z" fill="#0d1f16"/><g fill="none" stroke="#0d1f16" stroke-width="5" stroke-linecap="round"><path class="w" d="M47 30q6 9 0 18"/><path class="w" d="M55 24q11 15 0 30"/><path class="w" d="M63 18q16 21 0 42"/></g>',
 globe:'<g font-family="Anek Tamil Variable" font-weight="800" font-size="40" fill="#0d1f16" text-anchor="middle"><text class="t0" x="39" y="53">அ</text><text class="t1" x="39" y="53">A</text><text class="t2" x="39" y="53">अ</text></g>',
 mind:'<g fill="#0d1f16">'+[0,1,2,3,4,5].map(i=>`<circle class="d" cx="${39+22*Math.cos(i*Math.PI/3)}" cy="${39+22*Math.sin(i*Math.PI/3)}" r="6"/>`).join('')+'<circle cx="39" cy="39" r="9"/></g>',
 check:'<path d="M39 12l24 9v17c0 15-10 24-24 30-14-6-24-15-24-30V21z" fill="none" stroke="#0d1f16" stroke-width="5.5" stroke-linejoin="round"/><path class="c" pathLength="1" d="M27 39l9 10 17-20" fill="none" stroke="#0d1f16" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 2"/>',
 eye:'<path d="M9 39q30-32 60 0-30 32-60 0z" fill="none" stroke="#0d1f16" stroke-width="5.5" stroke-linejoin="round"/><circle class="p" cx="39" cy="39" r="10" fill="#0d1f16"/>',
 call:'<path class="r" d="M24 14c4-2 8 0 9 4l3 9c1 3 0 6-3 8l-4 3c3 6 7 10 13 13l3-4c2-3 5-4 8-3l9 3c4 1 6 5 4 9-3 7-9 10-16 9C32 62 17 47 14 30c-1-7 3-13 10-16z" fill="#0d1f16"/>'}
const glyph=(p,k,size,css='')=>{const e=el(p,`width:${size}px;height:${size}px;${css}`,`<svg viewBox="0 0 78 78" width="100%" height="100%" style="overflow:visible">${GL[k]}</svg>`),q=c=>[...e.querySelectorAll(c)];return t=>{q('.b').forEach((b,i)=>b.style.transform=`scaleY(${.3+.8*Math.abs(Math.sin(t*6+i*1.3)*Math.cos(t*2.6+i))})`);q('.w').forEach((b,i)=>b.style.opacity=.25+.75*cl(Math.sin(t*6-i*1.1)));[0,1,2].forEach(i=>q('.t'+i).forEach(b=>b.style.opacity=Math.floor(t*1.8)%3===i?1:0));q('.d').forEach((b,i)=>b.style.opacity=.25+.75*cl(Math.sin(t*5-i*1.05)));q('.c').forEach(b=>b.style.strokeDashoffset=1-io(cl((t*.9%1.6))));q('.p').forEach(b=>b.setAttribute('cx',39+7*Math.sin(t*2.4)));q('.r').forEach(b=>{b.style.transformOrigin='39px 39px';b.style.transform=`rotate(${Math.sin(t*30)*7*(t*1.2%1<.5?1:0)}deg)`})}}
const wordmark=(p,h,css='')=>img(p,'../assets/sarvam-w.png',`height:${h}px;width:${h*5.9302}px;${css}`)
function tool(s,x,y,gl,name,id,line,t0,{to,w=600,c=C.go}={}){
  let th=null,tp;if(to){th=el(s,'inset:0;pointer-events:none',`<svg width="1920" height="1080" fill="none"><path class="a" pathLength="1" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 2" opacity=".55"/><path class="b" pathLength="1" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-dasharray=".07 .43"/></svg>`);const rt=to[0]>x,ax=rt?x+w:x,ay=y+74,d=`M${ax} ${ay}C${lp(ax,to[0],.5)} ${ay} ${lp(ax,to[0],.5)} ${to[1]} ${to[0]} ${to[1]}`;tp=[...th.querySelectorAll('path')];tp.forEach(p=>p.setAttribute('d',d))}
  const e=el(s,`left:${x}px;top:${y}px;width:${w}px;height:148px;border-radius:34px;background:#0d1f16f2;box-shadow:0 26px 60px -16px #000a,inset 0 0 0 2px ${c}66;color:#fff;transform-origin:${to&&to[0]<x?'100%':'0'} 50%`),ic=el(e,`left:22px;top:24px;width:100px;height:100px;border-radius:28px;background:${c}`),g=glyph(ic,gl,78,'left:11px;top:11px')
  el(e,`left:146px;top:17px;font:560 44px/1.1 var(--head);white-space:nowrap;color:#fff`,name);!/Sarvam/.test(name)&&146+name.length*26+126<w&&wordmark(e,22,`right:26px;top:29px;opacity:.85`);el(e,`left:147px;right:20px;top:71px;font:600 26px/1.2 var(--f);color:${C.mute}`,line);sfx('tool',t0,.8)
  return t=>{const k=spring(t,t0,2.2,6.5),o=cl(P(t,t0,t0+.18));tf(e,{s:.75+.25*k,o,x:(1-k)*(to&&to[0]<x?60:-60)});g(t);if(th){tp[0].style.strokeDashoffset=1-io(P(t,t0+.2,t0+.75));tp[1].style.strokeDashoffset=-(t*.55%1);tp[1].style.opacity=P(t,t0+.7,t0+.9)*.9;tp[0].style.visibility=t<t0+.2?'hidden':'visible'}}
}
/** Lights drifting in the air. */
const motes=(s,n,c,seed=0)=>{const a=Array.from({length:n},(_,i)=>{const r=3+rnd(i+seed)*7;return el(s,`width:${r}px;height:${r}px;border-radius:50%;background:${c};box-shadow:0 0 ${r*3}px ${r*.8}px ${c}88`)});return t=>a.forEach((e,i)=>tf(e,{x:(rnd(i+seed+40)*2100+t*(14+rnd(i)*26))%2000-40,y:((rnd(i+seed+80)*1200-t*(10+rnd(i+3)*24))%1160+1160)%1160-40,o:.25+.6*Math.abs(Math.sin(t*1.1+i*2))}))}
