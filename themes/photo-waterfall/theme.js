/* Тема «Водопад (фото)»: фотографическая плита + WebGL-шейдер.
 * Реализм даёт сама фотография; шейдер оживляет её по маскам (assets/masks.png, tools/make_masks.py):
 *  вода водопада — зацикленная прокрутка текстуры; озеро — рефракция и блики; листва/занавески — качание от ветра;
 *  туман и клубы — fbm-шум; облака — медленное «перетекание»; свеча — мерцание и тёплый свет;
 *  время суток, закат, облачность, туман, дождь, снег, молнии — цветокоррекция и слои в шейдере.
 * Ограничение: день/ночь/погода получаются из ОДНОГО дневного кадра, поэтому это приближение (см. PROGRESS.md). */
(function () {
  const U = LW.util, W = LW.W, H = LW.H;
  const P = { x: 0, y: 0, tx: 0, ty: 0, last: 0 };
  window.addEventListener('mousemove', (e) => { P.tx = (e.clientX / innerWidth - 0.5) * 2; P.ty = (e.clientY / innerHeight - 0.5) * 2; P.last = performance.now(); });
  window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; P.tx = U.clamp(e.gamma / 25, -1, 1); P.ty = U.clamp((e.beta - 45) / 25, -1, 1); P.last = performance.now(); });

  const VS = `attribute vec2 p; varying vec2 vUv; void main(){ vUv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
  const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uPlate, uMask, uMask2, uSky, uDepth;
uniform vec2 uPar;
uniform float uLive;
uniform vec2 uRes;
uniform float uT, uWind, uDay, uGlow, uCloud, uRain, uSnow, uFog, uFlash, uAspect;
vec3 P(vec2 q){ if(uLive>.5) q=vec2(q.x,(q.y*1115.+10.)/1125.); return texture2D(uPlate,q).rgb; }float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float rainLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc*.35); p.y-=t*sp; p.x+=p.y*.16;   // uv.y растёт вниз: капли летят сверху вниз
  vec2 id=floor(p), f=fract(p); float r=hash(id);
  float line=smoothstep(.05,0.,abs(f.x-r)*1.0);
  float len=smoothstep(1.,.85,f.y)*smoothstep(.1,.65,f.y);        // яркая «голова» снизу, хвост тянется вверх
  return line*len*step(.55,hash(id+7.3));
}
float snowLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=sin(p.y*.8+t*.7)*.35;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id);
  vec2 off=(vec2(hash(id+3.1),hash(id+5.7))-.5)*.6;
  float d=length(f-off); float sz=.07+.07*h;
  return smoothstep(sz,sz*.4,d)*step(1.-uSnow*.55,hash(id+9.));
}
// круги от капель на воде: возвращает кольцо (x) и направление (yz) для рефракции
vec3 ripple(vec2 uv,float t,float rain){
  vec3 acc=vec3(0.);
  for(int i=0;i<3;i++){
    float fi=float(i); float sc=34.+fi*22.;
    vec2 q=vec2(uv.x*uAspect*sc,(uv.y-.64)*sc*3.2)+fi*17.3; vec2 id=floor(q), f=fract(q);
    float h=hash(id+fi*3.1), on=step(1.-rain*.8,h);
    float ph=fract(t*(.55+.4*hash(id+4.2))+h*7.); vec2 c=.2+.6*vec2(hash(id+1.3),hash(id+2.9));
    vec2 v=f-c; float dist=length(v*vec2(1.,1.6)); float r=ph*.62;
    float ring=exp(-pow((dist-r)/.055,2.))*(1.-ph)*on;
    acc+=vec3(ring,normalize(v+1e-4)*ring);
  }
  return acc;
}
// капли и потёки на стёклах: x = маска капли, yz = смещение (линза), w = блик
vec4 glassDrops(vec2 uv,float t,float rain){
  vec2 q=vec2(uv.x*uAspect*46.,uv.y*46.); vec2 id=floor(q), f=fract(q)-.5; float h=hash(id);
  vec2 c=(vec2(hash(id+2.1),hash(id+7.7))-.5)*.5; float rad=.12+.2*hash(id+5.5);
  float on=step(1.-rain*.9,hash(id+9.1)); vec2 v=f-c; float dd=length(v);
  float m=smoothstep(rad,rad*.8,dd)*on;
  // стекающий след
  vec2 q2=vec2(uv.x*uAspect*70.,uv.y*8.); vec2 id2=floor(vec2(q2.x,0.)); float hc=hash(id2+3.3);
  float y=fract(uv.y*3.-t*(.03+.05*hc)+hc*9.); float tr=smoothstep(.0,.02,y)*smoothstep(.22,0.,y)*step(.93-rain*.1,hc);
  float xo=abs(fract(q2.x)-.5); tr*=smoothstep(.12,.02,xo);
  vec2 off=-v/max(rad,.01)*m*.9;
  return vec4(max(m,tr*.6),off,smoothstep(rad*.5,0.,length(v-vec2(-.05,.06)))*m*.8);
}
void main(){
  vec2 uv=vUv; float t=uT;
  // «дыхание» камеры: медленный лёгкий наезд и дрейф (запас по краям даёт масштаб)
  uv=(uv-.5)*(1.-.018-.006*(.5+.5*sin(t*.11)))+.5+vec2(sin(t*.07)*.0012,cos(t*.09)*.0009);
  // параллакс по карте глубины (фокус на плоскости рамы = .85): дальнее смещается больше, рама стоит
  vec2 psh=uPar*.012; uv+=(texture2D(uDepth,uv).r-.85)*psh; uv+=(texture2D(uDepth,uv).r-.85)*psh*.6;
  vec4 m1=texture2D(uMask,uv); float leafM=m1.r, lakeM=m1.g, fallM=m1.b; vec2 m2=texture2D(uMask2,uv).rg; float curtM=m2.r, outM=m2.g;   // outM: что видно СНАРУЖИ через проём окна
  vec2 d=vec2(0.);
  vec3 rp=vec3(0.); vec4 gd=vec4(0.);
  vec3 c0=P(uv).rgb;
  float inL=step(.16,uv.x)*step(uv.x,.25)*step(.17,uv.y)*step(uv.y,.80);
  float inR=step(.745,uv.x)*step(uv.x,.84)*step(.17,uv.y)*step(uv.y,.76);
  float glassM=(inL+inR)*smoothstep(-.01,.03,c0.g-c0.r)*(1.-curtM);
  if(uRain>.01){
    if(lakeM>.01){ rp=ripple(uv,t,uRain); d+=rp.yz*rp.x*.0028*lakeM; }
    gd=glassDrops(uv,t,uRain)*glassM; d+=gd.yz*.012*gd.x;
  }
  // листва и растения качаются
  vec2 dRain=d;
  if(leafM>.01){ float n=fbm(uv*vec2(9.,11.)+vec2(t*.35,t*.2)); float n2=noise(uv*60.+t*1.3);
    d.x+=((n-.5)*.9+(n2-.5)*.25)*leafM*(.0016+.0055*uWind); d.y+=(n-.5)*leafM*.0008*(1.+uWind*2.); }
  // занавески колышутся
  if(curtM>.01){ float side=uv.x<.5?0.:1.7; float sw=sin(uv.y*8.+t*(.9+uWind)+side)+.5*sin(uv.y*17.-t*1.7+side*2.);
    d.x+=sw*curtM*(.0012+.007*uWind)*(.3+uv.y); }
  // озеро: рефракция
  if(lakeM>.01){ float depth=clamp((uv.y-.66)/.3,0.,1.); vec2 q=uv*vec2(70.,160.);
    float a=noise(q+vec2(t*.5,t*.3)), b=noise(q*1.9-vec2(t*.4,-t*.6));
    d+=vec2(a-.5,b-.5)*lakeM*(.0008+.0022*depth)*(1.+uWind+uRain*1.5); }
  // небо: медленное перетекание облаков
  vec2 sk=smoothstep(vec2(.36,.10),vec2(.39,.12),uv)*(1.-smoothstep(vec2(.63,.23),vec2(.66,.25),uv)); float skyBox=sk.x*sk.y;
  d+=(vec2(fbm(uv*14.+vec2(t*.02,0.)),fbm(uv*14.+4.-vec2(0.,t*.015)))-.5)*skyBox*.008;
  d=dRain+(d-dRain)*(1.-uLive);   // видео уже живое: процедурные колебания не нужны

  vec2 cdir=uv-.5; float ca=.0016*dot(cdir,cdir)*4.; vec2 cn=normalize(cdir+1e-5);
  vec3 col=vec3(P(uv+d+cn*ca).r,P(uv+d).g,P(uv+d-cn*ca).b);
  // резкость: нерезкая маска по 4 диагональным отсчётам (убирает «мыло» после масштабирования и сдвигов; для видео сильнее)
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  vec3 dsh=clamp(col-bl4,-.10,.10);                         // предел размаха: без ореолов на контрастных краях
  col=clamp(col+dsh*mix(.35,.8,uLive),0.,1.);
  col+=vec3(max(lum(col-bl4),0.))*lakeM*1.6*uLive*uDay;       // мелкие блики течения на воде

  // водопад: бесшовная прокрутка средней части падающей воды
  if(fallM>.01 && uLive<.5){
    float t0=.395, th=.224, u=(uv.y-t0)/th-t*.55;
    float fa=fract(u), fb=fract(u+.5); float wa=pow(sin(3.14159*fa),2.);
    float x=uv.x+(noise(vec2(uv.x*80.,uv.y*6.-t*3.))-.5)*.0016;
    vec3 A=P(vec2(x,t0+fa*th)).rgb, B=P(vec2(x,t0+fb*th)).rgb;
    vec3 fc=mix(B,A,wa); fc+=(noise(vec2(uv.x*200.,uv.y*10.-t*5.))-.5)*.10;
    float edge=smoothstep(.36,.40,uv.y)*(1.-smoothstep(.625,.66,uv.y));
    col=mix(col,fc,fallM*edge);
  }
  // брызги у основания
  vec2 bp=(uv-vec2(.492,.655))*vec2(1.,2.2); float mist=fbm(uv*vec2(10.,7.)+vec2(t*.06,-t*.12)); float bm=exp(-dot(bp,bp)/.006);
  col+=vec3(.75,.85,.95)*mist*bm*.20*(.6+uRain*.3)*(1.-uLive*.85)*(1.-.5*max(1.-uDay,uRain));
  // блики на озере
  vec2 gq=uv*vec2(260.*uAspect,260.); vec2 gid=floor(gq), gf=fract(gq)-.5;
  float gh=hash(gid); vec2 go=(vec2(hash(gid+1.7),hash(gid+4.3))-.5)*.5;
  float tw=pow(max(0.,sin(t*(1.5+gh*2.5)+gh*40.)),6.);
  float sp=smoothstep(.16,0.,length((gf-go)*vec2(1.,2.2)))*step(.82,gh)*tw;
  col+=vec3(1.,.97,.9)*sp*lakeM*.95*uDay*(1.-uCloud*.6)*(1.-uLive*.8);

  if(uRain>.01){
    col+=vec3(.75,.85,.95)*rp.x*lakeM*.35;
    col=mix(col,col*.78+vec3(.04,.06,.08)*gd.x,gd.x*.55);
    col+=vec3(1.)*gd.w*.35*(.4+.6*uDay);
    float sat=max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b)); float Lw=lum(col);
    float rockM=outM*(1.-leafM)*(1.-lakeM)*(1.-fallM)*(1.-curtM)*smoothstep(.22,.08,sat)*smoothstep(.08,.25,Lw)*smoothstep(.15,.17,uv.x)*(1.-smoothstep(.835,.855,uv.x))*smoothstep(.12,.15,uv.y)*(1.-smoothstep(.62,.75,uv.y));
    col=mix(col,col*col*1.5,rockM*uRain*.5);
    col+=vec3(.9,.95,1.)*pow(noise(uv*vec2(500.,320.)+t*.2),8.)*rockM*uRain*.35*(.3+.7*uDay);
  }
  // --- время суток ---
  float L=lum(col); float night=1.-uDay; vec3 base=col;
  float skyN=texture2D(uSky,uv).r;   // матовая маска неба (tools/make_sky.py)
  float winM=smoothstep(.15,.17,uv.x)*(1.-smoothstep(.835,.855,uv.x))*smoothstep(.10,.12,uv.y)*(1.-smoothstep(.83,.85,uv.y));
  float moonK=1.-uCloud*.7; float inside=1.-winM;
  vec2 cp=(uv-vec2(.823,.832))*vec2(uAspect,1.); float cr2=dot(cp,cp);
  float flk=.9+.1*sin(t*9.)*sin(t*5.3+1.)+.04*sin(t*23.);
  // --- день / закат: тёплый ключевой свет, закатное небо отражается в воде ---
  vec3 dayCol=base*mix(vec3(1.),vec3(1.28,.84,.52),uGlow);
  dayCol=mix(dayCol,dayCol*vec3(1.1,.9,.75),uGlow*inside*.5);
  dayCol=mix(dayCol,vec3(1.,.58,.36)*(L*.9+.15),uGlow*.38*lakeM);
  // --- ночь: снаружи лунный свет, внутри только свеча ---
  vec3 moonC=vec3(.26,.38,.7);
  vec3 ext=vec3(L)*moonC*(.95*moonK+.35)+base*vec3(.03,.06,.12);
  ext*=1.-.3*leafM;
  float farM=smoothstep(.40,.45,uv.x)*(1.-smoothstep(.60,.64,uv.x))*smoothstep(.19,.22,uv.y)*(1.-smoothstep(.30,.35,uv.y))*smoothstep(.45,.72,L)*(1.-leafM);
  ext*=1.-.7*farM; // дальний светлый хребет ночью сливается с небом
  ext=mix(ext,vec3(L)*vec3(.45,.6,.9)*1.25,fallM*.6);
  ext*=mix(1.,.55,lakeM);
  ext*=1.-.6*leafM*smoothstep(.66,.72,uv.y)*step(uv.x,.4); // цветы на подоконнике — в комнате, луна их не освещает
  vec3 inn=base*vec3(.045,.055,.10);
  float cand=(exp(-cr2/.012)*1.8+exp(-cr2/.07)*.9+exp(-cr2/.35)*.28)*flk;
  inn+=base*vec3(1.,.56,.24)*cand*.85;
  vec3 nightCol=mix(inn,ext,winM);
  col=mix(nightCol,dayCol,uDay);
  // лунная дорожка и звёзды в озере
  float dpt=clamp((uv.y-.64)/.28,0.,1.);
  float mx=uv.x-.56+(noise(vec2(uv.y*60.,t*.8))-.5)*.03*dpt;
  float mr=exp(-pow(mx/(.006+.03*dpt),2.))*smoothstep(.0,.15,dpt)*(.5+.9*noise(vec2(uv.y*220.,t*.6+uv.x*40.)));
  col+=vec3(.75,.85,1.)*mr*lakeM*moonK*.9*night;
  col+=vec3(.6,.7,1.)*sp*lakeM*night*(1.-uCloud)*.35;
  // --- небо: днём — фото, на закате/ночью/в пасмурность — процедурное с движущимися облаками ---
  vec3 sky=base;
  float procW=clamp(1.-uDay*(1.-uGlow*.6)+uCloud*.85*uDay,0.,1.);
  if(skyN>.002){
    float hz=smoothstep(.11,.245,uv.y);
    vec3 g=mix(mix(vec3(.01,.02,.06),vec3(.07,.10,.20),hz),mix(vec3(.28,.50,.85),vec3(.66,.80,.95),hz),uDay);
    g=mix(g,mix(vec3(.30,.32,.58),vec3(1.,.52,.30),hz),uGlow*.9);
    float cover=.3+.65*uCloud;
    vec2 cp2=vec2(uv.x*uAspect*3.2+t*.012,uv.y*7.5);
    vec2 wq=vec2(fbm(cp2*.7+t*.004),fbm(cp2*.7+5.2-t*.003))-.5;
    float fb=fbm(cp2+wq*.9); float cd=smoothstep(1.-cover,1.-cover+.2,fb);
    float shade=clamp((fb-fbm(cp2+wq*.9+vec2(.03,.07)))*7.+.55,0.,1.);
    vec3 ccD=mix(mix(vec3(.60,.66,.76),vec3(1.),shade),vec3(.48,.53,.60)*(.65+.4*shade),uCloud*.8);
    vec3 ccU=mix(vec3(.42,.32,.46),vec3(1.,.72,.48),shade);
    vec3 ccN=vec3(.10,.14,.24)+vec3(.28,.33,.46)*shade*moonK;
    vec3 cc=mix(ccN,ccD,uDay); cc=mix(cc,ccU,uGlow*.9);
    vec3 ps=mix(g,cc,cd*.95);
    float st=pow(hash(floor(uv*vec2(900.,600.))),55.)*.27*step(.833,hash(floor(uv*vec2(900.,600.))+7.7))*smoothstep(.3,.9,night)*(1.-cd)*(1.-uCloud*.9);
    vec2 mp=(uv-vec2(.56,.15))*vec2(uAspect,1.); float md=length(mp);
    float ms=smoothstep(.2,.8,night)*(1.-uCloud*.9);
    ps+=vec3(st)+(vec3(.85,.9,1.)*smoothstep(.017,.015,md)*(1.-cd*.85)+vec3(.12,.15,.25)*exp(-md*md/.004))*ms;
    ps=mix(ps,ps*vec3(1.1,1.0,.92)+vec3(.04,.02,.0),uGlow*.2);
    sky=mix(base,ps,procW);
  }
  col=mix(col,sky,skyN);
  // --- живой пар от водопада: поднимается от основания, клубится и сносится влево вдоль скалы ---
  // ясный день — 100 %, ночью или в дождь — вдвое меньше; ветер сносит сильнее
  float sK=1.-.5*max(1.-uDay,uRain);
  { vec2 sp0=vec2(uv.x-.488,.66-uv.y); float hh=sp0.y;
    float cxs=-.045-.30*hh-.05*sin(t*.2+hh*9.)-uWind*.08*hh;
    float wid=.030+.20*hh+.03*sK;
    float env=exp(-pow((sp0.x-cxs)/wid,2.))*smoothstep(-.015,.035,hh)*(1.-smoothstep(.10,.29+.08*sK,hh))*sK;
    vec2 q=vec2(sp0.x*10.,hh*7.-t*.20*(.8+uWind*.5));
    vec2 wq=vec2(fbm(q*.7+vec2(0.,t*.04)),fbm(q*.7+vec2(5.2,-t*.035)))-.5;
    float n=fbm(q+wq*1.7), n2=noise(q*2.6+wq*2.+t*.3);
    float dens=smoothstep(.30,.70,n*(.85+.3*n2))*env*1.5;
    dens=clamp(dens,0.,1.);
    float lightS=clamp(.55+(n-fbm(q+wq*1.7+vec2(.05,.09)))*5.,0.,1.);              // тени внутри клуба
    vec3 dc=mix(vec3(.74,.82,.90),vec3(.98,.99,1.),lightS)*mix(vec3(1.),vec3(1.1,.9,.78),uGlow);
    vec3 nc=vec3(.10,.15,.26)+vec3(.20,.26,.40)*lightS*(1.-uCloud*.7);
    vec3 stc=mix(nc,dc,uDay);
    col=mix(col,stc,dens*(.62-.12*uCloud));
    // мягкая взвесь брызг над самой водой у основания
    float sprayB=exp(-pow((uv.x-.47)/.075,2.)-pow((uv.y-.64)/.035,2.))*(.55+.45*fbm(vec2(uv.x*22.-t*.25,uv.y*9.+t*.12)))*sK;
    col=mix(col,stc,clamp(sprayB,0.,1.)*.45);
  }
  // общая облачность
  col=mix(col,vec3(lum(col))*vec3(.95,1.,1.08),uCloud*.35*uDay*outM);
  col*=1.-.2*(uCloud*.7+uRain*.3)*uDay*outM;
  // туман
  float fogA=uFog*(.35+.65*(1.-uv.y))*outM;
  col=mix(col,vec3(.72,.77,.82)*(.28+.72*uDay),fogA*.8);
  // дождь, снег
  if(uRain>.01){ float r=rainLayer(uv,t,38.,1.6)+rainLayer(uv+.31,t,64.,2.4)*.8+rainLayer(uv+.67,t,100.,3.2)*.6;
    col+=vec3(.78,.85,.95)*r*.42*uRain*outM*(.3+.7*uDay+.3); col*=1.-.12*uRain*outM; }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=vec3(.95,.97,1.)*s*outM*(.5+.5*uDay); }
  col+=uFlash*vec3(.55,.62,.8)*outM;
  // свеча в фонаре
  vec2 fp=(uv-vec2(.823,.832))*vec2(uAspect,1.); float r2=dot(fp,fp);
  float fl=.9+.1*sin(t*9.)*sin(t*5.3+1.)+.04*sin(t*23.);
  col+=vec3(1.,.62,.26)*(exp(-r2/.0016)*.8+exp(-r2/.02)*(.1+.55*night))*fl;
  // тонкая зернистость и виньетка
  // --- живая мелочь ---
  float calm=uDay*(1.-uCloud*.7)*(1.-uRain)*(1.-uSnow)*(1.-uFog*.6);
  // птицы вдали: три силуэта пересекают небо, машут крыльями
  if(calm>.05 && skyN>.5){
    for(int i=0;i<3;i++){ float fi=float(i); float sp=.010+.004*fi; float ph=fi*.37+.1;
      float bx=mix(.62,.38,fract(t*sp+ph)); float by=.125+.03*sin(t*.35+fi*2.1)+.02*fi;
      vec2 b=(uv-vec2(bx,by))*vec2(uAspect,1.)*150.; float w=abs(b.x);
      float y=b.y+w*(.55*sin(t*9.+fi*2.)-.15);
      float m=(1.-smoothstep(.8,1.,w))*smoothstep(.16,.04,abs(y))*step(w,1.);
      col=mix(col,vec3(.10,.12,.16),m*.65*calm); }
  }
  // падающие листья слева: плавно качаются и кружатся
  if(uv.x<.45 && uDay>.2){
    for(int i=0;i<4;i++){ float fi=float(i); float ph=fi*.29+.07;
      float ly=.14+fract(t*(.012+.004*fi)+ph)*.62; float lx=.22+fi*.045+sin(t*.55+fi*1.7)*.018+uWind*.01*fract(t*.012+ph);
      vec2 q=(uv-vec2(lx,ly))*vec2(uAspect,1.)*190.; float a=t*(1.1+.3*fi)+fi*2.;
      q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; q.y*=1.0+.7*abs(sin(a*.8));
      float lm=smoothstep(1.,.65,length(q*vec2(.8,1.6)));
      vec3 lc=mix(vec3(.42,.58,.16),vec3(.72,.7,.2),.5+.5*sin(fi*3.))*(.35+.65*uDay);
      col=mix(col,lc,lm*.75*smoothstep(.2,.5,uDay)*(1.-uRain*.5)); }
  }
  // радужная дымка у основания водопада (днём, когда светит солнце)
  { vec2 rc=(uv-vec2(.50,.69))*vec2(uAspect,1.); float rr=length(rc);
    float ring=smoothstep(.0,.012,rr-.11)*smoothstep(.0,.012,.15-rr)*step(rc.y,.0);
    float mistD=fbm(uv*vec2(10.,8.)+vec2(t*.05,-t*.1));
    vec3 hue=.5+.5*cos(6.2832*((rr-.11)/.04+vec3(0.,.33,.67)));
    col+=hue*ring*mistD*.10*calm*(1.-uGlow*.5); }
  // отблеск свечи на стекле фонаря
  { float gx=smoothstep(.806,.809,uv.x)*(1.-smoothstep(.814,.819,uv.x))*smoothstep(.775,.795,uv.y)*(1.-smoothstep(.85,.87,uv.y));
    col+=vec3(1.,.72,.45)*gx*.16*flk*(.4+.6*(1.-uDay*.6)); }
  // --- камера ---
  // свечение ярких мест (bloom): 12 отсчётов по двум радиусам, мягкий порог
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.006:.016;
    vec3 sm=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=sm*smoothstep(.78,1.05,lum(sm)); }
  bl/=12.; col+=bl*(.05+.12*uDay*(1.-uCloud*.5)+.1*uGlow);
  // отблеск на стёклах створок (днём): диагональная мягкая полоса
  float gl2=smoothstep(.0,.35,.5+.5*sin((uv.x*.9+uv.y*1.3)*7.+.8))*smoothstep(.55,.9,.5+.5*sin((uv.x*.5-uv.y*.8)*3.));
  col+=vec3(.9,.95,1.)*gl2*glassM*.10*uDay*(1.-uRain*.5);
  // пылинки в солнечном свете: расфокусированные точки, плывут вверх-вбок
  float dustW=exp(-dot(uv-vec2(.30,.45),uv-vec2(.30,.45))/.07)*uDay*(1.-uCloud*.8)*(1.-uRain)*(1.-uFog*.5);
  if(dustW>.01){ vec2 dq=uv*vec2(34.*uAspect,34.)+vec2(t*.05,-t*.04); vec2 di=floor(dq), df=fract(dq)-.5; float dh=hash(di);
    vec2 doff=(vec2(hash(di+1.1),hash(di+2.2))-.5)*.5+vec2(sin(t*.3+dh*6.),cos(t*.27+dh*5.))*.12;
    float dr=.04+.07*hash(di+3.3); float dd=smoothstep(dr,0.,length(df-doff))*step(.78,dh)*(.4+.6*sin(t*.6+dh*20.));
    col+=vec3(1.,.93,.78)*max(dd,0.)*dustW*.5; }
  // мягкая S-кривая контраста
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.07);
  col*=1.-.20*smoothstep(.40,1.,length((uv-.5)*vec2(1.,1.15)));
  // зерно: сильнее в тёмных местах и ночью
  float gr=hash(uv*vec2(1687.,1115.)+fract(t)*13.)-.5; float gl=lum(col);
  col+=gr*(.012+.03*(1.-smoothstep(0.,.5,gl))+.01*night);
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

  function make(cfg) {
  let S = null, flash = 0, strikeT = 6;
  function setup() {
    const [pw, ph] = LW.assets.size;
    const c = document.createElement('canvas'); c.width = pw; c.height = ph;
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
    S.u = {}; ['uLive', 'uRes', 'uPar', 'uT', 'uWind', 'uDay', 'uGlow', 'uCloud', 'uRain', 'uSnow', 'uFog', 'uFlash', 'uAspect'].forEach((n) => (S.u[n] = gl.getUniformLocation(pr, n)));
    gl.viewport(0, 0, pw, ph);
    Promise.all([load(LW.assets.plate), load(LW.assets.mask1), load(LW.assets.mask2), load(LW.assets.sky), load(LW.assets.depth)]).then(([a, m1, m2, sk, dp]) => {
      S.plateTex = tex(gl, a, 0); tex(gl, m1, 1); tex(gl, m2, 2); tex(gl, sk, 3); tex(gl, dp, 4);
      gl.uniform1i(gl.getUniformLocation(pr, 'uDepth'), 4);
      gl.uniform1i(gl.getUniformLocation(pr, 'uSky'), 3);
      gl.uniform1i(gl.getUniformLocation(pr, 'uPlate'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'uMask'), 1); gl.uniform1i(gl.getUniformLocation(pr, 'uMask2'), 2);
      gl.uniform1f(S.u.uAspect, pw / ph);
      S.ready = true;
    }).catch(() => { S.failed = true; });
  }

  const T = {
    id: cfg.id, dataId: 'photo-waterfall', assets: cfg.assets, name: cfg.name, description: cfg.description,
    assetKeys: ['plate', 'size', 'mask1', 'mask2', 'sky', 'depth', 'liveAudio'],
    ready() { return !!(S && (S.ready || S.failed)); },
    // выгрузка: освобождаем WebGL-контекст (текстуры, шейдер) и сбрасываем состояние
    dispose() {
      if (S && S.gl) { try { const e = S.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {} S.c.width = S.c.height = 1; }
      S = null; flash = 0;
    },
    debug() { return { failed: !!(S && S.failed), err: S && S.err, ready: !!(S && S.ready),  }; },
    init() { if (!S) { try { setup(); } catch (e) { S = { failed: true, err: String(e) }; } } },
    update(dt, env) {
      const w = env.weather;
      if (w.storm > 0.5) {
        strikeT -= dt;
        if (strikeT <= 0) {
          strikeT = 5 + Math.random() * 14; flash = 1; setTimeout(() => { flash = Math.max(flash, 0.8); }, 110);
          const A = LW.audio; if (A && A.theme && A.theme.thunder) A.theme.thunder(A, 0.3 + Math.random() * 2.5);
        }
      }
      flash *= Math.exp(-dt * 7);
    },
    draw(ctx, env, t) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (!S || S.failed || !S.ready) {
        ctx.fillStyle = '#9ab'; ctx.font = '28px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(S && S.failed ? 'Для этой темы нужен WebGL' : 'Загрузка…', W / 2, H / 2);
        return;
      }
      const gl = S.gl, u = S.u, w = env.weather;
      // разрешение шейдера = размер картинки на экране (cover), не больше 2560 по ширине; перестраиваем только при заметном изменении
      const E = LW.engine, shown = Math.max(E.canvas.width, (E.canvas.height * 16) / 9), tw = Math.round(Math.min(2560, Math.max(960, shown)) / 64) * 64;
      if (Math.abs(tw - S.c.width) > S.c.width * 0.1) {
        const [pw, ph] = LW.assets.size; S.c.width = tw; S.c.height = Math.round((tw * ph) / pw); gl.viewport(0, 0, S.c.width, S.c.height);
      }
      const par = LW.engine.opts && LW.engine.opts.parallax === false ? 0 : 1;
      P.x += (P.tx - P.x) * 0.06; P.y += (P.ty - P.y) * 0.06;
      gl.uniform2f(u.uPar, (P.x + Math.sin(t * 0.13) * 0.35) * par, (P.y * 0.6 + Math.cos(t * 0.1) * 0.25) * par);
      const live = 0;
      gl.uniform1f(u.uLive, live); gl.uniform2f(u.uRes, S.c.width, S.c.height);
      gl.uniform1f(u.uT, t); gl.uniform1f(u.uWind, w.wind); gl.uniform1f(u.uDay, env.day); gl.uniform1f(u.uGlow, env.glow);
      gl.uniform1f(u.uCloud, w.cloud); gl.uniform1f(u.uRain, Math.min(1, w.rain)); gl.uniform1f(u.uSnow, Math.min(1, w.snow));
      gl.uniform1f(u.uFog, w.fog); gl.uniform1f(u.uFlash, flash * 0.6);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const hh = (W * S.c.height) / S.c.width;
      ctx.drawImage(S.c, 0, (H - hh) / 2, W, hh);
    },
  };
  LW.registerTheme(T);
  }
  make({ id: 'photo-waterfall', assets: ['plate', 'masks', 'audio'], name: 'Водопад', description: 'Фотография, оживлённая шейдерами: вода, листва, туман, занавески, свеча' });
})();
