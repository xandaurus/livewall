/* Тема «Замок в грозу»: сцена из ролика пользователя, разобранная на элементы и пересобранная шейдером.
 * Плита — медиана 119 кадров с заменой неба на чистый градиент (tools/castle_plate.py, castle_masks.py);
 * маски: небо, мокрый камень, туман долины, светящиеся огни, колонны; карта глубины для параллакса.
 * Оживает отдельно: бегущие тучи и луна, ветвистые молнии со вспышкой по всей сцене, дождь тремя слоями,
 * живое пламя факелов и свечей (мерцание, жар, ореолы), огни замка и города, туман в долине, блеск мокрого парапета,
 * капли и всплески; время суток (ночь — как в ролике; день и закат — приближение), снег, туман, ветер. */
(function () {
  const U = LW.util, W = LW.W, H = LW.H;
  let S = null, flash = 0, bolt = 0, bx = 0.6, strikeT = 7;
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
  vec2 p=uv*vec2(sc*uAspect,sc*.22); p.y-=t*sp; p.x+=p.y*slant*.22;    // uv.y растёт вниз: капли летят сверху вниз
  vec2 id=floor(p), f=fract(p); float r=hash(id), l=.45+.5*hash(id+3.7);
  float w=(.045+.03*thick)*(.6+.8*hash(id+1.9));
  float line=smoothstep(w,w*.2,abs(f.x-r));
  float len=smoothstep(1.,.92,f.y)*smoothstep(1.-l,1.-l*.45,f.y);     // яркая «голова» снизу, длинный хвост вверх
  return line*len*step(.30,hash(id+7.3));
}
float snowLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=sin(p.y*.8+t*.7)*.35;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id);
  vec2 off=(vec2(hash(id+3.1),hash(id+5.7))-.5)*.6;
  float d=length(f-off); float sz=.045+.05*h;
  return smoothstep(sz,sz*.4,d)*step(1.-uSnow*.55,hash(id+9.));
}
// ветвистая молния: x = яркость
float lightning(vec2 uv){
  if(uBolt<.02) return 0.;
  float y=uv.y;
  float x=uBx+(fbm(vec2(y*7.,uBx*30.))-.5)*.20+(noise(vec2(y*38.,uBx*9.))-.5)*.025-(y*.12);
  float d=abs(uv.x-x)*uAspect;
  float core=smoothstep(.0035,.0,d)+smoothstep(.05,0.,d)*.22;
  float x2=x+(y-.14)*.34+(noise(vec2(y*30.,uBx*3.))-.5)*.03;           // боковая ветвь
  float d2=abs(uv.x-x2)*uAspect; core+=(smoothstep(.0025,.0,d2)+smoothstep(.03,0.,d2)*.15)*smoothstep(.12,.2,y)*.8;
  float x3=x-(y-.22)*.25+(noise(vec2(y*34.,uBx*5.))-.5)*.025;
  float d3=abs(uv.x-x3)*uAspect; core+=(smoothstep(.002,.0,d3)+smoothstep(.025,0.,d3)*.12)*smoothstep(.22,.3,y)*.6;
  return core*smoothstep(.0,.03,y)*smoothstep(.52,.34,y)*uBolt*(.7+.3*sin(uT*90.));
}
// огонь: ореол + форма языка пламени
vec3 torch(vec2 uv,vec2 c,float sz,float seed,float t){
  vec2 q=(uv-c)*vec2(uAspect,1.);
  float fl=.80+.20*sin(t*9.+seed*6.)*sin(t*5.3+seed*3.)+.08*sin(t*23.+seed*11.)+.10*(noise(vec2(t*7.,seed*13.))-.5);
  float r2=dot(q,q)/(sz*sz);
  return vec3(1.,.55,.20)*(exp(-r2*40.)*1.6+exp(-r2*5.)*.55+exp(-r2*.8)*.12)*fl;
}
// верхний (дальний) край парапета в uv: на нём собираются лужицы
float edgeY(float x){
  if(x<.09375) return mix(.7067,.7422,x/.09375);
  if(x<.25) return mix(.7422,.7756,(x-.09375)/.15625);
  if(x<.375) return mix(.7756,.8022,(x-.25)/.125);
  if(x<.53125) return mix(.8022,.8578,(x-.375)/.15625);
  if(x<.625) return mix(.8578,.8956,(x-.53125)/.09375);
  return mix(.8956,.94,clamp((x-.625)/.1125,0.,1.));
}
// лужица: капли падают на край, лужа растёт, держится, плавно мелеет и появляется в новом месте. rgb — отражение, a — доля лужи
vec4 puddle(vec2 uv,float slot,float rain){
  float per=15.+9.*hash(vec2(slot,1.3));
  float ph=uT/per+hash(vec2(slot,5.1)); float cyc=floor(ph), f=fract(ph);
  float x=.05+.68*hash(vec2(slot*3.7,cyc)); float y=edgeY(x)+.012+.022*hash(vec2(cyc,slot*2.9));
  float life=smoothstep(0.,.5,f)*(1.-smoothstep(.62,1.,f));
  float sz=life*(.010+.010*hash(vec2(cyc,slot+8.)))*smoothstep(.04,.35,rain);
  if(sz<.0008) return vec4(0.);
  vec2 q=(uv-vec2(x,y))*vec2(uAspect,1.);
  if(abs(q.x)>sz*5.||abs(q.y)>sz*2.) return vec4(0.);
  vec2 e=q/vec2(sz*3.2,sz*.85);
  float ang=atan(e.y,e.x); float r=length(e)*(1.+.22*(noise(vec2(ang*1.5+slot*4.,cyc))-.5));
  float shape=smoothstep(1.,.78,r);
  float rim=smoothstep(.55,1.,r)*smoothstep(1.05,.9,r);
  float rg=0.;
  for(int i=0;i<3;i++){ float fi=float(i); float tp=fract(uT*(.9+.4*rain)+hash(vec2(slot+fi,cyc))*5.+fi*.37);
    vec2 cc=(vec2(hash(vec2(fi,floor(uT*(.9+.4*rain)+hash(vec2(slot+fi,cyc))*5.+fi*.37)+slot)),hash(vec2(slot,fi+floor(uT)))*.0)-.5)*vec2(1.2,.4);
    float rr=length(e-cc*vec2(1.,1.)); rg+=exp(-pow((rr-tp*.9)/.09,2.))*(1.-tp); }
  vec3 refl=vec3(.30,.38,.58)*(.55+.5*(1.-uDay))+vec3(.5,.6,1.)*uFlash*1.4+vec3(.5,.55,.8)*uDay*.5;
  vec3 rgb=refl*shape*(.35+.45*rg)*.55+vec3(.55,.62,.85)*rim*.12;
  // брызги над лужей в момент удара
  float tb=fract(uT*1.3+hash(vec2(slot,cyc))*7.); vec2 bp=(q-vec2((hash(vec2(slot,floor(uT*1.3)))-.5)*sz*3.,-tb*sz*2.2))/sz;
  rgb+=vec3(.7,.78,1.)*smoothstep(.22,0.,length(bp*vec2(1.,1.4)))*(1.-tb)*step(tb,.5)*life*.45;
  return vec4(rgb,shape*life);
}
// живое пламя: язык с турбулентным изгибом, прогорающее основание, ядро и искры; rgb + (a = близость, чтобы приглушить запечённый огонь)
vec4 flame(vec2 uv,vec2 c,vec2 dir,float L,float W,float seed,float bend){
  vec2 q=(uv-c)*vec2(uAspect,1.); dir=normalize(dir); vec2 nrm=vec2(-dir.y,dir.x);
  float lf=L*(.78+.30*noise(vec2(uT*7.+seed*5.,seed))+.12*sin(uT*17.+seed*3.));
  float x=dot(q,dir)/lf, w=dot(q,nrm);
  float turb=(fbm(vec2(x*2.6-uT*4.2,seed*7.+uT*.6))-.5)*1.1*W*x+(noise(vec2(x*7.-uT*10.,seed))-.5)*.3*W*x;
  float off=turb+bend*x*x*W*3.2;
  float wd=W*(pow(max(1.-x,0.),.6)*.9+.1*smoothstep(1.,.7,x))*smoothstep(-.12,.14,x)*(.85+.3*noise(vec2(uT*9.,seed+2.)));
  float dens=smoothstep(wd,wd*.15,abs(w-off))*step(-.12,x)*smoothstep(1.,.88,x);
  float core=smoothstep(wd*.45,0.,abs(w-off))*(1.-x)*smoothstep(-.1,.1,x);
  vec3 cl=mix(vec3(1.,.28,.04),vec3(1.,.72,.22),pow(max(1.-x,0.),1.4))+vec3(.9,.85,.6)*core*.8;
  vec3 rgb=cl*dens*(1.1+.5*core);
  // искры и угольки летят по ветру
  for(int i=0;i<4;i++){ float fi=float(i)+seed*7.; float ph=fract(uT*(.35+.2*hash(vec2(fi,1.)))+hash(vec2(fi,2.)));
    vec2 sp=c+(dir*(ph*L*2.6)+nrm*(sin(uT*3.+fi*5.)*.012*ph+bend*ph*ph*.03))/vec2(uAspect,1.);
    float sd=length((uv-sp)*vec2(uAspect,1.)); rgb+=vec3(1.,.55,.15)*smoothstep(.0035,0.,sd)*(1.-ph)*step(.35,hash(vec2(fi,floor(uT*.35)+3.)))*1.4; }
  vec2 mid=(uv-(c+dir*lf*.45/vec2(uAspect,1.)))*vec2(uAspect,1.);
  return vec4(rgb,exp(-dot(mid,mid)/(lf*lf*.55)));
}
void main(){
  vec2 uv=vUv; float t=uT;
  uv=(uv-.5)*(1.-.016-.005*(.5+.5*sin(t*.11)))+.5+vec2(sin(t*.07)*.0010,cos(t*.09)*.0008);
  vec2 psh=uPar*.016; float dp=texture2D(uDepth,uv).r; uv+=(dp-.85)*psh; uv+=(texture2D(uDepth,uv).r-.85)*psh*.6;
  vec4 a1=texture2D(uM1,uv), a2=texture2D(uM2,uv);
  float skyM=a1.r, wetM=a1.g, vfogM=a1.b, emM=a2.r, pilM=a2.g, inM=a2.b;
  float dry=clamp(max(pilM,inM),0.,1.);
  float dep=texture2D(uDepth,uv).r;
  vec2 d=vec2(0.);

  // жар над огнями и дрожь пламени
  d+=(vec2(noise(uv*vec2(160.,120.)+vec2(0.,t*9.)),noise(uv*vec2(140.,110.)+7.-vec2(0.,t*8.)))-.5)*emM*.0028;
  // свечи: ветер/порывы за окном гнут пламя то в одну, то в другую сторону
  float gust=smoothstep(.55,.9,noise(vec2(t*.23,3.1)))*clamp((noise(vec2(t*.31,8.))-.5)*3.,-1.,1.);   // плавный порыв: знак не перескакивает
  float lean=clamp((noise(vec2(t*.45,1.7))-.5)*.9+gust*.9*(.4+uWind*.6+uRain*.3)+sin(t*1.7)*.08,-1.,1.);
  for(int i=0;i<2;i++){
    vec2 wk=(i==0)?vec2(.2635,.752):vec2(.8175,.829);
    vec2 q=(uv-wk)*vec2(uAspect,1.); float up=clamp(-q.y/.05,0.,1.), rr=exp(-dot(q*vec2(1.,.9),q*vec2(1.,.9))/.0030);
    d.x+=lean*up*up*.011*rr/uAspect*(.8+.4*noise(vec2(t*7.,float(i)*9.)));
    d.y+=(noise(vec2(t*11.,float(i)*4.))-.5)*.0030*rr*up;
  }
  // туман в долине дрейфует
  float vf=fbm(uv*vec2(3.6,7.5)+vec2(-t*.016,t*.004));
  d+=(vec2(vf,fbm(uv*vec2(4.,8.)+5.+vec2(-t*.012,0.)))-.5)*vfogM*.008;

  vec2 cdir=uv-.5; float ca=.0012*dot(cdir,cdir)*4.; vec2 cn=normalize(cdir+1e-5);
  vec3 col=vec3(P(uv+d+cn*ca).r,P(uv+d).g,P(uv+d-cn*ca).b);
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  col=clamp(col+clamp(col-bl4,-.08,.08)*.4,0.,1.);
  col=col*1.2+col*col*.45;
  // день / закат: ночной кадр поднимаем по экспозиции и уводим в серую грозовую гамму (до подстановки неба)
  vec3 dayc=mix(col,vec3(lum(col))*vec3(.95,1.,1.08),.45)*vec3(2.25,2.3,2.4);
  dayc=mix(dayc,vec3(.46,.52,.62)*(.8+.4*uCloud),(1.-dep)*.40*smoothstep(.2,.5,uv.y));
  dayc=mix(dayc,dayc*vec3(1.28,.88,.60)+vec3(.05,.02,0.),uGlow*.8);
  col=mix(col,dayc,uDay);
  vec3 base=col; float L=lum(col);
  float night=1.-uDay;
  vec2 A1=vec2(uAspect,1.);

  // ---- небо: бегущие тучи, луна, звёзды ----
  float hz=smoothstep(.0,.42,uv.y);
  float cs=.010+.010*uWind;
  float c1=fbm(vec2(uv.x*uAspect*2.6-t*cs,uv.y*5.2+t*.003)), c2=fbm(vec2(uv.x*uAspect*5.5-t*cs*1.8+3.,uv.y*9.-t*.004));
  float cl=c1*.65+c2*.35;
  float cov=clamp(.35+uCloud*.65+uRain*.2,0.,1.);
  float cd=smoothstep(.52-.32*cov,.9,cl);                                      // плотность туч
  vec2 mp=(uv-vec2(.392,.083))*A1; float mr=length(mp);
  float moonOn=(1.-uCloud*.8)*night;
  vec3 nsky=base*(.50+1.5*smoothstep(.25,.75,cl)*(.55+.45*(1.-cd))+.0)*1.15;                                  // ночное небо ролика, но живое
  nsky+=vec3(.45,.52,.85)*exp(-mr*mr*60.)*.45*(1.-cd*.8)*(.4+.6*moonOn);       // лунное пятно за тучами
  float cres=smoothstep(.022,.016,mr)*(1.-smoothstep(.020,.014,length(mp-vec2(.010,.006))));
  nsky+=vec3(.9,.93,1.)*cres*moonOn*.9*(1.-cd*.7);            // диск луны в просветах
  float st=pow(hash(floor(uv*vec2(900.,520.))),60.)*.30*step(.833,hash(floor(uv*vec2(900.,520.))+7.7))*(1.-cd)*(1.-uCloud)*(1.-uRain)*night; nsky+=vec3(st);
  vec3 dsky=mix(mix(vec3(.50,.58,.70),vec3(.60,.66,.76),hz),mix(vec3(.28,.31,.38),vec3(.56,.60,.68),hz),cov*.8);
  dsky=mix(dsky,mix(vec3(.30,.33,.42),vec3(.62,.66,.74),hz),cd*(.35+.5*cov));
  dsky=mix(dsky,vec3(.46,.52,.62),smoothstep(.30,.60,uv.y));
  dsky=mix(dsky,mix(vec3(.42,.28,.40),vec3(1.,.62,.40),hz),uGlow*.7);
  vec3 sky=mix(nsky,dsky,uDay);
  // облака подсвечиваются вспышками и молнией
  float lit=uFlash*(.35+.9*cd)+uBolt*.55*smoothstep(.0,.5,cl)*smoothstep(.55,.15,abs(uv.x-uBx));
  sky+=vec3(.62,.70,1.)*lit*(.6+.4*cl);
  float skyS=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; skyS+=texture2D(uM1,uv+vec2(cos(a),sin(a))*vec2(.012,.02)).r; } skyS=mix(skyS/8.,skyM,.3);
  float skyW=mix(skyM,clamp(max(skyM,skyS*2.4),0.,1.),uDay);
  col=mix(col,sky,skyW);
  float bg=lightning(uv)*skyW;
  col+=vec3(.85,.9,1.)*bg*1.6;

  // ---- туман в долине ----
  float vq=fbm(uv*vec2(5.,11.)+vec2(-t*.02,t*.005));
  col+=vec3(.50,.58,.78)*vq*vfogM*(.16+.16*uFog)*(.35+.65*night)*(.7+.3*uDay);
  col+=vec3(.55,.62,.9)*vfogM*uFlash*.25*vq;

  // ---- дождь: всплески и блеск на мокром камне ----
  float wetO=wetM*(1.-inM);
  if(uRain>.01&&wetO>.02){
    vec2 q=vec2(uv.x*uAspect*150.,uv.y*100.); vec2 id=floor(q), f=fract(q);
    float h=hash(id); float on=step(1.-uRain*.35,h);
    float ph=fract(t*(.9+.8*hash(id+2.))+h*9.); float rr=length((f-.5)*vec2(1.,1.8));
    float ring=exp(-pow((rr-ph*.5)/.07,2.))*(1.-ph)*on;
    col+=vec3(.55,.62,.8)*ring*wetO*.22;
    float gl=pow(noise(uv*vec2(520.,340.)+vec2(0.,t*.3)),9.)*wetO*uRain;
    col+=vec3(.7,.8,1.)*gl*.28*(.35+.65*night);
    col=mix(col,col*col*1.35,wetO*uRain*.3);
  }
  // отражение молнии / вспышки на мокром камне
  col+=vec3(.45,.55,.85)*uFlash*wetM*.5*(1.-.7*inM);
  if(uRain>.04){   // лужицы на дальнем краю парапета: накапливаются и уходят
    for(int i=0;i<6;i++){ vec4 pd=puddle(uv,float(i)+1.,uRain);
      if(pd.a>0.){ col=mix(col,col*.62,pd.a*.6)+pd.rgb*(.7+.5*night); } }
  }

  // ---- огни: факелы, свечи, окна замка и города ----
  float lampK=.08+.92*night+uGlow*.3+uCloud*.2*uDay;
  float fk=.82+.18*sin(t*9.)*sin(t*5.3)+.06*noise(vec2(t*13.,uv.x*50.));
  float efl=noise(uv*vec2(70.,70.)+vec2(0.,t*10.));                         // язык пламени: бежит вверх
  col=mix(col,col*(.75+.9*efl)*fk,emM*.55);
  col+=vec3(1.,.62,.28)*emM*(efl-.35)*.28*lampK;
  vec3 gls=torch(uv,vec2(.684,.609),.075,1.,t)+torch(uv,vec2(.494,.711),.075,2.,t)+torch(uv,vec2(.916,.617),.075,3.,t)
         +torch(uv,vec2(.116,.694),.07,4.,t)+torch(uv,vec2(.969,.911),.09,5.,t)
         +torch(uv,vec2(.262,.80),.08,6.,t)*.9+torch(uv,vec2(.816,.89),.09,7.,t)*.9+torch(uv,vec2(.62,.30),.16,8.,t)*.18;
  col+=base*gls*.85*lampK+gls*.10*lampK;
  // живое пламя: порывы за окном то клонят огонь, то выпрямляют
  float wa=.12+lean*.22;                                  // факелы на улице: ветер дует в одну сторону, меняется только сила
  vec4 f1=flame(uv,vec2(.676,.613),vec2(.82+wa*.4,-.57-wa*.15),.058,.017,1.,.3+lean*.45);
  vec4 f2=flame(uv,vec2(.4825,.72),vec2(.80+wa*.4,-.60),.062,.019,2.,.3+lean*.45);
  vec4 f3=flame(uv,vec2(.903,.63),vec2(.85+wa*.4,-.52),.062,.018,3.,.3+lean*.45);
  vec4 f4=flame(uv,vec2(.106,.698),vec2(.45+wa,-.9),.05,.016,4.,.3+lean*.45);
  vec4 f5=flame(uv,vec2(.94,.935),vec2(.9+wa*.3,-.43),.085,.026,5.,.3+lean*.45);
  vec4 k1=flame(uv,vec2(.2635,.752),vec2(lean*.35,-1.),.050,.0125,6.,lean*1.4);
  vec4 k2=flame(uv,vec2(.8175,.829),vec2(lean*.35,-1.),.055,.0135,7.,lean*1.4);
  float sup=max(max(max(f1.a,f2.a),max(f3.a,f4.a)),max(f5.a,max(k1.a,k2.a)));
  col*=1.-.55*emM*sup;
  vec3 fl=(f1.rgb+f2.rgb+f3.rgb+f4.rgb+f5.rgb+k1.rgb*1.1+k2.rgb*1.1);
  col+=fl*(.55+.45*night)*(1.-.45*uDay);
  // свет живого огня пляшет по камню вокруг
  col+=vec3(1.,.55,.22)*base*(f1.a+f2.a+f3.a+f5.a+k1.a+k2.a)*.10*lampK*(.8+.4*noise(vec2(t*11.,uv.x*30.)));
  // огни замка и города мерцают по-разному
  float tw=.75+.25*sin(t*(1.+hash(floor(uv*vec2(130.,75.)))*3.)+hash(floor(uv*vec2(130.,75.)))*40.);
  col+=vec3(1.,.72,.38)*emM*(1.-pilM)*smoothstep(.5,.2,uv.y)*tw*.18*lampK;

  // ---- облачность, туман, снег, дождь ----
  col=mix(col,vec3(lum(col))*vec3(.94,1.,1.06),uCloud*.25*uDay);
  float fogA=uFog*(.30+.70*(1.-dep))+uFog*.18;
  col=mix(col,vec3(.55,.60,.72)*(.30+.70*uDay)+vec3(1.,.6,.4)*uGlow*.15,clamp(fogA,0.,1.)*.8);
  float rm=1.-dry;
  if(uRain>.01){
    float sl=.14+.20*uWind+.07*sin(t*.31)+lean*.05;                     // наклон гуляет с порывами
    float sheet=.55+.75*fbm(vec2(uv.x*2.2*uAspect-t*.35-uv.y*1.2,uv.y*1.6-t*.6));   // полосы ливня бегут наискось
    float far=rainLayer(uv,t,96.,3.4,sl*.9,.6)*.55+rainLayer(uv+.17,t,78.,3.9,sl*.9,.7)*.65;
    float mid=rainLayer(uv+.31,t,58.,6.0,sl,.9)*.95+rainLayer(uv+.52,t,42.,7.2,sl,1.)*1.05;
    float nr=rainLayer(uv+.67,t,30.,10.,sl*1.1,1.4)*1.1+rainLayer(uv+.88,t,21.,12.,sl*1.1,1.8)*1.2;
    float r=(far*(.5+.5*(1.-dep))+mid+nr*(.4+.6*dep))*sheet;
    float rl=lum(base)*2.2+.14;
    vec3 rc=vec3(.64,.72,.92)*(.30+.70*rl)*(.55+.45*uDay)+vec3(1.,.62,.30)*gls*.9+vec3(.55,.65,1.)*uFlash*1.2+vec3(.5,.6,1.)*bg*.8;
    col+=rc*r*.80*uRain*rm; col*=1.-.06*uRain*rm;
    col+=vec3(.30,.38,.58)*fbm(uv*vec2(3.,5.)+vec2(t*.07,t*.30))*.10*uRain*(.3+.7*night)*rm*sheet;   // водяная пыль, ливневые полосы
  }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=vec3(.95,.97,1.)*s*(.5+.5*uDay)*rm; col=mix(col,vec3(lum(col))*vec3(.9,.95,1.05)+.03,uSnow*.25); }
  // общая вспышка: освещает всю сцену, колонны — силуэтом
  col+=uFlash*vec3(.34,.40,.62)*(.35+.65*(1.-pilM))*(.5+.5*L+.3*skyM);

  // ---- камера ----
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.006:.018;
    vec3 smp=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=smp*smoothstep(.55,.95,lum(smp)); }
  bl/=12.; col+=bl*(.10+.05*uDay)*(.6+.4*night);
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.08);
  col*=1.-.24*smoothstep(.38,1.,length((uv-.5)*vec2(1.,1.15)));
  float gr=hash(uv*vec2(1280.,720.)+fract(t)*13.)-.5; float gl2=lum(col);
  col+=gr*(.012+.03*(1.-smoothstep(0.,.5,gl2))+.01*night);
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
    const A = LW.assets.castle, [pw, ph] = A.size;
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
    id: 'castle-storm',
    assets: ['plate', 'masks', 'audio'],
    name: 'Замок в грозу',
    description: 'Ночная гроза над замком: бегущие тучи и молнии, дождь, туман в долине, живое пламя факелов и свечей, мокрый камень парапета',
    assetKeys: ['castle', 'castleAudio'],
    ready() { return !!(S && (S.ready || S.failed)); },
    // выгрузка: освобождаем WebGL-контекст (текстуры, шейдер) и сбрасываем состояние
    dispose() {
      if (S && S.gl) { try { const e = S.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {} S.c.width = S.c.height = 1; }
      S = null; flash = 0; bolt = 0;
    },
    debug() { return { failed: !!(S && S.failed), err: S && S.err, ready: !!(S && S.ready) }; },
    init() { if (!S) { try { setup(); } catch (e) { S = { failed: true, err: String(e) }; } } flash = 0; bolt = 0; strikeT = 7; },
    update(dt, env) {
      const w = env.weather, sync = LW.engine.opts && LW.engine.opts.syncWeather;
      const lively = w.storm > 0.5 || (!sync && w.rain >= 0 && w.snow < 0.3);    // без синхронизации погоды это «гроза над замком» — молнии изредка
      if (lively) {
        strikeT -= dt;
        if (strikeT <= 0) {
          const stormy = w.storm > 0.5;
          strikeT = stormy ? 4 + Math.random() * 11 : 12 + Math.random() * 22;
          flash = 1; bolt = 1; bx = 0.12 + Math.random() * 0.78;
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
      const sync = E.opts && E.opts.syncWeather, rain = sync ? w.rain : Math.max(w.rain, 0.45 * (1 - w.snow));   // без синхронизации — дождливая ночь, как в ролике
      gl.uniform1f(u.uBolt, bolt); gl.uniform1f(u.uBx, bx);
      gl.uniform1f(u.uCloud, Math.max(w.cloud, sync ? 0 : 0.85)); gl.uniform1f(u.uRain, Math.min(1, rain)); gl.uniform1f(u.uSnow, Math.min(1, w.snow));
      gl.uniform1f(u.uFog, w.fog); gl.uniform1f(u.uFlash, flash * 0.6);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ctx.drawImage(S.c, 0, 0, W, H);
    },
  };
  LW.registerTheme(T);
})();
