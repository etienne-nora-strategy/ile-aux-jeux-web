/* Les bulles de lettres : pop the bubble that holds the first letter of the word.
   Petit: the whole word is shown, so it is a matching game with 3 big bubbles.
   Grand: the first letter is hidden and there are 5 bubbles.
   Look: shaded soap bubbles drifting over the hand-painted sky (img/fond_ciel.jpg); the word sits on a
   painted paper card with its Blender sprite; a good pop bursts into droplets, a ring and sparkles. */
Ile.register({id:'lettres',title:'Les bulles de lettres',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#ff9f6b"/><g stroke="#fff" stroke-width="3" font-family="sans-serif" font-weight="800" font-size="30" text-anchor="middle"><circle cx="52" cy="72" r="30" fill="#ffd166"/><circle cx="112" cy="46" r="28" fill="#7bdff2"/><circle cx="156" cy="88" r="26" fill="#b8f2a6"/></g><g fill="#17324a" font-family="sans-serif" font-weight="800" font-size="30" text-anchor="middle"><text x="52" y="83">A</text><text x="112" y="57">B</text><text x="156" y="99">C</text></g></svg>',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,C=api.canvas(),g=C.ctx,grand=api.level==='grand';
  var WORDS=U.shuffle([['TORTUE','turtle','la'],['CRABE','crab','le'],['DAUPHIN','dolphin','le'],['POISSON','fish_r','le'],['BATEAU','boat','le'],['VOLCAN','volcano','le'],['PALMIER','palm_a','le'],['PERROQUET','parrot','le'],['PIEUVRE','octopus','la'],['IGUANE','iguana','l\''],['COLIBRI','hummingbird','le'],['CHÂTEAU','castle','le'],['AVION','rb_avion','l\''],['VALISE','rb_valise','la']]);
  var HUES=['#ffd166','#7bdff2','#b8f2a6','#ffadc6','#cdb4ff'],ABC='ABCDEFGHIJLMNOPRSTUV';
  var ROUNDS=5,round=0,word=null,bubbles=[],parts=[],rings=[],found=false,TOP=120;
  var sky=new Image();sky.src='img/fond_ciel.jpg';
  var bg=document.createElement('canvas'),bgW=0,bgH=0;

  /** Paint the static backdrop once per size: the sky picture cover-fitted, a soft warm wash, grain and vignette. */
  function backdrop(){
    var d=Math.min(devicePixelRatio||1,2),b=bg.getContext('2d');bgW=C.w;bgH=C.h;
    bg.width=C.w*d;bg.height=C.h*d;b.setTransform(d,0,0,d,0,0);
    if(sky.complete&&sky.naturalWidth){
      var s=Math.max(C.w/sky.naturalWidth,C.h/sky.naturalHeight),iw=sky.naturalWidth*s,ih=sky.naturalHeight*s;
      b.drawImage(sky,(C.w-iw)/2,(C.h-ih)/2,iw,ih);
    }else P.sky(b,C.w,C.h,{});
    b.fillStyle='rgba(255,246,228,.22)';b.fillRect(0,0,C.w,C.h);
    P.finish(b,C.w,C.h);
  }
  sky.onload=backdrop;

  /** Start the next word: pick distractor letters and let the bubbles grow in. */
  function next(){
    round++;if(round>ROUNDS){api.win(3);return;}
    word=WORDS[round-1];found=false;bubbles=[];
    var n=grand?5:3,letters=[word[0][0]];
    while(letters.length<n){var l=ABC[Math.floor(Math.random()*ABC.length)];if(letters.indexOf(l)<0)letters.push(l);}
    letters=U.shuffle(letters);
    var r=Math.min(grand?62:84,C.w/(n*2.6));
    letters.forEach(function(l,i){bubbles.push({l:l,x:C.w*(i+.5)/n,y:U.rnd(TOP+r+20,C.h-r-30),vx:U.rnd(-40,40),vy:U.rnd(-40,40),r:r,c:HUES[i%5],wob:0,grow:-i*.12});});
    api.tone(500,900,.25,'sine',.08);
    var nom=word[2]+(word[2]==='l\''?'':' ')+word[0].toLowerCase();
    api.say(grand?nom+'. Ça commence par quelle lettre?':'Trouve la lettre '+word[0][0]+', comme '+word[0].toLowerCase()+'.');
  }

  /** The good bubble bursts: droplets in its colour, a white ring, golden sparkles and a wet "plop". */
  function burst(b){
    var k;
    for(k=0;k<18;k++){var a=k/18*Math.PI*2+U.rnd(-.2,.2),v=U.rnd(140,300);parts.push({x:b.x,y:b.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,a:1,c:b.c,s:U.rnd(5,10),star:false});}
    for(k=0;k<8;k++){var a2=k/8*Math.PI*2,v2=U.rnd(60,140);parts.push({x:b.x,y:b.y,vx:Math.cos(a2)*v2,vy:Math.sin(a2)*v2-60,a:1,c:'#ffe07a',s:U.rnd(9,14),star:true});}
    rings.push({x:b.x,y:b.y,r:b.r,a:1});
    api.sfx.pop();api.noise(.12,2400,.18);api.sfx.good();
  }

  api.on(C.cv,'pointerdown',function(e){
    if(found||!word)return;
    for(var i=0;i<bubbles.length;i++){var b=bubbles[i];
      if(Math.hypot(b.x-e.clientX,b.y-e.clientY)<b.r*1.1){
        if(b.l===word[0][0]){found=true;burst(b);
          bubbles.splice(i,1);api.after(350,function(){api.say(word[0][0]+', comme '+word[0].toLowerCase()+'! Bravo!');});api.after(3000,next);
        }else{b.wob=1;api.sfx.bad();}
        return;
      }}
  });

  /** One soap bubble: tinted translucent body, darker rim, white rim light, highlights, painted letter. */
  function bubble(b,ox,rr){
    var x=b.x+ox,y=b.y;
    var body=g.createRadialGradient(x-rr*.3,y-rr*.35,rr*.1,x,y,rr);
    body.addColorStop(0,'rgba(255,255,255,.85)');body.addColorStop(.45,b.c);body.addColorStop(.88,b.c);body.addColorStop(1,'rgba(23,50,74,.35)');
    g.save();g.globalAlpha=.9;g.fillStyle=body;g.beginPath();g.arc(x,y,rr,0,7);g.fill();g.restore();
    g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=3;g.beginPath();g.arc(x,y,rr-1.5,0,7);g.stroke();
    g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=rr*.08;g.beginPath();g.arc(x,y,rr*.8,Math.PI*1.05,Math.PI*1.45);g.stroke();
    g.fillStyle='rgba(255,255,255,.8)';g.beginPath();g.ellipse(x-rr*.38,y-rr*.42,rr*.16,rr*.09,-.7,0,7);g.fill();
    g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.arc(x+rr*.45,y+rr*.45,rr*.07,0,7);g.fill();
    g.font='800 '+Math.round(rr*1.1)+'px '+U.FONT;g.textAlign='center';g.textBaseline='middle';
    g.lineJoin='round';g.lineWidth=rr*.1;g.strokeStyle='rgba(255,250,235,.95)';g.strokeText(b.l,x,y+rr*.06);
    g.fillStyle=P.PAL.ink;g.fillText(b.l,x,y+rr*.06);g.textBaseline='alphabetic';
  }

  /** The word on a painted paper card at the top (kept clear of the back button). */
  function wordCard(W){
    var fs=Math.min(52,W*.085),txt=word[0],shown=(grand&&!found)?'_'+txt.slice(1):txt;
    g.font='800 '+fs+'px '+U.FONT;var tw=g.measureText(shown).width,pw=tw+fs*1.9+40,px=Math.max(84,(W-pw)/2+30),py=14,ph=86;
    g.save();g.shadowColor='rgba(60,30,10,.3)';g.shadowBlur=14;g.shadowOffsetY=6;g.fillStyle=P.PAL.paper;U.rrect(g,px,py,pw,ph,30);g.fill();g.restore();
    g.save();U.rrect(g,px,py,pw,ph,30);g.clip();g.fillStyle=P.pattern(g,'paper');g.fillRect(px,py,pw,ph);P.shade(g,px,py,pw,ph);g.restore();
    var im=U.img(word[1]);if(im.complete&&im.naturalWidth){P.shadow(g,px+8+fs*.9,py+ph-12,fs*.7);g.drawImage(im,px+8,py+ph/2-fs*.9,fs*1.8,fs*1.8);}
    g.textAlign='left';var x0=px+fs*1.7+10,first=shown[0];
    g.fillStyle='#e85d04';g.fillText(first,x0,py+60);g.fillStyle=P.PAL.ink;g.fillText(shown.slice(1),x0+g.measureText(first).width,py+60);
  }

  api.loop(function(dt,t){
    var W=C.w,H=C.h,i,b;
    if(bgW!==W||bgH!==H)backdrop();
    g.drawImage(bg,0,0,W,H);
    for(i=0;i<bubbles.length;i++){b=bubbles[i];
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.x<b.r){b.x=b.r;b.vx=Math.abs(b.vx);}if(b.x>W-b.r){b.x=W-b.r;b.vx=-Math.abs(b.vx);}
      if(b.y<TOP+b.r){b.y=TOP+b.r;b.vy=Math.abs(b.vy);}if(b.y>H-b.r-10){b.y=H-b.r-10;b.vy=-Math.abs(b.vy);}
      if(b.wob>0)b.wob=Math.max(0,b.wob-dt*2);
      b.grow=Math.min(1,b.grow+dt*1.6);
      var gk=Math.max(0,b.grow),el=gk<1?1-Math.cos(gk*Math.PI*2.5)*Math.pow(1-gk,2):1;   // springy grow-in
      var ox=Math.sin(t*30)*10*b.wob,rr=b.r*(1+Math.sin(t*2+i)*.03)*gk*el;
      if(rr>2)bubble(b,ox,rr);}
    for(i=rings.length-1;i>=0;i--){var q=rings[i];q.r+=dt*260;q.a-=dt*2.2;if(q.a<=0){rings.splice(i,1);continue;}
      g.strokeStyle='rgba(255,255,255,'+q.a+')';g.lineWidth=6*q.a;g.beginPath();g.arc(q.x,q.y,q.r,0,7);g.stroke();}
    for(i=parts.length-1;i>=0;i--){var p=parts[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.star?-40:320)*dt;p.a-=dt*1.4;if(p.a<=0){parts.splice(i,1);continue;}
      g.globalAlpha=p.a;g.fillStyle=p.c;
      if(p.star){g.save();g.translate(p.x,p.y);g.rotate(t*4);g.beginPath();for(var k=0;k<8;k++){var rad=k%2?p.s*.35:p.s;g.lineTo(Math.cos(k*Math.PI/4)*rad,Math.sin(k*Math.PI/4)*rad);}g.fill();g.restore();}
      else{g.beginPath();g.arc(p.x,p.y,p.s,0,7);g.fill();g.fillStyle='rgba(255,255,255,.7)';g.beginPath();g.arc(p.x-p.s*.3,p.y-p.s*.3,p.s*.3,0,7);g.fill();}
      g.globalAlpha=1;}
    if(word)wordCard(W);
  });
  api.after(500,next);
}});
