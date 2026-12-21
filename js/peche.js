/* Compte les poissons : catch the asked number of fish of one colour. The voice counts
   each catch aloud. Petit: 1 to 3, slow fish. Grand: 3 to 8, faster fish.
   Look: a painted lagoon diorama seen through the glass: sunlit surface, god rays, a hazy reef,
   a textured sand floor with coral, rocks and an octopus, swaying seaweed, shaded bubbles. Fish are
   the Blender sprites with a swimming squash-and-stretch and a soft shadow on the sand. A caught
   fish leaps along an arc into its slot on the painted card. The static layer is cached. */
Ile.register({id:'peche',title:'Compte les poissons',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#1c9ec4"/><path d="M0 110q50-14 100 0t100 0v20H0z" fill="#f2d595"/><g fill="#ef476f"><ellipse cx="60" cy="50" rx="22" ry="13"/><path d="M36 50l-16-12v24z"/></g><g fill="#ffd166"><ellipse cx="130" cy="82" rx="20" ry="12"/><path d="M152 82l14-11v22z"/></g><g fill="#9b5de5"><ellipse cx="150" cy="34" rx="16" ry="10"/><path d="M132 34l-12-9v18z"/></g><circle cx="70" cy="46" r="3" fill="#fff"/><circle cx="122" cy="78" r="3" fill="#fff"/><circle cx="156" cy="31" r="2.5" fill="#fff"/><text x="92" y="74" font-size="40" font-weight="800" fill="#fff" font-family="sans-serif">3</text></svg>',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,C=api.canvas(),g=C.ctx,grand=api.level==='grand';
  var COL=[{n:'rouge',pl:'rouges',c:'#e2412f',s:'fish_r'},{n:'jaune',pl:'jaunes',c:'#f6c624',s:'fish_y'},{n:'violet',pl:'violets',c:'#7d4fd6',s:'fish_v'}];
  var NUM=['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf'];
  var ROUNDS=grand?5:3,round=0,target=0,col=0,got=0,fish=[],flying=[],bub=[],fx=[],locked=true,TOP=110;
  var slotPop=[],hudBounce=0,bg=null,ghost=null;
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
  /** The sand floor line at x (gentle dunes). */
  function floorY(x){return C.h-54-Math.sin(x*.02)*12-Math.sin(x*.007+1)*8;}
  /** Add a fish of colour c at a random place; it grows in from nothing. */
  function addFish(c){var dir=Math.random()<.5?-1:1,sp=grand?U.rnd(45,95):U.rnd(22,50);
    fish.push({x:U.rnd(40,C.w-40),y:U.rnd(TOP+50,C.h-110),vx:dir*sp,ph:U.rnd(0,6),c:c,r:grand?U.rnd(26,34):U.rnd(36,46),wob:0,born:0});}
  /** Start the next round (or win after the last): choose colour and count, fill the lagoon, say the instruction. */
  function next(){
    round++;if(round>ROUNDS){api.win(3);return;}
    col=Math.floor(Math.random()*3);target=grand?3+Math.floor(Math.random()*6):1+Math.floor(Math.random()*3);got=0;fish=[];slotPop=[];
    for(var c=0;c<3;c++){var n=c===col?target+(grand?2:1):(grand?3:2);for(var i=0;i<n;i++)addFish(c);}
    hudBounce=1;locked=false;api.say('Attrape '+NUM[target]+' '+(target>1?'poissons '+COL[col].pl:'poisson '+COL[col].n)+'.');
  }
  /** Where the HUD card and its slots are this frame. Slots wrap to two rows on narrow screens. */
  function hud(){
    var W=C.w,x0=84,avail=W-x0-10,s=30,rows=1,per=target;
    if(150+target*s>avail){per=Math.ceil(target/2);rows=2;s=Math.min(30,(avail-150)/per);}
    var pw=Math.min(avail,150+per*s+12),px=Math.max(x0,(W-pw)/2+30);if(px+pw>W-10)px=W-10-pw;
    return{x:px,y:safeTop()+2,w:pw,h:rows===1?78:92,s:s,per:per,rows:rows};
  }
  /** Centre of slot i in the HUD. */
  function slotXY(L,i){var r=Math.floor(i/L.per),c=i%L.per;return[L.x+150+c*L.s+L.s/2-4,L.y+(L.rows===1?39:26+r*40)];}

  api.on(C.cv,'pointerdown',function(e){
    fx.push({k:'ring',x:e.clientX,y:e.clientY,t:0});
    if(locked)return;var best=null,bd=1e9;
    fish.forEach(function(f){var d=Math.hypot(f.x-e.clientX,f.y-e.clientY);if(d<f.r*(grand?1.5:2)&&d<bd){bd=d;best=f;}});
    if(!best)return;
    if(best.c===col){
      fish.splice(fish.indexOf(best),1);
      var L=hud(),to=slotXY(L,got);
      flying.push({x0:best.x,y0:best.y,x1:to[0],y1:to[1],t:0,r:best.r,c:best.c,dir:best.vx>0?1:-1,slot:got});
      for(var k=0;k<10;k++)bub.push({x:best.x+U.rnd(-20,20),y:best.y+U.rnd(-10,10),r:U.rnd(3,8),vy:U.rnd(60,140)});
      got++;api.sfx.pop();api.noise(.15,2500,.08);api.say(NUM[got]);
      if(got>=target){locked=true;api.after(900,function(){api.sfx.good();api.say('Bravo! '+NUM[target]+'!');celebrate();});api.after(2600,next);}}
    else{best.wob=1;api.tone(300,220,.18,'sine',.18);for(var j=0;j<4;j++)bub.push({x:best.x,y:best.y,r:U.rnd(3,6),vy:U.rnd(80,120)});}
  });
  /** End of round: a fountain of bubbles and stars and the HUD hops. */
  function celebrate(){
    hudBounce=1;
    for(var i=0;i<24;i++){var a=U.rnd(0,Math.PI*2),s=U.rnd(80,260);fx.push({k:'star',x:C.w/2,y:C.h*.45,vx:Math.cos(a)*s,vy:Math.sin(a)*s-120,t:0,c:COL[col].c,r:U.rnd(7,13)});}
    for(i=0;i<30;i++)bub.push({x:U.rnd(0,C.w),y:C.h-40,r:U.rnd(4,12),vy:U.rnd(120,260)});
  }

  /** Draw a fish sprite at x,y (radius r) facing dir, with a swimming squash-and-stretch and a no-no wobble. */
  function drawFish(x,y,r,c,dir,t,wob,sp,scale){
    var im=U.img(sp),d=r*3.3*(scale==null?1:scale),sw=Math.sin(t*8)*.06;
    g.save();g.translate(x,y);g.scale(dir*(1+sw),1-sw);g.rotate(Math.sin(t*20)*.25*wob+Math.sin(t*5)*.05);
    if(im.naturalWidth)g.drawImage(im,-d/2,-d/2,d,d);
    else{g.fillStyle=c;g.beginPath();g.ellipse(0,0,d*.3,d*.18,0,0,7);g.fill();}
    g.restore();
  }
  /** Build (once per size) the static lagoon: water depth, surface glow, hazy reef, sand floor,
      rocks and coral, plus a blue-tinted turtle silhouette used for the distant swimmer. */
  function buildBg(){
    var W=C.w,H=C.h,d=Math.min(devicePixelRatio||1,2),c=document.createElement('canvas');c.width=W*d;c.height=H*d;var x=c.getContext('2d'),i;x.scale(d,d);
    var wg=x.createLinearGradient(0,0,0,H);wg.addColorStop(0,'#6fe0ee');wg.addColorStop(.35,'#2fb2d4');wg.addColorStop(1,'#0c5e92');x.fillStyle=wg;x.fillRect(0,0,W,H);
    x.save();x.globalAlpha=.25;x.fillStyle=P.pattern(x,'sea');x.fillRect(0,0,W,H);x.restore();
    // sunlit surface seen from below
    var sg=x.createLinearGradient(0,0,0,40);sg.addColorStop(0,'rgba(255,255,230,.7)');sg.addColorStop(1,'rgba(255,255,230,0)');x.fillStyle=sg;x.fillRect(0,0,W,40);
    var sun=x.createRadialGradient(W*.7,0,0,W*.7,0,H*.6);sun.addColorStop(0,'rgba(255,245,200,.35)');sun.addColorStop(1,'rgba(255,245,200,0)');x.fillStyle=sun;x.fillRect(0,0,W,H*.6);
    // distant reef, hazy and blue
    x.fillStyle='rgba(20,90,130,.35)';x.beginPath();x.moveTo(0,H);
    for(i=0;i<=W;i+=W/16)x.lineTo(i,H*.72-Math.abs(Math.sin(i*.011))*H*.12-Math.sin(i*.037)*12);x.lineTo(W,H);x.fill();
    x.fillStyle='rgba(30,110,150,.35)';x.beginPath();x.moveTo(0,H);
    for(i=0;i<=W;i+=W/20)x.lineTo(i,H*.8-Math.abs(Math.sin(i*.017+2))*H*.08);x.lineTo(W,H);x.fill();
    // sand floor with a lit crest
    x.beginPath();x.moveTo(0,H);for(i=0;i<=W;i+=8)x.lineTo(i,floorY(i));x.lineTo(W,H);x.closePath();
    x.fillStyle=P.pattern(x,'sand');x.fill();
    x.save();x.clip();var fg=x.createLinearGradient(0,H-80,0,H);fg.addColorStop(0,'rgba(255,250,225,.35)');fg.addColorStop(1,'rgba(20,70,110,.35)');x.fillStyle=fg;x.fillRect(0,H-90,W,90);x.restore();
    // rocks with top light
    [[.08,1.1],[.47,.8],[.93,1.3]].forEach(function(r){var rx=W*r[0],ry=floorY(rx)+6,rs=H*.05*r[1];
      P.shadow(x,rx,ry+4,rs*1.4);var rg=x.createRadialGradient(rx-rs*.3,ry-rs*.8,rs*.1,rx,ry-rs*.3,rs*1.3);rg.addColorStop(0,'#9fb4b8');rg.addColorStop(1,'#4d6670');
      x.fillStyle=rg;x.beginPath();x.ellipse(rx,ry-rs*.35,rs*1.3,rs*.8,0,Math.PI,0);x.fill();});
    // coral: branching pink and orange fans
    [[.22,'#ff7b8a',1],[.66,'#ff9f5a',.85],[.84,'#f46fa5',.7]].forEach(function(k){coral(x,W*k[0],floorY(W*k[0])+4,H*.13*k[2],k[1]);});
    // blue-tinted turtle silhouette for the far swimmer
    var ti=U.img('turtle');if(ti.naturalWidth){var gc=document.createElement('canvas');gc.width=gc.height=256;var gx=gc.getContext('2d');
      gx.drawImage(ti,0,0,256,256);gx.globalCompositeOperation='source-atop';gx.fillStyle='rgba(40,120,160,.75)';gx.fillRect(0,0,256,256);ghost=gc;}
    return c;
  }
  /** A painted branching coral at (cx, base y), height s, colour col, on context x. */
  function coral(x,cx,cy,s,col){
    x.save();x.lineCap='round';
    /** One branch and its two children, recursively. */
    function br(px,py,a,len,w,n){var ex=px+Math.cos(a)*len,ey=py+Math.sin(a)*len;
      x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(px,py);x.lineTo(ex,ey);x.stroke();
      x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=w*.35;x.beginPath();x.moveTo(px-w*.15,py);x.lineTo(ex-w*.15,ey);x.stroke();
      if(n>0){br(ex,ey,a-.45,len*.72,w*.72,n-1);br(ex,ey,a+.4,len*.72,w*.72,n-1);}
      else{x.fillStyle='#fff3e8';x.beginPath();x.arc(ex,ey,w*.45,0,7);x.fill();}}
    br(cx,cy,-Math.PI/2,s*.45,s*.16,3);
    x.restore();
  }
  /** Three broad, dark, swaying kelp leaves rising from (x0, y0), height hh, leaning in direction dir. */
  function fronds(x,x0,y0,hh,t,dir){
    for(var k=0;k<3;k++){var len=hh*(1-k*.18),sw=Math.sin(t*1.1+k)*hh*.06,tipx=x0+dir*(hh*.12+k*hh*.1)+sw,tipy=y0-len;
      x.fillStyle=k%2?'rgba(18,90,70,.85)':'rgba(24,110,80,.85)';x.beginPath();x.moveTo(x0,y0);
      x.quadraticCurveTo(x0+dir*hh*.28+sw,y0-len*.5,tipx,tipy);x.quadraticCurveTo(x0+dir*hh*.02+sw*.5,y0-len*.5,x0+dir*hh*.08,y0);x.fill();
      x.strokeStyle='rgba(160,230,170,.25)';x.lineWidth=2;x.beginPath();x.moveTo(x0+dir*hh*.05,y0);x.quadraticCurveTo(x0+dir*hh*.15+sw,y0-len*.5,tipx,tipy);x.stroke();}
  }
  /** One frame of the lagoon. */
  api.loop(function(dt,t){
    var W=C.w,H=C.h,i,f;
    if(!bg||bg.w!==W||bg.h!==H||(!ghost&&U.img('turtle').naturalWidth))bg={c:buildBg(),w:W,h:H};
    g.drawImage(bg.c,0,0,W,H);
    // god rays
    g.save();g.globalCompositeOperation='lighter';
    for(i=0;i<5;i++){var a=.05+.03*Math.sin(t*.7+i*1.3),rx=W*(.1+i*.2)+Math.sin(t*.4+i)*30;
      g.fillStyle='rgba(200,255,250,'+a+')';g.beginPath();g.moveTo(rx,0);g.lineTo(rx+70,0);g.lineTo(rx+10+i*25,H);g.lineTo(rx-110+i*25,H);g.fill();}
    g.restore();
    // the far turtle, slowly crossing
    if(ghost){var gx=((W*.35+t*18)%(W+400))-200,gy=H*.32+Math.sin(t*.5)*14;g.globalAlpha=.45;g.drawImage(ghost,gx-70,gy-70,140,140);g.globalAlpha=1;}
    // swaying seaweed with a lit edge
    g.lineCap='round';
    for(i=0;i<7;i++){var sx=W*(.04+i*.155),fy=floorY(sx)+6,sh=70+(i%3)*34,sw1=Math.sin(t*1.5+i)*24,sw2=Math.sin(t*1.5+i+1)*16;
      g.strokeStyle=i%2?'#2f9b62':'#3fae6a';g.lineWidth=11;g.beginPath();g.moveTo(sx,fy);g.quadraticCurveTo(sx+sw1,fy-sh*.6,sx+sw2,fy-sh);g.stroke();
      g.strokeStyle='rgba(200,255,180,.35)';g.lineWidth=3;g.beginPath();g.moveTo(sx-3,fy);g.quadraticCurveTo(sx+sw1-3,fy-sh*.6,sx+sw2-3,fy-sh);g.stroke();}
    // the octopus resting on the sand, breathing
    var oi=U.img('octopus');if(oi.naturalWidth){var ox=W*.58,oy=floorY(W*.58)+8,os=H*.2*(1+Math.sin(t*2)*.03);P.shadow(g,ox,oy,os*.35);g.drawImage(oi,ox-os/2,oy-os*.77,os,os*(1-Math.sin(t*2)*.03));}
    // fish: soft shadow on the sand, then the sprite
    for(i=0;i<fish.length;i++){f=fish[i];
      f.x+=f.vx*dt;if(f.x<-60)f.x=W+60;if(f.x>W+60)f.x=-60;f.y+=Math.sin(t*1.5+f.ph)*10*dt;
      if(f.wob>0)f.wob=Math.max(0,f.wob-dt*2);if(f.born<1)f.born=Math.min(1,f.born+dt*2.5);
      var fy2=floorY(f.x),near=1-Math.min(1,(fy2-f.y)/H);g.globalAlpha=.25+.5*near;P.shadow(g,f.x,fy2+4,f.r*(.6+.5*near));g.globalAlpha=1;}
    for(i=0;i<fish.length;i++){f=fish[i];var bs=f.born<1?Math.sin(f.born*Math.PI/2)*(1+.2*Math.sin(f.born*Math.PI)):1;
      drawFish(f.x,f.y,f.r,COL[f.c].c,f.vx>0?1:-1,t+f.ph,f.wob,COL[f.c].s,bs);}
    // sunlight caustics dancing on the sand
    g.save();g.globalCompositeOperation='lighter';g.fillStyle='rgba(255,250,210,.09)';
    for(i=0;i<14;i++){var cx2=((i*137+t*(8+i%3*4))%(W+80))-40,cy2=floorY(cx2)+12+(i%4)*9;g.beginPath();g.ellipse(cx2,cy2,22+12*Math.sin(t*1.7+i),5+2*Math.cos(t*2.1+i),0,0,7);g.fill();}
    g.restore();
    // bubbles: rising, wobbling, with a highlight
    if(Math.random()<.06)bub.push({x:U.rnd(0,W),y:H,r:U.rnd(3,9),vy:60});
    if(bub.length>140)bub.splice(0,bub.length-140);       // keep the frame cheap even after a tap frenzy
    for(i=bub.length-1;i>=0;i--){var b=bub[i];b.y-=b.vy*dt;b.x+=Math.sin(t*3+b.r)*.5;
      g.fillStyle='rgba(255,255,255,.12)';g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=1.5;g.beginPath();g.arc(b.x,b.y,b.r,0,7);g.fill();g.stroke();
      g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.arc(b.x-b.r*.35,b.y-b.r*.35,b.r*.25,0,7);g.fill();
      if(b.y<8)bub.splice(i,1);}
    // big out-of-focus kelp in the near corners: the diorama's front layer
    fronds(g,-10,H,H*.42,t,1);fronds(g,W+10,H,H*.36,t+2,-1);
    // the HUD card: number, sample fish, one slot per fish to catch
    var L=hud();
    if(target){
      hudBounce=Math.max(0,hudBounce-dt*2.5);var hb=1+Math.sin(hudBounce*Math.PI)*.08;
      g.save();g.translate(L.x+L.w/2,L.y+L.h/2);g.scale(hb,hb);g.translate(-(L.x+L.w/2),-(L.y+L.h/2));
      g.fillStyle='rgba(10,50,80,.25)';U.rrect(g,L.x,L.y+6,L.w,L.h,30);g.fill();
      g.fillStyle=pat('paper');U.rrect(g,L.x,L.y,L.w,L.h,30);g.fill();
      g.save();g.clip();P.shade(g,L.x,L.y,L.w,L.h);g.restore();
      var cy=L.y+L.h/2;
      g.font='800 54px '+U.FONT;g.textAlign='center';g.fillStyle='rgba(23,50,74,.18)';g.fillText(target,L.x+40,cy+21);g.fillStyle=P.PAL.ink;g.fillText(target,L.x+38,cy+19);
      drawFish(L.x+100,cy,22,COL[col].c,1,t,0,COL[col].s);
      for(i=0;i<target;i++){var p=slotXY(L,i),sr=Math.min(13,L.s*.42);
        g.fillStyle='rgba(120,100,70,.18)';g.beginPath();g.arc(p[0],p[1]+1.5,sr,0,7);g.fill();
        g.fillStyle='#efe6d2';g.beginPath();g.arc(p[0],p[1],sr,0,7);g.fill();
        if(slotPop[i]!=null){slotPop[i]=Math.min(1,slotPop[i]+dt*4);var ps=1+Math.sin(slotPop[i]*Math.PI)*.5;
          g.fillStyle=COL[col].c;g.beginPath();g.arc(p[0],p[1],sr*ps,0,7);g.fill();
          g.fillStyle='rgba(255,255,255,.45)';g.beginPath();g.arc(p[0]-sr*.3,p[1]-sr*.35,sr*.3*ps,0,7);g.fill();}}
      g.restore();
    }
    // caught fish leaping into their slots
    for(i=flying.length-1;i>=0;i--){f=flying[i];f.t=Math.min(1,f.t+dt*1.8);var e=1-Math.pow(1-f.t,2);
      var fxp=f.x0+(f.x1-f.x0)*e,fyp=f.y0+(f.y1-f.y0)*e-Math.sin(f.t*Math.PI)*120;
      drawFish(fxp,fyp,f.r,COL[f.c].c,f.dir,t*2,0,COL[f.c].s,1-f.t*.75);
      if(Math.random()<.5)fx.push({k:'spark',x:fxp,y:fyp,t:0});
      if(f.t>=1){slotPop[f.slot]=0;api.tone(880+f.slot*80,0,.08,'triangle',.18);flying.splice(i,1);}}
    // little effects: tap ripples, sparkles, celebration stars
    for(i=fx.length-1;i>=0;i--){var q=fx[i];q.t+=dt;
      if(q.k==='ring'){g.strokeStyle='rgba(255,255,255,'+(.8-q.t*1.6)+')';g.lineWidth=3;g.beginPath();g.arc(q.x,q.y,10+q.t*90,0,7);g.stroke();if(q.t>.5)fx.splice(i,1);}
      else if(q.k==='spark'){g.fillStyle='rgba(255,250,200,'+(1-q.t*2.5)+')';g.beginPath();g.arc(q.x,q.y,4*(1-q.t*2),0,7);g.fill();if(q.t>.4)fx.splice(i,1);}
      else{q.vy+=160*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;g.globalAlpha=Math.max(0,1-q.t/1.4);g.fillStyle=q.c;g.beginPath();
        for(var k=0;k<10;k++){var rr=k%2?q.r*.45:q.r,an=q.t*5+k*Math.PI/5;g.lineTo(q.x+Math.cos(an)*rr,q.y+Math.sin(an)*rr);}g.fill();g.globalAlpha=1;if(q.t>1.4)fx.splice(i,1);}}
    finish(W,H);
  });
  api.after(500,next);
}});
