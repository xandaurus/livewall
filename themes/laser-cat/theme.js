/* LiveWall: лазер с плавной пространственной траекторией X/Y/Z. */
(function(){
 const U=LW.util,W=LW.W,H=LW.H,rand=(a,b)=>a+Math.random()*(b-a);
 let p={x:W*.5,y:H*.5,z:0},target={x:W*.5,y:H*.5,z:0},vel={x:0,y:0,z:0};
 let change=0,speed=1,minute=0,cat=null,catWait=8,catT=0,catSide=0;
 const mouseImg=new Image();mouseImg.src='themes/moving-mouse/mouse.png';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function targetPoint(){
   // Случайное направление на сфере: все три координаты меняются одновременно.
   const az=rand(0,Math.PI*2),el=rand(-Math.PI*.43,Math.PI*.43);
   const d=rand(Math.min(W,H)*1.008,Math.min(W,H)*3.312);
   target={x:clamp(p.x+Math.cos(el)*Math.cos(az)*d,55,W-55),
           y:clamp(p.y+Math.cos(el)*Math.sin(az)*d,55,H-55),
           z:clamp(p.z+Math.sin(el)*d/Math.min(W,H),-1.35,1.35)};
   change=rand(1.4,2.9)*2;
 }
 function drawMouse(ctx,cx,cy,scale,alpha){
   if(!mouseImg.complete||!mouseImg.naturalWidth)return;
   const w=190*scale,h=w*mouseImg.height/mouseImg.width;
   // Top-down sprite: nose points from the chosen corner toward screen centre.
   const dx=W*.5-cx,dy=H*.5-cy,angle=Math.atan2(dy,dx)+Math.PI/2;
   ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();ctx.globalAlpha=alpha;ctx.translate(cx,cy);ctx.rotate(angle);
   ctx.drawImage(mouseImg,-w*.5,-h*.5,w,h);ctx.restore();
 }
 const T={
  id:'laser-cat',name:'Двигающийся лазер',description:'Красная точка плавно перемещается по трёхмерной траектории; иногда из-за края выглядывает реалистичная мышка.',
  init(){p={x:W*.5,y:H*.5,z:0};vel={x:0,y:0,z:0};targetPoint();speed=1;minute=0;cat=null;catWait=rand(6,14);},
  update(dt){
   minute+=dt;if(minute>=60){minute=0;speed=rand(.65,1.65);}
   change-=dt;if(change<=0)targetPoint();
   // Пружинное движение с инерцией вместо прямого перемещения по одной оси.
   const stiffness=(2.7+speed*1.5)*1.3,damping=Math.exp(-2.5*dt);
   for(const axis of ['x','y','z']){
    const accel=(target[axis]-p[axis])*stiffness;
    vel[axis]=(vel[axis]+accel*dt)*damping;
    p[axis]+=vel[axis]*dt*.5;
   }
   // Не позволяем инерции уводить лазерную точку за видимую область.
   const edge=8;
   if(p.x<edge){p.x=edge;vel.x=Math.max(0,vel.x);}
   else if(p.x>W-edge){p.x=W-edge;vel.x=Math.min(0,vel.x);}
   if(p.y<edge){p.y=edge;vel.y=Math.max(0,vel.y);}
   else if(p.y>H-edge){p.y=H-edge;vel.y=Math.min(0,vel.y);}
   const dist=Math.hypot(target.x-p.x,target.y-p.y,(target.z-p.z)*Math.min(W,H));
   if(dist<Math.min(W,H)*.12)targetPoint();
   catWait-=dt;
   if(!cat&&catWait<=0){
    catSide=Math.floor(rand(0,4));
    // The mouse moves almost completely into the frame (about 99% visible).
    const corners=[{x:0,y:0},{x:W,y:0},{x:0,y:H},{x:W,y:H}];
    const c=corners[catSide],ux=(W*.5-c.x),uy=(H*.5-c.y),ul=Math.hypot(ux,uy)||1;
    const nx=ux/ul,ny=uy/ul,mouseH=190*.9*mouseImg.height/mouseImg.width;
    const peekOffset=mouseH*.67,outOffset=mouseH*.92;
    cat={x:c.x-nx*outOffset,y:c.y-ny*outOffset,homeX:c.x-nx*peekOffset,homeY:c.y-ny*peekOffset,
         outsideX:c.x-nx*outOffset,outsideY:c.y-ny*outOffset,phase:'enter'};
    catT=rand(2.2,3.8);catWait=rand(18,38);T._catBeep=.04;
   }
   if(cat){
    catT-=dt;
    const entering=cat.phase==='enter';
    const targetX=entering?cat.homeX:cat.outsideX;
    const targetY=entering?cat.homeY:cat.outsideY;
    const dx=targetX-cat.x,dy=targetY-cat.y,d=Math.hypot(dx,dy)||1,step=Math.min(1,dt*2.4);
    cat.x+=dx*step;cat.y+=dy*step;
    if(catT<=0&&entering){cat.phase='leave';catT=1.7;}
    else if(catT<=0&&!entering){cat=null;catWait=rand(18,38);}
   }
  },
  draw(ctx){
   ctx.fillStyle='#020204';ctx.fillRect(0,0,W,H);
   // Z задаёт перспективный масштаб и интенсивность свечения.
   const perspective=1/(1+p.z*.24),x=clamp(W*.5+(p.x-W*.5)*perspective,4,W-4),y=clamp(H*.5+(p.y-H*.5)*perspective,4,H-4);
   // Узкая яркая точка с едва заметным ореолом — как у лазерной указки.
   const radius=clamp(9*perspective,6,12),core=clamp(3.5*perspective,2.5,4);
   const g=ctx.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba(255,35,35,.22)');g.addColorStop(.35,'rgba(255,0,0,.10)');g.addColorStop(1,'rgba(255,0,0,0)');
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ff1717';ctx.beginPath();ctx.arc(x,y,core,0,Math.PI*2);ctx.fill();
   if(cat)drawMouse(ctx,cat.x,cat.y,.9,1);
  },
  audio:{start(A){this.last=0;},update(dt,env,A){if(!A.ctx||!A.bus)return;const now=A.ctx.currentTime;if(T._catBeep>0){T._catBeep-=dt;if(T._catBeep<=0){const o=A.ctx.createOscillator(),g=A.ctx.createGain();o.type='sine';o.frequency.setValueAtTime(950,now);o.frequency.exponentialRampToValueAtTime(620,now+.09);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.12,now+.015);g.gain.exponentialRampToValueAtTime(.0001,now+.12);o.connect(g);g.connect(A.bus);o.start();o.stop(now+.13);}}}}
 };
 LW.registerTheme(T);
})();
