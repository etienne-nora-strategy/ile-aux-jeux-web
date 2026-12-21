/* Le hublot : in the plane, the children push the window shade up and look outside. A painted sky
   scrolls past in parallax layers (sea, islands, a boat, a dolphin, birds, a rainbow, another plane,
   a hot-air balloon, clouds), and the trip moves from day to sunset to night (moon and stars).
   Petit: tap anything to hear its name and see it react; 10 discoveries win. No fail state.
   Grand: six spoken missions ("Trouve l'arc-en-ciel!", "Compte les oiseaux"); wrong taps get a gentle
   nudge, and fewer nudges give more stars. A quiet engine hum plays underneath. */
(function(){
'use strict';
var hum=null;   // engine-hum audio nodes of the running game; stop() fades them out

/** Very quiet looping brown-noise "engine hum" on the shared audio context. */
function startHum(api){
  var A=api.audio.ctx;if(!A)return null;
  var n=A.sampleRate*4,buf=A.createBuffer(1,n,A.sampleRate),d=buf.getChannelData(0),last=0,i,fade=A.sampleRate*.05;
  for(i=0;i<n;i++){last=(last+.02*(Math.random()*2-1))/1.02;d[i]=last*3.5*Math.min(1,i/fade,(n-i)/fade);}
  var s=A.createBufferSource();s.buffer=buf;s.loop=true;
  var f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=240;
  var gn=A.createGain();gn.gain.setValueAtTime(0,A.currentTime);gn.gain.linearRampToValueAtTime(.35,A.currentTime+2.5);
  s.connect(f);f.connect(gn);gn.connect(api.audio.master);s.start();
  return {s:s,g:gn,A:A};
}

/** Rounded-rectangle sub-path without beginPath, so it can be combined with other shapes (even-odd holes). */
function roundPath(g,x,y,w,h,r){g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
/** Linear blend of two [r,g,b] colours. */
function lerpRGB(a,b,k){return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];}
/** Colour at time-of-day tod from keyframes [[tod,[r,g,b]],...]. */
function keyed(keys,tod){
  for(var i=1;i<keys.length;i++)if(tod<=keys[i][0]){var a=keys[i-1],b=keys[i];return lerpRGB(a[1],b[1],(tod-a[0])/(b[0]-a[0]));}
  return keys[keys.length-1][1];
}
/** [r,g,b] (+ alpha) to a CSS colour. */
function rgb(c,a){return 'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+(a==null?1:a)+')';}

// Sky gradient (top, bottom) and the haze laid over the scenery layer, from day (0) to night (1).
var SKY_TOP=[[0,[63,169,224]],[.45,[96,160,220]],[.6,[120,110,190]],[.78,[40,48,110]],[1,[18,26,66]]];
var SKY_BOT=[[0,[214,240,242]],[.45,[255,228,190]],[.6,[255,170,130]],[.78,[110,90,150]],[1,[44,56,112]]];
var HAZE=[[0,[255,240,220],0],[.45,[255,190,140],.12],[.62,[255,120,90],.28],[.8,[30,40,100],.45],[1,[16,24,70],.55]];
/** Haze colour+alpha for the scenery at time of day tod. */
function haze(tod){
  for(var i=1;i<HAZE.length;i++)if(tod<=HAZE[i][0]){var a=HAZE[i-1],b=HAZE[i],k=(tod-a[0])/(b[0]-a[0]);return rgb(lerpRGB(a[1],b[1],k),a[2]+(b[2]-a[2])*k);}
  return rgb(HAZE[HAZE.length-1][1],HAZE[HAZE.length-1][2]);
}

Ile.register({id:'hublot',title:'Le hublot',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#ecdcbf"/><rect x="44" y="8" width="112" height="114" rx="46" fill="#fff6e4"/><clipPath id="hw"><rect x="54" y="18" width="92" height="94" rx="38"/></clipPath><g clip-path="url(#hw)"><rect x="40" y="10" width="120" height="110" fill="#8fd0f2"/><rect x="40" y="80" width="120" height="40" fill="#1fa8c0"/><circle cx="122" cy="40" r="10" fill="#ffd95a"/><path d="M62 70a12 12 0 0122-6a10 10 0 0118 6z" fill="#fff"/><path d="M96 90q14-14 28 0z" fill="#5dbb63"/><path d="M90 46l24-6l6 3l-24 7z" fill="#fff"/><path d="M90 46l-4-7h4l4 6z" fill="#ff7b5c"/><rect x="40" y="10" width="120" height="22" fill="#e9dcc4"/><rect x="88" y="28" width="24" height="6" rx="3" fill="#c9b48f"/></g><rect x="54" y="18" width="92" height="94" rx="38" fill="none" stroke="#c9b48f" stroke-width="4"/></svg>',
start:function(api){
  var P=Ile.paint,U=Ile.util,Cv=api.canvas(),g=Cv.ctx,grand=api.level==='grand',rnd=U.rnd;
  ['hublot_avion','hublot_ballon','hublot_oiseau_a','hublot_oiseau_b','boat','dolphin','palm_a','volcano'].forEach(U.img);
  hum=startHum(api);

  /* ---------- layout and cached painted layers ---------- */
  var L={},wall=null,layer=null,clouds=null,isles={};
  /** Size the window for the screen: wide rounded window in landscape, tall oval in portrait. */
  function layout(){
    var W=Cv.w,H=Cv.h,portrait=H>W;
    var top=Math.max(72,Math.min(98,H*.11)),bot=Math.max(88,Math.min(124,H*.15));
    var wh=H-top-bot,ww=Math.min(W*(portrait?.86:.74),wh*2);
    L={W:W,H:H,wx:(W-ww)/2,wy:top,ww:ww,wh:wh,r:Math.min(ww,wh)*.42,U:Math.min(ww,wh),top:top,bot:bot,hz:top+wh*.6,d:Math.min(devicePixelRatio||1,2)};
    wall=buildWall();
    var c=document.createElement('canvas');c.width=Math.ceil(ww*L.d);c.height=Math.ceil(wh*L.d);layer={c:c,x:c.getContext('2d')};
  }
  /** Paint (once per size) the cabin wall with its window bay, a hole where the window is, and the inner shadow of the frame. */
  function buildWall(){
    var c=document.createElement('canvas'),d=L.d;c.width=Math.ceil(L.W*d);c.height=Math.ceil(L.H*d);
    var x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);
    var gr=x.createLinearGradient(0,0,0,L.H);gr.addColorStop(0,'#f7eddb');gr.addColorStop(1,'#dbc6a2');x.fillStyle=gr;x.fillRect(0,0,L.W,L.H);
    x.globalAlpha=.45;x.fillStyle=P.pattern(x,'paper');x.fillRect(0,0,L.W,L.H);x.globalAlpha=1;
    // warm cabin light spilling from above
    var lg=x.createRadialGradient(L.W/2,-L.H*.1,0,L.W/2,-L.H*.1,L.H*.9);lg.addColorStop(0,'rgba(255,226,160,.35)');lg.addColorStop(1,'rgba(255,226,160,0)');x.fillStyle=lg;x.fillRect(0,0,L.W,L.H);
    // panel seams either side of the window
    x.strokeStyle='rgba(120,88,48,.16)';x.lineWidth=2;
    [L.wx-L.U*.22,L.wx+L.ww+L.U*.22].forEach(function(sx){if(sx>8&&sx<L.W-8){x.beginPath();x.moveTo(sx,0);x.lineTo(sx,L.H);x.stroke();}});
    // raised window bay with a soft drop shadow, then a recessed bevel ring
    var pad=Math.max(12,L.U*.055);
    x.save();x.shadowColor='rgba(80,50,20,.35)';x.shadowBlur=20;x.shadowOffsetY=7;
    x.beginPath();roundPath(x,L.wx-pad,L.wy-pad,L.ww+pad*2,L.wh+pad*2,L.r+pad);
    var bz=x.createLinearGradient(0,L.wy-pad,0,L.wy+L.wh+pad);bz.addColorStop(0,'#fffaf0');bz.addColorStop(1,'#d2bd98');x.fillStyle=bz;x.fill();x.restore();
    var p2=pad*.4;x.beginPath();roundPath(x,L.wx-p2,L.wy-p2,L.ww+p2*2,L.wh+p2*2,L.r+p2);
    var bv=x.createLinearGradient(0,L.wy,0,L.wy+L.wh);bv.addColorStop(0,'#c4ad86');bv.addColorStop(1,'#f3e7d0');x.fillStyle=bv;x.fill();
    // cut the window
    x.globalCompositeOperation='destination-out';x.beginPath();roundPath(x,L.wx,L.wy,L.ww,L.wh,L.r);x.fill();x.globalCompositeOperation='source-over';
    // inner shadow of the thick frame, falling onto the view
    x.save();x.beginPath();roundPath(x,L.wx,L.wy,L.ww,L.wh,L.r);x.clip();
    x.shadowColor='rgba(40,25,10,.5)';x.shadowBlur=26;x.shadowOffsetY=9;x.fillStyle='#000';
    x.beginPath();x.rect(L.wx-300,L.wy-300,L.ww+600,L.wh+600);roundPath(x,L.wx,L.wy,L.ww,L.wh,L.r);x.fill('evenodd');x.restore();
    return c;
  }
  /** Pre-paint three cloud shapes, each white and rainy-grey. Returns [[white, grey], ...]. */
  function buildClouds(){
    var shapes=[[[150,92,46],[92,104,32],[210,100,36]],[[130,96,40],[188,88,44],[240,106,28],[78,108,26]],[[150,100,38],[104,108,28],[196,106,30]]];
    return shapes.map(function(sh){
      return [0,1].map(function(rain){
        var c=document.createElement('canvas');c.width=300;c.height=150;var x=c.getContext('2d');
        sh.forEach(function(b){P.cloud(x,b[0],b[1],b[2]);});
        if(rain){x.globalCompositeOperation='source-atop';x.fillStyle='rgba(92,104,135,.5)';x.fillRect(0,0,300,150);}
        return c;
      });
    });
  }
  /** Pre-paint an island (sand, green hill, palms; optionally a volcano), once its sprites have loaded. */
  function island(volc){
    var key=volc?'v':'p';if(isles[key])return isles[key];
    var pa=U.img('palm_a'),vo=U.img('volcano');
    if(!pa.complete||!pa.naturalWidth||(volc&&(!vo.complete||!vo.naturalWidth)))return null;
    var c=document.createElement('canvas');c.width=400;c.height=240;var x=c.getContext('2d');
    x.fillStyle='rgba(255,255,255,.55)';x.beginPath();x.ellipse(200,206,186,26,0,0,7);x.fill();
    x.fillStyle=P.pattern(x,'sand');x.beginPath();x.ellipse(200,202,170,20,0,0,7);x.fill();
    if(volc)x.drawImage(vo,9,141,366,112,30,96,340,104);   // the mountain only, not the sprite's own sand base
    var hg=x.createLinearGradient(0,120,0,200);hg.addColorStop(0,'#5dbb63');hg.addColorStop(1,'#2f8f4e');x.fillStyle=hg;
    x.beginPath();x.moveTo(60,200);x.quadraticCurveTo(volc?120:140,volc?150:110,200,volc?160:128);x.quadraticCurveTo(290,volc?150:118,340,200);x.closePath();x.fill();
    x.save();x.clip();x.globalAlpha=.5;x.fillStyle=P.pattern(x,'grass');x.fillRect(0,0,400,240);x.restore();
    x.drawImage(pa,volc?70:120,volc?70:40,130,130);x.save();x.translate(volc?330:300,volc?90:70);x.scale(-1,1);x.drawImage(pa,0,0,105,105);x.restore();
    return isles[key]=c;
  }

  /* ---------- what passes by the window ---------- */
  var things=[],tod=0,todTarget=0,t=0,sparks=[],rains=[];
  var NAMES={nuage:'Un nuage! Oh, il pleut!',oiseau:'Un oiseau!',bateau:'Un bateau! Pouet pouet!',ile:'Une île!',ilev:'Une île avec un volcan!',
    arcenciel:'Un arc-en-ciel!',avion:'Un autre avion! Bonjour!',ballon:'Une montgolfière!',dauphin:'Un dauphin! Hop!',soleil:'Le soleil!',lune:'La lune! Bonne nuit, la lune!',etoiles:'Les étoiles!'};
  var NIGHT_OK=['oiseau','bateau','ile','avion','nuage'];
  /** Is this kind plausible at the current time of day (no rainbow or balloon at night)? */
  function avail(k){return tod<.7||NIGHT_OK.indexOf(k)>=0;}
  /** Create a moving thing of a kind, entering from the right unless fx is given. */
  function spawn(k,o){
    var th={k:k,fx:1.25,fy:.4,v:.03,s:.1,z:5,react:0,seen:false,ph:Math.random()*10,age:0};
    if(k==='nuage'){th.s=rnd(.16,.4);th.fy=th.s>.3?rnd(.45,.8):rnd(.08,.6);th.v=.02+th.s*.11;th.z=4+th.s*10;th.var=Math.floor(Math.random()*3);}
    else if(k==='oiseau'){th.s=rnd(.08,.11);th.fy=rnd(.15,.5);th.v=rnd(.05,.08);th.z=7;}
    else if(k==='bateau'){th.s=.19;th.fy=rnd(.76,.9);th.v=.026;th.z=3;}
    else if(k==='ile'){th.s=rnd(.3,.4);th.fy=rnd(.64,.7);th.v=.02;th.z=2;th.volc=Math.random()<.45;}
    else if(k==='arcenciel'){th.s=.5;th.fy=.6;th.v=.02;th.z=0;th.fx=1.5;}
    else if(k==='avion'){th.s=.17;th.fy=rnd(.12,.32);th.v=rnd(.08,.11);th.z=5;}
    else if(k==='ballon'){th.s=.22;th.fy=rnd(.3,.45);th.v=.022;th.z=5;}
    else if(k==='dauphin'){th.s=.13;th.fy=rnd(.78,.88);th.v=.02;th.z=3;}
    for(var p in o)th[p]=o[p];
    things.push(th);return th;
  }
  /** Screen position and size (px) of a thing this frame. */
  function where(th){
    var S=th.s*L.U,X=L.wx+th.fx*L.ww,Y=L.wy+th.fy*L.wh;
    if(th.k==='dauphin'){var j=jump(th);Y-=j.h*S*1.4;}
    else if(th.k==='oiseau'||th.k==='ballon')Y+=Math.sin(t*1.3+th.ph)*S*.12;
    return {X:X,Y:Y,S:S};
  }
  /** Dolphin jump cycle: h (0..1 height) and a (rotation); a tap starts a higher jump right away. */
  function jump(th){
    var p=((t+th.ph)%3.4)/1.1,boost=th.react>0?1.4:1;
    if(th.react>0){p=1-th.react/1.6;}
    return p<1?{h:Math.sin(p*Math.PI)*boost,a:(p-.5)*1.4,up:true}:{h:0,a:0,up:false};
  }
  // fixed sky bodies: their position follows the time of day
  var sun={k:'soleil',react:0,seen:false,fixed:true},moon={k:'lune',react:0,seen:false,fixed:true},starsT={k:'etoiles',react:0,seen:false,fixed:true};
  var STARS=[];(function(){for(var i=0;i<46;i++)STARS.push([Math.random(),Math.random()*.56,.6+Math.random()*1.6,Math.random()*6]);})();
  /** Sun (sinking toward the horizon at sunset) and moon (rising at night) positions in px. */
  function sunPos(){return {X:L.wx+L.ww*.76,Y:L.wy+L.wh*(.16+Math.min(1,tod/.72)*.44),S:L.U*.09,on:tod<.74};}
  function moonPos(){var k=Math.max(0,Math.min(1,(tod-.62)/.3));return {X:L.wx+L.ww*.26,Y:L.wy+L.wh*(.6-k*.42),S:L.U*.08,on:tod>.62};}

  /* ---------- drawing ---------- */
  /** Sky gradient, stars, moon and sun (behind the scenery). */
  function drawSky(){
    var gr=g.createLinearGradient(0,L.wy,0,L.hz);gr.addColorStop(0,rgb(keyed(SKY_TOP,tod)));gr.addColorStop(1,rgb(keyed(SKY_BOT,tod)));
    g.fillStyle=gr;g.fillRect(L.wx,L.wy,L.ww,L.wh);
    var sa=Math.max(0,Math.min(1,(tod-.62)/.2));
    if(sa>0){for(var i=0;i<STARS.length;i++){var s=STARS[i],tw=.55+.45*Math.sin(t*2+s[3])+(starsT.react>0?.5:0);
      g.fillStyle='rgba(255,250,220,'+(sa*Math.min(1,tw))+')';var r=s[2]*(starsT.react>0?1.6:1);
      g.beginPath();g.arc(L.wx+s[0]*L.ww,L.wy+s[1]*L.wh,r,0,7);g.fill();}}
    var m=moonPos();
    if(m.on){var glow=1+(moon.react>0?.6*Math.sin(moon.react*6):0),mg=g.createRadialGradient(m.X,m.Y,m.S*.8,m.X,m.Y,m.S*3*glow);
      mg.addColorStop(0,'rgba(255,248,210,.45)');mg.addColorStop(1,'rgba(255,248,210,0)');g.fillStyle=mg;g.fillRect(m.X-m.S*4,m.Y-m.S*4,m.S*8,m.S*8);
      var md=g.createRadialGradient(m.X-m.S*.3,m.Y-m.S*.3,m.S*.1,m.X,m.Y,m.S);md.addColorStop(0,'#fffbe6');md.addColorStop(1,'#efe0a8');
      g.fillStyle=md;g.beginPath();g.arc(m.X,m.Y,m.S,0,7);g.fill();
      g.fillStyle='rgba(190,170,110,.35)';[[.35,-.3,.18],[-.3,.25,.14],[.2,.45,.1]].forEach(function(c){g.beginPath();g.arc(m.X+c[0]*m.S,m.Y+c[1]*m.S,c[2]*m.S,0,7);g.fill();});
      // a sleepy smiling face; one eye winks open when tapped
      g.strokeStyle='#8a7346';g.lineWidth=Math.max(2,m.S*.07);g.lineCap='round';
      g.beginPath();g.arc(m.X-m.S*.32,m.Y-m.S*.05,m.S*.14,.2,Math.PI-.2);g.stroke();
      if(moon.react>0){g.fillStyle='#8a7346';g.beginPath();g.arc(m.X+m.S*.3,m.Y-m.S*.02,m.S*.09,0,7);g.fill();}
      else{g.beginPath();g.arc(m.X+m.S*.3,m.Y-m.S*.05,m.S*.14,.2,Math.PI-.2);g.stroke();}
      g.beginPath();g.arc(m.X,m.Y+m.S*.22,m.S*.22,.3,Math.PI-.3);g.stroke();}
    var s0=sunPos();
    if(s0.on){var k=Math.min(1,tod/.6),pulse=1+(sun.react>0?.35*Math.sin(sun.react*8):0);
      var sg=g.createRadialGradient(s0.X,s0.Y,s0.S*.5,s0.X,s0.Y,s0.S*4.5*pulse);sg.addColorStop(0,'rgba(255,214,120,.6)');sg.addColorStop(1,'rgba(255,190,110,0)');
      g.fillStyle=sg;g.fillRect(s0.X-s0.S*5,s0.Y-s0.S*5,s0.S*10,s0.S*10);
      var sd=g.createRadialGradient(s0.X-s0.S*.3,s0.Y-s0.S*.3,s0.S*.1,s0.X,s0.Y,s0.S);sd.addColorStop(0,'#fff3c4');sd.addColorStop(1,rgb(lerpRGB([255,207,90],[255,120,70],k*k)));
      g.fillStyle=sd;g.beginPath();g.arc(s0.X,s0.Y,s0.S*pulse,0,7);g.fill();}
  }
  /** Sea band with painted ripples drifting left, horizon haze and sun sparkles. */
  function drawSea(x){
    var y=L.hz,h=L.wy+L.wh-y,gr=x.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,'#7fd6e2');gr.addColorStop(.25,'#3fbcd0');gr.addColorStop(1,P.PAL.seaDeep);
    x.fillStyle=gr;x.fillRect(L.wx,y,L.ww,h);
    x.save();x.globalAlpha=.55;x.translate(L.wx-(t*14)%256,0);x.fillStyle=P.pattern(x,'sea');x.fillRect(0,y,L.ww+256,h);x.restore();
    var hg=x.createLinearGradient(0,y-L.wh*.06,0,y+L.wh*.06);hg.addColorStop(0,'rgba(255,255,255,0)');hg.addColorStop(.5,'rgba(255,250,235,.55)');hg.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=hg;x.fillRect(L.wx,y-L.wh*.06,L.ww,L.wh*.12);
    x.fillStyle='rgba(255,255,255,.7)';
    for(var i=0;i<18;i++){var s=Math.sin(t*2+i*1.7);if(s>.55){var px=L.wx+(((i*137.5)-t*20)%L.ww+L.ww)%L.ww,py=y+8+((i*53.3)%(h-12));x.fillRect(px,py,3+s*5,2);}}
  }
  /** Draw a sprite centred on X with its base at Y, optionally mirrored, rotated and squashed. */
  function spr(x,name,X,Y,S,flip,rot,sy){
    var im=U.img(name);if(!im.complete||!im.naturalWidth)return;
    x.save();x.translate(X,Y);if(rot)x.rotate(rot);x.scale(flip?-1:1,sy||1);x.drawImage(im,-S/2,-S/2,S,S);x.restore();
  }
  /** Draw one moving thing onto the scenery layer x. */
  function drawThing(x,th){
    var w=where(th),X=w.X,Y=w.Y,S=w.S,r=th.react;
    switch(th.k){
      case 'nuage':
        var cl=clouds[th.var][r>0?1:0],cw=S*2.1;x.globalAlpha=th.z>7?.92:1;
        x.drawImage(cl,X-cw/2,Y-cw/4-(r>0?Math.sin(r*10)*S*.04:0),cw,cw/2);x.globalAlpha=1;
        if(r>0&&Math.random()<.9)rains.push({x:X+rnd(-S*.6,S*.6),y:Y+S*.2,v:rnd(260,360),life:1});
        break;
      case 'oiseau':
        var fast=r>0?14:5;spr(x,Math.floor(t*fast+th.ph)%2?'hublot_oiseau_a':'hublot_oiseau_b',X,Y,S*1.8,true,0);
        if(th.num){x.fillStyle='#fff6e4';x.beginPath();x.arc(X,Y-S*.75,Math.max(16,S*.32),0,7);x.fill();
          x.fillStyle=P.PAL.ink;x.font='800 '+Math.round(Math.max(20,S*.42))+'px '+U.FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(th.num,X,Y-S*.73);}
        break;
      case 'bateau':
        var bob=Math.sin(t*2+th.ph)*S*.03+(r>0?-Math.abs(Math.sin(r*9))*S*.08:0);
        x.fillStyle='rgba(255,255,255,.6)';x.beginPath();x.ellipse(X+S*.55,Y+S*.12,S*.55,S*.05,0,0,7);x.fill();
        spr(x,'boat',X,Y+bob,S,true,0);
        if(r>0){x.fillStyle='rgba(255,255,255,'+Math.min(.85,r)+')';for(var i=0;i<3;i++){x.beginPath();x.arc(X-S*.1+i*S*.12,Y-S*.45-(1.6-r)*S*.35-i*S*.12,S*(.08+i*.03),0,7);x.fill();}}
        break;
      case 'ile':
        var im=island(th.volc);if(!im)break;var iw=S*2.2,sq=r>0?1+Math.sin(r*12)*.06*r:1;
        x.drawImage(im,X-iw/2*sq,Y-iw*.6/sq*.98,iw*sq,iw*.6/sq);
        break;
      case 'arcenciel':
        var R=S,a=r>0?.95:.55,cols=['#ff5d5d','#ff9f43','#ffd95a','#5dbb63','#3fa9e0','#5a6fd6','#9b6bd6'],bw=R*.05;
        x.save();x.lineWidth=bw+1;
        for(i=0;i<7;i++){x.strokeStyle=cols[i];x.globalAlpha=a*(r>0?.85+.15*Math.sin(t*12+i):1);x.beginPath();x.arc(X,Y,R-i*bw,Math.PI,0);x.stroke();}
        x.restore();
        break;
      case 'avion':
        spr(x,'hublot_avion',X,Y,S*1.5,true,r>0?Math.sin(r*12)*.25:0);
        if(tod>.6&&Math.sin(t*6+th.ph)>.4){x.fillStyle='#ff4d4d';x.beginPath();x.arc(X+S*.05,Y+S*.02,S*.05,0,7);x.fill();}
        break;
      case 'ballon':
        if(r>0){var fg=x.createRadialGradient(X,Y+S*.22,0,X,Y+S*.22,S*.35);fg.addColorStop(0,'rgba(255,200,90,.95)');fg.addColorStop(1,'rgba(255,120,40,0)');x.fillStyle=fg;x.fillRect(X-S*.4,Y-S*.15,S*.8,S*.8);}
        spr(x,'hublot_ballon',X,Y,S*1.5,false,Math.sin(t*.9+th.ph)*.04);
        break;
      case 'dauphin':
        var j=jump(th);
        if(j.up)spr(x,'dolphin',X,Y,S*1.3,true,j.a);
        x.strokeStyle='rgba(255,255,255,.65)';x.lineWidth=2;x.beginPath();x.ellipse(X,L.wy+th.fy*L.wh+S*.08,S*(.3+(j.up?.2:0)),S*.05,0,0,7);x.stroke();
        break;
    }
  }
  /** Raised window shade: cream plastic panel with ribs and a handle, covering the top of the window. */
  function drawShade(){
    var h=L.wh*shade*.93;if(h<2)return;   // closed, a strip of sky still peeks under it, and the handle stays clear of the frame
    var gr=g.createLinearGradient(0,L.wy,0,L.wy+h);gr.addColorStop(0,'#f4ecdc');gr.addColorStop(1,'#dccdb2');g.fillStyle=gr;g.fillRect(L.wx,L.wy,L.ww,h);
    g.strokeStyle='rgba(140,110,70,.14)';g.lineWidth=2;
    for(var y=L.wy+h-18;y>L.wy;y-=22){g.beginPath();g.moveTo(L.wx,y);g.lineTo(L.wx+L.ww,y);g.stroke();}
    var sh=g.createLinearGradient(0,L.wy+h,0,L.wy+h+16);sh.addColorStop(0,'rgba(40,25,10,.3)');sh.addColorStop(1,'rgba(40,25,10,0)');g.fillStyle=sh;g.fillRect(L.wx,L.wy+h,L.ww,16);
    g.fillStyle='#c4ad86';g.fillRect(L.wx,L.wy+h-8,L.ww,8);
    var hw=Math.max(90,L.ww*.22);g.fillStyle='#b39a70';U.rrect(g,L.wx+L.ww/2-hw/2,L.wy+h-14,hw,22,11);g.fill();
    g.fillStyle='rgba(255,255,255,.5)';U.rrect(g,L.wx+L.ww/2-hw/2+6,L.wy+h-12,hw-12,6,3);g.fill();
    if(!opened&&!drag){ // painted hint: a bouncing arrow over the handle
      var ay=L.wy+h-50-Math.abs(Math.sin(t*3))*24,ax=L.wx+L.ww/2;
      g.fillStyle='rgba(255,123,92,.95)';g.beginPath();g.moveTo(ax,ay-34);g.lineTo(ax+28,ay);g.lineTo(ax+11,ay);g.lineTo(ax+11,ay+26);g.lineTo(ax-11,ay+26);g.lineTo(ax-11,ay);g.lineTo(ax-28,ay);g.closePath();g.fill();
    }
  }
  /** Mission card above the window (grand): a picture of what to find. Tap it to hear the mission again. */
  function drawCard(){
    if(!mission)return;var c=cardBox();
    g.save();g.shadowColor='rgba(60,30,10,.25)';g.shadowBlur=10;g.shadowOffsetY=4;g.fillStyle=P.PAL.paper;U.rrect(g,c.x,c.y,c.w,c.h,18);g.fill();g.restore();
    P.shade(g,c.x,c.y,c.w,c.h);
    var s=c.h*.8,cx=c.x+c.w*.4,cy=c.y+c.h/2,k=mission.kind;
    if(k==='arcenciel'){var cols=['#ff5d5d','#ff9f43','#ffd95a','#5dbb63','#3fa9e0','#9b6bd6'];g.lineWidth=s*.07;for(var i=0;i<6;i++){g.strokeStyle=cols[i];g.beginPath();g.arc(cx,cy+s*.3,s*.5-i*s*.07,Math.PI,0);g.stroke();}}
    else if(k==='lune'){g.fillStyle='#efe0a8';g.beginPath();g.arc(cx,cy,s*.36,0,7);g.fill();}
    else if(k==='ile'){var im=island(false);if(im)g.drawImage(im,cx-s*.7,cy-s*.4,s*1.4,s*.84);}
    else{var name={bateau:'boat',ballon:'hublot_ballon',avion:'hublot_avion',dauphin:'dolphin',oiseau:'hublot_oiseau_a'}[k];spr(g,name,cx,cy,s*1.1,k!=='ballon',0);}
    g.fillStyle=P.PAL.coral;g.font='800 '+Math.round(c.h*.55)+'px '+U.FONT;g.textAlign='center';g.textBaseline='middle';g.fillText('?',c.x+c.w*.82,cy+2);
  }
  /** Box of the mission card, in px. */
  function cardBox(){var h=L.top-16,w=Math.min(190,h*2.3);return {x:L.W/2-w/2,y:8,w:w,h:h};}
  /** Boxes of the number buttons 1..5 shown in the counting mission. */
  function numBoxes(){
    var B=Math.min(92,L.bot-16,(L.W-24)/5-8),gap=Math.min(18,(L.W-5*B)/6),x0=L.W/2-(5*B+4*gap)/2,y=L.H-L.bot/2-B/2+4,out=[];
    for(var i=0;i<5;i++)out.push({n:i+1,x:x0+i*(B+gap),y:y,w:B,h:B});return out;
  }
  /** Bottom wall: number buttons while counting, otherwise the row of progress stars or mission dots. */
  function drawBottom(){
    if(mission&&mission.kind==='oiseau'&&!busy){
      numBoxes().forEach(function(b){
        g.save();g.shadowColor='rgba(60,30,10,.28)';g.shadowBlur=8;g.shadowOffsetY=5;g.fillStyle=P.PAL.sun;U.rrect(g,b.x,b.y,b.w,b.h,b.w*.28);g.fill();g.restore();
        P.shade(g,b.x,b.y,b.w,b.h);g.fillStyle=P.PAL.ink;g.font='800 '+Math.round(b.h*.6)+'px '+U.FONT;g.textAlign='center';g.textBaseline='middle';g.fillText(b.n,b.x+b.w/2,b.y+b.h*.55);
      });
      return;
    }
    var n=grand?MISSIONS.length:GOAL,done=grand?mi:found,sz=Math.min(30,(L.W-40)/n-6),y=L.H-L.bot/2+6;
    for(var i=0;i<n;i++){var x=L.W/2+(i-(n-1)/2)*(sz+8);
      g.fillStyle=i<done?P.PAL.sun:'rgba(120,90,50,.22)';g.font='800 '+Math.round(sz*1.2)+'px '+U.FONT;g.textAlign='center';g.textBaseline='middle';g.fillText('★',x,y);}
  }

  /* ---------- game flow ---------- */
  var shade=1,opened=false,drag=null,ticked=1,cloudFound=0,found=0,GOAL=10,specT=1,cloudT=0,busy=false,nudges=0,mission=null,mi=0,mT=0,over=false;
  var MISSIONS=[];
  if(grand){
    var pick=U.shuffle(['arcenciel','bateau','ballon','avion','dauphin','ile']).slice(0,4);
    MISSIONS=[pick[0],pick[1],'oiseau',pick[2],pick[3],'lune'];
  }
  var PROMPT={arcenciel:"Trouve l'arc-en-ciel!",bateau:'Trouve le bateau!',ballon:'Trouve la montgolfière!',avion:"Trouve l'autre avion!",dauphin:'Trouve le dauphin!',
    ile:"Trouve l'île!",lune:'Il fait nuit. Trouve la lune!',oiseau:"Compte les oiseaux! Combien d'oiseaux vois-tu?"};
  var NUM=['un','deux','trois','quatre','cinq'];
  /** Start grand mission number mi: speak it, move the trip on, and set up the counting flock if needed. */
  function startMission(){
    var k=MISSIONS[mi];mission={kind:k,n:0};mT=0;busy=false;todTarget=[0,.15,.3,.45,.6,1][mi];
    if(k==='oiseau'){
      things.forEach(function(th){if(th.k==='oiseau')th.v=.3;});   // stray birds hurry away so the count is clear
      mission.n=1+Math.floor(Math.random()*5);flock();
    }
    api.say(PROMPT[k]);
  }
  /** Send the counting flock: n slow birds close together, entering from the right. */
  function flock(){
    var y0=rnd(.2,.38);for(var i=0;i<mission.n;i++)spawn('oiseau',{fx:1.1+i*.09,fy:y0+((i%2)?.1:0)+rnd(-.02,.02),v:.032,flock:true,s:.1});
  }
  /** Gentle reaction of a thing to a tap: sound, animation, its name aloud. */
  function react(th,quiet){
    th.react=th.k==='dauphin'?1.6:th.k==='nuage'?2.6:1.6;
    var k=th.k;
    if(k==='nuage')api.noise(1.4,2200,.12);
    else if(k==='oiseau'){[0,.1,.2].forEach(function(d){api.tone(1900,2600,.07,'sine',.12,d);});}
    else if(k==='bateau'){api.tone(196,0,.45,'triangle',.22);api.tone(196,0,.45,'triangle',.22,.55);}
    else if(k==='ile'){[523,659,784].forEach(function(f,i){api.tone(f,0,.25,'triangle',.18,i*.09);});}
    else if(k==='arcenciel'){[523,587,659,784,880,1047,1175].forEach(function(f,i){api.tone(f,0,.5,'sine',.12,i*.07);});}
    else if(k==='avion')api.noise(1.2,700,.18);
    else if(k==='ballon')api.noise(.9,380,.3);
    else if(k==='dauphin'){api.tone(1400,2400,.1,'sine',.15);api.tone(1600,2800,.1,'sine',.15,.14);}
    else{[784,988,1175].forEach(function(f,i){api.tone(f,0,.7,'sine',.1,i*.12);});}
    if(!quiet)api.say(k==='ile'&&th.volc?NAMES.ilev:NAMES[k]);
  }
  /** Golden sparkles at a point (drawn above the window, never tinted). */
  function burst(x,y){for(var i=0;i<10;i++){var a=Math.random()*7,v=rnd(60,180);sparks.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,life:1});}}

  /** Which thing is under a point (closest relative to its size); sky bodies last. */
  function hit(px,py){
    var best=null,bs=1e9;
    things.forEach(function(th){
      var w=where(th),X=w.X,Y=w.Y,S=w.S,r,d;
      if(th.k==='arcenciel'){d=Math.hypot(px-X,py-Y);if(py<Y+10&&Math.abs(d-S*.85)<S*.25){r=.5;d=0;}else return;}
      else if(th.k==='nuage'){r=Math.max(S*.8,44);d=Math.hypot((px-X)*.75,py-Y);}
      else if(th.k==='ile'){r=Math.max(S*.9,44);d=Math.hypot((px-X)*.6,py-(Y-S*.3));}
      else{r=Math.max(S*.6,42);d=Math.hypot(px-X,py-Y);}
      var sc=d/r*(th.k==='nuage'?1.3:1);if(d<=r&&sc<bs){bs=sc;best=th;}
    });
    if(best)return best;
    var s0=sunPos(),m=moonPos();
    if(s0.on&&Math.hypot(px-s0.X,py-s0.Y)<Math.max(s0.S*1.6,44))return sun;
    if(m.on&&Math.hypot(px-m.X,py-m.Y)<Math.max(m.S*1.6,44))return moon;
    if(tod>.72&&py<L.hz-10)return starsT;
    return null;
  }
  /** A tap on the view: react, then count a discovery (petit) or check the mission (grand). */
  function tapView(px,py){
    var th=hit(px,py);if(!th)return;
    burst(px,py);
    if(!grand){
      react(th);
      if(!th.seen){th.seen=true;if(th.k!=='nuage'||cloudFound<2){if(th.k==='nuage')cloudFound++;found++;api.after(250,function(){api.tone(1047,0,.4,'sine',.12);});}}
      todTarget=Math.min(1,found/8);
      if(found>=GOAL&&!over){over=true;api.after(2600,function(){api.win(3,'Tu as vu '+GOAL+' choses par le hublot!');});}
      return;
    }
    if(busy||!mission){react(th);return;}
    var k=mission.kind;
    if(k==='oiseau'){ // counting: tapping a bird of the flock counts it aloud
      if(th.flock){if(!th.num){var c=things.filter(function(o){return o.flock&&o.num;}).length+1;th.num=c;react(th,true);api.say(NUM[c-1]);}else react(th,true);}
      else react(th);
      return;
    }
    if(th.k===k){react(th,true);solved('Bravo! '+NAMES[k]);}
    else{react(th,true);nudges++;api.sfx.bad();api.say((th.k==='ile'&&th.volc?NAMES.ilev:NAMES[th.k]).split('!')[0]+'. '+PROMPT[k]);}
  }
  /** Mission done: cheer, then the next mission or the win screen. */
  function solved(text){
    busy=true;api.sfx.good();api.say(text);mi++;
    api.after(2800,function(){
      if(mi>=MISSIONS.length){api.win(nudges<=1?3:nudges<=3?2:1,'Six missions réussies par le hublot!');mission=null;}
      else startMission();
    });
  }
  /** Number button pressed in the counting mission. */
  function answer(n){
    api.sfx.tap();
    if(n===mission.n){things.forEach(function(th){if(th.flock)th.react=1.6;});solved('Oui! '+n+(n>1?' oiseaux!':' oiseau!'));}
    else{nudges++;api.sfx.bad();api.say('Hmm, pas tout à fait. Touche chaque oiseau pour compter!');}
  }
  /** Shade fully raised: whoosh, then the game begins. */
  function openShade(){
    opened=true;api.noise(.7,1600,.2);api.sfx.good();
    api.after(700,function(){if(grand)startMission();else api.say('Regarde par le hublot! Touche tout ce que tu vois.');});
  }

  /* ---------- input (multi-touch through pointer events) ---------- */
  api.on(Cv.cv,'pointerdown',function(e){
    var x=e.clientX,y=e.clientY;
    if(!opened){if(!drag)drag={id:e.pointerId,y0:y,s0:shade,moved:false};return;}
    if(mission&&!busy){
      var c=cardBox();if(x>c.x&&x<c.x+c.w&&y>c.y&&y<c.y+c.h){api.sfx.tap();api.say(PROMPT[mission.kind]);return;}
      if(mission.kind==='oiseau'){var b=numBoxes().filter(function(b){return x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h;})[0];if(b){answer(b.n);return;}}
    }
    if(y>L.wy&&y<L.wy+L.wh&&x>L.wx&&x<L.wx+L.ww&&inWindowCheck(x,y))tapView(x,y);
  });
  /** Hit test of the rounded window in CSS px (isPointInPath works in device px on a scaled context, so scale). */
  function inWindowCheck(x,y){g.save();g.setTransform(1,0,0,1,0,0);g.beginPath();var d=L.d;roundPath(g,L.wx*d,L.wy*d,L.ww*d,L.wh*d,L.r*d);var ok=g.isPointInPath(x*d,y*d);g.restore();return ok;}
  api.on(Cv.cv,'pointermove',function(e){
    if(!drag||drag.id!==e.pointerId||opened)return;
    var ns=Math.max(0,Math.min(1,drag.s0+(e.clientY-drag.y0)/L.wh));if(Math.abs(e.clientY-drag.y0)>8)drag.moved=true;
    if(Math.abs(ns-ticked)>.06){ticked=ns;api.tone(320+(1-ns)*620,0,.035,'triangle',.09);}
    shade=ns;
  });
  /** End of a shade drag: a tap lifts it a notch; raised past half, it springs open. */
  function up(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved){shade=Math.max(0,shade-.17);api.tone(500+(1-shade)*400,0,.05,'triangle',.12);api.say('Pousse le store vers le haut!');}
    drag=null;
    if(shade<.55&&!opened)openShade();
  }
  api.on(window,'pointerup',up);api.on(window,'pointercancel',up);

  /* ---------- loop ---------- */
  layout();clouds=buildClouds();
  for(var i=0;i<5;i++)spawn('nuage',{fx:.1+i*.2+rnd(-.05,.05)});
  spawn('ile',{fx:.7,volc:true});spawn('bateau',{fx:.35});if(!grand)spawn('oiseau',{fx:.55});
  api.say('Pousse le store du hublot vers le haut pour regarder dehors!');

  /** Advance the trip: movement, reactions, time of day, spawning of new sights. */
  function update(dt){
    t+=dt;
    if(opened&&shade>0)shade=Math.max(0,shade-dt*2.2);
    tod+=(todTarget-tod)*Math.min(1,dt*.35);
    [sun,moon,starsT].forEach(function(b){if(b.react>0)b.react-=dt;});
    for(var i=things.length-1;i>=0;i--){var th=things[i];
      th.fx-=th.v*dt*(opened?1:.4);th.age+=dt;
      if(th.react>0){th.react-=dt;if(th.k==='oiseau'&&!th.flock)th.fy-=.06*dt;if(th.k==='ballon')th.fy-=.05*dt;}
      if(th.fx<-.35||th.fy<-.2)things.splice(i,1);
    }
    for(i=rains.length-1;i>=0;i--){var r=rains[i];r.y+=r.v*dt;r.life-=dt*1.4;if(r.life<=0||r.y>L.wy+L.wh)rains.splice(i,1);}
    for(i=sparks.length-1;i>=0;i--){var s=sparks[i];s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=200*dt;s.life-=dt*1.3;if(s.life<=0)sparks.splice(i,1);}
    // keep the sky busy: clouds always, plus up to three other sights
    cloudT-=dt;var nc=things.filter(function(o){return o.k==='nuage';}).length;
    if(nc<5&&cloudT<=0){spawn('nuage');cloudT=rnd(1.5,3);}
    if(!opened)return;
    var counting=mission&&mission.kind==='oiseau';
    specT-=dt;
    if(specT<=0){
      specT=rnd(3,5);
      var present=things.filter(function(o){return o.k!=='nuage'&&o.fx<1.1&&!o.flock&&!(o.seen&&!grand);});   // petit: sights already found make room for new ones
      if(present.length<3){
        var pool=['oiseau','bateau','ile','arcenciel','avion','ballon','dauphin'].filter(function(k){
          return avail(k)&&!(counting&&k==='oiseau')&&!(mission&&k===mission.kind)&&!things.some(function(o){return o.k===k&&!o.flock&&!o.seen;});});
        if(!grand){var fresh=pool.filter(function(k){return !things.some(function(o){return o.k===k&&o.seen;});});if(fresh.length)pool=fresh;}
        if(pool.length)spawn(pool[Math.floor(Math.random()*pool.length)]);
      }
    }
    if(mission&&!busy){ // make sure the sought thing comes by
      mT+=dt;var k=mission.kind;
      if(k==='oiseau'){if(!things.some(function(o){return o.flock;}))flock();}
      else if(k!=='lune'&&mT>1.5&&!things.some(function(o){return o.k===k;}))spawn(k,{fx:1.15});
    }
  }
  /** Paint the frame: sky, the hazed scenery layer, glass and shade inside the window, then the wall and UI. */
  function draw(){
    if(L.W!==Cv.w||L.H!==Cv.h)layout();
    var x=layer.x,d=L.d;
    g.save();g.beginPath();roundPath(g,L.wx,L.wy,L.ww,L.wh,L.r);g.clip();
    drawSky();
    x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,layer.c.width,layer.c.height);x.setTransform(d,0,0,d,-L.wx*d,-L.wy*d);
    var list=things.slice().sort(function(a,b){return a.z-b.z;}),seaDone=false;
    list.forEach(function(th){if(!seaDone&&th.z>=1){drawSea(x);seaDone=true;}drawThing(x,th);});
    if(!seaDone)drawSea(x);
    x.strokeStyle='rgba(200,220,255,.7)';x.lineWidth=2;rains.forEach(function(r){x.globalAlpha=Math.max(0,r.life);x.beginPath();x.moveTo(r.x,r.y);x.lineTo(r.x-2,r.y+10);x.stroke();});x.globalAlpha=1;
    x.globalCompositeOperation='source-atop';x.fillStyle=haze(tod);x.fillRect(L.wx,L.wy,L.ww,L.wh);x.globalCompositeOperation='source-over';
    g.drawImage(layer.c,L.wx,L.wy,L.ww,L.wh);
    // glass: a soft diagonal reflection
    var gl=g.createLinearGradient(L.wx,L.wy,L.wx+L.ww*.6,L.wy+L.wh);gl.addColorStop(0,'rgba(255,255,255,.16)');gl.addColorStop(.35,'rgba(255,255,255,0)');gl.addColorStop(.42,'rgba(255,255,255,.08)');gl.addColorStop(.5,'rgba(255,255,255,0)');
    g.fillStyle=gl;g.fillRect(L.wx,L.wy,L.ww,L.wh);
    drawShade();
    g.restore();
    g.drawImage(wall,0,0,L.W,L.H);
    sparks.forEach(function(s){g.fillStyle='rgba(255,214,110,'+Math.max(0,s.life)+')';var r=3+4*s.life;g.beginPath();g.moveTo(s.x,s.y-r);g.lineTo(s.x+r*.35,s.y);g.lineTo(s.x,s.y+r);g.lineTo(s.x-r*.35,s.y);g.closePath();g.fill();});
    drawCard();if(opened)drawBottom();
    P.finish(g,L.W,L.H);
  }
  api.loop(function(dt){update(dt);draw();});
  /** Read-only snapshot for automated tests (Playwright): where things are and what is asked. Lives on the canvas, so it goes with the game. */
  Cv.cv.probe=function(){
    var s0=sunPos(),m=moonPos();
    return {opened:opened,found:found,mission:mission&&!busy?mission.kind:null,count:mission?mission.n:0,tod:tod,nums:numBoxes(),
      things:things.map(function(th){var w=where(th);return {k:th.k,X:w.X,Y:w.Y,S:w.S,flock:!!th.flock,num:th.num||0,seen:th.seen};}),
      sun:s0.on?[s0.X,s0.Y]:null,moon:m.on?[m.X,m.Y]:null,win:{x:L.wx,y:L.wy,w:L.ww,h:L.wh}};
  };
},
stop:function(){
  if(hum){try{hum.g.gain.setTargetAtTime(0,hum.A.currentTime,.15);hum.s.stop(hum.A.currentTime+.8);}catch(e){}hum=null;}
}});
})();
