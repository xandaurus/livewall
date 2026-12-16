/* Тема «Лес в лучах»: сцена из ролика пользователя, разобранная на элементы и пересобранная шейдером.
 * Плита — медиана 113 кадров (дождь, пыльца убраны: tools/rays_plate.py); маски: крона, цветы и трава, ручей, зона лучей, дымка.
 * Оживает отдельно: веер световых лучей (дрожат и «дышат»), блик солнца, дрейфующая дымка, качание кроны и цветов,
 * пыльца в лучах, ручей с бликами и кругами дождя, лепестки, светлячки ночью. Окна нет: дождь, туман, снег, гроза и время суток — на всю сцену. */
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
  vec2 psh=uPar*.016; float dp=.22+.50*smoothstep(.0,.55,abs(uv.x-.5))+.18*smoothstep(.45,1.,uv.y); uv+=(dp-.45)*psh;
  vec4 a1=texture2D(uM1,uv), a2=texture2D(uM2,uv);
  float canM=a1.r, grdM=a1.g, watM=a1.b, rayZ=a2.r, sunZ=a2.g, mistZ=a2.b;
  float night=1.-uDay, dayK=smoothstep(0.,.5,uDay);
  float sunK=dayK*(1.-uCloud*.65)*(1.-uRain*.30)*(1.-uSnow*.25)*(1.-uFog*.35);
  vec2 d=vec2(0.);

  // ветер: бегущие порывы (волна идёт слева направо), от них зависят крона, кусты, цветы
  float gustW=.5+.5*sin(t*.55-uv.x*5.+sin(t*.17)*2.);
  float wind=.45+.55*gustW+.9*uWind+.5*uRain;
  // крона и дальние деревья: крупная волна + средние ветви + мелкая дрожь листьев (разная для каждого участка)
  vec2 big=vec2(sin(t*.62+uv.x*4.5+uv.y*3.)+.5*sin(t*1.1+uv.x*9.),cos(t*.5+uv.y*5.-uv.x*2.)+.5*sin(t*.9+uv.y*8.));
  vec2 mid=vec2(fbm(uv*vec2(7.,6.)+vec2(t*.35,t*.12))-.5,fbm(uv*vec2(6.,8.)+5.+vec2(t*.28,-t*.14))-.5);
  vec2 fine=vec2(noise(uv*vec2(46.,38.)+vec2(t*1.9,t*.6))-.5,noise(uv*vec2(40.,52.)+9.+vec2(-t*1.6,t*.8))-.5);
  float farK=mix(.55,1.,smoothstep(.55,.0,uv.y));                       // верх ближе к зрителю, дальний план тише
  // деревья, ветви и листва кроны НЕ смещаются: они остаются неподвижными, как в видео
  // цветы и трава: у каждого цветка своя фаза и частота, головки гуляют сильнее стебля; волна порыва проходит по всему лугу
  vec2 cp=uv*vec2(46.*uAspect,34.); vec2 ci=floor(cp); float ch=hash(ci+3.);
  float sway=sin(t*(1.2+1.1*ch)+ch*40.+uv.x*7.)*.0045+sin(t*(2.1+ch)+uv.x*19.)*.0018;
  float lift=1.-fract(cp.y)*.55;
  d.x+=(sway*lift+(gustW-.5)*.0045)*grdM*(.7+1.1*uWind+.5*uRain);
  d.y+=sin(t*1.6+ch*20.+uv.x*13.)*grdM*.0014*(1.+uRain);
  // ручей: ленивое течение справа налево
  vec2 fl=vec2(fbm(uv*vec2(14.,34.)+vec2(-t*.45,t*.08))-.5,fbm(uv*vec2(20.,40.)+7.+vec2(-t*.6,0.))-.5);
  d+=fl*watM*.0055;

  vec2 cdir=uv-.5; float ca=.0003*dot(cdir,cdir)*4.; vec2 cn=normalize(cdir+1e-5);
  vec3 col=vec3(P(uv+d+cn*ca).r,P(uv+d).g,P(uv+d-cn*ca).b);
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  col=clamp(col+clamp(col-bl4,-.08,.08)*.4,0.,1.);
  vec3 base0=col;

  // ---- свет суток и погоды на всю сцену (окна нет: лес под открытым небом) ----
  float ex=mix(.30,1.,dayK)*(1.+.08*smoothstep(.6,1.,uDay))*(1.-.30*uRain)*(1.-.18*uCloud*dayK);
  vec3 tint=mix(vec3(.46,.62,1.12),vec3(1.),dayK);
  tint=mix(tint,vec3(1.18,.84,.62),uGlow*.55);
  vec3 sc=col*tint*ex;
  sc=mix(sc,vec3(lum(sc))*vec3(.92,1.,1.06),uCloud*.30*dayK+uRain*.30+uSnow*.30);
  // участки у огня света (самые яркие места плиты) гаснут медленнее: контраст «лучей» без солнца ослаблен
  col=sc; float L=lum(col);

  // ---- лучи света: идут веером от солнца, дрожат и «дышат», уходят в облака ----
  vec2 src=vec2(.31,-.03); vec2 rv=(uv-src)*vec2(uAspect,1.); float rr=length(rv); float ra=atan(rv.x,rv.y);
  float b1=noise(vec2(ra*13.+sin(t*.07)*.8,t*.05));
  float b2=noise(vec2(ra*31.-t*.04,3.+t*.035));
  float b3=noise(vec2(ra*6.+t*.03,9.));
  float rbeam=pow(b1*.45+b2*.25+b3*.30,1.5);
  float breathe=.80+.20*sin(t*.23)+.10*sin(t*.61+1.)+.12*(fbm(vec2(t*.15,ra*3.))-.5);
  float fall=smoothstep(1.55,.15,rr);
  float L0=lum(base0); float onBeam=smoothstep(.16,.50,L0);      // лучи усиливают уже существующие световые полосы, а не рисуют новые
  float rays=rbeam*breathe*fall*rayZ*onBeam;
  // лунные лучи ночью бледнее и холоднее
  vec3 rayc=mix(vec3(.55,.68,1.),vec3(1.,.90,.64),dayK);
  float rayI=mix(.16*(1.-uCloud),sunK,dayK);
  col+=rayc*rays*(.45+.30*uGlow)*(.35+.65*rayI)*.34;
  col*=1.+(rbeam*breathe-.40)*rayZ*onBeam*.50*sunK;                         // лучи слегка модулируют яркость плиты (запечённые лучи «живут»)
  // блик источника
  float gl=exp(-dot((uv-vec2(.30,.0))*vec2(uAspect,1.),(uv-vec2(.30,.0))*vec2(uAspect,1.))*9.);
  col+=vec3(1.,.86,.55)*gl*(.10+.07*sin(t*.37)+.04*sin(t*1.1))*sunK*(.7+.5*sunZ);

  // движущиеся световые пятна в кронах и на лугу + блики на мокрых листьях
  { float dap=fbm(uv*vec2(4.5,3.2)+vec2(t*.12,t*.05))*.6+fbm(uv*vec2(12.,8.)-vec2(t*.16,t*.03)+4.)*.4;
    float litA=smoothstep(.12,.55,L0);
    col*=1.+(dap-.5)*1.05*(.30+.7*sunK)*(.35+.65*litA)*(canM*.25+grdM*.8+.30);
    float satL=max(base0.r,max(base0.g,base0.b))-min(base0.r,min(base0.g,base0.b));
    vec2 gp=uv*vec2(170.*uAspect,170.); vec2 gi=floor(gp); float gh=hash(gi+5.);
    vec2 go=(vec2(hash(gi+1.3),hash(gi+8.1))-.5)*.5; float gd=length(fract(gp)-.5-go);
    float tw=pow(.5+.5*sin(t*(1.5+4.*gh)+gh*50.+uv.x*8.),6.);
    float spark=smoothstep(.16,.0,gd)*step(.90,gh)*tw;
    col+=vec3(1.,.95,.75)*spark*(canM+grdM*.8)*smoothstep(.10,.28,satL)*smoothstep(.2,.5,L0)*(.25+.75*sunK)*(1.-uRain*.4)*.9; }
  // ---- дымка: дрейфует между деревьями, светится в лучах ----
  float mq=fbm(uv*vec2(4.,6.)+vec2(t*.034,t*.010))*.6+fbm(uv*vec2(9.,13.)-vec2(t*.045,0.)+3.)*.4;
  vec3 mistc=mix(vec3(.30,.38,.52),vec3(.92,.88,.74),dayK)*(.5+.5*ex);
  float mq2=fbm(uv*vec2(3.,5.)+vec2(-t*.06,t*.02)+11.);
  float mst=(mistZ*(.14+.30*uFog+.10*uRain)+.10*smoothstep(.45,.75,uv.y)*(1.-grdM*.5))*(.30+mq+mq2*.6)*(.5+.8*rays*sunK);
  col=mix(col,mistc,clamp(mst,0.,.55));
  col=mix(col,mistc,clamp(uFog*(.30+.55*(1.-uv.y*.4))*(.6+.8*mq),0.,1.)*.75);

  // ---- ручей: блики солнца, рябь, кольца дождя ----
  float g1=pow(noise(uv*vec2(160.,290.)+vec2(-t*1.3,t*.2)),12.);
  float g2=pow(noise(uv*vec2(70.,120.)+vec2(-t*.6,0.)),9.);
  col+=vec3(1.,.90,.62)*(g1*1.4+g2*.5)*watM*sunK*(.4+1.2*smoothstep(.2,.5,uv.x));
  col+=vec3(.55,.62,.85)*pow(noise(uv*vec2(140.,250.)+vec2(-t*.9,0.)),11.)*watM*night*(1.-uCloud)*.55;
  col*=1.+(fl.x+fl.y)*watM*.7;
  if(uRain>.04&&watM>.02){
    vec2 q=vec2(uv.x*uAspect*60.,uv.y*52.); vec2 id=floor(q), f=fract(q); float h=hash(id);
    float on=step(1.-uRain*.35,h); float ph=fract(t*(.9+.8*hash(id+2.))+h*9.); float rd=length((f-.5)*vec2(1.,1.9));
    col+=vec3(.78,.84,.95)*exp(-pow((rd-ph*.5)/.07,2.))*(1.-ph)*on*watM*.30;
  }

  // ---- пыльца и пушинки в лучах, ночью — светлячки над цветами ----
  float lit=.18+1.1*smoothstep(.0,.8,rays)+.5*rayZ*sunK;
  float mt=motes(uv,t,100.,.040,1.,.085)*.5+motes(uv+.3,t,52.,.055,5.,.10)*.85+motes(uv+.6,t,24.,.075,9.,.14)*.9;
  col+=vec3(1.,.93,.72)*mt*lit*(.3+.7*sunK)*(1.-uRain*.6)*.85;
  { vec2 fp=uv*vec2(15.*uAspect,15.); vec2 fi=floor(fp); float fh=hash(fi+31.); vec2 fo=vec2(sin(t*.4+fh*30.),cos(t*.33+fh*20.))*.25;
    float fd=length(fract(fp)-.5-fo*.7);
    float on=step(.935,fh)*smoothstep(.55,.9,night)*step(.50,uv.y)*step(uv.y,.92);
    col+=vec3(.60,.92,.34)*smoothstep(.07,.0,fd)*(.5+.5*sin(t*1.3+fh*40.))*on*.34*(1.-uRain)*(1.-uSnow); }
  // бабочки над цветами (днём, без дождя)
  { float bflag=sunK*(1.-uRain)*(1.-uSnow);
    for(int i=0;i<3;i++){ float fi=float(i);
      vec2 bc=vec2(.30+.20*fi+.12*sin(t*(.21+.05*fi)+fi*3.)+.06*sin(t*.57+fi), .70+.07*sin(t*(.33+.07*fi)+fi*2.)+.03*sin(t*1.3+fi*5.));
      vec2 q=(uv-bc)*vec2(uAspect,1.)/.010; float fl2=abs(sin(t*(14.+2.*fi)+fi))*.85+.15;
      vec2 wq=vec2(abs(q.x),q.y); float wing=smoothstep(1.,.5,length(vec2(wq.x-1.1*fl2,wq.y*.9)))*step(0.,wq.x);
      float body=smoothstep(.35,.1,abs(q.x))*smoothstep(1.2,.5,abs(q.y));
      vec3 wc=mix(vec3(.95,.60,.20),vec3(.85,.85,1.),step(1.5,fi))*(.45+.55*ex);
      col=mix(col,wc*(.7+.5*sunK),wing*.85*bflag); col=mix(col,vec3(.1,.08,.06),body*.8*bflag); } }
  // редкие листья и лепестки кружатся вниз
  float pf=clamp(1.-uRain*.7-uSnow,0.,1.)*(1.+uWind);
  vec4 p1=petalLayer(uv,t,30.,.030,.016*pf,3.), p2=petalLayer(uv+.5,t,15.,.055,.020*pf,8.);
  vec3 pc=vec3(.55+.45*ex)*tint;
  col=mix(col,p1.rgb*vec3(.95,.92,.55)*pc,p1.a*.80); col=mix(col,p2.rgb*vec3(.98,.80,.60)*pc,p2.a*.85);

  // ---- погода: на всю сцену ----
  float bg=lightning(uv);
  if(uRain>.01){
    float sl=.08+.12*uWind+.05*sin(t*.31);
    float sheet=.6+.7*fbm(vec2(uv.x*2.2*uAspect-t*.3-uv.y*1.2,uv.y*1.6-t*.55));
    float r=(rainLayer(uv,t,100.,3.4,sl*.9,.6)*.55+rainLayer(uv+.17,t,80.,3.9,sl*.9,.7)*.65+rainLayer(uv+.31,t,60.,6.,sl,.9)*.95+rainLayer(uv+.52,t,44.,7.2,sl,1.)*1.0+rainLayer(uv+.67,t,30.,10.,sl*1.1,1.4)*1.0)*sheet;
    // капли ярче в лучах (как в видео: подсвеченные струи)
    float litR=.30+1.3*rays*sunK+.4*rayZ*sunK+.6*uFlash;
    vec3 rc=vec3(.86,.86,.84)*(.30+.70*ex)+vec3(.5,.6,1.)*uFlash*1.2+vec3(.5,.6,1.)*bg*.8;
    col+=rc*r*.42*uRain*litR;
    col=mix(col,col*vec3(.90,.92,.96),uRain*.22);
  }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=vec3(.95,.97,1.)*s*(.55+.45*ex)*(.5+.6*rays); col=mix(col,col*.80+vec3(.10,.11,.13)*ex,uSnow*.25); }
  col+=vec3(.70,.78,1.)*uFlash*(.30+.8*L)+vec3(.85,.9,1.)*bg*1.4;

  // ---- камера ----
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.006:.018;
    vec3 smp=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=smp*smoothstep(.66,1.,lum(smp)); }
  bl/=12.; col+=bl*(.12*sunK+.03)*vec3(1.,.95,.80);
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.06);
  col*=1.-.24*smoothstep(.40,1.,length((uv-.5)*vec2(1.,1.15)));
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
    const A = LW.assets.rays, [pw, ph] = A.size;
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
    id: 'forest-rays',
    assets: ['plate', 'masks', 'audio'],
    name: 'Лес в лучах',
    description: 'Солнечные лучи сквозь листву и дымку после дождя: дрожащие лучи, пыльца, качающиеся цветы, ручей с бликами; дождь, туман, снег и гроза идут по всему лесу',
    assetKeys: ['rays', 'raysAudio'],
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
