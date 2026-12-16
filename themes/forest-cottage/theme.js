/* Тема «Домик у ручья»: сцена из ролика пользователя, разобранная на элементы и пересобранная шейдером.
 * Плита — медиана кадров (tools/cottage_plate.py); маски (tools/cottage_masks.py): вода ручья, листва/папоротники,
 * стекло дверей, камень, просвет неба; карта глубины для параллакса.
 * Оживает отдельно: течение ручья (перспектива, блики, рябь), качание каждой кроны и папоротников от ветра,
 * пляска света в листве, лучи света и пылинки, дымка над водой, лепестки, два фонаря, свеча и огни люстры,
 * светлячки; время суток по зонам, облачность, туман по глубине, дождь (круги, капли на стекле, мокрый камень), снег, гроза. */
(function () {
  const U = LW.util, W = LW.W, H = LW.H;
  let S = null, flash = 0, strikeT = 6;
  const P = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('mousemove', (e) => { P.tx = (e.clientX / innerWidth - 0.5) * 2; P.ty = (e.clientY / innerHeight - 0.5) * 2; });
  window.addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; P.tx = U.clamp(e.gamma / 25, -1, 1); P.ty = U.clamp((e.beta - 45) / 25, -1, 1); });

  const VS = `attribute vec2 p; varying vec2 vUv; void main(){ vUv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
  const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uPlate, uM1, uM2, uDepth;
uniform vec2 uPar, uRes;
uniform float uT, uWind, uDay, uGlow, uCloud, uRain, uSnow, uFog, uFlash, uAspect;
vec3 P(vec2 q){ return texture2D(uPlate,q).rgb; }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float rainLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc*.35); p.y-=t*sp; p.x+=p.y*.16;   // uv.y растёт вниз: капли летят сверху вниз
  vec2 id=floor(p), f=fract(p); float r=hash(id);
  float line=smoothstep(.05,0.,abs(f.x-r));
  float len=smoothstep(1.,.85,f.y)*smoothstep(.1,.65,f.y);        // яркая «голова» снизу, хвост тянется вверх
  return line*len*step(.55,hash(id+7.3));
}
float snowLayer(vec2 uv,float t,float sc,float sp){
  vec2 p=uv*vec2(sc*uAspect,sc); p.y-=t*sp; p.x+=sin(p.y*.8+t*.7)*.35;
  vec2 id=floor(p), f=fract(p)-.5; float h=hash(id);
  vec2 off=(vec2(hash(id+3.1),hash(id+5.7))-.5)*.6;
  float d=length(f-off); float sz=.045+.05*h;
  return smoothstep(sz,sz*.4,d)*step(1.-uSnow*.55,hash(id+9.));
}
// круги от капель на воде (перспектива: ниже по кадру — крупнее)
vec3 ripple(vec2 uv,float t,float rain){
  vec3 acc=vec3(0.);
  for(int i=0;i<3;i++){
    float fi=float(i); float sc=30.+fi*20.;
    vec2 q=vec2(uv.x*uAspect*sc,(uv.y-.46)*sc*2.6)+fi*17.3; vec2 id=floor(q), f=fract(q);
    float h=hash(id+fi*3.1), on=step(1.-rain*.8,h);
    float ph=fract(t*(.55+.4*hash(id+4.2))+h*7.); vec2 c=.2+.6*vec2(hash(id+1.3),hash(id+2.9));
    vec2 v=f-c; float dist=length(v*vec2(1.,1.6)); float r=ph*.62;
    float ring=exp(-pow((dist-r)/.055,2.))*(1.-ph)*on;
    acc+=vec3(ring,normalize(v+1e-4)*ring);
  }
  return acc;
}
// капли и потёки на стекле: x = маска, yz = смещение (линза), w = блик
vec4 glassDrops(vec2 uv,float t,float rain){
  vec2 q=vec2(uv.x*uAspect*46.,uv.y*46.); vec2 id=floor(q), f=fract(q)-.5; float h=hash(id);
  vec2 c=(vec2(hash(id+2.1),hash(id+7.7))-.5)*.5; float rad=.12+.2*hash(id+5.5);
  float on=step(1.-rain*.9,hash(id+9.1)); vec2 v=f-c; float dd=length(v);
  float m=smoothstep(rad,rad*.8,dd)*on;
  vec2 q2=vec2(uv.x*uAspect*70.,uv.y*8.); vec2 id2=floor(vec2(q2.x,0.)); float hc=hash(id2+3.3);
  float y=fract(uv.y*3.-t*(.03+.05*hc)+hc*9.); float tr=smoothstep(.0,.02,y)*smoothstep(.22,0.,y)*step(.93-rain*.1,hc);
  float xo=abs(fract(q2.x)-.5); tr*=smoothstep(.12,.02,xo);
  vec2 off=-v/max(rad,.01)*m*.9;
  return vec4(max(m,tr*.6),off,smoothstep(rad*.5,0.,length(v-vec2(-.05,.06)))*m*.8);
}
// светлячки: по ячейкам, каждый плавает и мигает
float flies(vec2 uv,float t){
  vec2 q=uv*vec2(9.*uAspect,9.); vec2 id=floor(q), f=fract(q); float h=hash(id+11.);
  vec2 c=.5+.30*vec2(sin(t*(.10+.12*hash(id+1.))+h*30.),cos(t*(.09+.11*hash(id+2.))+h*20.));
  float ph=fract(t*(.13+.09*hash(id+3.))+h*7.);                      // вспышка раз в 5–9 с: мягко разгорается и гаснет
  float bl=smoothstep(0.,.10,ph)*smoothstep(.36,.14,ph);
  float dd=length(f-c); return step(.90,h)*bl*(smoothstep(.060,0.,dd)+smoothstep(.30,0.,dd)*.16);
}
// лепестки: падают, качаются и кружатся; x = маска
float petals(vec2 uv,float t){
  float m=0.;
  for(int i=0;i<9;i++){ float fi=float(i); float ph=fi*.331+.05; float sp=.014+.006*mod(fi,3.);
    float py=fract(t*sp+ph)*1.25-.12;
    float px=.06+fi*.105+sin(t*(.5+.08*fi)+fi*1.9)*.03+uWind*.05*fract(t*sp+ph);
    float sz=70.+22.*mod(fi*1.7,4.);
    vec2 q=(uv-vec2(px,py))*vec2(uAspect,1.)*sz; float a=t*(.9+.25*fi)+fi*2.1;
    q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; q.y*=1.+.8*abs(sin(a*.7));
    m+=smoothstep(1.,.55,length(q*vec2(.8,1.5)));
  }
  return clamp(m,0.,1.);
}
void main(){
  vec2 uv=vUv; float t=uT;
  uv=(uv-.5)*(1.-.018-.006*(.5+.5*sin(t*.11)))+.5+vec2(sin(t*.07)*.0012,cos(t*.09)*.0009);   // «дыхание» камеры
  vec2 psh=uPar*.016; float dp=texture2D(uDepth,uv).r; uv+=(dp-.85)*psh; uv+=(texture2D(uDepth,uv).r-.85)*psh*.6;
  vec4 a1=texture2D(uM1,uv), a2=texture2D(uM2,uv);
  float waterM=a1.r, folM=a1.g, glassM=a1.b, stoneM=a2.r, skyM=a2.g, fernM=a2.b;
  float dep=texture2D(uDepth,uv).r;
  vec2 d=vec2(0.); vec3 rp=vec3(0.); vec4 gd=vec4(0.);

  // ---- ручей: течение в перспективе (к зрителю), рябь, блики ----
  float dy=max(uv.y-.46,.03), vz=1./dy, cx=.66+(uv.y-.5)*.30, uu=(uv.x-cx)/dy*.10;
  float wv=waterM*smoothstep(.50,.56,uv.y);
  float spd=.55+uWind*.22+uRain*.3;
  float fa=noise(vec2(uu*3.5,vz*.38-t*spd*.8)), fb=noise(vec2(uu*7.+3.,vz*.55-t*spd*1.1)), fc=fbm(vec2(uu*2.5,vz*.25-t*spd*.5));
  if(wv>.01){ d+=vec2((fa-.5)*.9+(fb-.5)*.22,(fc-.5)*.5)*wv*dy*.018*(1.+uWind*.4+uRain*.9); }
  // ---- дождь: круги на воде, капли на стекле ----
  if(uRain>.01){
    if(wv>.01){ rp=ripple(uv,t,uRain); d+=rp.yz*rp.x*.0030*wv; }
    gd=glassDrops(uv,t,uRain)*glassM; d+=gd.yz*.012*gd.x;
  }
  // ---- листва и папоротники качаются ----
  if(folM>.01){
    float n=fbm(uv*vec2(7.,9.)+vec2(t*.32,t*.19)), n2=noise(uv*58.+vec2(t*1.3,t*.8));
    float amp=(.0024+.0075*uWind)*(1.+fernM*1.3)*(1.+.8*smoothstep(.45,.0,uv.y));
    d.x+=((n-.5)*.9+(n2-.5)*.28)*folM*amp; d.y+=(n-.5)*folM*amp*.45;
    float nf=fbm(uv*vec2(18.,12.)+vec2(t*.9,-t*.5)); d+=(vec2(nf,fbm(uv*14.+5.-t*.7))-.5)*fernM*folM*(.0030+.006*uWind);
  }
  // дымка над водой у мостика
  vec2 mc=(uv-vec2(.675,.52))*vec2(1.,1.8); float mist=exp(-dot(mc,mc)/.012);
  d+=(vec2(fbm(uv*9.+t*.05),fbm(uv*9.+9.-t*.04))-.5)*mist*.006;

  vec2 cdir=uv-.5; float ca=.0014*dot(cdir,cdir)*4.; vec2 cn=normalize(cdir+1e-5);
  vec3 col=vec3(P(uv+d+cn*ca).r,P(uv+d).g,P(uv+d-cn*ca).b);
  vec2 px=1./uRes; vec3 bl4=(P(uv+d+px)+P(uv+d-px)+P(uv+d+vec2(px.x,-px.y))+P(uv+d+vec2(-px.x,px.y)))*.25;
  col=clamp(col+clamp(col-bl4,-.08,.08)*.4,0.,1.);
  vec3 base=col; float L=lum(col);

  // ---- блики и перелив на воде ----
  float sh=noise(vec2(uu*5.,vz*.35-t*spd*1.0)), sh2=noise(vec2(uu*9.+7.,vz*.5-t*spd*1.2));
  col*=1.+(sh-.5)*.16*wv*uDay*(1.-uCloud*.5);
  vec2 gq=vec2(uu*38.,vz*2.2-t*spd*.9); vec2 gid=floor(gq), gf=fract(gq)-.5; float gh=hash(gid);
  float tw=pow(max(0.,sin(t*(.5+gh*.8)+gh*40.)),2.);
  float sp=smoothstep(.2,0.,length((gf-(vec2(hash(gid+1.7),hash(gid+4.3))-.5)*.5)*vec2(1.,2.)))*step(.8,gh)*tw;
  col+=vec3(1.,.97,.9)*sp*wv*.10*uDay*(1.-uCloud*.6)*(.4+.6*smoothstep(.55,.9,uv.y));
  col+=vec3(max(L-.35,0.))*(sh2-.5)*.08*wv*uDay;                                    // мелкая игра света на гребнях

  // ---- пляска света в листве ----
  float dap=noise(uv*vec2(26.,30.)+vec2(t*.5,t*.35))*.6+noise(uv*vec2(60.,66.)-t*.9)*.4;
  col*=1.+(dap-.5)*.34*folM*uDay*(1.-uCloud*.7)*(1.-uRain*.4);

  if(uRain>.01){
    col+=vec3(.75,.85,.95)*rp.x*wv*.35;
    col=mix(col,col*.78+vec3(.04,.06,.08)*gd.x,gd.x*.55);
    col+=vec3(1.)*gd.w*.35*(.4+.6*uDay);
    float sat=max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b));
    float rockM=stoneM*smoothstep(.25,.08,sat)*(1.-glassM);
    col=mix(col,col*col*1.5,rockM*uRain*.5);
    col+=vec3(.9,.95,1.)*pow(noise(uv*vec2(500.,320.)+t*.2),8.)*rockM*uRain*.3*(.3+.7*uDay);
    col*=1.-.16*uRain*folM;
  }

  // ---- время суток по зонам ----
  float night=1.-uDay;
  float houseM=smoothstep(.50,.40,uv.x)*smoothstep(.07,.12,uv.y);                 // стена и терраса: ночью освещены только огнями
  float flk=.9+.1*sin(t*9.)*sin(t*5.3+1.)+.04*sin(t*23.);
  float flk2=.9+.1*sin(t*8.1+2.)*sin(t*4.7+.5)+.04*sin(t*19.);
  float flk3=.88+.12*sin(t*11.+1.)*sin(t*6.1)+.05*sin(t*27.);
  vec2 A1=vec2(uAspect,1.);
  vec2 l1=(uv-vec2(.046,.355))*A1, l2=(uv-vec2(.376,.418))*A1, l3=(uv-vec2(.306,.693))*A1, l4=(uv-vec2(.150,.330))*A1;
  float r1=dot(l1,l1), r2=dot(l2,l2), r3=dot(l3,l3), r4=dot(l4,l4);
  float lampI=(exp(-r1/.0005)*1.6+exp(-r1/.012)*.9+exp(-r1/.07)*.3)*flk
             +(exp(-r2/.0004)*1.4+exp(-r2/.010)*.8+exp(-r2/.05)*.25)*flk2
             +(exp(-r3/.0003)*1.3+exp(-r3/.006)*.7+exp(-r3/.04)*.22)*flk3;
  float chand=(exp(-r4/.0016)*1.1+exp(-r4/.012)*.4)*(.85+.15*sin(t*3.+1.))*glassM*(.5+.5*smoothstep(.0,.3,.34-uv.y+.2));
  // день / закат
  vec3 dayCol=base*mix(vec3(1.),vec3(1.28,.86,.56),uGlow); dayCol=mix(dayCol,vec3(1.,.62,.38)*(L*.9+.12),uGlow*.28*wv);
  // ночь: снаружи лунный свет, дом — только огни
  float moonK=1.-uCloud*.7;
  vec3 moonC=vec3(.30,.38,.58);
  vec3 ext=vec3(L)*moonC*(.95*moonK+.35)+base*vec3(.03,.06,.12);
  ext*=1.-.25*folM; ext*=mix(1.,.62,wv);
  ext=mix(ext,ext*vec3(1.05,1.1,1.2)+vec3(.02,.03,.05),smoothstep(.55,.9,L)*.4);
  vec3 inn=base*vec3(.09,.09,.13);
  vec3 nightCol=mix(ext,inn,houseM);
  col=mix(nightCol,dayCol,uDay);
  // свет фонарей, свечи и люстры: освещает настоящую текстуру (камень, стекло, кресла)
  float lampK=.10+.90*night+uGlow*.3;
  col+=base*vec3(1.,.57,.26)*lampI*.9*lampK+vec3(1.,.72,.42)*lampI*.10*lampK;
  col+=vec3(1.,.75,.42)*chand*.7*(.3+.7*night);
  // лунные блики на воде и звёзды в просветах
  col+=vec3(.6,.72,1.)*sp*wv*night*moonK*.22+vec3(.55,.68,1.)*max(sh2-.55,0.)*wv*night*moonK*.12;
  // небо в просвете между ветвями
  if(skyM>.01){
    float hz=smoothstep(.10,.21,uv.y);
    vec3 g=mix(mix(vec3(.01,.02,.06),vec3(.07,.10,.20),hz),mix(vec3(.55,.70,.88),vec3(.85,.92,.97),hz),uDay);
    g=mix(g,mix(vec3(.55,.40,.55),vec3(1.,.65,.42),hz),uGlow*.9);
    float cd=smoothstep(.45-.3*uCloud,.9,fbm(vec2(uv.x*uAspect*6.+t*.02,uv.y*10.)));
    g=mix(g,mix(vec3(.18,.22,.34),vec3(.7,.74,.8),uDay),cd*(.4+.6*uCloud));
    float st=pow(hash(floor(uv*vec2(700.,500.))),50.)*.30*step(.833,hash(floor(uv*vec2(700.,500.))+7.7))*smoothstep(.3,.9,night)*(1.-uCloud);
    col=mix(col,g+vec3(st),skyM*clamp(1.-uDay*(1.-uGlow*.6)+uCloud*.8,0.,1.));
  }
  // облачность
  col=mix(col,vec3(lum(col))*vec3(.94,1.,1.06),uCloud*.35*uDay);
  col*=1.-.2*(uCloud*.7+uRain*.3)*uDay;
  // туман: гуще вдали (по карте глубины) и над водой
  float fogA=uFog*(.30+.70*(1.-dep))+uFog*.25*wv;
  col=mix(col,vec3(.72,.77,.82)*(.28+.72*uDay)+vec3(1.,.6,.4)*uGlow*.15,clamp(fogA,0.,1.)*.82);
  // дымка вдоль воды и в лесу (дрейфует), сильнее на закате/рассвете
  float mq=fbm(uv*vec2(5.,10.)+vec2(t*.012,-t*.005))*smoothstep(.44,.54,uv.y)*smoothstep(.75,.55,uv.y)*step(.5,uv.x);
  col+=vec3(.78,.86,.88)*mq*.16*(.35+.65*uDay)*(.4+uFog+uGlow*.6)*(1.-uRain*.5);
  col+=vec3(.8,.9,.88)*mist*(.5+.5*fbm(uv*12.+t*.07))*.16*uDay;
  // лучи света из просвета в кронах, пылинки в них
  vec2 sp0=(uv-vec2(.69,.17)); float ang=atan(sp0.x,max(sp0.y,.001));
  float rays=noise(vec2(ang*16.,t*.04))*noise(vec2(ang*7.+3.,t*.025+2.));
  float cone=exp(-length(sp0*A1)*1.9)*smoothstep(.0,.08,sp0.y)*(1.-smoothstep(.7,.95,sp0.y));
  float shaft=rays*cone*uDay*(1.-uCloud*.85)*(1.-uRain)*(1.-uFog*.4)*(1.-uSnow*.5);
  col+=mix(vec3(1.,.96,.82),vec3(1.,.74,.45),uGlow)*shaft*.22;
  if(shaft>.01){ vec2 dq=uv*vec2(36.*uAspect,36.)+vec2(t*.05,-t*.035); vec2 di=floor(dq), df=fract(dq)-.5; float dh=hash(di);
    vec2 doff=(vec2(hash(di+1.1),hash(di+2.2))-.5)*.5+vec2(sin(t*.3+dh*6.),cos(t*.27+dh*5.))*.12;
    float dd=smoothstep(.07,0.,length(df-doff))*step(.74,dh)*(.4+.6*sin(t*.6+dh*20.)); col+=vec3(1.,.95,.8)*max(dd,0.)*cone*uDay*.6; }
  // дождь, снег
  float open=1.-smoothstep(.50,.42,uv.x)*smoothstep(.70,.58,uv.y);   // под навесом у стены и двери дождь и снег не идут
  if(uRain>.01){ float r=rainLayer(uv,t,38.,1.6)+rainLayer(uv+.31,t,64.,2.4)*.8+rainLayer(uv+.67,t,100.,3.2)*.6;
    col+=vec3(.78,.85,.95)*r*.38*uRain*(.5+.5*uDay)*open; col*=1.-.1*uRain*open; }
  if(uSnow>.01){ float s=snowLayer(uv,t,22.,.45)+snowLayer(uv+.4,t,38.,.65)*.8+snowLayer(uv+.8,t,60.,.9)*.6;
    col+=vec3(.95,.97,1.)*s*(.5+.5*uDay)*open; col=mix(col,vec3(lum(col))*vec3(.9,.95,1.05)+.03,uSnow*.25); }
  col+=uFlash*vec3(.55,.62,.8)*(.4+.6*open);

  // ---- живая мелочь ----
  float calm=uDay*(1.-uCloud*.6)*(1.-uRain)*(1.-uSnow);
  float pt=petals(uv,t);
  col=mix(col,vec3(.96,.93,.9)*(.35+.65*uDay)+vec3(1.,.6,.3)*lampI*.3*night,pt*.55*(.15+.85*uDay)*(1.-uRain*.8)*(1.-uSnow));
  float ff=flies(uv,t)*smoothstep(.55,.9,night)*(1.-uRain)*(1.-uSnow)*(1.-uFog*.6)*(1.-houseM*.9)*smoothstep(.30,.46,uv.y);
  col+=vec3(.60,.92,.30)*ff*.42;
  // отблеск на стёклах (днём)
  float gl2=smoothstep(.0,.35,.5+.5*sin((uv.x*.9+uv.y*1.3)*7.+.8))*smoothstep(.55,.9,.5+.5*sin((uv.x*.5-uv.y*.8)*3.));
  col+=vec3(.9,.95,1.)*gl2*glassM*.10*uDay*(1.-uRain*.5);

  // ---- камера ----
  vec3 bl=vec3(0.);
  for(int i=0;i<12;i++){ float a=float(i)*.5236+.3; float r=(i<6)?.006:.016;
    vec3 smp=P(uv+vec2(cos(a),sin(a))*r*vec2(1.,uAspect*.9)).rgb; bl+=smp*smoothstep(.78,1.05,lum(smp)); }
  bl/=12.; col+=bl*(.04+.10*uDay*(1.-uCloud*.5)+.08*uGlow)+bl*lampI*.1*night;
  col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.07);
  col*=1.-.20*smoothstep(.40,1.,length((uv-.5)*vec2(1.,1.15)));
  float gr=hash(uv*vec2(1280.,720.)+fract(t)*13.)-.5; float gl=lum(col);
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

  function setup() {
    const A = LW.assets.cottage, [pw, ph] = A.size;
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
    S.u = {}; ['uRes', 'uPar', 'uT', 'uWind', 'uDay', 'uGlow', 'uCloud', 'uRain', 'uSnow', 'uFog', 'uFlash', 'uAspect'].forEach((n) => (S.u[n] = gl.getUniformLocation(pr, n)));
    gl.viewport(0, 0, c.width, c.height);
    Promise.all([load(A.plate), load(A.mask1), load(A.mask2), load(A.depth)]).then(([a, m1, m2, dp]) => {
      tex(gl, a, 0); tex(gl, m1, 1); tex(gl, m2, 2); tex(gl, dp, 3);
      ['uPlate', 'uM1', 'uM2', 'uDepth'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(pr, n), i));
      gl.uniform1f(S.u.uAspect, pw / ph);
      S.ready = true;
    }).catch((e) => { S.failed = true; S.err = String(e); });
  }

  const T = {
    id: 'forest-cottage',
    assets: ['plate', 'masks', 'audio'],
    name: 'Домик у ручья',
    description: 'Сцена из видео, разобранная на элементы: течение ручья, качание листвы, фонари и свеча, лучи света, лепестки, светлячки',
    assetKeys: ['cottage', 'cottageAudio'],
    ready() { return !!(S && (S.ready || S.failed)); },
    // выгрузка: освобождаем WebGL-контекст (текстуры, шейдер) и сбрасываем состояние
    dispose() {
      if (S && S.gl) { try { const e = S.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {} S.c.width = S.c.height = 1; }
      S = null; flash = 0;
    },
    debug() { return { failed: !!(S && S.failed), err: S && S.err, ready: !!(S && S.ready) }; },
    init() { if (!S) { try { setup(); } catch (e) { S = { failed: true, err: String(e) }; } } flash = 0; strikeT = 6; },
    update(dt, env) {
      if (env.weather.storm > 0.5) {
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
      gl.uniform1f(u.uCloud, w.cloud); gl.uniform1f(u.uRain, Math.min(1, w.rain)); gl.uniform1f(u.uSnow, Math.min(1, w.snow));
      gl.uniform1f(u.uFog, w.fog); gl.uniform1f(u.uFlash, flash * 0.6);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ctx.drawImage(S.c, 0, 0, W, H);
    },
  };
  LW.registerTheme(T);
})();
