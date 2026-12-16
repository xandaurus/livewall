/* Тема «Костёр в осеннем саду»: сцена из ролика пользователя, разобранная на элементы и пересобранная шейдером.
 * Плита — медиана 150 кадров (пламя, дым, листопад убраны; кадр обрезан до 16:9: tools/fire_plate.py); маски: крона клёна, закатное небо, запечённый огонь, газон, камни, дальний лес.
 * Оживает отдельно: живое пламя из восьми языков (порывы ветра клонят их), угли, дым, искры, пляшущий отсвет на траве, креслах и камнях, марево над огнём,
 * мерцание листвы клёна, листопад, волны ветра по газону. Окна нет: дождь, туман, снег, гроза и время суток — на всю сцену, костёр горит всегда. */
(function () {
  const U = LW.util, W = LW.W, H = LW.H;
  let sDir = 1, sAmt = 0, sSlant = 0, sForce = null, S = null, flash = 0, bolt = 0, bx = 0.6, strikeT = 8;
  const P = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('mousemove', (e) => { P.tx = (e.clientX / innerWidth - 0.5) * 2; P.ty = (e.clientY / innerHeight - 0.5) * 2; });
  window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; P.tx = U.clamp(e.gamma / 25, -1, 1); P.ty = U.clamp((e.beta - 45) / 25, -1, 1); });

  const VS = `attribute vec2 p; varying vec2 vUv; void main(){ vUv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
  const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uPlate, uM1, uM2, uDepth;
uniform vec2 uPar, uRes;
uniform float uSlantS, uStormA;
uniform float uT, uWind, uDay, uGlow, uCloud, uRain, uSnow, uFog, uFlash, uBolt, uBx, uAspect;
vec3 P(vec2 q){ return texture2D(uPlate,q).rgb; }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float rainLayer(vec2 uv,float t,float sc,float sp,float slant,float thick){
  vec2 p=uv*vec2(sc*uAspect,sc*.22); p.y-=t*sp*.6; p.x+=p.y*slant*.22;
  vec2 id=floor(p), f=fract(p); float r=hash(id), l=.45+.5*hash(id+3.7);
  float w=(.045+.03*thick)*(.6+.8*hash(id+1.9));
  float line=smoothstep(w,w*.2,abs(f.x-r));
  float len=smoothstep(1.,.92,f.y)*smoothstep(1.-l,1.-l*.45,f.y);
  return line*len*step(.65-.175*uStormA,hash(id+7.3));
}
float snowLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=sin(p.y*.8+t*.7)*.35;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id);
  vec2 off=(vec2(hash(id+3.1),hash(id+5.7))-.5)*.6;
  float d=length(f-off); float sz=.045+.05*h;
  return smoothstep(sz,sz*.4,d)*step(1.-uSnow*.55,hash(id+9.));
}
// осенний лист: ячейка сетки, поворот, кувырок, палитра; a = прозрачность, rgb = цвет
vec4 leafLayer(vec2 uv,float t,float sc,float sp,float dens,float seed,float soft){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=t*sp*(.12+.35*uWind);
  vec2 id=floor(p), f=fract(p); float h=hash(id+seed);
  if(h>dens) return vec4(0.);
  float h2=hash(id+seed+3.1), h3=hash(id+seed+7.7);
  vec2 c=vec2(.5+(h2-.5)*.25+sin(p.y*1.1+h*20.+t*.8)*.14, .5+(h3-.5)*.25);
  vec2 q=f-c;
  float ang=h*6.283+t*(.5+h2*1.2)*(h3>.5?1.:-1.)*.9; float ca=cos(ang), sa=sin(ang);
  q=vec2(ca*q.x-sa*q.y, sa*q.x+ca*q.y);
  q.x/=max(.28,abs(cos(t*(.7+h3*1.3)+h*9.)));
  float ay=abs(q.y)/.30, w=.17*(1.-pow(min(ay,1.),1.6))*(1.+.30*sin(q.y*22.+h*5.)*step(.45,h2));
  float al=smoothstep(w+soft,w-soft*.6,abs(q.x))*smoothstep(1.+soft*3.,1.-soft*2.,ay);
  vec3 col=h3<.30?vec3(.88,.40,.08):(h3<.55?vec3(.72,.16,.06):(h3<.80?vec3(.95,.66,.12):vec3(.50,.26,.09)));
  col*=.62+.55*hash(id+seed+9.);
  col*=1.-.35*smoothstep(.014,0.,abs(q.x))*(1.-soft*3.);            // прожилка
  return vec4(col,al*(1.-soft*1.5));
}
// свечи: x, y основания пламени, масштаб
vec3 candle(int i){
  if(i==0) return vec3(.053,.360,1.3); if(i==1) return vec3(.137,.362,1.1); if(i==2) return vec3(.020,.730,1.0);
  if(i==3) return vec3(.479,.698,.9); if(i==4) return vec3(.692,.769,.8); if(i==5) return vec3(.737,.380,.8);
  if(i==6) return vec3(.589,.641,.6); if(i==7) return vec3(.616,.628,.6); if(i==8) return vec3(.878,.176,.6);
  if(i==9) return vec3(.315,.656,.7); if(i==10) return vec3(.527,.632,1.0); if(i==11) return vec3(.352,.678,.5);
  if(i==12) return vec3(.889,.225,.45); if(i==13) return vec3(.959,.203,.4); return vec3(.907,.422,.4);
}
float lightning(vec2 uv){
  if(uBolt<.02) return 0.;
  float y=uv.y;
  float x=uBx+(fbm(vec2(y*7.,uBx*30.))-.5)*.20+(noise(vec2(y*38.,uBx*9.))-.5)*.025-(y*.12);
  float d=abs(uv.x-x)*uAspect;
  float core=smoothstep(.0035,.0,d)+smoothstep(.05,0.,d)*.22;
  float x2=x+(y-.1)*.30+(noise(vec2(y*30.,uBx*3.))-.5)*.03;
  float d2=abs(uv.x-x2)*uAspect; core+=(smoothstep(.0025,.0,d2)+smoothstep(.03,0.,d2)*.15)*smoothstep(.1,.18,y)*.8;
  return core*smoothstep(.0,.03,y)*smoothstep(.5,.3,y)*uBolt*(.7+.3*sin(uT*90.));
}
// ореол источника света
vec3 glow(vec2 uv,vec2 c,float sz,float seed,float t,float calm){
  vec2 q=(uv-c)*vec2(uAspect,1.);
  float fl=.84+.16*sin(t*8.+seed*6.)*sin(t*4.7+seed*3.)+.10*(noise(vec2(t*6.,seed*13.))-.5);
  fl=mix(1.,fl,calm);
  float r2=dot(q,q)/(sz*sz);
  return vec3(1.,.58,.24)*(exp(-r2*36.)*1.5+exp(-r2*5.)*.5+exp(-r2*.7)*.10)*fl;
}
// живое пламя свечи: язык, ядро, искры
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

float motes(vec2 uv,float t,float sc,float sp,float seed,float sz){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y+=t*sp; p.x-=t*sp*.55+sin(p.y*.7+t*.3+seed)*.25;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id+seed);
  vec2 off=(vec2(hash(id+3.1+seed),hash(id+5.7+seed))-.5)*.62;
  float d=length(f-off); float tw=.35+.65*pow(.5+.5*sin(t*(.8+2.*h)+h*40.),2.);
  return smoothstep(sz,sz*.15,d)*step(.78,h)*tw;
}
// шлейф дыма: поднимается от костра, расширяется, сносится ветром, в нижней части подсвечен огнём
vec2 smokeAt(vec2 uv,float t,float wind){
  float hh=(.60-uv.y);                                   // высота над костром
  if(hh<-.02||hh>.62) return vec2(0.);
  float k=clamp(hh/.55,0.,1.);
  float cx=.522+(.05+.12*wind)*k*k+(fbm(vec2(hh*3.2-t*.22,3.))-.5)*.10*k;
  float wd=.018+.075*k;
  float dx=(uv.x-cx)*uAspect;
  float tex=fbm(vec2(uv.x*uAspect*5.5+t*.05,uv.y*4.-t*.55))*.65+fbm(vec2(uv.x*uAspect*13.,uv.y*9.-t*1.1)+9.)*.35;
  float den=exp(-pow(dx/wd,2.))*smoothstep(-.02,.10,hh)*smoothstep(.62,.18,hh)*smoothstep(.30,.70,tex);
  return vec2(den,k);
}
// искры: поднимаются от костра, дрейфуют, гаснут по высоте
vec3 embers(vec2 uv,float t,float sc,float sp,float seed,float wind){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y+=t*sp; p.x+=sin(p.y*.9+seed*3.+t*.8)*.5+t*sp*.10*wind;
  vec2 id=floor(p), f=fract(p); float h=hash(id+seed);
  if(h>.22) return vec3(0.);
  vec2 c=vec2(.5+(hash(id+seed+2.)-.5)*.5,.5+(hash(id+seed+5.)-.5)*.5);
  float d=length((f-c)*vec2(1.,1.5));
  float tw=.55+.45*sin(t*(4.+h*30.)+h*50.);
  float sz=.07+.05*hash(id+seed+8.);
  float colu=hash(id+seed+11.);
  float column=exp(-pow((uv.x-.52-.05*(.62-uv.y)*(wind*2.+.5))/(.045+.20*(.66-uv.y)),2.))*smoothstep(.70,.55,uv.y)*smoothstep(.04,.30,uv.y);
  return mix(vec3(1.,.50,.12),vec3(1.,.82,.40),colu)*smoothstep(sz,0.,d)*tw*column;
}
void main(){
  vec2 uv=vUv; float t=uT;
  uv=(uv-.5)*(1.-.016)+.5;
  vec2 psh=uPar*.016; float dp=.22+.50*smoothstep(.0,.55,abs(uv.x-.5))+.18*smoothstep(.45,1.,uv.y); uv+=(dp-.45)*psh;
  vec4 a1=texture2D(uM1,uv), a2=texture2D(uM2,uv);
  float canM=a1.r, skyM=a1.g, fireZ=a1.b, grsM=a2.r, stoM=a2.g, forM=a2.b;
  float night=1.-uDay, dayK=smoothstep(0.,.5,uDay);
  vec2 FP=vec2(.515,.695);                                   // основание костра
  vec2 d=vec2(0.);
  // ветер: порывы
  float gust=smoothstep(.55,.9,noise(vec2(t*.21,3.1)))*clamp((noise(vec2(t*.29,8.))-.5)*3.,-1.,1.);
  float lean=clamp((noise(vec2(t*.5,1.7))-.5)*.7+gust*.55*(.25+uWind*.9+uRain*.3)+sin(t*1.9)*.06,-1.,1.);
  // крона клёна: лёгкая дрожь листьев (ствол неподвижен)
  float sw=(.0007+.0020*uWind+.0016*uRain);
  d+=(vec2(fbm(uv*vec2(10.,9.)+vec2(t*.45,t*.15))-.5,fbm(uv*vec2(9.,11.)+5.+vec2(t*.35,-t*.18))-.5))*canM*sw*2.4;
  d+=(vec2(noise(uv*vec2(50.,42.)+vec2(t*2.1,t*.9))-.5,noise(uv*vec2(44.,56.)+9.+vec2(-t*1.8,t*1.0))-.5))*canM*.0012*(.6+uWind);
  // марево над огнём: горячий воздух колышет всё, что за ним
  { vec2 hq=(uv-vec2(FP.x+.01,.52))/vec2(.085,.22); float hz=exp(-dot(hq,hq));
    d+=vec2(noise(vec2(uv.x*60.,uv.y*28.-t*4.))-.5,noise(vec2(uv.x*55.+7.,uv.y*30.-t*4.6))-.5)*.0075*hz*smoothstep(.72,.5,uv.y); }
  vec3 col=P(uv+d).rgb;
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  col=clamp(col+clamp(col-bl4,-.08,.08)*.4,0.,1.);

  // ---- запечённое пламя гасим: на его месте остаются угли, живой огонь рисуется ниже ----
  float lm=lum(col);
  float bakedF=fireZ*smoothstep(.34,.66,lm)*smoothstep(.20,.50,col.r-col.b);
  col=mix(col,vec3(.30,.10,.04)+col*.18,bakedF*.93);

  // ---- время суток и погода: закат — как в видео, день светлее и холоднее, ночь синяя, огонь горит всегда ----
  float glowK=clamp(uGlow*1.6,0.,1.);
  float dayOnly=smoothstep(.15,.7,uDay)*(1.-glowK*.8);
  float ex=mix(.34,1.,smoothstep(.0,.55,uDay))*(1.+.30*dayOnly)*(1.-.28*uRain)*(1.-.12*uCloud*dayK);
  vec3 tint=mix(vec3(.52,.64,1.12),vec3(1.),smoothstep(.0,.5,uDay));
  tint=mix(tint,vec3(.98,1.0,1.06),dayOnly*.8);
  vec3 sc=col*tint*ex;
  sc=mix(sc,vec3(lum(sc))*vec3(.94,1.,1.07),uCloud*.30*dayK+uRain*.30+uSnow*.30);
  // небо: днём голубое, ночью тёмное со звёздами и луной, на закате — плита
  vec3 skyDay=mix(vec3(.38,.60,.92),vec3(.74,.84,.96),smoothstep(.0,.34,uv.y));
  vec3 skyNight=mix(vec3(.02,.03,.09),vec3(.07,.09,.19),smoothstep(.0,.34,uv.y));
  vec3 skyT=mix(skyNight,skyDay,dayOnly);
  float cl=fbm(vec2(uv.x*uAspect*2.5-t*(.006+.008*uWind),uv.y*9.+t*.002));
  float cov=clamp(uCloud*.9+uRain*.4,0.,1.);
  vec3 cloudc=mix(vec3(.30,.34,.44),vec3(.93,.94,.96),dayOnly)*(.5+.5*ex);
  float skyMix=skyM*clamp(dayOnly*.85+night*.95,0.,1.);
  sc=mix(sc,skyT*(.8+.5*lm),skyMix);
  sc=mix(sc,cloudc,skyM*smoothstep(.62-.40*cov,.9,cl)*(.10+.65*cov));
  // закатные облака чуть меняют цвет и плывут
  sc*=1.+(cl-.5)*.30*skyM*(1.-night)*(1.-dayOnly);
  col=sc;
  vec2 mq=(uv-vec2(.36,.12))*vec2(uAspect,1.); float mr=length(mq); float moonOn=night*(1.-uCloud*.8);
  col+=vec3(.55,.62,.9)*exp(-mr*mr*80.)*.30*moonOn*skyM+vec3(.9,.93,1.)*smoothstep(.020,.014,mr)*moonOn*skyM*.8;
  { vec2 sp=floor(uv*vec2(800.,460.)); col+=vec3(pow(hash(sp),70.)*.30*step(.8333,hash(sp+7.7)))*skyM*night*(1.-uCloud); }
  vec3 base=col; float L=lum(col);

  // ---- листва клёна: мерцание света сквозь листья, ветер гонит блики ----
  { float sh=noise(uv*vec2(46.,38.)+vec2(t*1.3,t*.8));
    col*=1.+(sh-.5)*.34*canM*(.45+.55*(1.-night));
    float gl2=pow(noise(uv*vec2(120.,90.)+vec2(-t*.7,t*.5)),10.);
    col+=vec3(1.,.55,.25)*gl2*canM*(.15+.5*glowK)*(1.-night*.7)*(1.-uRain*.5); }
  // волны ветра по газону
  { float gw=fbm(uv*vec2(9.,5.)+vec2(t*(.40+.5*uWind),t*.04))-.5;
    col*=1.+gw*.22*grsM*(.5+.5*(1.-night)); }

  // ---- свет костра: пляшет по траве, камням, креслу и деревьям ----
  float fk=.80+.20*sin(t*9.)*sin(t*5.3)+.10*(noise(vec2(t*11.,3.))-.5)+.08*noise(vec2(t*23.,1.));
  vec2 fq=(uv-vec2(FP.x,FP.y-.06))*vec2(uAspect*.78,1.55);
  float lightK=exp(-dot(fq,fq)*5.2)*.85+exp(-dot(fq,fq)*1.0)*.20;
  float fireOn=1.-.30*uRain-.10*uFog;
  vec3 fcol=vec3(1.,.52,.20);
  col+=base*fcol*lightK*fk*fireOn*(.45+.9*night+.45*dayK*.0)*(.7+.9*stoM);     // отсвет на предметах
  col+=fcol*lightK*fk*fireOn*.05*(.6+night);
  // свет живого огня шевелится по лицевой стороне кресла и камней: бегущие блики
  col+=fcol*base*lightK*(noise(uv*vec2(60.,60.)+vec2(0.,-t*9.))-.4)*.30*fireOn*(.6+night);
  // ---- живое пламя: объёмное поле температуры (fbm со сносом вверх и скручиванием), цвет по чёрному телу ----
  float fs=(1.-.22*uRain)*(1.-.10*uFog);
  float wa=lean*.30;
  vec3 fl=vec3(0.);
  for(int k=0;k<3;k++){
    float fk2=float(k);
    float H=(.27-.045*fk2)*fs;
    vec2 base=FP+vec2((fk2-1.)*.034,.006-.002*fk2);
    float y=(base.y-uv.y)/H, x=(uv.x-base.x)*uAspect/H;
    if(y<-.08||y>1.35) continue;
    float yy=max(y,0.);
    x-=wa*1.4*yy*yy;                                          // ветер гнёт пламя
    float sd=fk2*7.3;
    float wv=fbm(vec2(x*1.7+sd,yy*1.5-t*(1.7+.3*fk2)));
    x+=(wv-.5)*.62*yy;                                        // скручивание языков
    float n1=fbm(vec2(x*3.2+sd,yy*2.3-t*(2.6+.4*fk2)));
    float n2=noise(vec2(x*9.+sd,yy*6.-t*(6.5+fk2)));
    float hgt=.88+.28*noise(vec2(t*1.6+sd,3.))+.10*sin(t*9.+sd);
    float yn=yy/hgt;
    float wdt=(.34-.05*fk2)*pow(max(1.-yn,0.),.62)*smoothstep(-.06,.10,y);
    float shp=1.-abs(x)/max(wdt,.001);
    float d=shp*1.05+(n1-.5)*1.15+(n2-.5)*.35-yn*.28;
    float a=smoothstep(.10,.62,d)*smoothstep(1.,.80,yn)*step(-.08,y);
    float heat=clamp(d*.85+.30*(1.-yn)-.05,0.,1.3);
    vec3 cc=mix(vec3(.95,.12,.02),vec3(1.,.42,.06),smoothstep(.15,.5,heat));
    cc=mix(cc,vec3(1.,.74,.22),smoothstep(.45,.85,heat));
    cc=mix(cc,vec3(1.,.93,.70),smoothstep(.85,1.25,heat));
    fl+=cc*a*(.85+.55*heat)*(k==0?1.:.7);
  }
  col+=fl*(.74+.30*night)*(1.-.30*dayOnly);
  // ядро и угли у основания, мерцающее свечение костра
  col+=glow(uv,FP+vec2(0.,-.02),.085,30.,t,1.)*.55*fireOn+glow(uv,FP+vec2(0.,-.07),.14,31.,t,1.)*.22*fireOn;
  float coal=exp(-pow((uv.x-FP.x)/.075,2.)-pow((uv.y-FP.y)/.012,2.));
  col+=vec3(1.,.42,.12)*coal*(.45+.35*sin(t*3.+uv.x*40.)*sin(t*2.1+uv.x*23.))*.55*fireOn;

  // ---- дым: тянется вверх в крону, снизу подсвечен костром, выше — серо-сиреневый ----
  { vec2 sm=smokeAt(uv,t,uWind*.8+lean*.3+.15);
    vec3 sc1=mix(vec3(.50,.40,.38),vec3(.36,.36,.44),sm.y)*(.35+.65*ex);
    sc1+=fcol*.35*smoothstep(.45,.0,sm.y)*(.5+.5*fk)*fireOn;
    col=mix(col,sc1,clamp(sm.x*(.38+.25*uRain+.3*uFog),0.,.62)); }
  // ---- искры и листопад ----
  vec3 em=embers(uv,t,26.,.55,2.,uWind)*1.0+embers(uv+.3,t,44.,.80,6.,uWind)*.8+embers(uv+.6,t,70.,1.10,9.,uWind)*.6;
  col+=em*(1.1-.5*uRain)*(.8+.4*night);
  float lf=clamp(1.-uRain*.6-uSnow,0.,1.)*(.8+.8*uWind);
  vec4 l1=leafLayer(uv,t,64.,2.4,.022*lf,1.,.05), l2=leafLayer(uv+.37,t,34.,1.9,.030*lf,5.,.03), l3=leafLayer(uv+.71,t,18.,1.4,.026*lf,9.,.02);
  vec3 lc=vec3(.58+.42*ex)*mix(vec3(1.),tint,.6);
  col=mix(col,l1.rgb*lc*(1.+.5*lightK*night),l1.a*.75); col=mix(col,l2.rgb*lc*(1.+.6*lightK*night),l2.a*.9); col=mix(col,l3.rgb*lc*(1.+.7*lightK*night),l3.a);
  // пыль света над садом
  float mt=motes(uv,t,100.,.040,1.,.085)*.5+motes(uv+.3,t,52.,.055,5.,.10)*.7;
  col+=vec3(1.,.82,.55)*mt*(.15+.6*glowK+.5*lightK)*(1.-uRain*.7)*.6;

  // ---- туман, вспышки, дождь, снег: на всю сцену ----
  float bg=lightning(uv);
  float vq=fbm(uv*vec2(4.,6.)+vec2(t*.02,t*.006));
  vec3 fogc=mix(vec3(.16,.19,.28),vec3(.80,.78,.78),dayOnly+glowK*.4)*(.55+.45*ex)+fcol*lightK*.25;
  col=mix(col,fogc,clamp(uFog*(.30+.60*vq)*(.55+.45*smoothstep(.2,.7,uv.y)),0.,1.)*.80);
  col=mix(col,fogc,forM*.12*vq*(.4+uFog));
  if(uRain>.01){
    float sl=.10+.14*uWind+.05*sin(t*.31)+uSlantS;
    float sheet=.6+.7*fbm(vec2(uv.x*2.2*uAspect-t*.3-uv.y*1.2,uv.y*1.6-t*.55));
    float r=(rainLayer(uv,t,98.,3.4,sl*.9,.6)*.55+rainLayer(uv+.17,t,80.,3.9,sl*.9,.7)*.65+rainLayer(uv+.31,t,58.,6.,sl,.9)*.95+rainLayer(uv+.52,t,42.,7.2,sl,1.)*1.0+rainLayer(uv+.67,t,30.,10.,sl*1.1,1.4)*1.0)*sheet;
    vec3 rc=vec3(.78,.80,.88)*(.22+.55*ex)+fcol*lightK*.9+vec3(.5,.6,1.)*uFlash*1.2+vec3(.5,.6,1.)*bg*.8;
    col+=rc*r*.42*uRain; col=mix(col,col*vec3(.90,.92,.97),uRain*.20);
    // капли разбиваются о камни у костра: мелкие вспышки на плитах
    if(uv.y>.74){ vec2 q=vec2(uv.x*uAspect*55.,uv.y*38.); vec2 id=floor(q), f=fract(q); float h=hash(id); float on=step(1.-uRain*.30,h);
      float ph=fract(t*(1.1+.8*hash(id+2.))+h*9.); col+=vec3(.75,.80,.95)*exp(-pow((length((f-.5)*vec2(1.,1.9))-ph*.45)/.08,2.))*(1.-ph)*on*.14*(.4+lightK); }
  }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=(vec3(.95,.97,1.)*(.45+.5*ex)+fcol*lightK*.5)*s; col=mix(col,col*.80+vec3(.10,.11,.13)*ex,uSnow*.25); }
  col+=vec3(.70,.78,1.)*uFlash*(.30+.8*L)+vec3(.85,.9,1.)*bg*1.4;

  // ---- камера: свечение костра, виньетка, зерно ----
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.008:.026;
    vec3 smp=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=smp*smoothstep(.62,1.,lum(smp)); }
  bl/=12.; col+=bl*(.10+.10*night)*vec3(1.,.8,.55)+fcol*exp(-dot(fq,fq)*14.)*.10*fk*fireOn;
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.07);
  col*=1.-.26*smoothstep(.40,1.,length((uv-.5)*vec2(1.,1.15)));
  float gr=hash(uv*vec2(1280.,720.)+fract(t)*13.)-.5; float gl3=lum(col);
  col+=gr*(.010+.024*(1.-smoothstep(0.,.5,gl3)));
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
    const A = LW.assets.fire, [pw, ph] = A.size;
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
    S.u = {}; ['uRes', 'uPar', 'uT', 'uWind', 'uDay', 'uGlow', 'uCloud', 'uRain', 'uSnow', 'uFog', 'uFlash', 'uBolt', 'uBx', 'uAspect', 'uSlantS', 'uStormA'].forEach((n) => (S.u[n] = gl.getUniformLocation(pr, n)));
    gl.viewport(0, 0, c.width, c.height);
    Promise.all([load(A.plate), load(A.mask1), load(A.mask2), load(A.depth)]).then(([a, m1, m2, dp]) => {
      tex(gl, a, 0); tex(gl, m1, 1); tex(gl, m2, 2); tex(gl, dp, 3);
      ['uPlate', 'uM1', 'uM2', 'uDepth'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(pr, n), i));
      gl.uniform1f(S.u.uAspect, pw / ph);
      S.ready = true;
    }).catch((e) => { S.failed = true; S.err = String(e); });
  }

  const T = {
    id: 'fire-garden',
    assets: ['plate', 'masks'],
    name: 'Костёр в осеннем саду',
    description: 'Закат в осеннем саду: живой костёр с языками пламени, дымом и искрами, пляшущий отсвет на траве и креслах, листопад клёна; дождь, туман, снег и гроза идут по всей сцене',
    assetKeys: ['fire', 'fireAudio'],
    ready() { return !!(S && (S.ready || S.failed)); },
    // выгрузка: освобождаем WebGL-контекст (текстуры, шейдер) и сбрасываем состояние
    dispose() {
      if (S && S.gl) { try { const e = S.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {} S.c.width = S.c.height = 1; }
      S = null; flash = 0; bolt = 0; sAmt = 0; sSlant = 0; sForce = null;
    },
    setDir(v) { sForce = v; },
    debug() { return { failed: !!(S && S.failed), err: S && S.err, ready: !!(S && S.ready) }; },
    init() { if (!S) { try { setup(); } catch (e) { S = { failed: true, err: String(e) }; } } flash = 0; bolt = 0; strikeT = 9; },
    update(dt, env) {
      const w = env.weather;
      // гроза: ветер гонит дождь наискось, сторона выбирается при каждой грозе и плавно «гуляет»
      const stormOn = w.storm > 0.5;
      if (stormOn && sAmt < 0.05 && sForce === null) sDir = Math.random() < 0.5 ? -1 : 1;
      sAmt += ((stormOn ? 1 : 0) - sAmt) * Math.min(1, dt * 0.9);
      const tgt = sForce !== null ? sForce : sDir * sAmt * (16 + 3 * Math.sin(performance.now() / 4300));
      sSlant += (tgt - sSlant) * Math.min(1, dt * 0.8);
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
      gl.uniform1f(u.uSlantS, sSlant); gl.uniform1f(u.uStormA, sAmt); gl.uniform1f(u.uBolt, bolt); gl.uniform1f(u.uBx, bx);
      gl.uniform1f(u.uCloud, Math.max(w.cloud, sync ? 0 : 0.6)); gl.uniform1f(u.uRain, Math.min(1, rain)); gl.uniform1f(u.uSnow, Math.min(1, w.snow));
      gl.uniform1f(u.uFog, w.fog); gl.uniform1f(u.uFlash, flash * 0.6);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ctx.drawImage(S.c, 0, 0, W, H);
    },
  };
  LW.registerTheme(T);
})();
