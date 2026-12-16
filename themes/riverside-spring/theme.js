/* Тема «Окно к реке весной»: сцена из ролика пользователя, разобранная на элементы и пересобранная шейдером.
 * Плита — медиана 115 кадров (рябь, пар, лепестки убраны: tools/riverside_plate.py); маски: «снаружи» (без рам, букета, чашки), растительность, вода, небо, букет, шторы; глубина для параллакса.
 * Оживает отдельно: течение реки с перспективой и бликами солнца, качание крон и луга, букет сирени, колышущиеся шторы, пар над чашкой,
 * дрожащие пятна света на подоконнике, пыльца, лепестки, птицы в небе; погода и время суток — за окном (дождь с кольцами на воде, туман, снег, гроза, ночью луна и светлячки). */
(function () {
  const U = LW.util, W = LW.W, H = LW.H;
  let S = null, flash = 0, bolt = 0, bx = 0.6, strikeT = 8;
  const P = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('mousemove', (e) => { P.tx = (e.clientX / innerWidth - 0.5) * 2; P.ty = (e.clientY / innerHeight - 0.5) * 2; });
  window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; P.tx = U.clamp(e.gamma / 25, -1, 1); P.ty = U.clamp((e.beta - 45) / 25, -1, 1); });

  const VS = `attribute vec2 p; varying vec2 vUv; void main(){ vUv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
  const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uPlate, uM1, uM2, uDepth;
uniform vec2 uPar, uRes;
uniform float uT, uWind, uDay, uGlow, uCloud, uRain, uSnow, uFog, uFlash, uBolt, uBx, uAspect;
vec3 P(vec2 q){ return texture2D(uPlate,q).rgb; }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float rainLayer(vec2 uv,float t,float sc,float sp,float slant,float thick){
  vec2 p=uv*vec2(sc*uAspect,sc*.22); p.y-=t*sp; p.x+=p.y*slant*.22;
  vec2 id=floor(p), f=fract(p); float r=hash(id), l=.45+.5*hash(id+3.7);
  float w=(.045+.03*thick)*(.6+.8*hash(id+1.9));
  float line=smoothstep(w,w*.2,abs(f.x-r));
  float len=smoothstep(1.,.92,f.y)*smoothstep(1.-l,1.-l*.45,f.y);
  return line*len*step(.30,hash(id+7.3));
}
float snowLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=sin(p.y*.8+t*.7)*.35;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id);
  vec2 off=(vec2(hash(id+3.1),hash(id+5.7))-.5)*.6;
  float d=length(f-off); float sz=.045+.05*h;
  return smoothstep(sz,sz*.4,d)*step(1.-uSnow*.55,hash(id+9.));
}
// пылинки и пыльца: плывут вверх-вправо в потоке тёплого воздуха, мерцают, ярче в лучах
float motes(vec2 uv,float t,float sc,float sp,float seed,float sz){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y+=t*sp; p.x-=t*sp*.55+sin(p.y*.7+t*.3+seed)*.25;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id+seed);
  vec2 off=(vec2(hash(id+3.1+seed),hash(id+5.7+seed))-.5)*.62;
  float d=length(f-off); float tw=.35+.65*pow(.5+.5*sin(t*(.8+2.*h)+h*40.),2.);
  return smoothstep(sz,sz*.15,d)*step(.78,h)*tw;
}
float lightning(vec2 uv){
  if(uBolt<.02) return 0.;
  float y=uv.y;
  float x=uBx+(fbm(vec2(y*7.,uBx*30.))-.5)*.14-(y*.06);
  float d=abs(uv.x-x)*uAspect;
  float core=smoothstep(.003,.0,d)+smoothstep(.04,0.,d)*.22;
  return core*smoothstep(.0,.03,y)*smoothstep(.45,.25,y)*uBolt*(.7+.3*sin(uT*90.));
}
vec3 glow(vec2 uv,vec2 c,float sz,float seed,float t,float calm){
  vec2 q=(uv-c)*vec2(uAspect,1.);
  float fl=.86+.14*sin(t*8.+seed*6.)*sin(t*4.7+seed*3.)+.08*(noise(vec2(t*6.,seed*13.))-.5);
  fl=mix(1.,fl,calm);
  float r2=dot(q,q)/(sz*sz);
  return vec3(1.,.62,.28)*(exp(-r2*36.)*1.5+exp(-r2*5.)*.5+exp(-r2*.7)*.10)*fl;
}
vec4 flame(vec2 uv,vec2 c,vec2 dir,float L,float W,float seed,float bend){
  vec2 q=(uv-c)*vec2(uAspect,1.); dir=normalize(dir); vec2 nrm=vec2(-dir.y,dir.x);
  float lf=L*(.80+.26*noise(vec2(uT*7.+seed*5.,seed))+.10*sin(uT*15.+seed*3.));
  float x=dot(q,dir)/lf, w=dot(q,nrm);
  float turb=(fbm(vec2(x*2.6-uT*4.2,seed*7.+uT*.6))-.5)*1.1*W*x+(noise(vec2(x*7.-uT*10.,seed))-.5)*.3*W*x;
  float off=turb+bend*x*x*W*3.2;
  float wd=W*(pow(max(1.-x,0.),.6)*.9+.1*smoothstep(1.,.7,x))*smoothstep(-.12,.14,x)*(.85+.3*noise(vec2(uT*9.,seed+2.)));
  float dens=smoothstep(wd,wd*.15,abs(w-off))*step(-.12,x)*smoothstep(1.,.88,x);
  float core=smoothstep(wd*.45,0.,abs(w-off))*(1.-x)*smoothstep(-.1,.1,x);
  vec3 cl=mix(vec3(1.,.30,.05),vec3(1.,.74,.24),pow(max(1.-x,0.),1.4))+vec3(.9,.85,.6)*core*.8;
  vec3 rgb=cl*dens*(1.1+.5*core);
  vec2 mid=(uv-(c+dir*lf*.45/vec2(uAspect,1.)))*vec2(uAspect,1.);
  return vec4(rgb,exp(-dot(mid,mid)/(lf*lf*.55)));
}
// лепесток цветущих деревьев: как лист, но светлый
vec4 petalLayer(vec2 uv,float t,float sc,float sp,float dens,float seed){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=t*sp*(.20+.55*uWind)+sin(p.y*.9+t*.5+seed)*.30;
  vec2 id=floor(p), f=fract(p); float h=hash(id+seed);
  if(h>dens) return vec4(0.);
  vec2 c=vec2(.5+(hash(id+seed+3.1)-.5)*.3,.5+(hash(id+seed+7.7)-.5)*.3);
  vec2 q=f-c; float ang=h*6.283+t*(.6+h);
  q=vec2(cos(ang)*q.x-sin(ang)*q.y,sin(ang)*q.x+cos(ang)*q.y);
  q.x/=max(.35,abs(cos(t*(.9+h)+h*9.)));
  float al=smoothstep(.15,.05,length(q*vec2(1.,1.9)));
  vec3 col=mix(vec3(1.,.93,.95),vec3(.98,.80,.86),hash(id+seed+2.));
  return vec4(col,al);
}
// птица вдали: два изгибающихся «крыла»
float bird(vec2 uv,vec2 c,float sz,float ph){
  vec2 q=(uv-c)*vec2(uAspect,1.)/sz; float fl=sin(ph)*.55;
  float w=abs(q.x); float y=-w*(.35+fl)+ w*w*.30;
  return smoothstep(.10,.0,abs(q.y-y))*smoothstep(1.5,.9,w)*smoothstep(.0,.15,w+.2);
}
void main(){
  vec2 uv=vUv; float t=uT;
  uv=(uv-.5)*(1.-.016)+.5;
  // параллакс по ГЛАДКОЙ глубине (далёкий центр — ближние края): шумная карта глубины гнула рамы и домик волнами
  vec2 psh=uPar*.016; float dp=.22+.50*smoothstep(.0,.55,abs(uv.x-.5))+.18*smoothstep(.45,1.,uv.y); uv+=(dp-.45)*psh;
  vec4 a1=texture2D(uM1,uv), a2=texture2D(uM2,uv);
  float outM=a1.r, plM=a1.g, watM=a1.b, skyM=a2.r, bqM=a2.g, curM=a2.b;
  float dep=texture2D(uDepth,uv).r;
  // для смещений маски сжаты (эрозия): рамы, переплёты и край створки остаются строго прямыми
  vec2 ex1=vec2(.007,0.), ex2=vec2(0.,.012);
  vec4 e1=min(min(texture2D(uM1,uv+ex1),texture2D(uM1,uv-ex1)),min(texture2D(uM1,uv+ex2),texture2D(uM1,uv-ex2)));
  vec4 e2=min(min(texture2D(uM2,uv+ex1),texture2D(uM2,uv-ex1)),min(texture2D(uM2,uv+ex2),texture2D(uM2,uv-ex2)));
  vec4 e3=min(min(texture2D(uM1,uv+ex1*2.),texture2D(uM1,uv-ex1*2.)),min(texture2D(uM1,uv+ex2*2.),texture2D(uM1,uv-ex2*2.)));
  float ePl=min(e1.g,e3.g), eWat=min(e1.b,e3.b), eBq=e2.g, eCur=e2.b;
  // домик вдали неподвижен
  vec2 hq=(uv-vec2(.655,.425))/vec2(.065,.055); float houseK=1.-smoothstep(.8,1.5,max(abs(hq.x),abs(hq.y)));
  ePl*=1.-houseK; eWat*=1.-houseK;
  float night=1.-uDay, dayK=smoothstep(0.,.5,uDay);
  vec2 d=vec2(0.);

  // правая створка чуть ходит от ветра на петлях: качание вокруг правой стойки, сильнее в порывы
  { float gu=.55*sin(t*.31)+.30*sin(t*.77+2.)+.40*sin(t*.13+1.)+.18*sin(t*1.9+uv.y*0.);
    float kS=(.010+.016*uWind+.010*uRain+.014*0.)*gu;
    float xe=.972, xl=.758, m=.012;
    float yb=(560.+(uv.x*1280.-975.)*(105./230.))/720.;
    float inx=smoothstep(xl-m,xl,uv.x)*smoothstep(xe+.03,xe+.016,uv.x);
    float iny=smoothstep(yb+m,yb-.004,uv.y);
    float wS=inx*iny;
    d.x+=(uv.x-xe)*kS*wS; d.y+=-(uv.x-xe)*kS*.12*wS*(.4+.6*uv.y); }
  // кроны, трава и цветы луга качаются: порывы бегут волной; верх кроны гуляет сильнее
  float wv=.5+.5*sin(t*.37+uv.x*3.+uv.y*2.);
  float sw=(.0016+.0040*uWind+.0030*uRain)*(.6+.8*wv);
  float hgt=.45+1.1*smoothstep(.85,.0,uv.y);
  d+=(vec2(fbm(uv*vec2(7.,6.)+vec2(t*.22,t*.08))-.5,fbm(uv*vec2(6.,8.)+5.+vec2(t*.17,-t*.09))-.5))*ePl*sw*2.2*hgt;
  d.x+=sin(t*(.9+.5*uWind)+uv.x*11.)*ePl*.0005*(1.+3.*uWind)*smoothstep(.45,.85,uv.y);          // трава у берега
  // букет сирени чуть покачивается на стебле
  d.x+=(sin(t*.8+uv.y*5.)*.0011+sin(t*1.9+uv.x*9.)*.0004)*eBq*(1.+uWind*2.)*smoothstep(.70,.38,uv.y);
  d.y+=sin(t*1.1+uv.x*7.)*.0004*eBq;
  // шторы колышутся: волна по ткани, сильнее у свободного края
  float cw=sin(uv.y*7.-t*.9+uv.x*5.)*.0030+sin(uv.y*13.+t*1.3)*.0012;
  d.x+=cw*eCur*(.5+uWind*2.)*(.4+.6*(1.-uv.y*.5));
  // течение реки: поток тянется к зрителю, у берега медленнее; в дальней части мельче
  float persp=mix(.5,3.2,smoothstep(.50,.84,uv.y));
  vec2 fp=uv*vec2(11.,26.)*vec2(1.,1./persp*1.2); 
  vec2 fl2=vec2(fbm(fp+vec2(0.,-t*.55*persp*.5))-.5,fbm(fp*1.7+9.+vec2(0.,-t*.80*persp*.5))-.5);
  d+=fl2*eWat*.0075*persp*(1.-.5*uRain*0.);
  d.x+=sin(uv.y*60.-t*2.2+fl2.x*6.)*eWat*.0011*persp;
  // капли на стекле створки справа
  vec3 dropHi=vec3(0.);
  if(uRain>.05&&uv.x>.74&&uv.x<.90&&uv.y<.80){
    vec2 gp=uv*vec2(30.*uAspect,30.); vec2 gi=floor(gp), gf=fract(gp); float gh=hash(gi+11.);
    float act=step(1.-uRain*.22,gh);
    vec2 gc=vec2(.5+(hash(gi+4.)-.5)*.5,.30+.45*fract(t*(.02+.03*hash(gi+2.))+gh*9.));
    vec2 gq=(gf-gc)*vec2(1.,.72); float dm=smoothstep(.20,.12,length(gq))*act;
    d+=-gq*.005*dm; dropHi=vec3(.9,.92,1.)*smoothstep(.07,.0,length(gq-vec2(-.05,.07)))*act*.8;
  }
  vec2 cdir=uv-.5; float ca=.0002*dot(cdir,cdir)*4.; vec2 cn=normalize(cdir+1e-5);
  vec3 col=vec3(P(uv+d+cn*ca).r,P(uv+d).g,P(uv+d-cn*ca).b);
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  col=clamp(col+clamp(col-bl4,-.08,.08)*.4,0.,1.);

  // ---- солнце: сила зависит от времени суток и погоды ----
  float sunK=dayK*(1.-uCloud*.55)*(1.-uRain*.35)*(1.-uSnow*.2)*(1.-uFog*.3);
  float onSill=smoothstep(.835,.87,uv.y)*smoothstep(.10,.16,uv.x)*smoothstep(.93,.88,uv.x);
  float dap=fbm(uv*vec2(7.*uAspect,6.)+vec2(t*.10,t*.05))*.65+fbm(uv*vec2(19.*uAspect,13.)-vec2(t*.14,0.))*.35;
  col*=1.+onSill*(dap-.5)*.55*sunK;                                       // пятна листвы дрожат на подоконнике
  col*=1.-onSill*(1.-sunK)*.45;
  // свет в комнате: ночью лунный сумрак, закат тёплый, пасмурно — мягкий
  vec3 ambient=mix(vec3(.30,.38,.58),vec3(1.),smoothstep(.0,.7,sunK+uCloud*.15*dayK));
  ambient=mix(ambient,vec3(1.12,.88,.66),uGlow*.45*(1.-outM));
  ambient=mix(ambient,vec3(.93,.98,1.04),uCloud*.5*dayK*(1.-uGlow));
  col*=mix(vec3(1.),ambient,1.-outM);
  col=mix(col,vec3(lum(col))*vec3(.96,1.,1.04),uRain*.15+uCloud*.06);

  // ---- пейзаж за окном: экспозиция, оттенок, погода ----
  float ex=mix(.28,1.,dayK)*(1.+.10*smoothstep(.6,1.,uDay))*(1.-.22*uRain);
  vec3 tint=mix(vec3(.50,.66,1.15),vec3(1.),dayK);
  tint=mix(tint,vec3(1.22,.88,.62),uGlow*.55);
  vec3 outc=col*tint*ex;
  outc=mix(outc,vec3(lum(outc))*vec3(.94,1.,1.07),uCloud*.35*dayK+uRain*.28+uSnow*.3);
  col=mix(col,outc,outM);
  vec3 base=col; float L=lum(col);

  // ---- небо: тучи, ночью луна и звёзды ----
  float cl=fbm(vec2(uv.x*uAspect*3.-t*(.008+.01*uWind),uv.y*6.+t*.003));
  float cov=clamp(uCloud*.9+uRain*.3,0.,1.);
  vec3 cloudc=mix(vec3(.50,.55,.66),vec3(.95,.96,.98),dayK)*(.55+.45*ex);
  col=mix(col,cloudc,skyM*smoothstep(.62-.40*cov,.9,cl)*(.12+.70*cov));
  vec2 mp=(uv-vec2(.50,.10))*vec2(uAspect,1.); float mr=length(mp);
  float moonOn=night*(1.-uCloud*.8);
  col+=vec3(.55,.62,.9)*exp(-mr*mr*90.)*.35*moonOn*skyM+vec3(.9,.93,1.)*smoothstep(.022,.016,mr)*moonOn*skyM*.85;
  col+=vec3(pow(hash(floor(uv*vec2(900.,520.))),70.)*.35*step(.8333,hash(floor(uv*vec2(900.,520.))+7.7)))*skyM*night*(1.-uCloud);
  // птицы пересекают небо
  { float cyc=floor(t/34.); float u0=fract(t/34.); float bx=-.05+1.1*smoothstep(0.,1.,u0*1.9-.3)*step(u0,.6);
    for(int i=0;i<3;i++){ float fi=float(i);
      vec2 bp=vec2(bx-fi*.045,.16+.04*sin(t*.4+fi*2.)+fi*.025+.04*hash(vec2(cyc,2.)));
      float bd=bird(uv,bp,.012+.002*fi,t*9.+fi*1.7)*skyM; col=mix(col,vec3(.10,.12,.12)*(.4+.6*dayK),bd*.8*dayK*(1.-uCloud*.5)*step(u0,.6)); } }

  // ---- вода: блики солнца и неба, рябь, кольца дождя ----
  float sp1=pow(noise(uv*vec2(210.,360.)*vec2(1.,1./persp*1.3)+vec2(0.,-t*(.9+.8*persp))),12.);
  float sp2=pow(noise(uv*vec2(95.,160.)+vec2(t*.15,-t*.7*persp)),9.);
  float glit=(sp1*1.3+sp2*.5)*watM*sunK*(.5+.7*persp);
  col+=vec3(1.,.97,.88)*glit*.85;
  col*=1.+(fl2.x+fl2.y)*watM*.9*(.5+.5*dayK);                              // рябь меняет отражение
  col+=vec3(.55,.60,.80)*pow(noise(uv*vec2(160.,260.)+vec2(0.,-t*.5)),11.)*watM*moonOn*.6;
  if(uRain>.04&&watM>.02){
    vec2 q=vec2(uv.x*uAspect*70.*persp*.7,uv.y*60.*persp*.7); vec2 id=floor(q), f=fract(q); float h=hash(id);
    float on=step(1.-uRain*.35,h); float ph=fract(t*(.9+.8*hash(id+2.))+h*9.); float rr=length((f-.5)*vec2(1.,1.9));
    col+=vec3(.75,.82,.95)*exp(-pow((rr-ph*.5)/.07,2.))*(1.-ph)*on*watM*.28;
  }
  // ---- туман над рекой, вспышки ----
  float vq=fbm(uv*vec2(4.,6.)+vec2(t*.02,t*.006));
  vec3 fogc=mix(vec3(.42,.50,.62),vec3(.88,.92,.92),dayK)*(.45+.55*ex);
  col=mix(col,fogc,clamp(uFog*(.35+.65*vq)*(.55+.45*(1.-dep)),0.,1.)*.85*outM);
  col=mix(col,fogc,watM*.10*smoothstep(.0,1.,vq)*(.4+uFog+uRain*.3));      // лёгкая дымка у воды
  float bg=lightning(uv)*outM;
  col+=vec3(.7,.78,1.)*uFlash*outM*(.35+.8*L)+vec3(.85,.9,1.)*bg*1.5+vec3(.20,.24,.38)*uFlash*(1.-outM)*.5;

  // ---- пар над чашкой ----
  { vec2 sc0=vec2(.368,.775); float hh=(sc0.y-uv.y)/.16;
    if(hh>0.&&hh<1.1){
      float wob=sin(hh*7.+t*1.6)*.012*hh+(fbm(vec2(hh*3.-t*.5,2.))-.5)*.03*hh;
      float dx=(uv.x-sc0.x-wob)*uAspect;
      float den=exp(-pow(dx/(.005+.026*hh),2.))*smoothstep(0.,.12,hh)*smoothstep(1.1,.35,hh);
      float tex=fbm(vec2(uv.x*uAspect*38.,uv.y*20.+t*1.5));
      col+=vec3(.97,.93,.88)*den*smoothstep(.30,.8,tex)*.30*(.7+.5*(1.-dayK*.3));
    } }

  // ---- пыльца, пух и лепестки ----
  float mt=motes(uv,t,90.,.040,1.,.085)*.55+motes(uv+.3,t,46.,.055,5.,.10)*.85+motes(uv+.6,t,22.,.075,9.,.15)*.8;
  col+=vec3(1.,.97,.85)*mt*(.15+.85*sunK)*(.5+.5*outM)*.8;
  float pf=clamp(1.-uRain*.7-uSnow,0.,1.)*(1.+uWind);
  vec4 p1=petalLayer(uv,t,34.,.030,.010*pf,3.), p2=petalLayer(uv+.5,t,16.,.055,.014*pf,8.);
  vec3 pc=vec3(.55+.45*ex)*tint;
  col=mix(col,p1.rgb*pc,p1.a*outM*.85); col=mix(col,p2.rgb*pc,p2.a*outM*.9);
  // ночью несколько мягких светлячков над лугом
  { vec2 fp2=uv*vec2(14.*uAspect,14.); vec2 fi=floor(fp2); float fh=hash(fi+31.); vec2 fo=vec2(sin(t*.4+fh*30.),cos(t*.33+fh*20.))*.25;
    float fd=length(fract(fp2)-.5-fo*.7); float on=step(.93,fh)*smoothstep(.55,.9,night)*step(.60,uv.y)*step(uv.y,.83)*step(.30,uv.x)*step(uv.x,.74);
    col+=vec3(.55,.9,.30)*smoothstep(.07,.0,fd)*(.5+.5*sin(t*1.3+fh*40.))*on*.35*(1.-uRain); }

  // ---- погода за окном ----
  if(uRain>.01){
    float sl=.10+.16*uWind+.05*sin(t*.31);
    float sheet=.6+.7*fbm(vec2(uv.x*2.2*uAspect-t*.3-uv.y*1.2,uv.y*1.6-t*.55));
    float r=(rainLayer(uv,t,96.,3.4,sl*.9,.6)*.55+rainLayer(uv+.17,t,78.,3.9,sl*.9,.7)*.65+rainLayer(uv+.31,t,58.,6.,sl,.9)*.95+rainLayer(uv+.52,t,42.,7.2,sl,1.)*1.05+rainLayer(uv+.67,t,30.,10.,sl*1.1,1.4)*1.1)*sheet;
    vec3 rc=vec3(.80,.84,.92)*(.30+.70*ex)+vec3(.5,.6,1.)*uFlash*1.2+vec3(.5,.6,1.)*bg*.8;
    col+=rc*r*.50*uRain*outM;
    col=mix(col,col*vec3(.88,.90,.96),uRain*.22*outM);
    col+=dropHi*(.5+.5*dayK);
  }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=vec3(.95,.97,1.)*s*(.55+.45*ex)*outM; col=mix(col,col*.78+vec3(.10,.11,.13)*ex,uSnow*.25*outM); }

  // ---- камера ----
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.006:.018;
    vec3 smp=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=smp*smoothstep(.70,1.,lum(smp)); }
  bl/=12.; col+=bl*(.11*sunK+.04)*vec3(1.,.96,.85);
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.06);
  col*=1.-.20*smoothstep(.40,1.,length((uv-.5)*vec2(1.,1.15)));
  float gr=hash(uv*vec2(1280.,720.)+fract(t)*13.)-.5; float gl2=lum(col);
  col+=gr*(.010+.024*(1.-smoothstep(0.,.5,gl2)));
  gl_FragColor=vec4(col,1.);
}`;

  function tex(gl, img, unit) {
    if (unit === 0 && LW.prepareSharpTexture) img = LW.prepareSharpTexture(img);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function load(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }

  function setup() {
    const A = LW.assets.riverside, [pw, ph] = A.size;
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const gl = c.getContext('webgl', { antialias: false, alpha: false }) || c.getContext('experimental-webgl');
    S = { ready: false, failed: !gl, c, gl };
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    S.u = {}; ['uRes', 'uPar', 'uT', 'uWind', 'uDay', 'uGlow', 'uCloud', 'uRain', 'uSnow', 'uFog', 'uFlash', 'uBolt', 'uBx', 'uAspect'].forEach((n) => (S.u[n] = gl.getUniformLocation(pr, n)));
    gl.viewport(0, 0, c.width, c.height);
    Promise.all([load(A.plate), load(A.mask1), load(A.mask2), load(A.depth)]).then(([a, m1, m2, dp]) => {
      tex(gl, a, 0); tex(gl, m1, 1); tex(gl, m2, 2); tex(gl, dp, 3);
      ['uPlate', 'uM1', 'uM2', 'uDepth'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(pr, n), i));
      gl.uniform1f(S.u.uAspect, pw / ph);
      S.ready = true;
    }).catch((e) => { S.failed = true; S.err = String(e); });
  }

  const T = {
    id: 'riverside-spring',
    assets: ['plate', 'masks', 'audio'],
    name: 'Окно к реке весной',
    description: 'Весеннее утро у открытого окна: река с бликами солнца, качающиеся деревья, сирень в кувшине, пар над кофе, шторы, пыльца, лепестки и птицы; дождь, туман и гроза за окном',
    assetKeys: ['riverside', 'riversideAudio'],
    ready() { return !!(S && (S.ready || S.failed)); },
    // выгрузка: освобождаем WebGL-контекст (текстуры, шейдер) и сбрасываем состояние
    dispose() {
      if (S && S.gl) { try { const e = S.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {} S.c.width = S.c.height = 1; }
      S = null; flash = 0; bolt = 0;
    },
    debug() { return { failed: !!(S && S.failed), err: S && S.err, ready: !!(S && S.ready) }; },
    init() { if (!S) { try { setup(); } catch (e) { S = { failed: true, err: String(e) }; } } flash = 0; bolt = 0; strikeT = 9; },
    update(dt, env) {
      const w = env.weather;
      if (w.storm > 0.5) {
        strikeT -= dt;
        if (strikeT <= 0) {
          strikeT = 5 + Math.random() * 12;
          flash = 1; bolt = 1; bx = 0.3 + Math.random() * 0.4;
          setTimeout(() => { flash = Math.max(flash, 0.85); bolt = 1; }, 90);
          setTimeout(() => { flash = Math.max(flash, 0.5); }, 210);
          const A = LW.audio; if (A && A.theme && A.theme.thunder) A.theme.thunder(A, 0.4 + Math.random() * 3);
        }
      }
      flash *= Math.exp(-dt * 5.5); bolt *= Math.exp(-dt * 16);
    },
    draw(ctx, env, t) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (!S || S.failed || !S.ready) {
        ctx.fillStyle = '#9ab'; ctx.font = '28px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(S && S.failed ? 'Для этой темы нужен WebGL' + (S.err ? ' (' + S.err + ')' : '') : 'Загрузка…', W / 2, H / 2); ctx.textAlign = 'left';
        return;
      }
      const gl = S.gl, u = S.u, w = env.weather;
      const E = LW.engine, shown = Math.max(E.canvas.width, (E.canvas.height * 16) / 9), tw = Math.round(Math.min(2560, Math.max(960, shown)) / 64) * 64;
      if (Math.abs(tw - S.c.width) > S.c.width * 0.1) { S.c.width = tw; S.c.height = Math.round((tw * 9) / 16); gl.viewport(0, 0, S.c.width, S.c.height); }
      const par = E.opts && E.opts.parallax === false ? 0 : 1;
      P.x += (P.tx - P.x) * 0.06; P.y += (P.ty - P.y) * 0.06;
      gl.uniform2f(u.uPar, (P.x + Math.sin(t * 0.13) * 0.35) * par, (P.y * 0.6 + Math.cos(t * 0.1) * 0.25) * par);
      gl.uniform2f(u.uRes, S.c.width, S.c.height);
      gl.uniform1f(u.uT, t); gl.uniform1f(u.uWind, w.wind); gl.uniform1f(u.uDay, env.day); gl.uniform1f(u.uGlow, env.glow);
      const sync = E.opts && E.opts.syncWeather, rain = w.rain;
      gl.uniform1f(u.uBolt, bolt); gl.uniform1f(u.uBx, bx);
      gl.uniform1f(u.uCloud, Math.max(w.cloud, sync ? 0 : 0.6)); gl.uniform1f(u.uRain, Math.min(1, rain)); gl.uniform1f(u.uSnow, Math.min(1, w.snow));
      gl.uniform1f(u.uFog, w.fog); gl.uniform1f(u.uFlash, flash * 0.6);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ctx.drawImage(S.c, 0, 0, W, H);
    },
  };
  LW.registerTheme(T);
})();
