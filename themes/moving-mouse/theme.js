/* LiveWall: две top-down мыши с независимым движением и случайными выходами. */
(function(){
 const W=LW.W,H=LW.H,rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const mouseImg=new Image();mouseImg.src='themes/moving-mouse/mouse.png';
 function makeMouse(x,y){return {x,y,tx:x,ty:y,angle:0,turn:0,wait:0,step:0};}
 let first=makeMouse(W*.28,H*.52),second=makeMouse(W*.72,H*.48);
 let secondState='waiting',secondTimer=rand(30,60),secondVisibleFor=90,secondLife=0,secondExit=0,secondSpeed=1;
 function chooseTarget(m,active){
  const a=rand(0,Math.PI*2),d=rand(Math.min(W,H)*(active?.42:.34),Math.min(W,H)*(active?1.15:.9));
  m.tx=clamp(m.x+Math.cos(a)*d,65,W-65);m.ty=clamp(m.y+Math.sin(a)*d,75,H-75);
  m.turn=rand(active?.35:.7,active?1.25:2.1);
 }
 function updateMouse(m,dt,multiplier,active){
  m.lastMoved=false;
  m.turn-=dt;if(m.turn<=0)chooseTarget(m,active);
  m.wait-=dt;if(m.wait>0)return;
  const dx=m.tx-m.x,dy=m.ty-m.y,d=Math.hypot(dx,dy),v=(active?205:175)+ (active?100:65)*Math.sin(m.step*(active?2.8:1.7));
  if(d>5){m.lastMoved=true;const k=Math.min(1,dt*v*multiplier/Math.max(d,1));m.x+=dx*k;m.y+=dy*k;
   const desired=Math.atan2(dy,dx)+Math.PI/2;let delta=(desired-m.angle+Math.PI*3)%(Math.PI*2)-Math.PI;
   m.angle+=delta*Math.min(1,dt*(active?11:8)*multiplier);m.step+=dt*(active?2.2:1);
  }else{m.wait=rand(active?.08:.2,active?.35:.7);chooseTarget(m,active);}
 }
 function drawMouse(ctx,m,tint){
  if(!mouseImg.complete||!mouseImg.naturalWidth)return;
  ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.angle);
  if(tint)ctx.filter='hue-rotate(145deg) saturate(1.55)';
  const h=205,w=h*mouseImg.width/mouseImg.height;ctx.drawImage(mouseImg,-w*.5,-h*.5,w,h);ctx.restore();
 }
 function startSecond(){
  second.x=rand(W*.25,W*.75);second.y=rand(H*.25,H*.75);second.tx=second.x;second.ty=second.y;second.angle=rand(0,Math.PI*2);
  secondVisibleFor=rand(60,120);secondLife=0;secondSpeed=1.35+(120-secondVisibleFor)/120*.9;T._secondSqueakTimer=rand(5/1.3,8/1.3);
  secondState='visible';
 }
 const T={id:'moving-mouse',name:'Двигающаяся мышь',description:'Фотореалистичная мышь с видом сверху активно бегает по сырному фону; иногда появляется вторая, более быстрая мышь другого окраса.',
  init(){first=makeMouse(W*.28,H*.52);chooseTarget(first,true);second=makeMouse(W*.72,H*.48);secondState='waiting';secondTimer=rand(30,60);secondLife=0;secondExit=0;T._firstSqueakTimer=rand(5,8);T._secondSqueakTimer=rand(5/1.3,8/1.3);},
  update(dt){
   updateMouse(first,dt,2.6,true);

   if(secondState==='waiting'){secondTimer-=dt;if(secondTimer<=0)startSecond();}
   else if(secondState==='visible'){
    secondLife+=dt;updateMouse(second,dt,secondSpeed*2.4,true);
    if(secondLife>=secondVisibleFor){secondState='leaving';secondExit=0;}
   }else if(secondState==='leaving'){
    secondExit+=dt;const dx=second.x-W*.5,dy=second.y-H*.5,d=Math.hypot(dx,dy)||1;
    second.x+=dx/d*dt*700;second.y+=dy/d*dt*700;
    if(second.x<-130||second.x>W+130||second.y<-150||second.y>H+150){secondState='waiting';secondTimer=rand(5,30);}
   }
  },
  draw(ctx){
   ctx.fillStyle='#e7a83e';ctx.fillRect(0,0,W,H);
   const grad=ctx.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#ffd36a');grad.addColorStop(.55,'#f5b843');grad.addColorStop(1,'#dc8c25');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
   for(let i=0;i<34;i++){const xx=(i*193+71)%W,yy=(i*317+29)%H,r=18+(i%5)*13;ctx.fillStyle='rgba(166,94,20,.10)';ctx.beginPath();ctx.ellipse(xx,yy,r,r*.72,0,0,Math.PI*2);ctx.fill();}
   for(let i=0;i<70;i++){const xx=(i*149+53)%W,yy=(i*251+17)%H,r=7+(i%6)*3;ctx.fillStyle='rgba(151,83,18,.18)';ctx.beginPath();ctx.ellipse(xx,yy,r,r*.72,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(255,229,155,.22)';ctx.beginPath();ctx.ellipse(xx-r*.2,yy-r*.2,r*.48,r*.28,0,0,Math.PI*2);ctx.fill();}
   drawMouse(ctx,first,false);
   if(secondState==='visible'||secondState==='leaving')drawMouse(ctx,second,true);
  },
  audio:{start(){T._firstSqueakTimer=rand(5,8);T._secondSqueakTimer=rand(5/1.3,8/1.3);},update(dt,env,A){
   if(!A.ctx||!A.bus)return;
   const c=A.ctx,now=c.currentTime;
   function squeak(variant){
    const peak=rand(.1,1)*.085;
    const shapes=[[[1450,980,.105]],[[1120,1580,.075],[1580,1180,.065]],[[1760,1120,.13]],[[1320,900,.07],[1040,1380,.09]]];
    const shape=shapes[variant],offsetBase=0;
    let offset=offsetBase;
    for(const [f0,f1,dur] of shape){
     const o=c.createOscillator(),g=c.createGain(),tone=c.createBiquadFilter();
     o.type=variant===2?'triangle':'sine';tone.type='lowpass';tone.frequency.setValueAtTime(variant===2?2600:3400,now+offset);
     o.frequency.setValueAtTime(f0*rand(.94,1.06),now+offset);o.frequency.exponentialRampToValueAtTime(f1*rand(.94,1.06),now+offset+dur);
     g.gain.setValueAtTime(.0001,now+offset);g.gain.exponentialRampToValueAtTime(peak,now+offset+.012);g.gain.exponentialRampToValueAtTime(.0001,now+offset+dur+.025);
     o.connect(tone);tone.connect(g);g.connect(A.bus);o.start(now+offset);o.stop(now+offset+dur+.03);offset+=dur*.72;
    }
   }
   T._firstSqueakTimer-=dt;
   if(first.lastMoved&&T._firstSqueakTimer<=0){squeak(Math.floor(Math.random()*4));T._firstSqueakTimer=rand(5,8);}
   T._secondSqueakTimer-=dt;
   if(secondState==='visible'&&second.lastMoved&&T._secondSqueakTimer<=0){squeak(Math.floor(Math.random()*4));T._secondSqueakTimer=rand(5/1.3,8/1.3);}
  }}
 };LW.registerTheme(T);
})();
