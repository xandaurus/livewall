/* Тема «Осенний уголок у окна»: сцена из ролика пользователя, разобранная на элементы и пересобранная шейдером.
 * Плита — медиана 125 кадров (листопад, пар, пламя убраны: tools/cozy_plate.py); маски — стёкла трёх окон «снаружи» (без переплётов, свечей и фонарей),
 * листва (сжата от рам), улица, огни; параллакс по гладкой аналитической глубине (рамы остаются прямыми).
 * Оживает отдельно: живое пламя 15 свечей и фонарей (порывы ветра наклоняют язычки), пар над чашкой, качание крон, листопад,
 * мерцание гирлянд и окон домов, капли на стекле; дождь, снег, туман, гроза и время суток — только за окном, интерьер остаётся тёплым. */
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
void main(){
  vec2 uv=vUv; float t=uT;
  uv=(uv-.5)*(1.-.016)+.5;
  // параллакс по ГЛАДКОЙ глубине: рамы окон не гнутся
  vec2 psh=uPar*.016; float dp=.22+.50*smoothstep(.0,.55,abs(uv.x-.5))+.18*smoothstep(.45,1.,uv.y); uv+=(dp-.45)*psh;
  vec4 a1=texture2D(uM1,uv), a2=texture2D(uM2,uv);
  float outM=a1.r, folM=a1.g, fogM=a1.b, emM=a2.r, skyM=a2.g, nearM=a2.b;
  float dep=.35;
  vec2 ex1=vec2(.006,0.), ex2=vec2(0.,.011);
  float eOut=min(min(texture2D(uM1,uv+ex1).r,texture2D(uM1,uv-ex1).r),min(texture2D(uM1,uv+ex2).r,texture2D(uM1,uv-ex2).r))*outM;
  float night=1.-uDay;
  vec2 d=vec2(0.);

  // кроны качаются от ветра (порывы ходят волной)
  float wv=.5+.5*sin(t*.33+uv.x*3.+uv.y*2.);
  float sw=(.0030+.0055*uWind+.0035*uRain)*(.6+.8*wv)*(1.+uFlash*.0);
  d+=(vec2(fbm(uv*vec2(5.,4.)+vec2(t*.22,t*.08))-.5,fbm(uv*vec2(4.,6.)+5.+vec2(t*.18,-t*.1))-.5))*folM*sw*2.;
  d.x+=sin(t*(.9+.4*uWind)+uv.y*14.)*folM*.0006*(1.+2.*uWind);
  // туман в долине дрейфует
  float vf=fbm(uv*vec2(3.4,5.5)+vec2(t*.014,t*.004));
  d+=(vec2(vf,fbm(uv*vec2(3.8,6.)+5.+vec2(t*.011,0.)))-.5)*fogM*eOut*.010;
  // капли на стекле (преломляют сцену)
  float dropM=0.; vec3 dropHi=vec3(0.);
  if(uRain>.05&&eOut>.02){
    vec2 gp=uv*vec2(26.*uAspect,26.); vec2 gi=floor(gp), gf=fract(gp); float gh=hash(gi+11.);
    float act=step(1.-uRain*.07*(1.+.5*uStormA),gh);
    float slide=fract(t*(.012+.02*hash(gi+2.))+gh*7.)*.0;
    vec2 gc=vec2(.5+(hash(gi+4.)-.5)*.5,.30+.45*fract(t*.6*(.025+.03*hash(gi+2.))+gh*9.)); 
    vec2 gq=(gf-gc)*vec2(1.,.72); float gr=length(gq);
    float dm=smoothstep(.20,.12,gr)*act;
    d+=-gq*.0055*dm*eOut; dropM=dm;
    dropHi=vec3(.9,.92,1.)*smoothstep(.07,.0,length(gq-vec2(-.05,.07)))*act*.8;
    float trail=smoothstep(.04,0.,abs(gf.x-gc.x))*step(gf.y,gc.y)*smoothstep(gc.y-.45,gc.y,gf.y)*act*.25;
    d.x+=trail*.0008;
  }

  vec2 cdir=uv-.5; float ca=.0012*dot(cdir,cdir)*4.; vec2 cn=normalize(cdir+1e-5);
  vec3 col=vec3(P(uv+d+cn*ca).r,P(uv+d).g,P(uv+d-cn*ca).b);
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  col=clamp(col+clamp(col-bl4,-.08,.08)*.4,0.,1.);
  vec3 base0=col;

  // ---- время суток и погода — только снаружи: экспозиция, оттенок, огни остаются ----
  float dayK=smoothstep(0.,.5,uDay);
  float ex=mix(.50,1.,dayK)*(1.+.20*smoothstep(.6,1.,uDay))*(1.-.18*uRain-.10*uSnow*0.);
  vec3 tint=mix(vec3(.72,.82,1.05),vec3(1.),dayK);
  tint=mix(tint,vec3(1.18,.92,.72),uGlow*.55);
  vec3 outc=col*tint*ex;
  outc=mix(outc,vec3(lum(outc))*vec3(.96,1.,1.06),uDay*.16*(.3+uCloud*.7)+uSnow*.25+uRain*.12);
  float lampOut=emM*(.9+.2*night);                                   // огни снаружи не гаснут вместе с небом
  outc=mix(outc,col*(1.+.35*night),clamp(lampOut,0.,1.)*.85);
  col=mix(col,outc,outM);
  // интерьер: лёгкая подстройка под время суток
  col*=1.+(1.-outM)*(.10*night-.04*uDay);
  vec3 base=col; float L=lum(col);

  // ---- небо: бегущие тучи, вспышки молний ----
  float cs=.008+.010*uWind;
  float cl=fbm(vec2(uv.x*uAspect*2.4-t*cs,uv.y*4.5+t*.003))*.65+fbm(vec2(uv.x*uAspect*5.-t*cs*1.7+3.,uv.y*8.-t*.004))*.35;
  float cov=clamp(.3+uCloud*.6+uRain*.3,0.,1.);
  col*=mix(1.,.86+.28*cl,skyM*(.2+.5*cov));
  col=mix(col,col*vec3(.78,.80,.88)+vec3(.02,.025,.04),skyM*uRain*.6);       // низкая дождевая туча
  float bg=lightning(uv)*skyM;
  col+=vec3(.7,.78,1.)*uFlash*(.25+.9*cl)*skyM*.9+vec3(.85,.9,1.)*bg*1.5;
  // вспышка освещает всё за окном
  col+=vec3(.30,.34,.55)*uFlash*outM*(.4+.9*L);

  // ---- дымка долины, туман ----
  float vq=fbm(uv*vec2(5.,8.)+vec2(t*.02,t*.006));
  vec3 fogc=mix(vec3(.45,.50,.62),vec3(.78,.70,.62),dayK)*(.5+.5*ex)+vec3(.12,.06,0.)*uGlow;
  col=mix(col,fogc,clamp(fogM*(.10+.16*uFog)*(.5+vq),0.,1.)*outM);
  float fogA=uFog*(.25+.70*(1.-dep));
  col=mix(col,fogc,clamp(fogA,0.,1.)*.82*outM);

  // ---- листопад: три слоя, только снаружи ----
  float lf=clamp(1.-uRain*.55-uSnow*.85,0.,1.)*(1.+uWind*.9);
  vec3 lt=tint*ex*(.65+.5*dayK);
  vec4 l1=leafLayer(uv,t,60.,.020,.014*lf,1.,.05);
  vec4 l2=leafLayer(uv+.37,t,26.,.040,.022*lf,5.,.03);
  vec4 l3=leafLayer(uv+.71,t,9.5,.075,.030*lf,9.,.16);
  float lo=outM;
  col=mix(col,l1.rgb*lt*.85,l1.a*lo*.7);
  col=mix(col,l2.rgb*lt,l2.a*lo*.95);
  col=mix(col,l3.rgb*lt*1.05,l3.a*lo*.85*(.5+.5*dep));
  col+=dropHi*outM*(.5+.5*uDay)*step(.05,uRain);

  // ---- огни: пламя свечей, фонари, окна замка ----
  float lampK=.95+.55*night-.20*uDay;
  float fk=.88+.12*sin(t*9.)*sin(t*5.3)+.05*noise(vec2(t*13.,uv.x*50.));
  float efl=noise(uv*vec2(80.,80.)+vec2(0.,t*9.));
  col=mix(col,col*(.80+.7*efl)*fk,emM*.45);
  col+=vec3(1.,.62,.28)*emM*(efl-.4)*.18*lampK*(1.-outM*.5);
  float gust=smoothstep(.55,.9,noise(vec2(t*.21,3.1)))*clamp((noise(vec2(t*.29,8.))-.5)*3.,-1.,1.);
  float lean=clamp((noise(vec2(t*.5,1.7))-.5)*.7+gust*.55*(.25+uWind*.9+uRain*.3)+sin(t*1.9)*.06,-1.,1.);
  vec3 gl=vec3(0.); float sup=0.; vec3 fl=vec3(0.);
  for(int i=0;i<15;i++){
    vec3 cp=candle(i); float sc=cp.z;
    gl+=glow(uv,cp.xy,.030*sc+.010,float(i)+1.,t,1.)*(i==13||i==14?.55:1.);
    vec4 f=flame(uv,cp.xy+vec2(0.,.002),vec2(lean*.30*(1.+.4*hash(vec2(float(i),3.))),-1.),.022*sc,.0050*sc,float(i)+11.,lean*1.3);
    sup=max(sup,f.a); fl+=f.rgb;
  }
  gl+=glow(uv,vec2(.315,.62),.070,20.,t,.8)*.7+glow(uv,vec2(.527,.595),.075,21.,t,.8)*.8;                    // фонари
  col*=1.-.50*emM*sup*(1.-outM);
  col+=base*gl*.55*lampK*(1.-outM*.9)+gl*.07*lampK*(1.-outM*.9);
  col+=fl*(.62+.38*night)*(1.-.20*uDay);
  // окна замка и фонари моста мерцают по-разному
  float tw=.72+.28*sin(t*(.8+hash(floor(uv*vec2(160.,90.)))*3.)+hash(floor(uv*vec2(160.,90.)))*40.);
  col+=vec3(1.,.66,.30)*emM*outM*tw*.20*lampK;
  // ---- пар над чашкой ----
  { vec2 sc0=vec2(.418,.735); float hh=(sc0.y-uv.y)/.14;
    if(hh>0.&&hh<1.1){
      float wob=sin(hh*7.+t*1.6)*.012*hh+(fbm(vec2(hh*3.-t*.5,2.))-.5)*.03*hh;
      float dx=(uv.x-sc0.x-wob)*uAspect;
      float den=exp(-pow(dx/(.006+.028*hh),2.))*smoothstep(0.,.12,hh)*smoothstep(1.1,.35,hh);
      float tex=fbm(vec2(uv.x*uAspect*38.,uv.y*20.+t*1.5));
      col+=vec3(.95,.82,.68)*den*smoothstep(.30,.8,tex)*.26*(.8+.4*night);
    } }
  // ---- дождь, снег ----
  if(uRain>.01){
    float sl=.12+.18*uWind+.06*sin(t*.31)+uSlantS;
    float sheet=.6+.7*fbm(vec2(uv.x*2.2*uAspect-t*.3-uv.y*1.2,uv.y*1.6-t*.55));
    float far=rainLayer(uv,t,96.,3.4,sl*.9,.6)*.5+rainLayer(uv+.17,t,78.,3.9,sl*.9,.7)*.6;
    float mid=rainLayer(uv+.31,t,58.,6.,sl,.9)*.9+rainLayer(uv+.52,t,42.,7.2,sl,1.)*1.0;
    float nr=rainLayer(uv+.67,t,30.,10.,sl*1.1,1.4)*1.0+rainLayer(uv+.88,t,21.,12.,sl*1.1,1.8)*1.1;
    float r=(far*(.5+.5*(1.-dep))+mid+nr*(.4+.6*dep))*sheet;
    vec3 rc=vec3(.80,.82,.90)*(.30+.70*ex)+vec3(.5,.6,1.)*uFlash*1.2+vec3(.5,.6,1.)*bg*.8;
    col+=rc*r*.42*uRain*outM;
    col=mix(col,col*vec3(.86,.88,.95),uRain*.25*outM);
  }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=vec3(.95,.97,1.)*s*(.55+.45*ex)*outM; col=mix(col,col*.75+vec3(.10,.11,.13)*ex,uSnow*.25*outM); }

  // ---- камера ----
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.006:.018;
    vec3 smp=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=smp*smoothstep(.62,.98,lum(smp)); }
  bl/=12.; col+=bl*(.09+.05*night)*vec3(1.,.85,.7);
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.07);
  col*=1.-.26*smoothstep(.38,1.,length((uv-.5)*vec2(1.,1.15)));
  float gr=hash(uv*vec2(1280.,720.)+fract(t)*13.)-.5; float gl2=lum(col);
  col+=gr*(.012+.026*(1.-smoothstep(0.,.5,gl2)));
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
    const A = LW.assets.cozy, [pw, ph] = A.size;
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
    id: 'cozy-autumn',
    assets: ['plate', 'masks', 'audio'],
    name: 'Осенний уголок у окна',
    description: 'Тёплый осенний вечер у окна: свечи и фонари с живым пламенем, пар над чашкой, книга, тыквы, листопад и гирлянды за окном; дождь, туман, снег и гроза идут за стеклом',
    assetKeys: ['cozy', 'cozyAudio'],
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
