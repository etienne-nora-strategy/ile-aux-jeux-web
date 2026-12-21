/* La valise — first chapter of the trip: getting ready at home. Drag things into the open suitcase.
   Petit (3 years): every thing goes in; each one is named as it lands; when the suitcase is full it
   closes with a click and a jingle. No wrong answers.
   Grand (5 years): a postcard shows where we are going (the beach in Martinique, or winter in Quebec).
   Some things fit the trip, some don't: a wrong one bounces back with a spoken hint. 3 trips; stars
   from the number of hints. Several fingers drag at once (one thing per finger), so two children can pack.
   Art: the painted bedroom backdrop (img/fond_maison.jpg) with our Blender sprites (img/valise_*.webp). */
Ile.register({id:'valise',title:'La valise',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#f3e2c0"/><path d="M0 92h200v38H0z" fill="#c8945a"/><ellipse cx="100" cy="104" rx="78" ry="16" fill="#e9a66b"/><path d="M52 40l96-8 6 44-96 8z" fill="#b8692f"/><path d="M58 44l86-7 5 36-86 7z" fill="#fff0c8"/><rect x="44" y="70" width="112" height="40" rx="9" fill="#c0773f"/><rect x="52" y="74" width="96" height="12" rx="4" fill="#fff0c8"/><path d="M86 98q14-12 28 0" stroke="#6e4325" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="76" cy="66" rx="24" ry="7" fill="#eccb7a"/><path d="M64 66q12-22 24 0z" fill="#eccb7a"/><path d="M64 64h24v4H64z" fill="#e63946"/><circle cx="124" cy="60" r="11" fill="#d93a3a"/><circle cx="124" cy="48" r="5" fill="#fffaf0"/><rect x="112" y="62" width="24" height="7" rx="3" fill="#fff3dc"/></svg>',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,C=api.canvas(),g=C.ctx,grand=api.level==='grand';

  /* ---------- content (Quebec French; facts kept true) ---------- */
  var ITEMS={
    maillot:{nom:'Le maillot!',hiver:'Brrr! Pas de maillot dans la neige!'}, lunettes:{nom:'Les lunettes de soleil!'}, creme:{nom:'La crème solaire!'},
    chapeau:{nom:'Le chapeau!',hiver:'Ce chapeau-là, c\'est pour le soleil. En hiver, on met une tuque!'},
    sandales:{nom:'Les sandales!',hiver:'Des sandales dans la neige? Brrr, les orteils gelés!'},
    tuque:{nom:'La tuque!',plage:'Pas besoin de tuque à la plage, il fait chaud!'},
    mitaines:{nom:'Les mitaines!',plage:'Brrr, pas besoin de mitaines à la plage!'},
    foulard:{nom:'Le foulard!',plage:'Un foulard? Il fait bien trop chaud à la plage!'},
    manteau:{nom:'Le manteau!',plage:'Pas de manteau à la plage, on aurait trop chaud!'},
    toutou:{nom:'Le toutou!'}, brosse:{nom:'La brosse à dents!'}
  };
  // What fits each trip. Sunglasses and sunscreen are never offered as "wrong" in winter (skiers use them too).
  var TRIP={
    plage:{oui:['maillot','lunettes','creme','chapeau','sandales'],non:['tuque','mitaines','foulard','manteau'],
      dit:'On part à la plage, en Martinique! Il fait chaud. Mets dans la valise seulement ce qu\'il faut pour la plage.',
      fini:'Prêts pour la plage!'},
    hiver:{oui:['tuque','mitaines','foulard','manteau'],non:['maillot','chapeau','sandales'],
      dit:'On part au Québec, en hiver! Il fait froid. Mets dans la valise ce qu\'il faut pour la neige.',
      fini:'Prêts pour la neige!'}
  };
  var TOUJOURS=['toutou','brosse'], ROUNDS=grand?3:1;
  Object.keys(ITEMS).forEach(function(k){U.img('valise_'+k);});
  U.img('valise_ouverte');U.img('valise_fermee');U.img('palm_a');

  /* ---------- the painted bedroom backdrop ---------- */
  var bgImg=new Image(),bgClean=null,bgCache=null,bgKey='';
  bgImg.src='img/fond_maison.jpg';
  /** The backdrop already has a painted suitcase in the middle; ours sits on top of its body. Paint the wall
      over its lid (a sheared copy of the plain wall to its left, with feathered edges) so the closed suitcase
      doesn't leave a second lid behind it. Done once, at the picture's own resolution. */
  function cleanBackdrop(){
    var c=document.createElement('canvas');c.width=1600;c.height=900;var x=c.getContext('2d');x.drawImage(bgImg,0,0);
    var p=document.createElement('canvas');p.width=330;p.height=270;var px=p.getContext('2d');
    // source: plain wall and floor at x 372..572, y 445..715; the baseboard rises ~0.07 px per px to the right.
    px.setTransform(330/200,-0.07,0,1,0,0);px.drawImage(c,372,445,200,270,0,16,200,270);
    px.setTransform(1,0,0,1,0,0);px.globalCompositeOperation='destination-in';
    px.setTransform(1.3,0,0,1,0,0);var m=px.createRadialGradient(127,135,85,127,135,128);m.addColorStop(0,'rgba(0,0,0,1)');m.addColorStop(1,'rgba(0,0,0,0)');
    px.fillStyle=m;px.fillRect(0,0,254,270);
    x.drawImage(p,520,440);
    return c;
  }
  /** Cover-fit the backdrop to the screen (with a warm darkening so the toys stand out) into a cached canvas. */
  function backdrop(){
    var d=Math.min(devicePixelRatio||1,2),key=W+'x'+H+'@'+d;
    if(bgKey===key)return bgCache;
    if(!bgImg.complete||!bgImg.naturalWidth)return null;
    if(!bgClean)bgClean=cleanBackdrop();
    bgCache=bgCache||document.createElement('canvas');bgCache.width=Math.round(W*d);bgCache.height=Math.round(H*d);
    var x=bgCache.getContext('2d');x.setTransform(d,0,0,d,0,0);
    x.drawImage(bgClean,L.ox,L.oy,1600*L.s,900*L.s);
    x.fillStyle='rgba(60,35,15,.16)';x.fillRect(0,0,W,H);
    bgKey=key;return bgCache;
  }

  /* ---------- layout ---------- */
  var W=0,H=0,L={};
  /** Where the suitcase sits (over the painted one), how big things are, and the home spots around it. */
  function layout(){
    W=C.w;H=C.h;var portrait=H>W*1.1;
    var s=Math.max(W/1600,H/900),iw=1600*s,ih=900*s;
    L.s=s;L.ox=Math.min(0,Math.max(W-iw,W/2-767*s));L.oy=Math.min(0,Math.max(H-ih,H*.72-715*s));
    // CS = side of the (square) suitcase sprite; its body spans ~0.66 of it, a bit wider than the painted one.
    var CS=Math.min(295*s*1.14/.66,portrait?W*1.15:Math.min(H*.66,W*.5));
    var cx=767*s+L.ox,cy=715*s+L.oy;
    if(cy+CS*.26>H-6)cy=H-6-CS*.26;
    L.CS=CS;L.x0=cx-.51*CS;L.y0=cy-.68*CS;
    L.S=Math.max(76,Math.min(140,portrait?W*.25:Math.min(W,H)*.17));
    // postcard (grand only): top centre in landscape, top right in portrait
    var cw=portrait?Math.min(W*.46,220):Math.min(300,W*.26,H*.28/.64);
    L.card={w:cw,h:cw*.64,x:portrait?W-cw-14:(W-cw)/2,y:Math.max(14,portrait?14:18)};
    // home spots: two side columns in landscape, a grid above the suitcase in portrait
    var S=L.S,gap=S*1.12,top=Math.max(84,grand&&portrait?L.card.y+L.card.h+S*.55:84)+S*.4,spots=[],zones;
    if(portrait)zones=[[14,W-14,top,L.y0+CS*.04-S*.3]];
    else zones=[[14,L.x0+CS*.17,top,H-12-S*.5],[L.x0+CS*.85,W-14,top,H-12-S*.5]];
    zones.forEach(function(z){
      var cols=Math.max(1,Math.min(portrait?3:2,Math.floor((z[1]-z[0])/gap))),rows=Math.max(1,Math.min(3,Math.floor((z[3]-z[2])/gap)+1));
      for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
        var x=z[0]+(z[1]-z[0])*(c+.5)/cols,y=rows===1?(z[2]+z[3])/2:z[2]+(z[3]-z[2])*r/(rows-1);
        spots.push([x,y]);
      }
    });
    L.spots=spots;
  }
  /** Point in screen space from a fraction of the suitcase sprite. */
  function cs(fx,fy){return [L.x0+fx*L.CS,L.y0+fy*L.CS];}
  // Where packed things sit on the suitcase floor (fractions of the sprite), back row first.
  var PACK={6:[[.3,.52],[.53,.55],[.74,.59],[.28,.68],[.5,.71],[.7,.74]],4:[[.36,.54],[.66,.59],[.32,.7],[.6,.73]]};
  /** True if a screen point is over the suitcase (a generous target for small hands). */
  function inCase(x,y){var a=cs(.08,.0),b=cs(.94,.98);return x>a[0]&&x<b[0]&&y>a[1]&&y<b[1];}

  /* ---------- state ---------- */
  var things=[],drags={},round=0,trip=null,target=0,packed=0,hints=0,closed=false,closeT=0,busy=false;
  var idle=0,sparks=[],cardFlip=0,order=U.shuffle(['plage','hiver']);
  /** Lay out a new round: pick the things, give each a home spot, open the suitcase. */
  function newRound(){
    var keys,spotIdx=U.shuffle(L.spots.map(function(_,i){return i;}));
    if(grand){
      trip=order[round%2];var T=TRIP[trip];
      var oui=U.shuffle(T.oui).slice(0,3).concat([TOUJOURS[round%2]]),non=U.shuffle(T.non).slice(0,2);
      keys=U.shuffle(oui.concat(non));target=oui.length;
      things=keys.map(function(k,i){return thing(k,spotIdx[i%spotIdx.length],oui.indexOf(k)>=0);});
      cardFlip=1;api.say(T.dit);
    }else{
      keys=U.shuffle(Object.keys(ITEMS)).slice(0,6);target=6;
      things=keys.map(function(k,i){return thing(k,spotIdx[i%spotIdx.length],true);});
      api.say('On part en voyage! Glisse les choses dans la valise.');
    }
    packed=0;closed=false;busy=false;idle=0;
    things.forEach(function(t,i){t.pop=-i*.12;});
  }
  /** One draggable thing: its sprite key, home spot, and whether it fits this trip. */
  function thing(k,spot,ok){return {k:k,spot:spot,ok:ok,x:0,y:0,state:'home',anim:0,fx:0,fy:0,slot:-1,land:0,wob:0,pop:0};}
  /** Screen position of a thing's home spot. */
  function home(t){return L.spots[t.spot%L.spots.length];}
  /** Screen position of a packed slot on the suitcase floor. */
  function slotPos(i){var p=PACK[target===4?4:6][i];return cs(p[0],p[1]);}

  /* ---------- input: one thing per finger ---------- */
  /** Topmost thing under a point that can be picked up. */
  function hit(x,y){
    for(var i=things.length-1;i>=0;i--){var t=things[i];
      if(t.state!=='home'&&t.state!=='back')continue;
      var r=Math.max(L.S*.55,40),dx=x-t.x,dy=y-t.y;if(dx*dx+dy*dy<r*r)return t;}
    return null;
  }
  api.on(C.cv,'pointerdown',function(e){
    if(busy)return;var t=hit(e.clientX,e.clientY);idle=0;
    if(!t){if(grand&&overCard(e.clientX,e.clientY))api.say(TRIP[trip].dit);return;}
    t.state='drag';t.dx=t.x-e.clientX;t.dy=t.y-e.clientY;drags[e.pointerId]=t;
    things.splice(things.indexOf(t),1);things.push(t);          // drawn on top while held
    api.sfx.tap();
  });
  api.on(window,'pointermove',function(e){var t=drags[e.pointerId];if(t){t.x=e.clientX+t.dx;t.y=e.clientY+t.dy;}});
  /** Finger lifted: pack the thing if it was dropped on the suitcase, else send it home. */
  function drop(e){
    var t=drags[e.pointerId];if(!t)return;delete drags[e.pointerId];
    if(!inCase(e.clientX,e.clientY)||busy||closed){sendHome(t);return;}
    if(!t.ok){sendHome(t);t.wob=1;hints++;api.sfx.bad();api.say(ITEMS[t.k][trip]);return;}
    t.state='fly';t.anim=0;t.fx=t.x;t.fy=t.y;t.slot=packed++;
    if(packed>=target){busy=true;api.after(900,closeCase);}
  }
  api.on(window,'pointerup',drop);api.on(window,'pointercancel',drop);
  /** Animate a thing back to its home spot. */
  function sendHome(t){t.state='back';t.anim=0;t.fx=t.x;t.fy=t.y;}
  /** True if a point is on the destination postcard (tap it to hear the destination again). */
  function overCard(x,y){var c=L.card;return x>c.x&&x<c.x+c.w&&y>c.y&&y<c.y+c.h;}

  /* ---------- closing the suitcase, rounds, win ---------- */
  /** Shut the lid: two latch clicks, a jingle, sparkles; then the next trip or the win screen. */
  function closeCase(){
    closed=true;closeT=0;
    api.tone(1500,900,.06,'square',.12);api.tone(1500,900,.06,'square',.12,.14);
    [784,988,1175,1568].forEach(function(f,i){api.tone(f,0,.25,'triangle',.25,.3+i*.11);});
    var c=cs(.5,.5);for(var i=0;i<26;i++)sparks.push({x:c[0]+U.rnd(-L.CS*.35,L.CS*.35),y:c[1]+U.rnd(-L.CS*.2,L.CS*.2),vx:U.rnd(-90,90),vy:U.rnd(-260,-80),life:1,h:U.rnd(0,360)});
    round++;
    if(!grand){api.say('La valise est prête! On peut partir!');api.after(2200,function(){api.win(3,'La valise est prête!');});return;}
    api.say(TRIP[trip].fini);
    if(round<ROUNDS)api.after(2600,newRound);
    else api.after(2400,function(){api.win(hints<=1?3:hints<=3?2:1,'Les valises sont prêtes pour la plage et pour la neige!');});
  }

  /* ---------- update ---------- */
  /** Advance animations: things flying into the suitcase or back home, landings, sparkles, idle nudge. */
  function update(dt){
    things.forEach(function(t){
      if(t.pop<1)t.pop=Math.min(1,t.pop+dt*3);
      if(t.wob>0)t.wob=Math.max(0,t.wob-dt*1.4);
      if(t.state==='home'){var h=home(t);t.x=h[0];t.y=h[1];}
      else if(t.state==='back'){
        t.anim=Math.min(1,t.anim+dt*3);var h2=home(t),e=1-Math.pow(1-t.anim,3);
        t.x=t.fx+(h2[0]-t.fx)*e;t.y=t.fy+(h2[1]-t.fy)*e-Math.sin(t.anim*Math.PI)*L.S*.4;
        if(t.anim>=1)t.state='home';
      }else if(t.state==='fly'){
        t.anim=Math.min(1,t.anim+dt*2.4);var p=slotPos(t.slot),e2=t.anim*t.anim*(3-2*t.anim);
        t.x=t.fx+(p[0]-t.fx)*e2;t.y=t.fy+(p[1]-t.fy)*e2-Math.sin(t.anim*Math.PI)*L.S*.7;
        if(t.anim>=1){t.state='in';t.land=1;api.sfx.pop();api.say(ITEMS[t.k].nom);
          for(var i=0;i<8;i++)sparks.push({x:p[0],y:p[1]-L.CS*.05,vx:U.rnd(-120,120),vy:U.rnd(-220,-60),life:.8,h:45});}
      }else if(t.state==='in'){var q=slotPos(t.slot);t.x=q[0];t.y=q[1];t.land=Math.max(0,t.land-dt*1.6);}
    });
    for(var i=sparks.length-1;i>=0;i--){var s=sparks[i];s.vy+=500*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt*.9;if(s.life<=0)sparks.splice(i,1);}
    if(closed)closeT+=dt;
    if(cardFlip>0)cardFlip=Math.max(0,cardFlip-dt*1.8);
    // Idle nudge: after a quiet spell, a thing that fits hops and the voice reminds what to do.
    if(!busy&&!Object.keys(drags).length){idle+=dt;
      if(idle>9){idle=0;var c=things.filter(function(t){return t.ok&&t.state==='home';})[0];
        if(c){c.wob=1;api.say(grand?'Qu\'est-ce qu\'il faut pour ce voyage?':'Glisse-moi dans la valise!');}}}
  }

  /* ---------- drawing ---------- */
  /** One thing: soft contact shadow and Blender sprite; bigger and lifted while held, wobbling after a hint. */
  function drawThing(t){
    var S=L.S,sc=t.state==='drag'?1.15:1,lift=t.state==='drag'?S*.12:0,pop=t.pop<0?0:t.pop;
    if(pop<=0)return;sc*=pop<1?Math.sin(pop*Math.PI*.5)*1.1:1;
    var hop=t.wob>0?Math.abs(Math.sin(t.wob*14))*S*.12*t.wob:0;
    var size=S*sc;P.shadow(g,t.x,t.y+S*.42,size*(t.state==='drag'?.3:.38));
    g.save();g.translate(t.x,t.y-lift-hop);if(t.wob>0)g.rotate(Math.sin(t.wob*20)*.12*t.wob);
    var im=U.img('valise_'+t.k);if(im.complete&&im.naturalWidth)g.drawImage(im,-size/2,-size/2,size,size);
    g.restore();
  }
  /** Packed things on the suitcase floor, clipped by the front and right walls so they sit inside. */
  function drawPacked(){
    var list=things.filter(function(t){return t.state==='in';}).sort(function(a,b){return a.y-b.y;});
    if(!list.length)return;
    g.save();g.beginPath();
    [[.16,0],[.86,0],[.80,.557],[.674,.762],[.186,.648],[.16,.45]].forEach(function(p,i){var q=cs(p[0],p[1]);if(i)g.lineTo(q[0],q[1]);else g.moveTo(q[0],q[1]);});
    g.closePath();g.clip();
    list.forEach(function(t){
      var size=L.CS*.23,b=t.land>0?Math.abs(Math.sin(t.land*9))*size*.25*t.land:0,im=U.img('valise_'+t.k);
      if(im.complete&&im.naturalWidth)g.drawImage(im,t.x-size/2,t.y-size*.8-b,size,size);
    });
    g.restore();
  }
  /** The suitcase: open sprite with its contents, or the shut one with a little squash as the lid lands. */
  function drawCase(){
    var CS=L.CS,base=cs(.5,.9);P.shadow(g,base[0],base[1]-CS*.03,CS*.42);
    if(!closed){var im=U.img('valise_ouverte');if(im.complete&&im.naturalWidth)g.drawImage(im,L.x0,L.y0,CS,CS);drawPacked();return;}
    var k=closeT<.35?1-Math.sin(closeT/.35*Math.PI)*.08:1,cl=U.img('valise_fermee');
    g.save();g.translate(base[0],base[1]);g.scale(2-k,k);g.translate(-base[0],-base[1]);
    if(cl.complete&&cl.naturalWidth)g.drawImage(cl,L.x0,L.y0,CS,CS);g.restore();
  }
  /** Destination postcard (grand): the beach in Martinique, or a snowy winter in Quebec. Taped, slightly tilted. */
  function drawCard(t){
    var c=L.card;
    g.save();g.translate(c.x+c.w/2,c.y+c.h/2);g.rotate(-.04);g.scale(Math.max(.02,1-cardFlip),1);g.translate(-c.w/2,-c.h/2);
    g.fillStyle='rgba(60,30,10,.25)';U.rrect(g,4,7,c.w,c.h,12);g.fill();
    g.fillStyle=P.pattern(g,'paper');U.rrect(g,0,0,c.w,c.h,12);g.fill();
    var m=7,iw=c.w-m*2,ih=c.h-m*2;g.save();U.rrect(g,m,m,iw,ih,8);g.clip();g.translate(m,m);
    if(trip==='plage')beach(iw,ih,t);else winter(iw,ih,t);
    g.restore();
    g.fillStyle='rgba(255,240,190,.75)';g.save();g.translate(c.w/2,0);g.rotate(.06);g.fillRect(-c.w*.12,-8,c.w*.24,16);g.restore();
    g.restore();
  }
  /** Postcard picture: hot sunny beach with sea and a palm tree. */
  function beach(w,h,t){
    P.sky(g,w,h,{horizon:h*.55,sun:[w*.76,h*.26]});
    P.sea(g,0,h*.5,w,h*.24,t);
    g.fillStyle=P.pattern(g,'sand');g.beginPath();g.moveTo(0,h);g.lineTo(0,h*.74);
    for(var x=0;x<=w;x+=8)g.lineTo(x,h*.72+Math.sin(x*.05+t)*2);
    g.lineTo(w,h);g.closePath();g.fill();
    g.fillStyle='rgba(255,255,255,.8)';for(var i=0;i<4;i++){g.beginPath();g.arc(w*(.35+i*.14)+Math.sin(t*2+i)*3,h*.73,2.5,0,7);g.fill();}
    P.sprite(g,'palm_a',w*.2,h*1.02,h*1.0,{shadow:false});
  }
  /** Postcard picture: cold snowy winter with hills, fir trees, a snowman and falling snow. */
  function winter(w,h,t){
    var s=g.createLinearGradient(0,0,0,h);s.addColorStop(0,'#9dbbe0');s.addColorStop(1,'#e8f0fa');g.fillStyle=s;g.fillRect(0,0,w,h);
    [[.2,.78,.6],[.75,.72,.55],[.5,.95,.8]].forEach(function(b){var gr=g.createLinearGradient(0,h*b[1]-h*.2,0,h);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#c9d8ee');
      g.fillStyle=gr;g.beginPath();g.ellipse(w*b[0],h*b[1]+h*.25,w*b[2],h*.32,0,0,7);g.fill();});
    [[.14,.62,.3],[.27,.66,.24],[.86,.6,.28]].forEach(function(f){var x=w*f[0],y=h*f[1],s2=h*f[2];
      for(var k=0;k<3;k++){var yy=y-k*s2*.32,ww=s2*(.5-k*.12);g.fillStyle='#2f6b4f';g.beginPath();g.moveTo(x,yy-s2*.45);g.lineTo(x+ww,yy);g.lineTo(x-ww,yy);g.closePath();g.fill();
        g.fillStyle='#ffffff';g.beginPath();g.moveTo(x,yy-s2*.45);g.lineTo(x+ww*.45,yy-s2*.25);g.lineTo(x-ww*.45,yy-s2*.25);g.closePath();g.fill();}});
    var sx=w*.6,sy=h*.8;
    [[0,.11],[-.17,.08],[-.3,.055]].forEach(function(b){g.fillStyle='#ffffff';g.beginPath();g.arc(sx,sy+h*b[0],h*b[1],0,7);g.fill();g.strokeStyle='rgba(120,150,190,.5)';g.lineWidth=1;g.stroke();});
    g.fillStyle='#ff8a3d';g.beginPath();g.moveTo(sx,sy-h*.3);g.lineTo(sx+h*.07,sy-h*.29);g.lineTo(sx,sy-h*.28);g.fill();
    g.fillStyle='#d93a3a';g.fillRect(sx-h*.06,sy-h*.39,h*.12,h*.05);
    g.fillStyle='#ffffff';for(var i=0;i<22;i++){var fx=(i*53.7+Math.sin(t+i)*6)%w,fy=((i*31.3)+t*18*(1+i%3*.3))%h;g.beginPath();g.arc(fx,fy,1.4+(i%3)*.6,0,7);g.fill();}
  }
  /** Gold dust motes drifting in the window light (cheap ambient life). */
  function motes(t){
    g.fillStyle='rgba(255,236,170,.55)';
    for(var i=0;i<14;i++){var x=W*(.15+((i*.137)%0.7))+Math.sin(t*.4+i)*20,y=H*(.2+((i*.211)%0.6))+Math.sin(t*.3+i*2)*14;g.beginPath();g.arc(x,y,1.2+(i%3)*.7,0,7);g.fill();}
  }
  /** Whole frame, back to front. */
  function draw(t){
    if(C.w!==W||C.h!==H){layout();bgKey='';}
    var bg=backdrop();if(bg)g.drawImage(bg,0,0,W,H);else{g.fillStyle='#d9b58a';g.fillRect(0,0,W,H);}
    motes(t);
    if(grand&&trip)drawCard(t);          // pinned on the wall, behind the open lid
    drawCase();
    things.forEach(function(th){if(th.state==='home'||th.state==='back')drawThing(th);});
    things.forEach(function(th){if(th.state==='fly'||th.state==='drag')drawThing(th);});
    sparks.forEach(function(s){g.fillStyle='hsla('+s.h+',95%,70%,'+Math.max(0,s.life)+')';g.save();g.translate(s.x,s.y);g.rotate(s.life*6);g.fillRect(-4,-4,8,8);g.restore();});
    P.finish(g,W,H);
  }

  /** Read-only snapshot for automated tests (tools/smoke tests drive the game with real pointer drags). */
  C.cv.valiseState=function(){return {busy:busy,closed:closed,drop:cs(.5,.62),things:things.map(function(t){return {k:t.k,ok:t.ok,state:t.state,x:t.x,y:t.y};})};};
  layout();newRound();
  api.loop(function(dt,t){update(dt);draw(t);});
},
stop:function(){}});
