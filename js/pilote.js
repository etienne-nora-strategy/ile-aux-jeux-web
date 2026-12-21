/* Le petit pilote : fly the little plane across the sea to the island.
   The child slides a finger up and down anywhere on the screen; the plane follows smoothly.
   Fly through glowing rings, pick up stars and mail parcels, past gulls, boats and dolphins,
   then the plane lands by itself on the island's runway.
   petit: no fail state, the plane drifts back to the middle when nothing is touched, big rings.
   grand: faster, smaller rings, grey storm clouds: touching one wobbles the plane and drops a parcel.
   Stars at the end: petit always 3; grand from the share of parcels delivered.
   Sprites (img/pilote_*.webp) come from blender/props_pilote.py. */
(function(){
'use strict';
var hum=null; // propeller hum audio nodes, kept here so stop() can silence them

/** Fade out and stop the propeller hum (when the plane lands, and when the game stops). */
function stopHum(){
  if(!hum)return;
  try{var t=hum.ctx.currentTime;hum.out.gain.cancelScheduledValues(t);hum.out.gain.setTargetAtTime(0,t,.15);
    hum.oscs.forEach(function(o){o.stop(t+.8);});}catch(e){}
  hum=null;
}

/** Start a soft propeller hum: two low saws through a low-pass, with a fast flutter like a spinning prop. */
function startHum(api){
  var ac=api.audio.ctx;if(!ac||!api.audio.master)return;
  try{
    var out=ac.createGain(),lp=ac.createBiquadFilter(),flut=ac.createGain(),lfo=ac.createOscillator(),a=ac.createOscillator(),b=ac.createOscillator();
    lp.type='lowpass';lp.frequency.value=420;out.gain.value=0;out.gain.setTargetAtTime(.05,ac.currentTime,.4);
    a.type='sawtooth';a.frequency.value=74;b.type='sawtooth';b.frequency.value=111;b.detune.value=9;
    lfo.frequency.value=17;flut.gain.value=.018;lfo.connect(flut);flut.connect(out.gain);
    a.connect(lp);b.connect(lp);lp.connect(out);out.connect(api.audio.master);
    [a,b,lfo].forEach(function(o){o.start();});
    hum={ctx:ac,out:out,a:a,b:b,oscs:[a,b,lfo]};
  }catch(e){hum=null;}
}

Ile.register({id:'pilote',title:'Le petit pilote',
art:'<svg viewBox="0 0 200 130"><defs><linearGradient id="pl-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fa9e0"/><stop offset="1" stop-color="#cdeff3"/></linearGradient></defs><rect width="200" height="130" fill="url(#pl-s)"/><circle cx="168" cy="24" r="12" fill="#ffcf5a"/><path d="M0 100h200v30H0z" fill="#1fa8c0"/><path d="M128 102q22-20 60-6q6 4 12 4v8h-80z" fill="#5dbb63"/><path d="M134 99h52" stroke="#6e7480" stroke-width="4"/><ellipse cx="100" cy="52" rx="18" ry="28" fill="none" stroke="#ffd34d" stroke-width="7" opacity=".9"/><g transform="translate(52 56) rotate(-8)"><ellipse cx="0" cy="0" rx="30" ry="11" fill="#e8453c"/><ellipse cx="-4" cy="-8" rx="10" ry="8" fill="#9fe3f5"/><circle cx="-5" cy="-9" r="4" fill="#8d5a3b"/><path d="M-10 2h22l-4 6h-20z" fill="#ffc93c"/><path d="M-30 -2l-6-14h8l8 12z" fill="#ffc93c"/><ellipse cx="32" cy="0" rx="3" ry="14" fill="#8a5a2b" opacity=".5"/></g><path d="M86 22l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#ffe27a"/></svg>',
stop:stopHum,
start:function(api){
  var P=Ile.paint,U=Ile.util,C=api.canvas(),g=C.ctx,grand=api.level==='grand';
  ['pilote_plane','pilote_parcel','pilote_gull','pilote_island','boat','dolphin','turtle','volcano','palm_a','kid'].forEach(U.img);
  var SPEED=grand?.62:.5,FLIGHT=grand?60:66,L=SPEED*FLIGHT;   // world units (S) per second, seconds of free flight, course length
  var RING_R=grand?.11:.17,CATCH=grand?.09:.13;                // ring half-height (fraction of the flight band), pickup radius (S)
  var TOUCH=.7;                                                // share of the landing run spent descending before the wheels touch
  var NOTES=[523,587,659,784,880,1047,1175,1319,1568];          // pentatonic chime ladder for consecutive rings
  var RING_COLS=['#ffd34d','#ff8fb1','#6ee7f0'];
  var cam=0,speed=SPEED,phase='fly',landFrom=0,stopX=0,decel=0,touchdown=false;
  var py=.5,vy=0,ty=.5,pointer=null,touched=false,wobble=0,invul=0;
  var parcels=0,totalParcels=0,streak=0,lastSay=-9,now=0,nearSaid=false;
  var objs=[],parts=[],deco=[],dropped=[];

  /* ---------- course: rings along a gentle wave, stars between them, parcels, storms (grand), gulls and sea life ---------- */
  /** Height of the flight path at distance x (0 = top of the band, 1 = bottom). */
  function path(x){return .5+(grand?.33:.26)*Math.sin(x*.8)+.08*Math.sin(x*2.1+1);}
  /** Lay out the whole course once at the start. */
  (function build(){
    var gap=grand?1.5:1.35,i=0,x;
    for(x=2.2;x<L-.6;x+=gap,i++){
      objs.push({k:'ring',x:x,y:path(x),c:RING_COLS[i%3]});
      objs.push({k:'star',x:x+gap*.3,y:path(x+gap*.3)});
      if(i%3===1){var off=grand?(i%2?.18:-.18):0;objs.push({k:'parcel',x:x+gap*.6,y:Math.max(.08,Math.min(.92,path(x+gap*.6)+off))});totalParcels++;}
      else objs.push({k:'star',x:x+gap*.65,y:path(x+gap*.65)});
      if(grand&&i%2===0&&i>1){var sy=path(x+gap*.5);objs.push({k:'storm',x:x+gap*.5,y:sy>.5?Math.max(.05,sy-.5):Math.min(.95,sy+.5),ph:i});}
    }
    for(x=3;x<L+4;x+=U.rnd(3.5,5.5))deco.push({k:'gull',x:x,y:U.rnd(.02,.4),ph:U.rnd(0,6),vx:U.rnd(.08,.16)});
    var sea=['boat','dolphin','turtle'];
    for(x=1.5,i=0;x<L-1;x+=U.rnd(1.4,2.4),i++)deco.push({k:sea[i%3],x:x,y:U.rnd(.25,.75),ph:U.rnd(0,6)});
  })();

  /* ---------- geometry (recomputed each frame so rotation and resize just work) ---------- */
  /** Screen layout in CSS px: S = world unit, plane x and width, flight band, horizon, landing island size and centre. */
  function geo(){
    var W=C.w,H=C.h,port=H>W,S=Math.min(H,W*(port?.95:.8)),hz=H*(port?.8:.78),top=H*.14+(port?40:0),bot=hz-.09*S,isz=S*1.4;
    return {W:W,H:H,S:S,port:port,hz:hz,top:top,bot:bot,bh:bot-top,px:W*(port?.2:.24),pw:S*(port?.26:.22),isz:isz,icy:H*.95-.12*isz};
  }
  /** Band fraction to screen y. */
  function ys(o,f){return o.top+f*o.bh;}
  /** World x of the landing island's centre (just past the right edge when the free flight ends). */
  function islandX(o){return L+(o.W-o.px)/o.S+o.isz/o.S*.5;}

  /* ---------- cached static layers (sky, far islands, cloud puffs) so the iPad only blits them ---------- */
  var cache={},DPR=Math.min(devicePixelRatio||1,2);
  /** An offscreen canvas of w×h CSS px at device resolution, drawn by fn(context). */
  function layer(w,h,fn){var c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w*DPR));c.height=Math.max(1,Math.ceil(h*DPR));
    var x=c.getContext('2d');x.setTransform(DPR,0,0,DPR,0,0);fn(x);return c;}
  /** Rebuild the cached layers when the screen size changes, and once the far-island sprites have loaded. */
  function caches(o){
    var key=o.W+'x'+o.H;
    if(cache.key!==key){
      cache.key=key;cache.far=null;
      cache.sky=layer(o.W,o.H,function(x){P.sky(x,o.W,o.H,{horizon:o.hz,sun:[o.W*.84,o.H*.17]});
        var hz=x.createLinearGradient(0,o.hz-o.H*.12,0,o.hz);hz.addColorStop(0,'rgba(255,240,215,0)');hz.addColorStop(1,'rgba(255,236,205,.55)');x.fillStyle=hz;x.fillRect(0,o.hz-o.H*.12,o.W,o.H*.12);});
      var r=o.S*.09;cache.r=r;
      cache.puff=layer(r*4.4,r*2.4,function(x){P.cloud(x,r*2.2,r*1.3,r);});
      cache.storm=layer(r*4.4,r*2.4,function(x){P.cloud(x,r*2.2,r*1.3,r);x.globalCompositeOperation='source-atop';
        var gr=x.createLinearGradient(0,0,0,r*2.4);gr.addColorStop(0,'rgba(120,128,148,.82)');gr.addColorStop(1,'rgba(52,58,76,.92)');x.fillStyle=gr;x.fillRect(0,0,r*4.4,r*2.4);});
    }
    if(!cache.far&&['volcano','palm_a'].every(function(n){var im=U.img(n);return im.complete&&im.naturalWidth;}))cache.far=farStrip(o);
  }
  /** The far horizon: hazy islands with a volcano and palms, one tileable strip scrolled slowly. */
  function farStrip(o){
    var w=o.S*4.2,h=o.S*.4;
    return layer(w,h,function(x){
      [[.15,.75,0,'volcano',0],[1.55,.55,.06,'palm_a',.13],[2.4,1.1,.08,null,0],[3.4,.45,.05,'palm_a',.12]].forEach(function(it){
        var cx=it[0]*o.S,hw=it[1]*o.S/2,hh=it[2]*o.S;
        if(it[3]==='volcano'){var vz=it[1]*o.S;x.drawImage(U.img('volcano'),cx,h-vz*.76,vz,vz);return;}  // the sprite is a whole island
        x.fillStyle='#5f9f86';x.beginPath();x.ellipse(cx+hw,h,hw,hh,0,Math.PI,0);x.fill();
        if(it[3]){var sz=it[4]*o.S;[0,.6].forEach(function(d){x.drawImage(U.img('palm_a'),cx+hw*(.5+d)-sz/2,h-hh*.9-sz*.85,sz,sz);});}
      });
      x.globalCompositeOperation='source-atop';                 // aerial haze over the islands only
      var gr=x.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(190,226,236,.62)');gr.addColorStop(1,'rgba(170,215,220,.4)');x.fillStyle=gr;x.fillRect(0,0,w,h);
    });
  }

  /* ---------- input: one finger steers; the plane chases it with a soft spring ---------- */
  /** Turn a pointer's screen y into a target height in the flight band. */
  function aim(e){var o=geo(),r=C.cv.getBoundingClientRect();ty=Math.max(-.02,Math.min(1.02,(e.clientY-r.top-o.top)/o.bh));}
  api.on(C.cv,'pointerdown',function(e){if(phase!=='fly')return;pointer=e.pointerId;aim(e);if(!touched){touched=true;api.sfx.tap();}});
  api.on(C.cv,'pointermove',function(e){if(e.pointerId===pointer&&phase==='fly')aim(e);});
  /** Lift the steering finger: the next finger down takes over. */
  function up(e){if(e.pointerId===pointer)pointer=null;}
  api.on(window,'pointerup',up);api.on(window,'pointercancel',up);

  /* ---------- feedback ---------- */
  /** Speak, but not over the previous line unless it matters (force). */
  function talk(text,force){if(force||now-lastSay>3.2){lastSay=now;api.say(text);}}
  /** A burst of sparkles at a screen point. */
  function burst(x,y,col,n,spread){for(var i=0;i<n;i++){var a=Math.random()*6.28,v=U.rnd(.3,1)*spread;
    parts.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:U.rnd(.6,1.1),max:1.1,col:col,sz:U.rnd(3,7),star:Math.random()<.5});}}
  /** A short trumpet-like fanfare when the plane comes to a stop. */
  function fanfare(){[392,523,659,784,659,784,1047].forEach(function(f,i){var d=i===6?.6:.18;api.tone(f,0,d,'sawtooth',.06,i*.16);api.tone(f,0,d,'triangle',.18,i*.16);});}
  api.say(grand?'Glisse ton doigt pour piloter l\'avion. Attrape les colis et évite les gros nuages gris!':'Glisse ton doigt pour piloter l\'avion. Passe dans les anneaux!');
  startHum(api);

  /* ---------- simulation ---------- */
  /** Advance the world: steering spring, pickups, storms, then the landing autopilot. */
  function update(dt,o){
    now+=dt;
    if(phase==='fly'){
      speed=SPEED*(o.port?.75:1);cam+=speed*dt;                       // portrait sees less sea ahead: fly slower
      if(pointer===null&&!grand)ty+=(.5-ty)*Math.min(1,dt*.5);       // petit: drift home to the middle
      var k=34,acc=(ty-py)*k-vy*2*Math.sqrt(k);vy+=acc*dt;py+=vy*dt;
      if(wobble>0){wobble-=dt;py+=Math.sin(now*22)*.004;}
      if(invul>0)invul-=dt;
      pickups(o);
      if(!nearSaid&&cam>L-SPEED*3.5){nearSaid=true;talk('Je vois l\'île! On se prépare à atterrir.',true);}
      if(cam>=L){phase='land';pointer=null;landFrom=py;stopX=islandX(o)+o.isz/o.S*.15;decel=speed*speed/(2*(stopX-cam));}
    }else if(phase==='land'){
      speed=Math.max(0,speed-decel*dt);cam=Math.min(stopX,cam+Math.max(speed,.02)*dt);
      var u=1-(stopX-cam)/(stopX-L),runway=(o.icy-o.isz*.055-o.pw*.25-o.top)/o.bh;   // wheels on the runway, in band units
      var e=Math.min(1,u/TOUCH);e=e*e*(3-2*e);py=landFrom+(runway-landFrom)*e;vy=0;
      if(hum){try{hum.a.frequency.setTargetAtTime(74-30*u,hum.ctx.currentTime,.2);hum.b.frequency.setTargetAtTime(111-45*u,hum.ctx.currentTime,.2);}catch(err){}}
      if(!touchdown&&u>=TOUCH){touchdown=true;api.noise(.3,900,.25);api.tone(140,70,.18,'sine',.3);burst(o.px-o.pw*.05,ys(o,runway)+o.pw*.25,'#efe3c6',14,90);}
      if(cam>=stopX)land(o);
    }
    for(var j=parts.length-1;j>=0;j--){var p=parts[j];p.life-=dt;if(p.life<=0){parts.splice(j,1);continue;}
      p.x+=p.vx*dt-speed*o.S*dt*.5;p.y+=p.vy*dt;p.vy+=60*dt;}
    for(j=dropped.length-1;j>=0;j--){var d=dropped[j];d.vy+=o.S*1.6*dt;d.y+=d.vy*dt;d.x-=speed*o.S*dt;d.r+=dt*4;
      if(d.y>o.hz+(o.H-o.hz)*.3){api.noise(.35,1400,.18);burst(d.x,d.y,'#e6fbff',10,120);dropped.splice(j,1);}}
    deco.forEach(function(dd){if(dd.k==='gull')dd.x-=dd.vx*dt;});
    if(hum&&phase==='fly'){try{hum.a.frequency.setTargetAtTime(74-vy*8,hum.ctx.currentTime,.1);}catch(err){}}
  }
  /** The plane has stopped on the runway: fanfare, confetti, then the win screen. */
  function land(o){
    phase='done';speed=0;stopHum();fanfare();
    talk(grand?'Atterrissage réussi! Tu as livré '+parcels+' colis!':'Atterrissage réussi! Bienvenue sur l\'île, petit pilote!',true);
    for(var i=0;i<4;i++)api.after(i*260,function(){burst(U.rnd(o.W*.2,o.W*.8),U.rnd(o.H*.2,o.H*.5),RING_COLS[Math.floor(Math.random()*3)],22,220);});
    api.after(2800,function(){var r=totalParcels?parcels/totalParcels:1;
      api.win(grand?(r>=.8?3:r>=.5?2:1):3,grand?parcels+(parcels>1?' colis livrés sur ':' colis livré sur ')+totalParcels:'Bienvenue sur l\'île, petit pilote!');});
  }
  /** Rings, stars, parcels and storms near the plane. */
  function pickups(o){
    var plx=o.px,ply=ys(o,py);
    for(var i=0;i<objs.length;i++){
      var b=objs[i];if(b.done)continue;
      var dx=(b.x-cam)*o.S,dy=(b.y-py)*o.bh;
      if(b.k==='ring'){
        if(b.x>cam)continue;b.done=true;
        if(Math.abs(b.y-py)<RING_R*1.15){b.got=now;var f=NOTES[Math.min(streak,NOTES.length-1)];streak++;
          api.tone(f,0,.4,'triangle',.22);api.tone(f*2,0,.3,'sine',.07,.05);burst(plx,ys(o,b.y),b.c,18,160);
          if(streak%5===0)talk(['Bravo!','Super pilote!','Quel beau vol!','Continue comme ça!'][(streak/5-1)%4]);}
        else streak=0;
      }else if(b.k==='star'||b.k==='parcel'){
        if(Math.sqrt(dx*dx+dy*dy)<CATCH*o.S+o.pw*.2){b.done=true;b.got=now;
          if(b.k==='star'){api.tone(1568,2093,.14,'sine',.12);burst(plx+dx,ply+dy,'#fff1a8',8,90);}
          else{parcels++;api.sfx.good();burst(plx+dx,ply+dy,'#ffb36b',16,140);if(parcels===1)talk('Un colis! On va le livrer sur l\'île.');}}
        else if(b.x<cam-.5)b.done=true;
      }else if(b.k==='storm'){
        if(invul<=0&&Math.abs(dx)<cache.r*1.7+o.pw*.3&&Math.abs(dy)<cache.r*.9+o.pw*.12){
          b.hit=now;wobble=1.2;invul=2.4;vy+=(py<b.y?-1:1)*1.4;streak=0;
          api.noise(.7,260,.4);api.sfx.bad();talk('Oups, attention aux nuages!',true);
          if(parcels>0){parcels--;dropped.push({x:plx,y:ply+o.pw*.15,vy:-o.S*.25,r:0});}}
        if(b.x<cam-1)b.done=true;
      }
    }
  }

  /* ---------- drawing ---------- */
  /** Draw a sprite (by image name) centred at x,y, width sz, rotated by a radians, optionally mirrored or squashed. */
  function spr(name,x,y,sz,a,flip,sy){var im=U.img(name);if(!im.complete||!im.naturalWidth)return;
    g.save();g.translate(x,y);if(a)g.rotate(a);g.scale(flip?-1:1,sy||1);g.drawImage(im,-sz/2,-sz/2,sz,sz);g.restore();}
  /** A five-point star path. */
  function starPath(x,y,r){g.beginPath();for(var i=0;i<10;i++){var a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}g.closePath();}
  /** One half of a glowing ring (side -1: left half, behind the plane; 1: right half, in front), so the plane threads it. */
  function ringHalf(o,b,sx,side,t){
    var ry=RING_R*o.bh*(1+.04*Math.sin(t*4+b.x)),rx=ry*.36,a0=side<0?Math.PI/2:-Math.PI/2,k=1,al=1;
    if(b.got){var e=now-b.got;k=1+e*1.6;al=Math.max(0,1-e*1.8);if(al<=0)return;}
    else if(b.done)al=.35;
    g.save();g.translate(sx,ys(o,b.y));g.scale(k,k);g.strokeStyle=b.c;g.lineCap='round';
    g.globalCompositeOperation='lighter';g.globalAlpha=al*.22;g.lineWidth=ry*.34;g.beginPath();g.ellipse(0,0,rx,ry,0,a0,a0+Math.PI);g.stroke();
    g.globalCompositeOperation='source-over';g.globalAlpha=al;g.lineWidth=ry*.13;g.beginPath();g.ellipse(0,0,rx,ry,0,a0,a0+Math.PI);g.stroke();
    g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=ry*.04;g.beginPath();g.ellipse(-ry*.02,-ry*.03,rx,ry,0,a0+.3,a0+Math.PI-.3);g.stroke();
    g.restore();
  }
  /** The plane with its spinning propeller, tilting with its climb, wobbling after a storm. */
  function drawPlane(o,t){
    var x=o.px,y=ys(o,py),s=o.pw,a=Math.max(-.3,Math.min(.3,vy*.4))+(wobble>0?Math.sin(now*18)*.18*wobble:0);
    if(!touchdown)y+=Math.sin(t*2.2)*s*.025;
    g.save();g.translate(x,y);g.rotate(a);
    if(invul>0&&Math.floor(now*8)%2)g.globalAlpha=.65;
    var im=U.img('pilote_plane');if(im.complete&&im.naturalWidth)g.drawImage(im,-s/2,-s/2,s,s);
    var spin=phase==='done'?.25:1,bx=s*.475,bh=s*.2,c=Math.cos(t*(phase==='done'?3:40));   // propeller blur in front of the nose
    g.fillStyle='rgba(90,70,50,'+(.16*spin)+')';g.beginPath();g.ellipse(bx,0,s*.025,bh,0,0,7);g.fill();
    g.strokeStyle='rgba(60,40,25,'+(.55*spin)+')';g.lineWidth=s*.022;g.lineCap='round';g.beginPath();g.moveTo(bx,-bh*c);g.lineTo(bx,bh*c);g.stroke();
    g.restore();
  }
  /** Boats, dolphins and turtles on the sea (foreground layer). */
  function drawSea(o,d,sx,t){
    var y=o.hz+(o.H-o.hz)*d.y,sz=o.S*(d.k==='boat'?.24:.16)*(.7+d.y*.5);
    if(d.k==='dolphin'){var j=Math.sin(t*1.4+d.ph);if(j>0){P.shadow(g,sx,y,sz*.3);spr('dolphin',sx,y-j*sz*.55,sz,-Math.cos(t*1.4+d.ph)*.6,true);}
      else if(j>-.25){g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=3;g.beginPath();g.ellipse(sx,y,sz*.25*(1+j*2),sz*.05,0,0,7);g.stroke();}
      return;}
    var bob=Math.sin(t*2+d.ph)*sz*.03;
    P.shadow(g,sx,y+sz*.1,sz*.4);spr(d.k,sx,y-sz*.3+bob,sz,Math.sin(t*1.5+d.ph)*.05,true);
    g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.ellipse(sx,y+sz*.12,sz*.38,sz*.05,0,0,7);g.fill();
  }
  /** The landing island: palms behind, the Blender island with its runway, a child waving at the end. */
  function drawIsland(o,t){
    var ix=o.px+(islandX(o)-cam)*o.S,s=o.isz,ry=o.icy-s*.055;
    if(ix-s/2>o.W||ix+s/2<0)return;
    spr('palm_a',ix-s*.4,ry-o.S*.13,o.S*.34,0);spr('palm_a',ix+s*.34,ry-o.S*.15,o.S*.38,0,true);
    spr('pilote_island',ix,o.icy,s,0);
    spr('kid',ix+s*.3,ry-o.S*.05,o.S*.12,Math.sin(t*5)*.06);
  }
  /** Top HUD: a trip line from the start to the island with the little plane on it, and the parcel count. */
  function hud(o){
    var cw=118,cx=o.W-cw-16,pw=o.port?cx-84-10:Math.min(o.W*.38,420),x0=o.port?84:(o.W-pw)/2,y0=16,ph=52,my=y0+ph/2;
    g.fillStyle='rgba(255,246,228,.92)';U.rrect(g,x0,y0,pw,ph,ph/2);g.fill();
    var a=x0+30,b=x0+pw-40,f=Math.min(1,cam/(L+.8));
    g.lineWidth=4;g.strokeStyle='#9cc6d6';g.setLineDash([8,8]);g.beginPath();g.moveTo(a,my);g.lineTo(b,my);g.stroke();g.setLineDash([]);
    g.strokeStyle='#1fa8c0';g.beginPath();g.moveTo(a,my);g.lineTo(a+(b-a)*f,my);g.stroke();
    g.fillStyle='#1fa8c0';g.beginPath();g.arc(a,my,7,0,7);g.fill();
    g.fillStyle='#5dbb63';g.beginPath();g.ellipse(b+8,my+10,20,12,0,Math.PI,0);g.fill();
    spr('palm_a',b+8,my-6,30,0);
    spr('pilote_plane',a+(b-a)*f,my-2,44,0);
    g.fillStyle='rgba(255,246,228,.92)';U.rrect(g,cx,y0,cw,ph,ph/2);g.fill();
    spr('pilote_parcel',cx+34,my,46,0);
    g.fillStyle=P.PAL.ink;g.font='800 30px '+U.FONT;g.textAlign='center';g.textBaseline='middle';g.fillText(String(parcels),cx+cw-34,my+2);
  }
  /** Picture-only hint until the first touch: a fingertip sliding up and down beside the plane, with arrows. */
  function hint(o,t){
    var x=o.px+o.S*.34,y=ys(o,.5)+Math.sin(t*2.4)*o.bh*.22;
    g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=5;g.lineCap='round';g.lineJoin='round';
    [[-1,ys(o,.12)],[1,ys(o,.88)]].forEach(function(e){g.beginPath();g.moveTo(x,ys(o,.5)+e[0]*o.bh*.1);g.lineTo(x,e[1]);
      g.moveTo(x-14,e[1]-e[0]*16);g.lineTo(x,e[1]);g.lineTo(x+14,e[1]-e[0]*16);g.stroke();});
    g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.arc(x,y,42+Math.sin(t*6)*4,0,7);g.fill();
    g.fillStyle='rgba(255,236,214,.95)';g.strokeStyle='rgba(23,50,74,.5)';g.lineWidth=3;g.beginPath();g.arc(x,y,26,0,7);g.fill();g.stroke();
  }
  /** Stars and parcels waiting in the air, with a soft glow; they pop when caught. */
  function drawPickup(o,b,sx,t){
    var S=o.S,e=b.got?now-b.got:0;if(e>.35)return;
    var gk=1+e*3,y=ys(o,b.y)+Math.sin(t*3+b.x*4)*4,gr=S*.07*gk;
    g.save();g.globalAlpha=1-e/.35;
    var gl=g.createRadialGradient(sx,y,0,sx,y,gr);gl.addColorStop(0,b.k==='star'?'rgba(255,240,150,.7)':'rgba(255,200,120,.6)');gl.addColorStop(1,'rgba(255,240,150,0)');
    g.fillStyle=gl;g.fillRect(sx-gr,y-gr,gr*2,gr*2);
    if(b.k==='star'){g.translate(sx,y);g.scale(Math.cos(t*3+b.x)*gk,gk);starPath(0,0,S*.035);g.fillStyle='#ffd84a';g.fill();g.strokeStyle='#e8a317';g.lineWidth=2;g.stroke();}
    else spr('pilote_parcel',sx,y,S*.11*gk,Math.sin(t*2+b.x)*.12);
    g.restore();
  }
  /** A grey storm cloud, with a little lightning flash now and then (and when hit). */
  function drawStorm(o,b,sx,t){
    var pw=cache.storm.width/DPR,ph=cache.storm.height/DPR,y=ys(o,b.y);
    g.drawImage(cache.storm,sx-pw*.75,y-ph*.6,pw*1.5,ph*1.5);
    if((b.hit&&now-b.hit<.4)||Math.sin(t*2.3+b.ph*1.7)>.985){var ly=y+ph*.3;g.strokeStyle='#fff6a0';g.lineWidth=4;g.lineJoin='round';
      g.beginPath();g.moveTo(sx,ly);g.lineTo(sx-8,ly+18);g.lineTo(sx+4,ly+20);g.lineTo(sx-6,ly+40);g.stroke();}
  }

  /** Paint one frame, back to front. */
  function draw(o,t){
    var W=o.W,H=o.H,S=o.S,i,b,sx;caches(o);
    g.drawImage(cache.sky,0,0,W,H);
    var pr=cache.puff,pw=pr.width/DPR,ph=pr.height/DPR,span=W+pw*2;
    g.globalAlpha=.85;
    for(i=0;i<7;i++){var sc=.55+.25*((i*3)%3),cx=((i*W*.31-cam*S*.22+i*i*37)%span+span)%span-pw;g.drawImage(pr,cx,H*(.08+.09*((i*5)%4)),pw*sc,ph*sc);}
    g.globalAlpha=1;
    if(cache.far){var fw=cache.far.width/DPR,fh=cache.far.height/DPR,off=((cam*S*.1)%fw+fw)%fw;for(sx=-off;sx<W;sx+=fw)g.drawImage(cache.far,sx,o.hz-fh,fw,fh);}
    P.sea(g,0,o.hz,W,H-o.hz,cam*2);
    deco.forEach(function(d){if(d.k==='gull')return;var x=o.px+(d.x-cam)*S;if(x>-S*.3&&x<W+S*.3)drawSea(o,d,x,t);});
    drawIsland(o,t);
    // the plane's soft shadow on the water, or on the runway once it is over the island
    var over=phase!=='fly'&&cam>islandX(o)-o.isz/S*.45,gy=over?o.icy-o.isz*.055:o.hz+(H-o.hz)*.42,alt=Math.max(0,gy-ys(o,py));
    P.shadow(g,o.px,gy,o.pw*.5*(1-Math.min(.5,alt/H)));
    for(i=0;i<objs.length;i++){b=objs[i];sx=o.px+(b.x-cam)*S;if(sx<-S*.4||sx>W+S*.4)continue;
      if(b.k==='storm')drawStorm(o,b,sx,t);else if(b.k==='ring')ringHalf(o,b,sx,-1,t);else drawPickup(o,b,sx,t);}
    deco.forEach(function(d){if(d.k!=='gull')return;var x=o.px+(d.x-cam)*S;
      if(x>-S*.2&&x<W+S*.2)spr('pilote_gull',x,ys(o,d.y),S*.13,Math.sin(t*1.3+d.ph)*.08,true,.75+.25*Math.sin(t*6+d.ph));});
    dropped.forEach(function(d){spr('pilote_parcel',d.x,d.y,S*.08,d.r);});
    drawPlane(o,t);
    for(i=0;i<objs.length;i++){b=objs[i];if(b.k!=='ring')continue;sx=o.px+(b.x-cam)*S;if(sx>-S*.4&&sx<W+S*.4)ringHalf(o,b,sx,1,t);}
    g.globalCompositeOperation='lighter';
    parts.forEach(function(p){g.globalAlpha=Math.min(1,p.life/p.max*1.4);g.fillStyle=p.col;if(p.star){starPath(p.x,p.y,p.sz*1.3);g.fill();}else{g.beginPath();g.arc(p.x,p.y,p.sz*.6,0,7);g.fill();}});
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    if(!touched&&phase==='fly')hint(o,t);
    hud(o);
    P.finish(g,W,H);
  }

  api.loop(function(dt,t){var o=geo();update(dt,o);draw(o,t);});
}});
})();
