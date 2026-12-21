/* Les tambours — music on the village square at dusk. Four instruments from Martinique and the
   Caribbean, played with as many fingers as there are on the screen (two children on one iPad):
   the tanbou bèlè (deep tone in the middle of the skin, a slap near the rim), the ti-bwa (two sticks
   on a bamboo), the chacha (a shaker) and a five-note steel pan tuned to a pentatonic scale, so any
   order of notes sounds good. Every sound is synthesized with Web Audio (no recordings).
   petit: free play; every hit animates and makes the crab, the iguana and the parrot dance; after a
          while of playing, a little parade, then the win screen. No fail state.
   grand: « Répète le rythme »: the parrot plays a short pattern (2 to 5 hits), the child repeats it.
          A mistake only replays the pattern; stars come from how many replays were needed.
   Art: the painted village backdrop (img/fond_village.jpg), Blender sprites of the instruments
   (img/tambour_*.webp, from blender/props_tambour.py) and of the animals, painted particles. */
(function(){
'use strict';
var unhook=null;     // disconnects the running game's audio bus when the child leaves
Ile.register({id:'tambour',title:'Les tambours',
art:'<svg viewBox="0 0 200 130"><defs><linearGradient id="tbs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4b8c"/><stop offset=".6" stop-color="#e48a7a"/><stop offset="1" stop-color="#ffc98a"/></linearGradient><radialGradient id="tbl"><stop offset="0" stop-color="#ffe7a8"/><stop offset="1" stop-color="#ffb35a" stop-opacity="0"/></radialGradient></defs><rect width="200" height="130" fill="url(#tbs)"/><path d="M0 92q100-14 200 0v38H0z" fill="#d9a86a"/><path d="M10 22q90 30 180 0" stroke="#4a3a2a" stroke-width="1.5" fill="none"/><g fill="url(#tbl)"><circle cx="40" cy="32" r="14"/><circle cx="100" cy="38" r="14"/><circle cx="160" cy="32" r="14"/></g><g fill="#ff8a5c"><rect x="36" y="28" width="8" height="10" rx="3"/><rect x="96" y="34" width="8" height="10" rx="3"/><rect x="156" y="28" width="8" height="10" rx="3"/></g><g transform="rotate(-14 96 86)"><rect x="52" y="64" width="80" height="46" rx="20" fill="#9a5f33"/><path d="M62 66v42M122 66v42" stroke="#3b3530" stroke-width="5"/><path d="M70 68l10 38 10-38 10 38 10-38" stroke="#f1e2bd" stroke-width="2.5" fill="none"/><ellipse cx="132" cy="87" rx="12" ry="23" fill="#f1dfb8" stroke="#7a4526" stroke-width="4"/></g><g fill="#fff3c4" stroke="#7a3d6a" stroke-width="1.5"><ellipse cx="162" cy="62" rx="6" ry="4.5"/><path d="M167.5 61V44l8 4" fill="none"/><ellipse cx="34" cy="70" rx="6" ry="4.5"/><path d="M39.5 69V52l8 4" fill="none"/></g></svg>',
start:function(api){
  var U=Ile.util,P=Ile.paint,C=api.canvas(),g=C.ctx,grand=api.level==='grand',AC=api.audio.ctx;
  var bg=new Image();bg.src='img/fond_village.jpg';
  var BGW=1600,BGH=900;
  // Paper lanterns painted in the backdrop (pixels of the 1600×900 picture): their glow follows the music.
  var LANTERNS=[[280,485],[425,440],[985,335],[1035,365],[1100,390],[1165,315],[1290,345],[1190,545],[1330,605]];
  // Where the drum head and the pan notes are in their sprites (fractions of the square image), as
  // printed by blender/props_tambour.py ("ANCHORS"). Regenerate both together.
  var HEAD={u:.742,v:.625,ru:.184,rv:.212},PANF={u:.5,v:.473,ru:.448,rv:.393},
      NOTES=[[.2443,.409],[.342,.6724],[.658,.6724],[.7557,.409],[.5,.2462]];      // low to high
  var NOTE_HZ=[392,440,523.25,587.33,659.25],NOTE_COL=['#ffb36b','#ffe066','#8be08a','#7cc8ff','#f08ce0'];
  var COL={bele:'#ff7b5c',tibwa:'#ffd95a',chacha:'#7ee08a',pan:'#7cc8ff'};
  var FACTS={
    bele:'C\'est le tanbou bèlè, le tambour de la Martinique! Pour en jouer, on s\'assoit à cheval dessus.',
    tibwa:'Les ti-bwa! Ça veut dire « petits bois » en créole. On tape deux bâtons sur un bambou.',
    chacha:'Le chacha, on le secoue! Les graines ou les petits cailloux dedans font tchic-tchic.',
    pan:'Le steelpan vient de Trinité-et-Tobago, une autre île des Antilles. Au début, on le fabriquait avec un vieux baril de pétrole!'
  };
  var told={},factQueue=[],quietUntil=0;
  var L=null,cache=null,cacheKey='',lastW=0,lastH=0;
  var ins={bele:{hit:0,zone:0,ripples:[]},tibwa:{sticks:[0,0],next:0},chacha:{shake:0,ph:0},pan:{notes:[0,0,0,0,0]}};
  var parts=[],energy=0,hits=0,clock=0,ended=false,parade=-1,glowTok=null,glowT=0;
  var touches={};

  /* ---------- sound: a warm bus (dry + short synthetic room reverb) in front of the master gain ---------- */
  var bus=null,noiseBuf=null;
  /** Build the instrument bus once: dry path plus a convolver fed with a decaying-noise impulse. */
  function makeBus(){
    if(!AC)return;
    var sr=AC.sampleRate,n=Math.floor(sr*1.4),ir=AC.createBuffer(2,n,sr),ch,i;
    for(ch=0;ch<2;ch++){var d=ir.getChannelData(ch);for(i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3.2);}
    var input=AC.createGain(),wet=AC.createGain(),conv=AC.createConvolver();
    conv.buffer=ir;wet.gain.value=.22;input.connect(api.audio.master);input.connect(conv);conv.connect(wet);wet.connect(api.audio.master);
    noiseBuf=AC.createBuffer(1,sr,sr);var nd=noiseBuf.getChannelData(0);for(i=0;i<sr;i++)nd[i]=Math.random()*2-1;
    bus={input:input};
    unhook=function(){[input,wet,conv].forEach(function(n){try{n.disconnect();}catch(e){}});};
  }
  /** An oscillator with a pitch glide and a fast-attack exponential decay, into the bus. */
  function osc(type,f0,f1,glide,vol,dec,t){
    var o=AC.createOscillator(),gn=AC.createGain();o.type=type;
    o.frequency.setValueAtTime(f0,t);if(f1)o.frequency.exponentialRampToValueAtTime(f1,t+glide);
    gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(vol,t+.004);gn.gain.exponentialRampToValueAtTime(.0008,t+dec);
    o.connect(gn);gn.connect(bus.input);o.start(t);o.stop(t+dec+.05);
  }
  /** A filtered burst of the shared noise buffer (thumps, slaps, shaker grains, stick clicks). */
  function burst(ftype,freq,q,vol,att,dec,t){
    var s=AC.createBufferSource(),f=AC.createBiquadFilter(),gn=AC.createGain();
    s.buffer=noiseBuf;f.type=ftype;f.frequency.value=freq;f.Q.value=q;
    gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(vol,t+att);gn.gain.exponentialRampToValueAtTime(.0008,t+att+dec);
    s.connect(f);f.connect(gn);gn.connect(bus.input);s.start(t,Math.random()*.5);s.stop(t+att+dec+.05);
  }
  /** Play one instrument sound now. kind: boum | clac | tibwa | chacha | note (with note index). */
  function play(kind,n){
    if(!AC)return;if(!bus)makeBus();var t=AC.currentTime+.005,j=1+(Math.random()-.5)*.04;
    if(kind==='boum'){osc('sine',105*j,52,.32,.95,1.1,t);osc('triangle',170*j,90,.12,.25,.35,t);burst('lowpass',700,.7,.5,.002,.07,t);}
    else if(kind==='clac'){osc('triangle',340*j,240,.08,.35,.22,t);burst('bandpass',2300*j,1.1,.8,.001,.11,t);burst('highpass',5000,.7,.25,.001,.05,t);}
    else if(kind==='tibwa'){osc('triangle',1250*j,1180,.05,.45,.09,t);osc('sine',2680*j,0,0,.18,.05,t);burst('bandpass',3200,2.5,.35,.001,.025,t);}
    else if(kind==='chacha'){burst('highpass',5200,.8,.45,.012,.11,t);burst('bandpass',7600,1.2,.25,.012,.08,t+.075);}
    else if(kind==='note'){var f=NOTE_HZ[n];osc('sine',f,0,0,.42,1.7,t);osc('sine',f*2.004,0,0,.18,.9,t);osc('sine',f*3.01,0,0,.06,.4,t);osc('triangle',f*4,0,0,.05,.06,t);}
  }

  /* ---------- layout: where each instrument sits, for landscape (one row) and portrait (two rows) ---------- */
  /** Recompute positions and sizes for the current screen; invalidates the cached backdrop. */
  function layout(){
    var W=C.w,H=C.h,land=W>=H*1.1,S;
    if(land){S=Math.min(H,W*.7);
      L={land:true,S:S,
        chacha:{x:W*.105,y:H*.93,s:S*.27},tibwa:{x:W*.31,y:H*.9,s:S*.31},
        bele:{x:W*.565,y:H*.995,s:S*.43},pan:{x:W*.835,y:H*.975,s:S*.36},
        crab:{x:W*.25,y:H*.68,s:S*.2},iguana:{x:W*.73,y:H*.66,s:S*.24},parrot:{x:W*.47,y:H*.66,s:S*.24}};
    }else{S=Math.min(W,H*.55);
      L={land:false,S:S,
        chacha:{x:W*.25,y:H*.7,s:S*.46},tibwa:{x:W*.71,y:H*.68,s:S*.52},
        bele:{x:W*.28,y:H*.975,s:S*.55},pan:{x:W*.75,y:H*.955,s:S*.48},
        crab:{x:W*.17,y:H*.5,s:S*.3},iguana:{x:W*.82,y:H*.5,s:S*.32},parrot:{x:W*.5,y:H*.5,s:S*.32}};
    }
    lastW=W;lastH=H;cacheKey='';
    // Targets for automated tests (screen centres of each instrument); harmless for players.
    var tg={},k;for(k in COL)tg[k]=center(k);tg.boum=img2scr(L.bele,HEAD.u,HEAD.v);
    tg.notes=NOTES.map(function(n){return img2scr(L.pan,n[0],n[1]);});C.cv.dataset.cibles=JSON.stringify(tg);
  }
  /** Image fraction (u,v) of a sprite placed at p={x,y,s} (centred on x, base at y) to screen px. */
  function img2scr(p,u,v){return [p.x-p.s/2+u*p.s,p.y-p.s*.88+v*p.s];}
  /** Screen centre of an instrument (for highlights and the tests). */
  function center(k){var p=L[k];return k==='pan'?img2scr(p,PANF.u,PANF.v):k==='bele'?img2scr(p,.5,.55):img2scr(p,.5,.5);}
  /** Is (x,y) inside the sprite box of p, given in image fractions [u0,v0,u1,v1]? */
  function inBox(p,x,y,b){var a=img2scr(p,b[0],b[1]),c=img2scr(p,b[2],b[3]);return x>=a[0]&&x<=c[0]&&y>=a[1]&&y<=c[1];}
  /** Normalized elliptic distance of (x,y) from an ellipse given in image fractions of sprite p. */
  function edist(p,e,x,y){var c=img2scr(p,e.u,e.v),dx=(x-c[0])/(e.ru*p.s),dy=(y-c[1])/(e.rv*p.s);return Math.sqrt(dx*dx+dy*dy);}
  /** Which instrument is under the finger: {tok, kind, n} or null. The pan and the drum head win overlaps. */
  function pick(x,y){
    if(edist(L.pan,PANF,x,y)<1.08){var best=0,bd=1e9;
      NOTES.forEach(function(n,i){var c=img2scr(L.pan,n[0],n[1]),d=Math.hypot(x-c[0],y-c[1]);if(d<bd){bd=d;best=i;}});
      return {tok:'pan',kind:'note',n:best};}
    var hd=edist(L.bele,HEAD,x,y);
    if(hd<.55)return {tok:'bele',kind:'boum'};
    if(hd<1.2)return {tok:'bele',kind:'clac'};
    if(inBox(L.tibwa,x,y,[0,.05,1,.75]))return {tok:'tibwa',kind:'tibwa'};
    var cp=L.chacha;if(Math.abs(x-cp.x)<cp.s*.5&&y>cp.y-cp.s*.95&&y<cp.y+cp.s*.05)return {tok:'chacha',kind:'chacha'};
    if(inBox(L.bele,x,y,[0,.12,.6,.92]))return {tok:'bele',kind:'boum'};
    return null;
  }

  /* ---------- playing an instrument: sound, animation, particles, dancing ---------- */
  /** Strike an instrument (from a finger or from the parrot). Returns nothing; the game rules hook in via onHit. */
  function strike(h,byParrot){
    play(h.kind,h.n);
    var p=L[h.tok],c;
    if(h.tok==='bele'){var b=ins.bele;b.hit=1;b.zone=h.kind==='clac'?1:0;c=img2scr(p,HEAD.u,HEAD.v);
      b.ripples.push({r:0,a:1});if(b.ripples.length>5)b.ripples.shift();}
    else if(h.tok==='tibwa'){var tb=ins.tibwa;tb.sticks[tb.next]=1;tb.next=1-tb.next;c=img2scr(p,.5,.3);}
    else if(h.tok==='chacha'){ins.chacha.shake=1;c=[p.x,p.y-p.s*.6];}
    else{ins.pan.notes[h.n]=1;c=img2scr(p,NOTES[h.n][0],NOTES[h.n][1]);}
    var col=h.tok==='pan'?NOTE_COL[h.n]:COL[h.tok],k,cnt=h.kind==='boum'?3:2;
    for(k=0;k<cnt;k++)parts.push({x:c[0]+U.rnd(-20,20),y:c[1]-10,vx:U.rnd(-50,50),vy:U.rnd(-190,-120),life:0,max:U.rnd(1.2,1.8),col:col,rot:U.rnd(-.4,.4),s:L.S*U.rnd(.045,.06),note:true});
    if(h.kind==='clac')for(k=0;k<5;k++)parts.push({x:c[0],y:c[1],vx:U.rnd(-160,160),vy:U.rnd(-160,40),life:0,max:.5,col:'#fff3c4',s:L.S*.012,note:false});
    if(parts.length>140)parts.splice(0,parts.length-140);
    energy=Math.min(1,energy+.16);
    if(!byParrot)onHit(h);
  }

  /** Speak queued facts one at a time so they do not cut each other off. */
  function sayFact(k){if(told[k])return;told[k]=1;factQueue.push(FACTS[k]);}
  /** Say a sentence and remember roughly how long the voice will be busy. */
  function speak(txt){api.say(txt);quietUntil=clock+1+txt.length*.065;}

  /* ---------- rules: petit (free play + parade) and grand (repeat the rhythm) ---------- */
  var PATTERNS=[['bele','bele'],['bele','tibwa'],['tibwa','chacha','tibwa'],['bele','pan','bele'],['chacha','bele','tibwa','pan'],['bele','bele','tibwa','chacha','pan']];
  var R={pi:0,i:0,mode:'intro',replays:0,shown:0,timer:0};
  var GOAL=45;                      // petit: hits before the parade (and at least 30 s of play)

  /** A child's hit: count it toward the parade (petit) or check it against the pattern (grand). */
  function onHit(h){
    hits++;
    if(!grand){sayFact(h.tok);if(hits>=GOAL&&clock>30&&parade<0)startParade();return;}
    if(R.mode!=='turn')return;
    var want=PATTERNS[R.pi][R.i];
    if(h.tok===want){R.i++;
      if(R.i>=PATTERNS[R.pi].length){R.mode='bravo';api.after(250,function(){api.sfx.good();});
        var fresh=PATTERNS[R.pi].filter(function(k){return !told[k];})[0];
        if(fresh){told[fresh]=1;speak('Bravo! '+FACTS[fresh]);}else speak(U.shuffle(['Bravo!','Super!','Wow, quel beau rythme!','Excellent!'])[0]);
        for(var k=0;k<14;k++)parts.push({x:L.parrot.x+U.rnd(-60,60),y:L.parrot.y-L.parrot.s,vx:U.rnd(-140,140),vy:U.rnd(-260,-120),life:0,max:1.4,col:U.shuffle(NOTE_COL)[0],rot:0,s:L.S*.05,note:true});
        api.after(fresh?Math.max(3200,FACTS[fresh].length*70):2200,nextPattern);}
    }else{R.mode='oups';R.replays++;R.i=0;speak(U.shuffle(['Presque! Écoute encore.','Oh! Écoute bien le perroquet.','On recommence, écoute.'])[0]);api.after(1900,demo);}
  }
  /** Move to the next pattern, or finish with stars from the number of replays. */
  function nextPattern(){
    R.pi++;
    if(R.pi>=PATTERNS.length){ended=true;api.win(R.replays<=1?3:R.replays<=4?2:1,'Bravo! Tu as répété tous les rythmes du perroquet!');return;}
    demo();
  }
  /** The parrot plays the current pattern, one instrument every 0.7 s, then it is the child's turn. */
  function demo(){
    var pat=PATTERNS[R.pi];R.mode='demo';R.i=0;R.shown=0;
    pat.forEach(function(tok,k){api.after(500+k*700,function(){
      R.shown=k+1;glowTok=tok;glowT=.6;
      strike(tok==='bele'?{tok:'bele',kind:'boum'}:tok==='pan'?{tok:'pan',kind:'note',n:[0,2,4,3,1][k%5]}:{tok:tok,kind:tok},true);
    });});
    api.after(500+pat.length*700+150,function(){R.mode='turn';glowTok=null;});
  }
  /** petit: the animals parade across the square, the band plays by itself, then the win screen. */
  function startParade(){
    parade=0;speak('Bravo! C\'est la fête au village!');
    var seq=[['boum'],['tibwa'],['clac'],['tibwa'],['boum',0],['chacha'],['boum',2],['tibwa',4],['clac',3],['chacha'],['boum',4]];
    seq.forEach(function(s,k){api.after(400+k*380,function(){play(s[0]);if(s[1]!=null)play('note',s[1]);energy=1;});});
    api.after(6500,function(){ended=true;api.win(3,'Quelle belle fête au village!');});
  }

  /* ---------- input: every finger is independent ---------- */
  api.on(C.cv,'pointerdown',function(e){
    e.preventDefault();if(ended)return;
    var x=e.clientX,y=e.clientY,h=pick(x,y);touches[e.pointerId]={x:x,y:y,t:clock,tok:h&&h.tok};
    if(h)strike(h,false);
    else if(grand&&R.mode==='turn'&&Math.hypot(x-L.parrot.x,y-(L.parrot.y-L.parrot.s*.5))<L.parrot.s*.7){speak('Écoute encore!');api.after(900,demo);R.mode='demo';}
  });
  api.on(C.cv,'pointermove',function(e){
    var tc=touches[e.pointerId];if(!tc||tc.tok!=='chacha'||ended)return;
    // Dragging on the chacha keeps shaking it (free play only: in grand a shake counts once per tap).
    if(Math.hypot(e.clientX-tc.x,e.clientY-tc.y)>22&&clock-tc.t>.08){tc.x=e.clientX;tc.y=e.clientY;tc.t=clock;
      if(grand){play('chacha');ins.chacha.shake=1;}else strike({tok:'chacha',kind:'chacha'},false);}
  });
  /** Forget a finger when it lifts. */
  function up(e){delete touches[e.pointerId];}
  api.on(window,'pointerup',up);api.on(window,'pointercancel',up);

  /* ---------- drawing ---------- */
  /** Cover-fit transform of the backdrop picture: scale and offset. */
  function cover(){var s=Math.max(C.w/BGW,C.h/BGH);return {s:s,x:(C.w-BGW*s)/2,y:(C.h-BGH*s)*.5};}
  /** Paint the static layer once per size: backdrop, a darker foreground band, warm pools of light under each instrument. */
  function buildCache(){
    var d=C.cv.width/C.w,key=C.cv.width+'x'+C.cv.height;if(cacheKey===key||!bg.complete||!bg.naturalWidth)return;
    cache=cache||document.createElement('canvas');cache.width=C.cv.width;cache.height=C.cv.height;
    var x=cache.getContext('2d'),W=C.w,H=C.h,cv=cover();x.setTransform(d,0,0,d,0,0);
    x.drawImage(bg,cv.x,cv.y,BGW*cv.s,BGH*cv.s);
    var gr=x.createLinearGradient(0,H*.55,0,H);gr.addColorStop(0,'rgba(40,20,50,0)');gr.addColorStop(1,'rgba(40,20,50,.38)');x.fillStyle=gr;x.fillRect(0,0,W,H);
    ['chacha','tibwa','bele','pan'].forEach(function(k){var p=L[k],rg=x.createRadialGradient(p.x,p.y-p.s*.1,0,p.x,p.y-p.s*.1,p.s*.75);
      rg.addColorStop(0,'rgba(255,214,140,.32)');rg.addColorStop(1,'rgba(255,214,140,0)');x.fillStyle=rg;x.beginPath();x.ellipse(p.x,p.y-p.s*.1,p.s*.75,p.s*.32,0,0,7);x.fill();});
    cacheKey=key;
  }
  /** Warm glow around each painted lantern; brighter with the music. */
  function lanterns(t){
    var cv=cover(),lit=grand?.35+.65*R.pi/PATTERNS.length:.35+.65*Math.min(1,hits/GOAL);
    g.save();g.globalCompositeOperation='lighter';
    LANTERNS.forEach(function(l,i){var x=cv.x+l[0]*cv.s,y=cv.y+l[1]*cv.s,r=cv.s*(55+30*energy)*(1+.06*Math.sin(t*7+i*2.3));
      var a=(.16+.22*lit+.25*energy)*(.85+.15*Math.sin(t*11+i));
      var rg=g.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,'rgba(255,200,110,'+a+')');rg.addColorStop(1,'rgba(255,160,80,0)');g.fillStyle=rg;g.fillRect(x-r,y-r,r*2,r*2);});
    g.restore();
  }
  /** Draw a sprite centred on x with its base at y, optionally squashed and rotated about its base. */
  function spr(name,x,y,s,sx,sy,rot,flip){
    var im=U.img(name);if(!im.complete||!im.naturalWidth)return;
    g.save();g.translate(x,y);if(rot)g.rotate(rot);g.scale((flip?-1:1)*(sx||1),sy||1);g.drawImage(im,-s/2,-s*.88,s,s);g.restore();
  }
  /** Golden halo under the instrument the parrot is playing (grand). */
  function halo(k,a){var c=center(k),r=L[k].s*.6,rg=g.createRadialGradient(c[0],c[1],r*.2,c[0],c[1],r);
    rg.addColorStop(0,'rgba(255,240,170,'+(.55*a)+')');rg.addColorStop(1,'rgba(255,220,120,0)');g.fillStyle=rg;g.beginPath();g.arc(c[0],c[1],r,0,7);g.fill();}
  /** The four instruments with their hit animations. */
  function instruments(t){
    var p,b=ins.bele,i;
    if(glowTok)halo(glowTok,Math.min(1,glowT*2));
    // chacha: a pair, wiggling when shaken
    p=L.chacha;var sh=ins.chacha.shake;P.shadow(g,p.x,p.y,p.s*.42);
    spr('tambour_chacha',p.x-p.s*.17,p.y,p.s*.8,1,1,-.22+Math.sin(t*38)*.22*sh);
    spr('tambour_chacha',p.x+p.s*.17,p.y-p.s*.02,p.s*.8,1,1,.22-Math.sin(t*38+1)*.22*sh);
    // ti-bwa: bamboo on stands, and two sticks that swing down and bounce back
    p=L.tibwa;P.shadow(g,p.x,p.y-p.s*.08,p.s*.45);spr('tambour_tibwa',p.x,p.y,p.s);
    var top=img2scr(p,.5,.36),len=p.s*.34;
    [[-1,0],[1,1]].forEach(function(sd){var hval=ins.tibwa.sticks[sd[1]],tipX=top[0]+sd[0]*p.s*.2,tipY=top[1];
      var a1=sd[0]<0?1.05:Math.PI-1.05,lift=(1-hval)*.32*(sd[0]<0?-1:1),a=a1+lift;   // a1: angle when touching the bamboo
      var px=tipX-Math.cos(a1)*len,py=tipY-Math.sin(a1)*len;
      g.save();g.translate(px,py);g.rotate(a);var im=U.img('tambour_baton');if(im.complete&&im.naturalWidth)g.drawImage(im,-len*.02,-len*.9,len,len*1.8);g.restore();});
    // bèlè drum: squashes on each hit, the skin flashes and ripples
    p=L.bele;P.shadow(g,p.x+p.s*.05,p.y-p.s*.1,p.s*.5);
    spr('tambour_bele',p.x,p.y,p.s,1+.035*b.hit,1-.06*b.hit);
    var hc=img2scr(p,HEAD.u,HEAD.v),rx=HEAD.ru*p.s,ry=HEAD.rv*p.s;
    g.save();g.translate(hc[0],hc[1]+p.s*.06*b.hit*(1-HEAD.v));g.rotate(-.12);
    if(b.hit>0){var fl=g.createRadialGradient(0,0,0,0,0,rx);fl.addColorStop(0,'rgba(255,250,225,'+(.5*b.hit)+')');fl.addColorStop(b.zone?.6:1,'rgba(255,240,200,0)');
      if(b.zone)fl.addColorStop(1,'rgba(255,245,210,'+(.55*b.hit)+')');g.fillStyle=fl;g.beginPath();g.ellipse(0,0,rx*.85,ry*.9,0,0,7);g.fill();}
    b.ripples.forEach(function(r){g.strokeStyle='rgba(120,70,30,'+(.35*r.a)+')';g.lineWidth=2;g.beginPath();g.ellipse(0,0,rx*.85*r.r,ry*.9*r.r,0,0,7);g.stroke();});
    g.restore();
    // steel pan: each note dent lights up in its colour
    p=L.pan;P.shadow(g,p.x,p.y-p.s*.08,p.s*.48);spr('tambour_pan',p.x,p.y,p.s);
    for(i=0;i<5;i++){var nh=ins.pan.notes[i];if(nh<=0)continue;var nc=img2scr(p,NOTES[i][0],NOTES[i][1]),nr=p.s*.13*(1+.25*(1-nh));
      g.save();g.globalCompositeOperation='lighter';var ng=g.createRadialGradient(nc[0],nc[1],0,nc[0],nc[1],nr);
      ng.addColorStop(0,'rgba(255,255,255,'+(.7*nh)+')');ng.addColorStop(.6,hexA(NOTE_COL[i],.5*nh));ng.addColorStop(1,hexA(NOTE_COL[i],0));
      g.fillStyle=ng;g.beginPath();g.ellipse(nc[0],nc[1],nr,nr*.8,0,0,7);g.fill();g.restore();}
  }
  /** '#rrggbb' + alpha -> rgba() string. */
  function hexA(h,a){var n=parseInt(h.slice(1),16);return 'rgba('+(n>>16)+','+((n>>8)&255)+','+(n&255)+','+a+')';}
  /** Crab, iguana and parrot dancing with the music (or marching in the parade). */
  function animals(t){
    var e=energy,list=[['crab',0],['iguana',1.3],['parrot',2.1]];
    list.forEach(function(a){
      var p=L[a[0]],k=a[1],x=p.x,y=p.y,bob=Math.abs(Math.sin(t*7+k))*e*p.s*.14,rot=Math.sin(t*7+k)*e*.16;
      if(a[0]==='crab')x+=Math.sin(t*3.5)*e*p.s*.35;
      if(parade>=0){var q=(parade*.22+k*.12)%1.3-.15;x=C.w*q;y=L.land?C.h*.8:C.h*.6;bob=Math.abs(Math.sin(t*9+k))*p.s*.18;rot=Math.sin(t*9+k)*.18;}
      if(a[0]==='parrot'&&grand&&R.mode==='demo')bob+=Math.abs(Math.sin(t*14))*p.s*.08;
      P.shadow(g,x,y,p.s*.35);
      spr(a[0],x,y-bob,p.s,1,1,rot,a[0]==='iguana');
    });
  }
  /** Painted music notes and sparkles floating up. */
  function particles(dt){
    for(var i=parts.length-1;i>=0;i--){var q=parts[i];q.life+=dt;if(q.life>q.max){parts.splice(i,1);continue;}
      q.x+=q.vx*dt+Math.sin(q.life*5+i)*20*dt;q.y+=q.vy*dt;if(!q.note)q.vy+=300*dt;
      var a=Math.min(1,(q.max-q.life)/(q.max*.4))*Math.min(1,q.life*8);g.globalAlpha=a;
      if(q.note)note(q.x,q.y,q.s*(1+.3*Math.sin(q.life*6)),q.col,q.rot);
      else{g.fillStyle=q.col;g.beginPath();g.arc(q.x,q.y,q.s,0,7);g.fill();}}
    g.globalAlpha=1;
  }
  /** One painted eighth note: tilted head, stem and flag, with a pale outline and soft shading. */
  function note(x,y,s,col,rot){
    g.save();g.translate(x,y);g.rotate(rot);g.lineJoin='round';g.lineCap='round';
    g.strokeStyle='rgba(255,248,230,.9)';g.lineWidth=s*.35;
    g.beginPath();g.ellipse(0,0,s*.55,s*.4,-.4,0,7);g.moveTo(s*.48,-s*.1);g.lineTo(s*.48,-s*1.6);g.quadraticCurveTo(s*.9,-s*1.2,s*1.1,-s*.8);g.stroke();
    g.fillStyle=col;g.strokeStyle=col;g.lineWidth=s*.16;
    g.beginPath();g.ellipse(0,0,s*.55,s*.4,-.4,0,7);g.fill();
    g.beginPath();g.moveTo(s*.48,-s*.1);g.lineTo(s*.48,-s*1.6);g.quadraticCurveTo(s*.9,-s*1.2,s*1.1,-s*.8);g.stroke();
    g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.ellipse(-s*.15,-s*.12,s*.18,s*.1,-.4,0,7);g.fill();
    g.restore();
  }
  /** grand: the parrot's speech bubble with the pattern, and six lanterns for the progress. */
  function hud(t){
    if(!grand)return;
    var pat=PATTERNS[R.pi]||[],pp=L.parrot,n=pat.length,ic=Math.max(64,L.S*.1),bw=n*ic+(n+1)*8,bh=ic+16;
    var bx=Math.max(8,Math.min(C.w-bw-8,pp.x-bw/2)),by=Math.max(8,pp.y-pp.s*.95-bh-14);
    if(R.mode!=='intro'&&pat.length){
      g.save();g.shadowColor='rgba(60,30,10,.3)';g.shadowBlur=10;g.shadowOffsetY=4;g.fillStyle=P.pattern(g,'paper');
      U.rrect(g,bx,by,bw,bh,18);g.fill();g.beginPath();g.moveTo(pp.x-10,by+bh-1);g.lineTo(pp.x,by+bh+14);g.lineTo(pp.x+10,by+bh-1);g.fill();g.restore();
      pat.forEach(function(tok,k){var cx=bx+8+k*(ic+8)+ic/2,cy=by+8+ic/2,show=R.mode==='demo'?k<R.shown:true,done=R.mode==='bravo'||(R.mode==='turn'&&k<R.i);
        if(done){g.fillStyle='rgba(126,224,138,.45)';g.beginPath();g.arc(cx,cy,ic*.48,0,7);g.fill();}
        if(show&&(done||R.mode!=='turn'))spr('tambour_'+tok,cx,cy+ic*.42,ic*(tok==='bele'?1:.9));
        else{g.fillStyle=R.mode==='turn'&&k===R.i?hexA(COL[tok],.35+.25*Math.sin(t*6)):'rgba(23,50,74,.18)';g.beginPath();g.arc(cx,cy,ic*.22,0,7);g.fill();}
      });
    }
    for(var i=0;i<PATTERNS.length;i++){var lx=C.w/2+(i-2.5)*34,ly=26,on=i<R.pi;
      if(on){var rg=g.createRadialGradient(lx,ly,0,lx,ly,22);rg.addColorStop(0,'rgba(255,214,120,.8)');rg.addColorStop(1,'rgba(255,214,120,0)');g.fillStyle=rg;g.fillRect(lx-22,ly-22,44,44);}
      g.fillStyle=on?'#ff8a5c':'rgba(255,246,228,.55)';U.rrect(g,lx-8,ly-10,16,20,6);g.fill();g.fillStyle='#4a3a2a';g.fillRect(lx-5,ly-13,10,3);g.fillRect(lx-5,ly+10,10,3);}
  }

  /* ---------- main loop ---------- */
  api.loop(function(dt,t){
    clock=t;
    if(!L||C.w!==lastW||C.h!==lastH)layout();
    buildCache();
    // decay animations
    var b=ins.bele;b.hit=Math.max(0,b.hit-dt*5);b.ripples.forEach(function(r){r.r+=dt*1.6;r.a-=dt*1.4;});b.ripples=b.ripples.filter(function(r){return r.a>0;});
    ins.tibwa.sticks=ins.tibwa.sticks.map(function(s){return Math.max(0,s-dt*7);});ins.chacha.shake=Math.max(0,ins.chacha.shake-dt*3);
    ins.pan.notes=ins.pan.notes.map(function(s){return Math.max(0,s-dt*2.2);});
    energy=Math.max(0,energy-dt*(parade>=0?0:.35));glowT=Math.max(0,glowT-dt);if(parade>=0)parade+=dt;
    if(factQueue.length&&clock>quietUntil)speak(factQueue.shift());
    // draw
    if(cacheKey)g.drawImage(cache,0,0,C.w,C.h);else{g.fillStyle='#e8a37a';g.fillRect(0,0,C.w,C.h);}
    lanterns(t);animals(t);instruments(t);particles(dt);
    if(parade>=0&&Math.random()<.5)parts.push({x:Math.random()*C.w,y:-10,vx:U.rnd(-30,30),vy:U.rnd(60,120),life:0,max:4,col:U.shuffle(['#e63946','#ff7b5c','#ffb36b'])[0],s:L.S*.012,note:false});
    hud(t);
    P.finish(g,C.w,C.h);
  });

  if(grand){speak('Le perroquet va jouer un rythme. Écoute bien, puis répète-le!');api.after(4200,demo);}
  else speak('Bienvenue sur la place du village! Joue de la musique avec tes doigts. À deux, c\'est encore plus le fun!');
},
/** Leaving the game: unplug the instrument bus (timers, loop and listeners are cleaned by the api). */
stop:function(){if(unhook)unhook();unhook=null;}});
})();
