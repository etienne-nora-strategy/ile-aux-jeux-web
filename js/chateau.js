/* Le château de sable : hold a finger on the beach to pile up sand and build a wall
   before each wave arrives. Waves flatten low sand; a wall taller than the wave stops it.
   Several fingers work at once, so two children can build together.
   Look: a painted beach diorama seen from the side. The far view is the hand-painted island
   backdrop (img/fond_ile.jpg); in front of it the ground is a cut slab of sand (lit top, layered
   wet face), the sand you pile is darker wet sand shaded by its slope, and the wave is a painted
   curl with foam, spray and a wet stain it leaves behind. Static layers are cached. */
Ile.register({id:'chateau',title:'Le château de sable',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#9fe0f5"/><circle cx="34" cy="26" r="14" fill="#ffd95a"/><path d="M0 96h200v34H0z" fill="#f2d595"/><path d="M70 96V58h10v-8h8v8h8v-8h8v8h8v-8h8v8h10v38z" fill="#e9c46a"/><path d="M96 96V78a8 8 0 0116 0v18z" fill="#b98b3e"/><path d="M104 50V26" stroke="#7a5a2b" stroke-width="3"/><path d="M104 26l18 6-18 6z" fill="#e63946"/><path d="M0 100q20-34 48-8q-18 2-22 18H0z" fill="#1fb5c9"/><path d="M40 90q8-2 10 4" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,C=api.canvas(),g=C.ctx,grand=api.level==='grand';
  var N=70,h=new Float32Array(N),wet=new Float32Array(N),HI=Math.floor(N*.84);   // HI = column of the crab's house
  var TOTAL=5,waveNo=0,held=0,PAUSE=grand?6:8,timer=PAUSE+2,wave=null,touches={},parts=[],splash=0,built=false,done=false,pour=0;
  var crab={jump:0,vy:0,sq:0};          // the crab's hop (height offset, speed) and squash amount
  var bg=null,wetPat=null;              // cached background layer and wet-sand fill pattern
  // Fill patterns are cached: createPattern copies its source canvas on every call, which costs
  // a lot per frame (measured ~90 ms per full-screen fill in software rendering). finish() is
  // Ile.paint.finish (paper grain + warm vignette) with the pattern and gradient cached.
  var pats={},vig=null;
  /** The shared material pattern ('sand'|'sea'|'paper'|'grass') for this canvas, created once. */
  function pat(kind){return pats[kind]||(pats[kind]=P.pattern(g,kind));}
  /** Paper grain and warm vignette over the whole frame; call last. */
  function finish(W,H){
    g.save();g.globalAlpha=.10;g.globalCompositeOperation='multiply';g.fillStyle=pat('paper');g.fillRect(0,0,W,H);g.restore();
    if(!vig||vig.w!==W||vig.h!==H){var v=g.createRadialGradient(W/2,H*.45,Math.min(W,H)*.45,W/2,H*.5,Math.max(W,H)*.78);
      v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(90,50,20,.22)');vig={g:v,w:W,h:H};}
    g.fillStyle=vig.g;g.fillRect(0,0,W,H);
  }
  /** Top safe margin (px): where the shell's back button sits, which already follows env(safe-area-inset-top).
      Read once per screen size so canvas HUDs clear the notch on iPhones. */
  var safe={w:0,h:0,top:12};
  function safeTop(){if(safe.w!==C.w||safe.h!==C.h){var b=document.getElementById('retour');safe={w:C.w,h:C.h,top:b?Math.max(12,b.getBoundingClientRect().top):12};}return safe.top;}
  var fond=new Image();fond.src='img/fond_ile.jpg';   // hand-painted far backdrop (sky, volcano, sea)
  /** Layout of the beach for the current size: start of the dry beach, ground line, column width, max pile height. */
  function G(){var sx=C.w*.24;return{sx:sx,base:C.h*.72,cw:(C.w-sx)/N,maxH:C.h*.4};}

  api.on(C.cv,'pointerdown',function(e){touches[e.pointerId]={x:e.clientX,y:e.clientY};});
  api.on(C.cv,'pointermove',function(e){if(touches[e.pointerId]){touches[e.pointerId].x=e.clientX;touches[e.pointerId].y=e.clientY;}});
  /** A finger lifted or cancelled: stop pouring under it. */
  function up(e){delete touches[e.pointerId];}
  api.on(window,'pointerup',up);api.on(window,'pointercancel',up);
  api.say('Garde ton doigt sur le sable pour construire un mur. Protège le crabe des vagues!');

  /** Add one particle. kind: 'sand' (falls, lands on the pile), 'drop' (water, falls), 'star' (floats, fades), 'foam' (drifts). */
  function emit(kind,x,y,vx,vy,r,life,col){parts.push({k:kind,x:x,y:y,vx:vx,vy:vy,r:r,life:life,max:life,c:col});}
  /** A burst of little stars above x,y: the "well done" celebration. */
  function stars(x,y,n){for(var i=0;i<n;i++){var a=-Math.PI/2+U.rnd(-1.2,1.2),s=U.rnd(120,320);emit('star',x,y,Math.cos(a)*s,Math.sin(a)*s,U.rnd(6,12),U.rnd(.8,1.4),['#ffd75e','#ff9f6b','#fff3b0','#8fe3d6'][i%4]);}}
  /** A spray of water drops from x,y, thrown mostly upward with speed up to pow. */
  function spray(x,y,n,pow){for(var i=0;i<n;i++){var a=-Math.PI/2+U.rnd(-.9,.9),s=U.rnd(.4,1)*pow;emit('drop',x,y,Math.cos(a)*s,Math.sin(a)*s,U.rnd(3,7),U.rnd(.6,1.1),Math.random()<.5?'#ffffff':'#bff1f2');}}
  /** Make the crab hop: v is the upward speed, sq the stretch at take-off. */
  function hop(v,sq){crab.vy=-v;crab.sq=-sq;}

  function update(dt){
    var o=G(),i,k,j,id;
    // pour sand under every finger
    for(id in touches){
      var tc=touches[id];i=Math.floor((tc.x-o.sx)/o.cw);
      if(i<1||i>=HI-3)continue;
      for(k=-3;k<=3;k++){j=i+k;if(j<1||j>=HI-3)continue;h[j]=Math.min(o.maxH,h[j]+150*dt*Math.exp(-k*k/4));}
      built=true;
      if(Math.random()<.7)emit('sand',tc.x+U.rnd(-12,12),Math.min(tc.y,o.base-h[i]-30),U.rnd(-20,20),U.rnd(80,200),U.rnd(2,4),2,Math.random()<.5?'#d9a85c':'#b98a45');
      pour-=dt;if(pour<=0){pour=.09;api.noise(.06,U.rnd(1800,3200),.06);if(Math.random()<.4)api.tone(U.rnd(900,1300),0,.03,'triangle',.04);}
    }
    // sand slides when too steep
    var lim=o.cw*2.4;
    for(k=0;k<3;k++)for(i=0;i<HI-4;i++){var d=h[i]-h[i+1],m;if(d>lim){m=(d-lim)/2;h[i]-=m;h[i+1]+=m;}else if(d<-lim){m=(-d-lim)/2;h[i]+=m;h[i+1]-=m;}}
    // waves
    if(!wave&&!done){
      timer-=dt;
      if(timer<=0){waveNo++;wave={x:0,p:(grand?.13+.04*waveNo:.09+.02*waveNo)*C.h,v:C.w*.38,i:0,back:false};api.noise(1.8,520,.4);}
    }else if(wave&&!wave.back){
      wave.x+=wave.v*dt;var fi=Math.floor((wave.x-o.sx)/o.cw);
      while(wave.i<=fi&&wave.i<N){
        i=wave.i;
        if(i>=HI-3){wave.back=true;wave.hit=true;break;}
        if(h[i]>=wave.p){h[i]=Math.max(0,h[i]-wave.p*.4);h[i+1]=Math.max(0,h[i+1]-wave.p*.15);wave.back=true;wave.wall=i;break;}
        wave.p-=h[i]*.3+.5;h[i]*=.4;wet[i]=1;
        if(wave.p<8){wave.back=true;break;}
        wave.i++;
      }
      if(Math.random()<.5)emit('foam',wave.x+U.rnd(-6,10),o.base-10-wave.p*.8+U.rnd(-6,6),U.rnd(-30,40),U.rnd(-80,-20),U.rnd(3,6),U.rnd(.4,.7),'#ffffff');
      if(wave.back){
        if(wave.hit){splash=1;hop(330,.3);spray(o.sx+(HI+5.5)*o.cw,o.base-30,30,420);api.noise(.6,1600,.35);api.sfx.bad();api.say('Plouf! Le crabe est tout mouillé!');}
        else{
          held++;var wx=o.sx+((wave.wall!=null?wave.wall:wave.i)+.5)*o.cw,wy=o.base-wave.p;
          spray(wx,wy,22,380);api.noise(.45,1400,.3);
          api.after(250,function(){stars(wx,wy-30,16);api.sfx.good();});
          hop(400,.35);api.after(650,function(){hop(330,.3);});
          api.say(['Bravo! Le mur a tenu!','Super! La vague est arrêtée!','Bien joué!'][held%3]);}
      }
    }else if(wave){
      wave.x-=wave.v*.7*dt;
      if(wave.x<=o.sx*.6){wave=null;
        if(waveNo>=TOTAL){done=true;api.after(900,function(){api.win(held>=4?3:held>=2?2:1,held+' vagues arrêtées sur '+TOTAL);});}
        else timer=PAUSE;}
    }
    if(splash>0)splash=Math.max(0,splash-dt*.6);
    for(i=0;i<N;i++)if(wet[i]>0)wet[i]=Math.max(0,wet[i]-dt*.05);
    // the crab: gravity on its hop, a squash on landing that springs back to round
    crab.vy+=1500*dt;crab.jump=Math.min(0,crab.jump+crab.vy*dt);if(crab.jump===0){if(crab.vy>300)crab.sq=.22;crab.vy=0;}
    crab.sq+=(0-crab.sq)*Math.min(1,dt*10);
    // particles
    for(i=parts.length-1;i>=0;i--){var p=parts[i];p.life-=dt;
      if(p.k==='star'){p.vy+=200*dt;p.vx*=.97;}else if(p.k==='foam')p.vy+=120*dt;else p.vy+=900*dt;
      p.x+=p.vx*dt;p.y+=p.vy*dt;
      if(p.k==='sand'){j=Math.floor((p.x-o.sx)/o.cw);if(p.y>o.base-(h[j]||0))p.life=0;}
      if(p.life<=0)parts.splice(i,1);}
  }

  /** Build (once per size, again when the backdrop finishes loading) the static layer: the painted
      backdrop (or a painted sky until it loads), and the ground slab with its layered cut face,
      pebbles and shells. */
  function buildBg(){
    var o=G(),W=C.w,H=C.h,d=Math.min(devicePixelRatio||1,2),c=document.createElement('canvas');c.width=W*d;c.height=H*d;
    var x=c.getContext('2d'),i;x.scale(d,d);
    var hz=o.base-H*.1;
    if(fond.naturalWidth){
      // cover-fit so the painting's horizon (44% down) sits on our horizon; keep the volcano in view
      var s=Math.max(W/fond.naturalWidth,hz/(fond.naturalHeight*.44)),iw=fond.naturalWidth*s,ih=fond.naturalHeight*s;
      var ox=Math.min(0,Math.max(W-iw,W*.42-iw*.36));
      x.drawImage(fond,ox,hz-ih*.44,iw,ih);
      x.fillStyle='rgba(255,236,200,.12)';x.fillRect(0,0,W,o.base);      // warm haze: pushes it back behind the play layer
    }else{
      P.sky(x,W,H,{horizon:hz,sun:[W*.84,H*.17]});
      var sg=x.createLinearGradient(0,hz,0,o.base);sg.addColorStop(0,'#7fd6e6');sg.addColorStop(1,'#2bb3c9');x.fillStyle=sg;x.fillRect(0,hz,W,o.base-hz+2);
    }
    // ground slab: lit top band, then the cut face with darker wet layers
    var top=o.base,face=o.base+H*.06;
    x.beginPath();x.moveTo(0,top+26);x.lineTo(o.sx,top);x.lineTo(W,top);x.lineTo(W,H);x.lineTo(0,H);x.closePath();
    x.fillStyle=P.pattern(x,'sand');x.fill();
    var fg=x.createLinearGradient(0,top-4,0,top+12);fg.addColorStop(0,'rgba(80,50,20,.25)');fg.addColorStop(1,'rgba(80,50,20,0)');x.fillStyle=fg;x.fillRect(o.sx,top,W-o.sx,12);
    x.fillStyle='rgba(255,247,220,.7)';x.fillRect(0,face-1,W,2);
    var layers=['rgba(150,100,45,.18)','rgba(120,80,35,.22)','rgba(95,62,28,.28)','rgba(80,50,22,.34)'];
    for(i=0;i<layers.length;i++){var ly=face+(H-face)*i/layers.length;x.fillStyle=layers[i];x.beginPath();x.moveTo(0,ly+4);
      for(var lx=0;lx<=W;lx+=W/12)x.lineTo(lx,ly+Math.sin(lx*.013+i*2)*5);x.lineTo(W,H);x.lineTo(0,H);x.closePath();x.fill();}
    // pebbles and shells in the face (seeded, so they never move)
    var r=(function(s){return function(){s=(s*16807)%2147483647;return (s-1)/2147483646;};})(42);
    for(i=0;i<26;i++){var px=r()*W,py=face+10+r()*(H-face-16),pr=2+r()*5;
      x.fillStyle=r()<.5?'rgba(120,95,70,.55)':'rgba(240,225,200,.7)';x.beginPath();x.ellipse(px,py,pr*1.3,pr,r()*3,0,7);x.fill();}
    for(i=0;i<5;i++)shell(x,W*(.3+i*.13)+r()*30,face+(H-face)*(.25+r()*.6),8+r()*6,r()*6);
    return c;
  }
  /** A small painted scallop shell on context x, centered at cx,cy, size s, rotated rot. */
  function shell(x,cx,cy,s,rot){
    x.save();x.translate(cx,cy);x.rotate(rot);
    var gr=x.createLinearGradient(0,-s,0,s);gr.addColorStop(0,'#fff1e0');gr.addColorStop(1,'#f2a38a');x.fillStyle=gr;
    x.beginPath();x.moveTo(0,s*.7);x.arc(0,0,s,Math.PI*1.05,Math.PI*1.95);x.closePath();x.fill();
    x.strokeStyle='rgba(170,90,70,.5)';x.lineWidth=1;for(var k=-2;k<=2;k++){x.beginPath();x.moveTo(0,s*.7);x.lineTo(Math.sin(k*.5)*s,-Math.cos(k*.5)*s*.95);x.stroke();}
    x.restore();
  }
  /** The wet-sand fill for sand the child piles up: the shared sand tile, darkened and warmed. */
  function wetPattern(){
    var t=P.tile('sand'),c=document.createElement('canvas');c.width=t.width;c.height=t.height;var x=c.getContext('2d');
    x.drawImage(t,0,0);x.globalCompositeOperation='multiply';x.fillStyle='#d8b07a';x.fillRect(0,0,c.width,c.height);
    return g.createPattern(c,'repeat');
  }

  /** Trace the outline of the sand pile (and the flat beach between piles) as the current path. */
  function pilePath(o){
    g.beginPath();g.moveTo(o.sx,o.base);
    for(var i=0;i<N;i++)g.lineTo(o.sx+(i+.5)*o.cw,o.base-h[i]);
    g.lineTo(C.w,o.base);g.closePath();
  }
  /** Draw the built sand: wet texture, light by slope (sun on the right), sculpted ridges, rim light,
      turrets on tall peaks, the flag on the tallest, and the wet stain the waves leave. */
  function drawPile(o,t){
    var i,x;
    g.save();pilePath(o);g.fillStyle=wetPat;g.fill();g.clip();
    // light by slope as one smooth horizontal gradient (one stop per column, no seams)
    var lit=g.createLinearGradient(o.sx,0,o.sx+N*o.cw,0);
    for(i=0;i<N;i++){var s=(h[Math.max(0,i-1)]-h[Math.min(N-1,i+1)])/(2*o.cw),a=Math.max(-1,Math.min(1,s*.7));
      lit.addColorStop((i+.5)/N,a>0?'rgba(255,238,200,'+(a*.38)+')':'rgba(90,52,22,'+(-a*.4)+')');}
    g.fillStyle=lit;g.fillRect(o.sx,o.base-o.maxH-4,N*o.cw,o.maxH+4);
    // sculpted ridges: two soft lines that follow the profile, like the marks of a mould
    g.strokeStyle='rgba(110,70,30,.18)';g.lineWidth=2;
    [.35,.68].forEach(function(f){g.beginPath();for(var k=0;k<N;k++){var xx=o.sx+(k+.5)*o.cw,yy=o.base-h[k]*(1-f);if(k)g.lineTo(xx,yy);else g.moveTo(xx,yy);}g.stroke();});
    var vg=g.createLinearGradient(0,o.base-o.maxH,0,o.base);vg.addColorStop(0,'rgba(255,250,230,.18)');vg.addColorStop(.7,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(70,40,15,.25)');
    g.fillStyle=vg;g.fillRect(o.sx,o.base-o.maxH,C.w-o.sx,o.maxH);
    g.restore();
    // wet stain from the waves (on piles and the flat beach)
    var wg=g.createLinearGradient(o.sx,0,o.sx+N*o.cw,0);
    for(i=0;i<N;i++)wg.addColorStop((i+.5)/N,'rgba(120,78,35,'+(wet[i]*.3)+')');
    g.beginPath();g.moveTo(o.sx,o.base+5);for(i=0;i<N;i++)g.lineTo(o.sx+(i+.5)*o.cw,o.base-h[i]);g.lineTo(C.w,o.base+5);g.closePath();g.fillStyle=wg;g.fill();
    // rim light along the top
    g.strokeStyle='rgba(255,246,220,.85)';g.lineWidth=2;g.lineJoin='round';g.beginPath();
    for(i=0;i<N;i++){x=o.sx+(i+.5)*o.cw;if(i)g.lineTo(x,o.base-h[i]-1);else g.moveTo(x,o.base-h[i]-1);}g.stroke();
    // turrets on every tall peak, flag on the tallest
    var mi=0;for(i=1;i<HI-3;i++)if(h[i]>h[mi])mi=i;
    for(i=2;i<HI-4;i++)if(h[i]>o.maxH*.3&&h[i]>=h[i-1]&&h[i]>h[i+1]&&h[i]>=h[i-2]&&h[i]>h[i+2])turret(o.sx+(i+.5)*o.cw,o.base-h[i],o.cw*4.2);
    if(h[mi]>36){x=o.sx+(mi+.5)*o.cw;var ty=o.base-h[mi]-(h[mi]>o.maxH*.3?o.cw*2.2:0);
      g.strokeStyle='#6b4a22';g.lineWidth=3;g.beginPath();g.moveTo(x,ty);g.lineTo(x,ty-38);g.stroke();
      var fl=Math.sin(t*6)*3;g.fillStyle='#ef5a4c';g.beginPath();g.moveTo(x,ty-38);g.quadraticCurveTo(x+12,ty-36+fl,x+24,ty-31+fl);g.quadraticCurveTo(x+12,ty-27-fl,x,ty-24);g.fill();
      g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.moveTo(x,ty-38);g.quadraticCurveTo(x+10,ty-36+fl,x+18,ty-33+fl);g.lineTo(x,ty-33);g.fill();}
  }
  /** A small crenellated turret cap of width w on a sand peak at (x, top). */
  function turret(x,top,w){
    var hh=w*.55,y=top-hh*.45;
    g.beginPath();g.moveTo(x-w/2,top+4);g.lineTo(x-w/2,y-hh*.35);
    for(var k=0;k<3;k++){var mx=x-w/2+k*w*.4;g.lineTo(mx+w*.2,y-hh*.35);g.lineTo(mx+w*.2,y);g.lineTo(mx+w*.4,y);g.lineTo(mx+w*.4,y-hh*.35);}
    g.lineTo(x+w/2,y-hh*.35);g.lineTo(x+w/2,top+4);g.closePath();
    g.fillStyle=wetPat;g.fill();
    var sh=g.createLinearGradient(x-w/2,0,x+w/2,0);sh.addColorStop(0,'rgba(90,52,22,.25)');sh.addColorStop(.6,'rgba(255,240,205,.18)');sh.addColorStop(1,'rgba(255,240,205,.35)');
    g.fillStyle=sh;g.fill();g.strokeStyle='rgba(255,246,220,.6)';g.lineWidth=1.5;g.stroke();
  }
  /** The crab's sand house and the crab, with squash-and-stretch hops and a wobble when splashed. */
  function drawCrab(o,t){
    var x=o.sx+(HI+.5)*o.cw,r=o.cw*5;
    P.shadow(g,x,o.base+2,r*1.2);
    var hg=g.createRadialGradient(x+r*.3,o.base-r*.7,r*.1,x,o.base,r*1.1);hg.addColorStop(0,'#f6d9a0');hg.addColorStop(1,'#c99a55');
    g.fillStyle=hg;g.beginPath();g.arc(x,o.base,r,Math.PI,0);g.fill();
    g.fillStyle=wetPat;g.globalAlpha=.35;g.fill();g.globalAlpha=1;
    var dg=g.createRadialGradient(x,o.base,0,x,o.base,r*.42);dg.addColorStop(0,'#3d2810');dg.addColorStop(1,'#6e4f27');
    g.fillStyle=dg;g.beginPath();g.arc(x,o.base,r*.42,Math.PI,0);g.fill();
    shell(g,x-r*.55,o.base-r*.55,6,-.4);shell(g,x+r*.5,o.base-r*.7,5,.5);
    var ci=U.img('crab');if(!ci.naturalWidth)return;
    var cs=Math.max(o.cw*10,C.h*.085),cx=Math.min(x+o.cw*5.5,C.w-cs*.42),cy=o.base+2,idle=crab.jump===0?Math.abs(Math.sin(t*3))*3:0;
    var wob=splash*Math.sin(t*14)*.15,sq=crab.sq+(crab.jump===0?Math.sin(t*6)*.03:0);
    P.shadow(g,cx,cy,cs*.32*Math.max(.4,1+crab.jump/400));
    g.save();g.translate(cx,cy+crab.jump-idle);g.rotate(wob);g.scale(1+sq,1-sq);
    g.drawImage(ci,-cs/2,-cs*.74,cs,cs);g.restore();
  }
  /** The sea and the incoming wave: depth-shaded body, a backlit crest, a curling lip with foam. */
  function drawSea(o,t){
    var W=C.w,H=C.h,x,y,i,grow=wave?(.35+.65*Math.min(1,wave.x/o.sx)):0;
    var front=wave?Math.max(wave.x,o.sx*.8):o.sx*.8+Math.sin(t*1.3)*10;
    /** Height of the water surface at x (the wave is a bump just behind its front). */
    function surf(x){var y=o.base-8+Math.sin(x*.05+t*2)*3;if(wave){var dd=(front-x)/130;y-=wave.p*1.25*Math.exp(-dd*dd)*grow;}return y;}
    var crest=surf(front-6),lip=wave?wave.p*1.25*grow:6,x0;
    g.beginPath();g.moveTo(0,H);g.lineTo(0,surf(0));
    for(x=0;x<=front;x+=8)g.lineTo(x,surf(x));
    // the curling lip: forward over the face, then down to the swash on the sand
    g.quadraticCurveTo(front+lip*.45,crest-lip*.05,front+lip*.35,crest+lip*.35);
    g.quadraticCurveTo(front+lip*.15,o.base-lip*.1,front+18,o.base+2);
    // on the beach the water is a sheet lying on the sand; past the shore it is the open sea down to the bottom
    if(front+18>o.sx){g.lineTo(o.sx,o.base+3);g.lineTo(o.sx-4,H);}else g.lineTo(front,H);
    g.closePath();
    var wg=g.createLinearGradient(0,o.base-o.maxH*.6,0,H);wg.addColorStop(0,'rgba(120,225,225,.95)');wg.addColorStop(.35,'rgba(31,170,195,.92)');wg.addColorStop(1,'rgba(12,100,140,.9)');
    g.fillStyle=wg;g.fill();
    g.save();g.clip();g.globalAlpha=.35;g.fillStyle=pat('sea');g.translate((t*14)%256,0);g.fillRect(-256,o.base-o.maxH,W+512,H);g.restore();
    // backlit band just under the crest
    if(wave){x0=Math.max(0,front-180);g.strokeStyle='rgba(170,250,235,.55)';g.lineWidth=Math.max(4,lip*.22);g.lineCap='round';g.beginPath();
      for(x=x0;x<=front;x+=8){y=surf(x)+lip*.18;if(x===x0)g.moveTo(x,y);else g.lineTo(x,y);}g.stroke();}
    // foam: a white crest line with bubbles, and a frothy swash at the foot
    x0=Math.max(0,front-(wave?120:40));g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=4;g.lineCap='round';g.beginPath();
    for(x=x0;x<=front;x+=6){y=surf(x);if(x===x0)g.moveTo(x,y);else g.lineTo(x,y);}g.stroke();
    g.fillStyle='#fff';
    var nb=wave?9:4;for(i=0;i<nb;i++){var bx=front-i*11+4,by=(wave?crest:surf(front))+Math.sin(t*9+i)*3+i*1.5;g.globalAlpha=1-i/nb*.6;g.beginPath();g.arc(bx,by,Math.max(2,(wave?10:5)-i),0,7);g.fill();}
    for(i=0;i<6;i++){g.globalAlpha=.8-i*.1;g.beginPath();g.arc(front+12-i*9,o.base+Math.sin(t*7+i*2)*2,5-i*.5,0,7);g.fill();}
    g.globalAlpha=1;
  }
  /** Particles: sand grains, water drops, foam flecks, celebration stars. */
  function drawParts(){
    for(var i=0;i<parts.length;i++){var p=parts[i],a=Math.min(1,p.life/p.max*1.5);g.globalAlpha=a;g.fillStyle=p.c;
      if(p.k==='star')starShape(p.x,p.y,p.r*(.6+.4*a),p.life*4);
      else if(p.k==='sand')g.fillRect(p.x,p.y,p.r,p.r);
      else{g.beginPath();g.arc(p.x,p.y,p.r,0,7);g.fill();}}
    g.globalAlpha=1;
  }
  /** A five-point star at x,y with radius r, rotated by rot. */
  function starShape(x,y,r,rot){g.beginPath();for(var k=0;k<10;k++){var rr=k%2?r*.45:r,a=rot+k*Math.PI/5;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}g.closePath();g.fill();}
  /** A painted card (paper texture, drop shadow, soft top light) at x,y. */
  function card(x,y,w,hh,r){
    g.save();g.fillStyle='rgba(60,30,10,.18)';U.rrect(g,x,y+5,w,hh,r);g.fill();
    g.fillStyle=pat('paper');U.rrect(g,x,y,w,hh,r);g.fill();g.clip();P.shade(g,x,y,w,hh);g.restore();
  }
  /** HUD: a painted card with a little wave icon, the wave count and the countdown to the next wave. */
  function drawHud(t){
    var W=C.w,pw=Math.min(300,W*.56),px=(W-pw)/2,py=safeTop()+4;
    if(px<84)px=Math.min(84,W-pw-10);         // keep clear of the back button on narrow phones
    card(px,py,pw,52,26);
    var ix=px+18,iy=py+38;g.fillStyle='#1fa8c0';g.beginPath();g.moveTo(ix,iy);g.quadraticCurveTo(ix+6,iy-28,ix+26,iy-24);g.quadraticCurveTo(ix+12,iy-18,ix+20,iy-8);g.quadraticCurveTo(ix+28,iy-10,ix+34,iy);g.closePath();g.fill();
    g.fillStyle='#fff';g.beginPath();g.arc(ix+23,iy-21,3,0,7);g.fill();
    g.fillStyle=P.PAL.ink;g.font='800 22px '+U.FONT;g.textAlign='left';g.fillText(Math.min(waveNo+(wave?0:1),TOTAL)+' / '+TOTAL,ix+42,py+34);
    var bx=px+pw*.47,bw=pw*.45;g.fillStyle='rgba(23,50,74,.12)';U.rrect(g,bx,py+20,bw,12,6);g.fill();
    var f=wave||done?1:1-Math.max(0,timer)/(PAUSE+2),late=f>.75&&!done;
    var bar=g.createLinearGradient(0,py+20,0,py+32);bar.addColorStop(0,late?'#ff8a7a':'#6fdbe6');bar.addColorStop(1,late?'#e0473a':'#1b9fb8');
    g.fillStyle=bar;U.rrect(g,bx,py+20,Math.max(12,bw*Math.min(1,f)),12,6);g.fill();
    g.fillStyle='rgba(255,255,255,.5)';g.fillRect(bx+6,py+22,Math.max(0,bw*Math.min(1,f)-12),2);
  }
  /** Before the first sand is poured: a pulsing ring and a bouncing arrow showing where to press, with the words for the parents. */
  function drawHint(o,t){
    var x=o.sx+(HI*.5)*o.cw,y=o.base-20,p=(t*1.2)%1,b=Math.sin(t*4)*8;
    g.strokeStyle='rgba(255,255,255,'+(1-p)+')';g.lineWidth=4;g.beginPath();g.ellipse(x,y+14,18+p*40,(18+p*40)*.35,0,0,7);g.stroke();
    g.fillStyle='#fff';g.strokeStyle=P.PAL.ink;g.lineWidth=3;g.lineJoin='round';
    g.beginPath();g.moveTo(x,y+4+b);g.lineTo(x-16,y-18+b);g.lineTo(x-6,y-18+b);g.lineTo(x-6,y-44+b);g.lineTo(x+6,y-44+b);g.lineTo(x+6,y-18+b);g.lineTo(x+16,y-18+b);g.closePath();g.fill();g.stroke();
    g.font='800 '+Math.round(Math.min(34,C.w*.06))+'px '+U.FONT;g.textAlign='center';g.lineWidth=6;g.strokeStyle='rgba(255,250,235,.9)';
    g.strokeText('Garde ton doigt ici',x,y-60+b);g.fillStyle=P.PAL.ink;g.fillText('Garde ton doigt ici',x,y-60+b);
  }

  /** One frame: cached backdrop, sand, crab, sea, particles, HUD, paper grain. */
  function draw(t){
    var o=G(),W=C.w,H=C.h,ready=!!fond.naturalWidth;
    if(!bg||bg.w!==W||bg.h!==H||bg.ready!==ready)bg={c:buildBg(),w:W,h:H,ready:ready};
    if(!wetPat)wetPat=wetPattern();
    g.drawImage(bg.c,0,0,W,H);
    drawPile(o,t);
    drawCrab(o,t);
    drawSea(o,t);
    drawParts();
    drawHud(t);
    if(!built)drawHint(o,t);
    finish(W,H);
  }
  api.loop(function(dt,t){update(dt);draw(t);});
}});
