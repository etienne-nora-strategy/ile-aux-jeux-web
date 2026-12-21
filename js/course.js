/* La course : a two-player duel on one screen. Each player taps their own half as fast as
   they can; the top half is turned around for a player sitting across the table (this is
   the layout a printed divider would sit on). Each side picks its own level before the
   start, so a 3-year-old can race an adult: Petit needs far fewer taps than Grand.
   Look: each half is a small painted beach seen from that player's side (the hand-painted
   island backdrop, sand with a foamy shoreline, a raked lane with shells, a flag at the finish).
   Crab (top) and turtle (bottom) hop forward with squash-and-stretch, sand puffs and footprints;
   a rope with floats divides the two sides. Each half is drawn in its own rotated frame so both
   players read everything the right way up. Static layers are cached per size. */
Ile.register({id:'course',title:'La course',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#f2d595"/><path d="M0 65h200" stroke="#fff" stroke-width="4" stroke-dasharray="10 8"/><text x="96" y="50" font-size="34">🦀</text><text x="52" y="112" font-size="34">🐢</text><text x="160" y="50" font-size="26">🏁</text><text x="160" y="112" font-size="26">🏁</text></svg>',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,TAPS={petit:12,grand:30},running=false,over=false,winner=-1;
  // Per player: sprite, name, level, taps, shown progress, hop height/speed, squash, pad text and its pop, footprints.
  var PL=[{sp:'crab',nom:'Le crabe',acc:'#ef6f5a',lv:api.level,n:0},{sp:'turtle',nom:'La tortue',acc:'#1fa8a0',lv:api.level,n:0}];
  PL.forEach(function(p){p.f=0;p.hop=0;p.vy=0;p.sq=0;p.txt='Prêt?';p.pop=0;p.steps=[];p.lastStep=0;});
  var parts=[],caches=[null,null],fond=new Image();fond.src='img/fond_ile.jpg';
  var C=api.canvas(),g=C.ctx;
  // DOM layer: one rotated overlay per half holding that player's level button, and the start button.
  api.stage.insertAdjacentHTML('beforeend','<style>'+
    '.crs-half{position:absolute;left:0;right:0;height:50%;pointer-events:none}'+
    '.crs-half.t{top:0;transform:rotate(180deg)}.crs-half.b{top:50%}'+
    '.crs-lv{position:absolute;left:max(16px,env(safe-area-inset-left));bottom:16px;pointer-events:auto;border:0;font:inherit;font-weight:800;font-size:18px;color:#fff;border-radius:999px;padding:10px 18px;box-shadow:0 4px 0 rgba(23,50,74,.35),inset 0 2px 0 rgba(255,255,255,.35)}'+
    '.crs-lv:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(23,50,74,.35)}'+
    '.crs-mid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3}'+
    '</style>'+[0,1].map(function(i){return '<div class="crs-half '+(i?'b':'t')+'"><button class="crs-lv" data-p="'+i+'" style="background:'+PL[i].acc+'"></button></div>';}).join('')+
    '<div class="crs-mid"><button class="gros" id="crs-go">Partez!</button></div>');
  var lvBtns=api.stage.querySelectorAll('.crs-lv'),go=document.getElementById('crs-go');

  /** Refresh the level buttons (label, hidden once the race starts). */
  function ui(){for(var i=0;i<2;i++){lvBtns[i].textContent=PL[i].lv==='petit'?'Petit':'Grand';lvBtns[i].hidden=running||over;}}
  /** Change the text on player i's card, with a little pop. */
  function pad(i,t){PL[i].txt=String(t);PL[i].pop=1;}
  ui();

  /** Top safe margin (px): where the shell's back button sits, which already follows env(safe-area-inset-top).
      Read once per screen size so canvas HUDs clear the notch on iPhones. */
  var safe={w:0,h:0,top:12};
  function safeTop(){if(safe.w!==C.w||safe.h!==C.h){var b=document.getElementById('retour');safe={w:C.w,h:C.h,top:b?Math.max(12,b.getBoundingClientRect().top):12};}return safe.top;}
  /** Layout of one half in its own frame (player at the bottom edge): lane, racer size, card. */
  function L(){var W=C.w,H=C.h/2,rs=Math.min(H*.34,W*.2);
    return{W:W,H:H,shore:H*.42,lane:H*.64,x0:Math.max(40,W*.06)+rs*.3,x1:W-Math.max(60,W*.1),rs:rs,cw:Math.min(W*.5,420),ch:Math.max(44,Math.min(70,H*.15)),cy:H-Math.max(14,safeTop()+2)-Math.max(44,Math.min(70,H*.15))/2};}

  /** Build (once per size) the still parts of player i's half: backdrop, sand, shore, lane, shells, finish pole. */
  function buildHalf(i){
    var o=L(),d=Math.min(devicePixelRatio||1,2),c=document.createElement('canvas');c.width=o.W*d;c.height=o.H*d;
    var x=c.getContext('2d'),k;x.scale(d,d);
    if(fond.naturalWidth){var s=Math.max(o.W/fond.naturalWidth,o.shore/(fond.naturalHeight*.5)),iw=fond.naturalWidth*s,ih=fond.naturalHeight*s;
      x.drawImage(fond,(o.W-iw)*.4,o.shore+8-ih*.5,iw,ih);}
    else P.sky(x,o.W,o.H,{horizon:o.shore,sun:false});
    // sand, with a lit band where it meets the sea
    x.beginPath();x.moveTo(0,o.shore);for(k=0;k<o.W+16;k+=16)x.lineTo(k,o.shore+Math.sin(k*.02+i)*5);x.lineTo(o.W+16,o.H);x.lineTo(0,o.H);x.closePath();
    x.fillStyle=P.pattern(x,'sand');x.fill();
    var sg=x.createLinearGradient(0,o.shore,0,o.H);sg.addColorStop(0,'rgba(120,80,35,.25)');sg.addColorStop(.12,'rgba(255,250,225,.25)');sg.addColorStop(1,'rgba(120,80,35,.12)');x.fillStyle=sg;x.fill();
    // the lane: raked darker sand with a soft edge, and a row of shells on each side
    var ly=o.lane,lh=o.rs*.42;
    x.fillStyle='rgba(150,100,45,.18)';U.rrect(x,o.x0-o.rs*.5,ly-lh/2,o.x1-o.x0+o.rs,lh,lh/2);x.fill();
    x.strokeStyle='rgba(120,80,35,.15)';x.lineWidth=2;for(k=-1;k<=1;k++){x.beginPath();x.moveTo(o.x0-o.rs*.3,ly+k*lh*.25);x.lineTo(o.x1+o.rs*.3,ly+k*lh*.25);x.stroke();}
    for(k=o.x0;k<=o.x1;k+=Math.max(40,o.W/18)){shell(x,k,ly-lh/2-6,5,(k*.7)%1-.5);shell(x,k+18,ly+lh/2+8,5,(k*.3)%1-.5);}
    // finish pole (the pennant itself waves, it is drawn each frame)
    P.shadow(x,o.x1+o.rs*.25,ly+4,o.rs*.2);
    x.fillStyle='#7a5530';x.fillRect(o.x1+o.rs*.25-3,ly-o.rs*1.25,6,o.rs*1.25);
    x.fillStyle='rgba(255,255,255,.35)';x.fillRect(o.x1+o.rs*.25-2,ly-o.rs*1.25,2,o.rs*1.25);
    // the player's card shadow sits on the sand
    x.fillStyle='rgba(80,50,20,.16)';x.beginPath();x.ellipse(o.W/2,o.cy+o.ch*.55,o.cw*.52,o.ch*.18,0,0,7);x.fill();
    return{c:c,w:o.W,h:o.H,ready:!!fond.naturalWidth};
  }
  /** A small painted scallop shell on context x. */
  function shell(x,cx,cy,s,rot){
    x.save();x.translate(cx,cy);x.rotate(rot);var gr=x.createLinearGradient(0,-s,0,s);gr.addColorStop(0,'#fff1e0');gr.addColorStop(1,'#f2a38a');
    x.fillStyle=gr;x.beginPath();x.moveTo(0,s*.7);x.arc(0,0,s,Math.PI*1.05,Math.PI*1.95);x.closePath();x.fill();x.restore();
  }
  // Fill patterns and the finishing gradient are cached (createPattern copies its source each call).
  var pats={},vig=null;
  /** The shared material pattern for this canvas, created once. */
  function pat(kind){return pats[kind]||(pats[kind]=P.pattern(g,kind));}
  /** Ile.paint.finish (paper grain + warm vignette) with cached pattern and gradient; call last. */
  function finish(W,H){
    g.save();g.globalAlpha=.10;g.globalCompositeOperation='multiply';g.fillStyle=pat('paper');g.fillRect(0,0,W,H);g.restore();
    if(!vig||vig.w!==W||vig.h!==H){var v=g.createRadialGradient(W/2,H*.45,Math.min(W,H)*.45,W/2,H*.5,Math.max(W,H)*.78);
      v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(90,50,20,.22)');vig={g:v,w:W,h:H};}
    g.fillStyle=vig.g;g.fillRect(0,0,W,H);
  }

  /** Player i tapped: move forward, hop, puff sand, a note that climbs as the racer nears the flag. */
  function tap(i){
    var p=PL[i],o=L();p.n++;p.pop=Math.max(p.pop,.5);
    if(p.hop>-o.rs*.12){p.vy=-o.rs*2.6;p.sq=-.18;}          // only hop again once near the ground, so fast tapping never sends it flying
    var f=Math.min(1,p.n/TAPS[p.lv]);api.tone((i?520:660)*(1+f*.6),0,.06,'triangle',.18);
    puff(i,o.x0+(o.x1-o.x0)*p.f,o.lane+o.rs*.15,4);
    if(p.n>=TAPS[p.lv]){
      running=false;over=true;winner=i;pad(i,'Gagné!');pad(1-i,'Bien joué!');api.sfx.good();api.say(p.nom+' a gagné!');ui();
      confetti(i);api.after(700,function(){confetti(i);});
      api.after(2200,function(){api.win(3,p.nom+' a gagné!');});
    }
  }
  /** Sand puffs behind a racer, in half i's own frame. */
  function puff(i,x,y,n){for(var k=0;k<n;k++)parts.push({h:i,k:'sand',x:x-U.rnd(0,20),y:y,vx:U.rnd(-120,-30),vy:U.rnd(-160,-60),r:U.rnd(2,5),life:.6,max:.6,c:Math.random()<.5?'#e2c084':'#c9a060'});}
  /** Confetti and stars over the winner's half. */
  function confetti(i){var o=L();for(var k=0;k<40;k++)parts.push({h:i,k:k%3?'conf':'star',x:U.rnd(o.W*.2,o.W*.8),y:o.H*.3,vx:U.rnd(-220,220),vy:U.rnd(-380,-120),r:U.rnd(5,10),life:1.8,max:1.8,rot:U.rnd(0,6),c:['#ffd75e','#ef6f5a','#5fd3c7','#ffffff','#9b7be6'][k%5]});}

  api.on(api.stage,'pointerdown',function(e){
    var lv=e.target.closest&&e.target.closest('.crs-lv');
    if(lv){if(!running&&!over){var p=PL[+lv.dataset.p];p.lv=p.lv==='petit'?'grand':'petit';api.sfx.tap();ui();}return;}
    if(e.target.closest&&e.target.closest('#crs-go'))return;
    if(!running)return;
    var r=api.stage.getBoundingClientRect();tap(e.clientY-r.top<r.height/2?0:1);
  });
  api.on(go,'click',function(){
    go.hidden=true;var k=3;
    (function count(){
      if(k>0){pad(0,k);pad(1,k);api.tone(440,0,.15,'triangle',.3);api.say(String(k));k--;api.after(900,count);}
      else{pad(0,'Tape! Tape!');pad(1,'Tape! Tape!');api.tone(880,0,.3,'triangle',.3);api.say('Partez!');running=true;ui();}
    })();
    ui();lvBtns[0].hidden=true;lvBtns[1].hidden=true;
  });
  api.say('Chacun son côté. Choisis ton niveau, puis appuie sur Partez!');

  /** Draw player i's half in its own frame (already rotated for the top player). */
  function drawHalf(i,t){
    var o=L(),p=PL[i],k;
    if(!caches[i]||caches[i].w!==o.W||caches[i].h!==o.H||caches[i].ready!==!!fond.naturalWidth)caches[i]=buildHalf(i);
    g.drawImage(caches[i].c,0,0,o.W,o.H);
    // shoreline foam lapping on the sand
    g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3;g.beginPath();
    for(k=0;k<o.W+16;k+=16){var fy=o.shore+Math.sin(k*.02+i)*5+2+Math.sin(t*1.6+k*.01)*3;if(k)g.lineTo(k,fy);else g.moveTo(k,fy);}g.stroke();
    // pennant at the finish, in the player's colour
    var px=o.x1+o.rs*.25,py=o.lane-o.rs*1.25,fl=Math.sin(t*6)*4;
    g.fillStyle=p.acc;g.beginPath();g.moveTo(px,py);g.quadraticCurveTo(px+o.rs*.3,py+4+fl,px+o.rs*.55,py+o.rs*.15+fl);g.quadraticCurveTo(px+o.rs*.3,py+o.rs*.25-fl,px,py+o.rs*.35);g.fill();
    g.fillStyle='rgba(255,255,255,.3)';g.beginPath();g.moveTo(px,py);g.quadraticCurveTo(px+o.rs*.25,py+4+fl,px+o.rs*.4,py+o.rs*.12+fl);g.lineTo(px,py+o.rs*.12);g.fill();
    // footprints behind the racer
    g.fillStyle='rgba(120,80,35,.28)';for(k=0;k<p.steps.length;k++){var s=p.steps[k];g.beginPath();g.ellipse(s,o.lane+(k%2?6:-6),5,3,0,0,7);g.fill();}
    // the racer: contact shadow shrinks as it hops, squash on landing, stretch on take-off
    var rx=o.x0+(o.x1-o.x0)*p.f,im=U.img(p.sp);
    P.shadow(g,rx,o.lane+o.rs*.15,o.rs*.38*Math.max(.5,1+p.hop/(o.rs*2)));
    if(im.naturalWidth){g.save();g.translate(rx,o.lane+o.rs*.18+p.hop);g.scale(1+p.sq,1-p.sq);
      if(winner===i)g.rotate(Math.sin(t*10)*.08);
      g.drawImage(im,-o.rs/2,-o.rs*.78,o.rs,o.rs);g.restore();}
    // particles of this half
    for(k=0;k<parts.length;k++){var q=parts[k];if(q.h!==i)continue;g.globalAlpha=Math.min(1,q.life/q.max*1.5);g.fillStyle=q.c;
      if(q.k==='sand'){g.beginPath();g.arc(q.x,q.y,q.r,0,7);g.fill();}
      else if(q.k==='conf'){g.save();g.translate(q.x,q.y);g.rotate(q.rot+q.life*6);g.fillRect(-q.r/2,-q.r/4,q.r,q.r/2);g.restore();}
      else{g.beginPath();for(var j=0;j<10;j++){var rr=j%2?q.r*.45:q.r,a=q.life*4+j*Math.PI/5;g.lineTo(q.x+Math.cos(a)*rr,q.y+Math.sin(a)*rr);}g.fill();}}
    g.globalAlpha=1;
    // the player's card: painted paper, a progress ribbon in their colour, and the big word
    var sc=1+Math.sin(p.pop*Math.PI)*.12,cx=o.W/2,cy=o.cy;
    g.save();g.translate(cx,cy);g.scale(sc,sc);
    g.fillStyle='rgba(60,30,10,.2)';U.rrect(g,-o.cw/2,-o.ch/2+5,o.cw,o.ch,o.ch/2);g.fill();
    g.fillStyle=pat('paper');U.rrect(g,-o.cw/2,-o.ch/2,o.cw,o.ch,o.ch/2);g.fill();
    g.save();g.clip();var f=Math.min(1,p.n/TAPS[p.lv]);g.fillStyle=p.acc;g.globalAlpha=.28;g.fillRect(-o.cw/2,-o.ch/2,o.cw*f,o.ch);g.globalAlpha=1;P.shade(g,-o.cw/2,-o.ch/2,o.cw,o.ch);g.restore();
    g.fillStyle=winner===i?p.acc:P.PAL.ink;g.font='800 '+Math.round(o.ch*.55)+'px '+U.FONT;g.textAlign='center';g.textBaseline='middle';
    g.fillText(p.txt,0,2);g.textBaseline='alphabetic';
    g.restore();
  }
  /** The rope with floats along the middle of the screen: the line between the two players. */
  function drawRope(t,W,H){
    var y=H/2;g.strokeStyle='#8a6a3e';g.lineWidth=4;g.beginPath();g.moveTo(0,y);
    for(var x=0;x<=W;x+=20)g.lineTo(x,y+Math.sin(x*.02+t)*2);g.stroke();
    for(x=W*.04;x<W;x+=W/12){var by=y+Math.sin(x*.02+t)*2,gr=g.createRadialGradient(x-4,by-4,1,x,by,11);
      var red=Math.round(x/(W/12))%2;gr.addColorStop(0,red?'#ffb0a0':'#fff6e0');gr.addColorStop(1,red?'#e0533f':'#e8d6b0');
      g.fillStyle='rgba(40,25,10,.25)';g.beginPath();g.ellipse(x,by+5,11,4,0,0,7);g.fill();
      g.fillStyle=gr;g.beginPath();g.ellipse(x,by,11,9,0,0,7);g.fill();}
  }
  api.loop(function(dt,t){
    var W=C.w,H=C.h,o=L(),i,k;
    // level buttons sit level with each player's card
    var lb=Math.round(o.H-o.cy-22)+'px';if(lvBtns[0].style.bottom!==lb){lvBtns[0].style.bottom=lb;lvBtns[1].style.bottom=lb;}
    for(i=0;i<2;i++){var p=PL[i],target=Math.min(1,p.n/TAPS[p.lv]);
      p.f+=(target-p.f)*Math.min(1,dt*10);
      // a footprint every few steps of progress
      var x1=o.x0+(o.x1-o.x0)*p.f;if(!p.lastStep)p.lastStep=x1;
      if(x1-p.lastStep>22){p.steps.push(x1-o.rs*.3);p.lastStep=x1;if(p.steps.length>40)p.steps.shift();}
      p.vy+=2200*dt;p.hop=Math.min(0,p.hop+p.vy*dt);if(p.hop===0){if(p.vy>400)p.sq=.15;p.vy=0;if(winner===i&&over)p.vy=-o.rs*2.6;}
      p.sq+=(0-p.sq)*Math.min(1,dt*12);p.pop=Math.max(0,p.pop-dt*3);}
    for(k=parts.length-1;k>=0;k--){var q=parts[k];q.life-=dt;q.vy+=(q.k==='sand'?700:420)*dt;q.vx*=.98;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.life<=0)parts.splice(k,1);}
    // top half: turned around for the player across the table
    g.save();g.translate(W,H/2);g.rotate(Math.PI);g.beginPath();g.rect(0,0,W,H/2);g.clip();drawHalf(0,t);g.restore();
    g.save();g.translate(0,H/2);g.beginPath();g.rect(0,0,W,H/2);g.clip();drawHalf(1,t);g.restore();
    drawRope(t,W,H);
    finish(W,H);
  });
}});
