/* LiveWall: continuously re-energized bouncing ball with random omnidirectional kicks. */
(function(){
 const W=LW.W,H=LW.H,rand=(a,b)=>a+Math.random()*(b-a);
 let x=480,y=240,vx=250,vy=20,r=48,rot=0,trail=[],bounce=0,rest=0,impulse=0,bellHits=[],slowTime=0,bellVolume=1,lastBellTime=-10,recentBellTimes=[],quietUntilKick=false,recoverBellVolume=false;
 const referenceSpeed=760;
 const kickThreshold=referenceSpeed*0.10;
 let grounded=false,lastDirection=1,simTime=0,rotationSamples=[],textureFade=0,rotationRate=0;
 function kick(){
  // Каждый автоматический импульс начинается снизу и направлен вверх
  // по горизонтали в ту же сторону, в которую мяч двигался перед остановкой.
  x=Math.max(r,Math.min(W-r,x));
  y=H-r-1;
  const direction=lastDirection>=0?1:-1;
  // Фиксированный диагональный угол не позволяет импульсу стать вертикальным,
  // даже если мяч остановился почти у боковой стены.
  const horizontalRatio=.58,verticalRatio=Math.sqrt(1-horizontalRatio*horizontalRatio);
  const dx=direction*horizontalRatio,dy=-verticalRatio;
  const power=rand(.10,1);
  const gravity=700;
  const maxSpeed=Math.max(625,Math.sqrt(2*gravity*H)*.72/verticalRatio);
  // Даже минимальный импульс должен доставить мяч от нижней точки почти
  // до верхней границы экрана, а не просто приподнять его на пару корпусов.
  const requiredVerticalSpeed=Math.sqrt(2*gravity*Math.max(0,H-2*r-2));
  const minimumTotalSpeed=requiredVerticalSpeed/verticalRatio;
  const speed=Math.max(maxSpeed*power,minimumTotalSpeed);
  vx=dx*speed;
  vy=dy*speed;
  grounded=false;
  // Новый толчок снимает тихий режим колокольчика.
  quietUntilKick=false;recoverBellVolume=true;recentBellTimes.length=0;bellVolume=Math.max(.05,Math.min(1,bellVolume));
 }

 const T={
 id:'bell-ball',name:'Прыгающий мячик с колокольчиком',description:'Оранжевый мяч с колокольчиком внутри подпрыгивает, сталкивается со стенами и получает случайные толчки.',
 init(){x=W*.42;y=H*.28;vx=260;vy=40;r=48;rot=0;trail=[];bounce=0;rest=0;impulse=0;bellHits=[];slowTime=0;bellVolume=1;lastBellTime=-10;recentBellTimes=[];quietUntilKick=false;recoverBellVolume=false;grounded=false;lastDirection=1;simTime=0;rotationSamples=[];textureFade=0;rotationRate=0;},
 update(dt){
  // Semi-fixed substeps keep collisions stable even when the frame rate fluctuates.
  const gravity=700,sub=Math.max(2,Math.ceil(dt*120)),step=dt/sub;
  let frameRotation=0;
  for(let i=0;i<sub;i++){
   vy+=gravity*step;x+=vx*step;y+=vy*step;const rotationStep=vx*step/r;rot+=rotationStep;frameRotation+=Math.abs(rotationStep);
   if(Math.abs(vx)>20)lastDirection=vx>0?1:-1;
   let hit=false;
   if(x-r<0){x=r;vx=Math.abs(vx)*.94;hit=true;}
   if(x+r>W){x=W-r;vx=-Math.abs(vx)*.94;hit=true;}
   if(y-r<0){y=r;vy=Math.abs(vy)*.90;hit=true;}
   if(y+r>H){
    y=H-r;
    // Damped bounce, but never let the ball get stuck in a dead floor-contact state.
    vy=-Math.abs(vy)*.88;
    vx*=.985;grounded=true;hit=true;
   } else grounded=false;
   if(hit){bellHits.push(Math.min(1,Math.max(.12,(Math.abs(vx)+Math.abs(vy))/1150)));if(bellHits.length>12)bellHits.shift();bounce++;rest=0;}
  }
  // Оцениваем число полных оборотов за скользящую секунду.
  simTime+=dt;rotationSamples.push({time:simTime,angle:frameRotation});
  while(rotationSamples.length&&simTime-rotationSamples[0].time>1)rotationSamples.shift();
  const rotatedRadians=rotationSamples.reduce((sum,item)=>sum+item.angle,0);
  rotationRate=rotatedRadians/(Math.PI*2);
  const targetTextureFade=rotationRate>5?1:0;
  const fadeRate=targetTextureFade>textureFade?5:2.5;
  textureFade+=(targetTextureFade-textureFade)*(1-Math.exp(-fadeRate*dt));
  if(Math.abs(targetTextureFade-textureFade)<.002)textureFade=targetTextureFade;
  // Speed watchdog: once speed falls below 10%, it is eased down smoothly
  // for 0.7 seconds before the next impulse. It is independent of floor contact.
  const speed=Math.hypot(vx,vy);
  if(speed<kickThreshold){
   slowTime+=dt;
   // Плавно гасим остаточную скорость в течение 0.7 с, без резкого обнуления.
   const damping=Math.exp(-dt*1.8);vx*=damping;vy*=damping;
   if(slowTime>=.7){kick();slowTime=0;}
  }else{slowTime=0;
  }
   // Автоматический толчок не считается столкновением: звон звучит именно при ударах о границы.
  trail.push([x,y]);if(trail.length>10)trail.shift();
 },
 draw(ctx,env,t){
  const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#d9f0f2');bg.addColorStop(.55,'#b6dce8');bg.addColorStop(1,'#e6e2c7');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  // мягкие световые пятна и клетка-арена
  for(let i=0;i<9;i++){ctx.fillStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.arc((i*223+90)%W,(i*137+65)%H,65+i%3*22,0,Math.PI*2);ctx.fill();}
  ctx.strokeStyle='rgba(42,85,103,.12)';ctx.lineWidth=2;for(let xx=0;xx<=W;xx+=80){ctx.beginPath();ctx.moveTo(xx,0);ctx.lineTo(xx,H);ctx.stroke();}for(let yy=0;yy<=H;yy+=80){ctx.beginPath();ctx.moveTo(0,yy);ctx.lineTo(W,yy);ctx.stroke();}
  // след движения
  for(let i=0;i<trail.length;i++){const q=trail[i],a=(i+1)/trail.length*.09;ctx.fillStyle=`rgba(255,120,25,${a})`;ctx.beginPath();ctx.arc(q[0],q[1],r*(.22+.5*(i+1)/trail.length),0,Math.PI*2);ctx.fill();}
  // тень под мячом
  const floorY=H-18,shadow=1-Math.min(1,(floorY-(y+r))/500);ctx.fillStyle=`rgba(30,48,54,${.10+.17*shadow})`;ctx.beginPath();ctx.ellipse(x,floorY-4,r*(.8+.4*shadow),10+shadow*8,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.translate(x,y);ctx.rotate(rot);
  const g=ctx.createRadialGradient(-r*.38,-r*.42,4,0,0,r*1.2);g.addColorStop(0,'#ffe29a');g.addColorStop(.28,'#ff9b25');g.addColorStop(.72,'#ed5b12');g.addColorStop(1,'#a92d0b');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
  // Мелкая резиновая зернистость и характерные каналы баскетбольного мяча.
  ctx.save();ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip();
  ctx.globalAlpha=1-textureFade;
  for(let yy=-r;yy<=r;yy+=5){for(let xx=-r;xx<=r;xx+=5){const d=xx*xx+yy*yy;if(d<r*r){const n=((Math.abs(xx*17+yy*31)%11)/10);ctx.fillStyle=n>.5?'rgba(92,31,8,.25)':'rgba(255,210,135,.22)';ctx.beginPath();ctx.arc(xx+(yy%10?2:0),yy,0.8+n*.45,0,Math.PI*2);ctx.fill();}}}
  ctx.strokeStyle='rgba(67,27,12,.88)';ctx.lineWidth=3.5;ctx.beginPath();ctx.arc(0,0,r*.76,-1.18,1.18);ctx.stroke();ctx.beginPath();ctx.arc(0,0,r*.76,Math.PI-1.18,Math.PI+1.18);ctx.stroke();ctx.beginPath();ctx.moveTo(-r*.96,0);ctx.bezierCurveTo(-r*.38,-r*.23,r*.38,-r*.23,r*.96,0);ctx.moveTo(-r*.96,0);ctx.bezierCurveTo(-r*.38,r*.23,r*.38,r*.23,r*.96,0);ctx.stroke();
  ctx.globalAlpha=1;ctx.restore();
  if(textureFade>0){ctx.globalAlpha=textureFade;ctx.fillStyle='#ed7620';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
  // Красная внешняя обводка остаётся видимой даже при временном исчезновении текстуры.
  ctx.strokeStyle='#d71920';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,r-1,0,Math.PI*2);ctx.stroke();
  // металлический колокольчик внутри
  ctx.fillStyle='#f6d76b';ctx.strokeStyle='#8b641d';ctx.lineWidth=3;ctx.beginPath();ctx.arc(4,2,15,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#fff0a5';ctx.beginPath();ctx.arc(-1,-3,5,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#704a18';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-8,15);ctx.lineTo(16,15);ctx.stroke();
  ctx.restore();
  // блик
  ctx.fillStyle='rgba(255,255,255,.42)';ctx.beginPath();ctx.ellipse(x-r*.34,y-r*.42,10,18,-.6,0,Math.PI*2);ctx.fill();
 },
 audio:{
  start(){bellHits=[];bellVolume=1;lastBellTime=-10;recentBellTimes=[];quietUntilKick=false;recoverBellVolume=false;},
  update(dt,env,A){
   if(!A.ctx||!A.bus)return;
   const c=A.ctx;
   // Строгий скользящий лимит: не более трёх реально воспроизведённых ударов за любую секунду.
   while(bellHits.length){
    const strength=bellHits.shift(),now=c.currentTime;
    recentBellTimes=recentBellTimes.filter(t=>now-t<1);
    if(recentBellTimes.length>=3){
     // Четвёртый удар за скользящую секунду включает тихий режим до следующего импульса.
     quietUntilKick=true;recoverBellVolume=false;bellVolume=.05;
     continue;
    }
    recentBellTimes.push(now);lastBellTime=now;
    const volume=quietUntilKick?.05:bellVolume;
    // Каждый удар — двухнотный колокольный звон; интервалы и высоты нот меняются.
    const notePool=[880,988,1047,1175,1319,1397,1568,1760];
    const root=notePool[Math.floor(Math.random()*notePool.length)];
    const secondRoot=root*[1.25,1.333,1.5,1.6][Math.floor(Math.random()*4)];
    const base=(.018+.035*strength)*volume;
    [root,secondRoot].forEach((note,n)=>{
     const partials=[[1,.76,.48],[2.756,.34,.39],[5.404,.17,.31],[8.933,.07,.24]];
     partials.forEach(([ratio,level,decay],i)=>{
      const osc=c.createOscillator(),gain=c.createGain();osc.type='sine';
      osc.frequency.setValueAtTime(note*ratio*(1+(Math.random()-.5)*.009),now+n*.012);
      gain.gain.setValueAtTime(.0001,now+n*.012);
      gain.gain.exponentialRampToValueAtTime(base*level/(n?1.35:1),now+n*.012+.009+i*.002);
      gain.gain.exponentialRampToValueAtTime(.0001,now+decay+n*.012);
      osc.connect(gain);gain.connect(A.bus);osc.start(now+n*.012);osc.stop(now+decay+n*.012+.02);
     });
    });
    const clapper=c.createOscillator(),cg=c.createGain();clapper.type='triangle';
    clapper.frequency.setValueAtTime(root*.42,now);clapper.frequency.exponentialRampToValueAtTime(root*.24,now+.075);
    cg.gain.setValueAtTime(.0001,now);cg.gain.exponentialRampToValueAtTime(base*.12,now+.007);cg.gain.exponentialRampToValueAtTime(.0001,now+.09);
    clapper.connect(cg);cg.connect(A.bus);clapper.start(now);clapper.stop(now+.1);
   }
   // Тихий режим фиксируется на 5% до следующего импульса.
   // После kick() плавно восстанавливаем громкость независимо от старых отметок частоты.
   if(quietUntilKick){bellVolume=.05;recoverBellVolume=false;}
   else if(recoverBellVolume){
    bellVolume=Math.min(1,bellVolume+(1-bellVolume)*(1-Math.exp(-dt*2.2)));
    if(bellVolume>=.999){bellVolume=1;recoverBellVolume=false;}
   }
  }
 }
 };LW.registerTheme(T);
})();
