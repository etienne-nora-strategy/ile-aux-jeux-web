/* Les casse-têtes : jigsaw puzzles cut from the Blender renders and the painted travel scenes.
   Pick a picture and a size (6 to 96 pieces), then drag the pieces into place; they click in when
   close enough. Several fingers can each drag a piece, so the family can build one puzzle together.
   Look: thick cardboard pieces (embossed edge, soft baked shadow) on a sandy table with a paper tray;
   a held piece lifts up, a placed one snaps with a click and a little burst of sparkles. */
Ile.register({id:'puzzle',title:'Les casse-têtes',art:'',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,grand=api.level==='grand',stage=api.stage;
  var PICS=[['puz_avion.jpg','L\'avion'],['puz_port.jpg','Le port'],['fond_ile.jpg','L\'île'],['fond_aeroport.jpg','L\'aéroport'],['fond_village.jpg','Le village'],
            ['fond_ciel.jpg','Dans les nuages'],['puz_plage.jpg','La plage'],['puz_animaux.jpg','Les animaux'],['map.jpg','La carte']];
  var SIZES=[[3,2],[4,3],[6,4],[9,6],[11,7],[12,8]];
  var pic=0,size=grand?2:0;
  stage.insertAdjacentHTML('beforeend','<style>'+
    '.pz{position:absolute;inset:0;overflow:auto;touch-action:pan-y;background:linear-gradient(rgba(255,240,210,.25),rgba(255,226,170,.4)),url(img/fond_fete.jpg) center/cover,'+P.PAL.sand+'}'+
    '.pz-menu{min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;'+
      'padding:max(76px,calc(env(safe-area-inset-top) + 66px)) max(16px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));color:'+P.PAL.ink+';text-align:center}'+
    '.pz-menu h2{margin:0;font-size:clamp(20px,3.6vh,30px);'+P.card+'padding:2px 22px 0}'+
    '.pz-row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;max-width:980px}'+
    '.pz-pic{border:0;border-radius:16px;padding:7px 7px 9px;line-height:0;'+P.card+'transform:rotate(var(--r));transition:transform .2s cubic-bezier(.34,1.56,.64,1)}'+
    '.pz-pic img{width:min(19vw,170px);aspect-ratio:4/3;object-fit:cover;display:block;border-radius:10px}'+
    '.pz-pic[aria-pressed=true]{transform:rotate(0) scale(1.1);box-shadow:0 0 0 5px #ffcf5a,0 0 22px 6px rgba(255,214,120,.8),0 12px 18px rgba(60,30,10,.25)}'+
    // Size choices are painted pebbles.
    '.pz-n{border:0;border-radius:46% 54% 50% 50%/55% 50% 50% 45%;min-width:66px;padding:10px 16px 6px;font-size:22px;font-weight:800;'+
      'background:radial-gradient(circle at 35% 30%,#fffaf0,#e9dcc0 70%,#cdb98f);box-shadow:0 5px 0 rgba(23,50,74,.22),0 10px 14px rgba(60,30,10,.2)}'+
    '.pz-n[aria-pressed=true]{background:radial-gradient(circle at 35% 30%,#fff1b8,#ffcf5a 60%,#e5a21f);transform:scale(1.1)}'+
    '@media (orientation:portrait){.pz-pic img{width:min(23vw,170px)}.pz-row{gap:9px}.pz-pic{padding:5px 5px 7px}}'+
    '</style><div class="pz"><div class="pz-menu" id="pz-menu">'+
    '<h2>Choisis une image</h2><div class="pz-row" id="pz-pics">'+PICS.map(function(p,i){return '<button class="pz-pic" data-i="'+i+'" style="--r:'+((i%3)-1)*2+'deg" aria-label="'+p[1]+'"><img src="img/'+p[0]+'" alt=""></button>';}).join('')+'</div>'+
    '<h2>Combien de morceaux?</h2><div class="pz-row" id="pz-sizes">'+SIZES.map(function(s,i){return '<button class="pz-n" data-i="'+i+'">'+s[0]*s[1]+'</button>';}).join('')+'</div>'+
    '<button class="gros" id="pz-go">Commencer</button></div></div>');
  var menu=document.getElementById('pz-menu');
  /** Show which picture and size are selected. */
  function mark(){
    [].forEach.call(menu.querySelectorAll('.pz-pic'),function(b){b.setAttribute('aria-pressed',+b.dataset.i===pic);});
    [].forEach.call(menu.querySelectorAll('.pz-n'),function(b){b.setAttribute('aria-pressed',+b.dataset.i===size);});
  }
  mark();
  api.on(menu,'click',function(e){
    var p=e.target.closest('.pz-pic'),n=e.target.closest('.pz-n');
    if(p){pic=+p.dataset.i;api.sfx.tap();api.say(PICS[pic][1]);mark();}
    if(n){size=+n.dataset.i;api.sfx.tap();api.say(n.textContent+' morceaux');mark();}
    if(e.target.id==='pz-go'){api.sfx.tap();var im=new Image();im.onload=function(){play(im);};im.src='img/'+PICS[pic][0];}
  });
  api.say('Choisis une image et le nombre de morceaux.');

  /** The jigsaw itself, once the picture is loaded. */
  function play(im){
    stage.querySelector('.pz').remove();
    var C=api.canvas(),g=C.ctx,cols=SIZES[size][0],rows=SIZES[size][1],N=cols*rows;
    var H=[],V=[],r,c;                       // tab directions: H[r][c] edge above row r, V[r][c] edge left of column c
    for(r=0;r<=rows;r++){H.push([]);V.push([]);for(c=0;c<=cols;c++){H[r].push(r===0||r===rows?0:(Math.random()<.5?1:-1));V[r].push(c===0||c===cols?0:(Math.random()<.5?1:-1));}}
    var B={},pieces=[],placed=0,drag={},won=false,dpr=Math.min(devicePixelRatio||1,2),sparks=[],table=document.createElement('canvas');
    /** Board size and position for the current screen; also repaints the static table. */
    function layout(){
      var mw=C.w*(N>24?.66:.6),mh=(C.h-70)*(N>24?.72:.66),s=Math.min(mw/im.width,mh/im.height);
      B.w=im.width*s;B.h=im.height*s;B.x=(C.w-B.w)/2;B.y=70+(C.h-70-B.h)/2;B.pw=B.w/cols;B.ph=B.h/rows;B.m=Math.max(B.pw,B.ph)*.3;
      paintTable();
    }
    /** Static background, painted once per layout: sand table, recessed paper tray, ghost of the picture, grain. */
    function paintTable(){
      table.width=C.w*dpr;table.height=C.h*dpr;var t=table.getContext('2d');t.setTransform(dpr,0,0,dpr,0,0);
      var sand=t.createRadialGradient(C.w/2,C.h*.45,0,C.w/2,C.h*.5,Math.max(C.w,C.h)*.7);
      sand.addColorStop(0,'#f6dca4');sand.addColorStop(1,P.PAL.sandDark);t.fillStyle=sand;t.fillRect(0,0,C.w,C.h);
      t.save();t.shadowColor='rgba(60,30,10,.35)';t.shadowBlur=18;t.shadowOffsetY=8;t.fillStyle=P.PAL.paper;U.rrect(t,B.x-12,B.y-12,B.w+24,B.h+24,18);t.fill();t.restore();
      t.save();U.rrect(t,B.x-12,B.y-12,B.w+24,B.h+24,18);t.clip();t.fillStyle=P.pattern(t,'paper');t.fillRect(B.x-12,B.y-12,B.w+24,B.h+24);t.restore();
      t.globalAlpha=grand?.16:.3;t.drawImage(im,B.x,B.y,B.w,B.h);t.globalAlpha=1;
      // inner shadow along the top/left of the tray: the board sits a little lower than its frame
      t.save();t.beginPath();t.rect(B.x,B.y,B.w,B.h);t.clip();t.strokeStyle='rgba(60,30,10,.35)';t.lineWidth=10;t.shadowColor='rgba(60,30,10,.5)';t.shadowBlur=10;
      t.strokeRect(B.x-5,B.y-5,B.w+10,B.h+10);t.restore();
      P.finish(t,C.w,C.h);
    }
    function edge(q,x0,y0,x1,y1,s){             // one side of a piece; s=0 straight, +1/-1 tab to the left/right of travel
      if(!s){q.lineTo(x1,y1);return;}
      var dx=x1-x0,dy=y1-y0,nx=dy*s,ny=-dx*s;
      function Pt(t,n){return [x0+dx*t+nx*n,y0+dy*t+ny*n];}
      var a=Pt(.38,0),b1=Pt(.42,0),b2=Pt(.28,.26),b=Pt(.5,.26),c1=Pt(.72,.26),c2=Pt(.58,0),d=Pt(.62,0);
      q.lineTo(a[0],a[1]);q.bezierCurveTo(b1[0],b1[1],b2[0],b2[1],b[0],b[1]);q.bezierCurveTo(c1[0],c1[1],c2[0],c2[1],d[0],d[1]);q.lineTo(x1,y1);
    }
    /** Trace a piece's jigsaw outline with its top-left corner at ox, oy. */
    function path(q,p,ox,oy){
      var w=B.pw,h=B.ph;q.beginPath();q.moveTo(ox,oy);
      edge(q,ox,oy,ox+w,oy,-H[p.r][p.c]);edge(q,ox+w,oy,ox+w,oy+h,V[p.r][p.c+1]);
      edge(q,ox+w,oy+h,ox,oy+h,H[p.r+1][p.c]);edge(q,ox,oy+h,ox,oy,-V[p.r][p.c]);q.closePath();
    }
    /** Pre-draw a piece once, clipped to its outline, with a bevel (light top-left, shade bottom-right).
        withShadow adds a soft baked drop shadow, so loose pieces look thick without per-frame blur. */
    function bakeOne(p,withShadow){
      var m=B.m,cv=document.createElement('canvas');cv.width=(B.pw+2*m)*dpr;cv.height=(B.ph+2*m)*dpr;
      var q=cv.getContext('2d'),bw=Math.max(1,Math.min(B.pw,B.ph)*.03);q.scale(dpr,dpr);
      if(withShadow){q.save();q.shadowColor='rgba(60,30,10,.45)';q.shadowBlur=m*.35;q.shadowOffsetX=m*.06;q.shadowOffsetY=m*.14;path(q,p,m,m);q.fillStyle='#8a6a40';q.fill();q.restore();}
      path(q,p,m,m);q.save();q.clip();
      q.drawImage(im,0,0,im.width,im.height,m-p.c*B.pw,m-p.r*B.ph,B.w,B.h);
      // a stroke 2*bw wide on the outline shifted by bw only shows inside along one side: light top-left, dark bottom-right
      q.lineWidth=bw*2;q.strokeStyle='rgba(255,250,230,.45)';path(q,p,m+bw,m+bw);q.stroke();
      q.strokeStyle='rgba(50,25,5,.35)';path(q,p,m-bw,m-bw);q.stroke();
      q.restore();path(q,p,m,m);q.lineWidth=1;q.strokeStyle='rgba(40,20,5,.5)';q.stroke();
      return cv;
    }
    function bake(p){p.cv=bakeOne(p,true);p.flat=bakeOne(p,false);}
    layout();
    for(r=0;r<rows;r++)for(c=0;c<cols;c++)pieces.push({r:r,c:c,done:false,fx:Math.random(),fy:Math.random(),lift:0});
    function scatter(p){                        // loose pieces sit around the board, mostly outside it
      var side=Math.floor(p.fx*4),t=p.fy,w=B.pw,h=B.ph;
      if(C.w>C.h){p.x=side%2?U.rnd(B.x+B.w+4,Math.max(B.x+B.w+6,C.w-w-6)):U.rnd(6,Math.max(8,B.x-w-4));p.y=70+t*(C.h-70-h-8);}
      else{p.y=side%2?U.rnd(B.y+B.h+4,Math.max(B.y+B.h+6,C.h-h-6)):U.rnd(70,Math.max(72,B.y-h-4));p.x=6+t*(C.w-w-12);}
      p.x=Math.max(6,Math.min(p.x,C.w-w-6));p.y=Math.max(70,Math.min(p.y,C.h-h-6));   // never off screen, even with big pieces
    }
    pieces.forEach(function(p){bake(p);scatter(p);});
    pieces=U.shuffle(pieces);
    api.on(window,'resize',function(){layout();pieces.forEach(function(p){bake(p);if(!p.done)scatter(p);else{var hm=home(p);p.x=hm.x;p.y=hm.y;}});});
    function home(p){return {x:B.x+p.c*B.pw,y:B.y+p.r*B.ph};}
    /** Wooden "clack" of a piece clicking into the board, plus a bright chime. */
    function clack(){api.noise(.05,3200,.35);api.tone(1100,500,.07,'triangle',.18);api.sfx.pop();}
    /** Golden sparkles around a point (a snapped piece, or the whole board when finished). */
    function sparkle(x,y,n,spread){for(var k=0;k<n;k++){var a=Math.random()*Math.PI*2,v=U.rnd(40,140)*spread;sparks.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,a:1,s:U.rnd(5,10)});}}
    api.on(C.cv,'pointerdown',function(e){
      if(won)return;
      for(var i=pieces.length-1;i>=0;i--){var p=pieces[i];if(p.done||p.held)continue;
        if(e.clientX>p.x-B.m*.4&&e.clientX<p.x+B.pw+B.m*.4&&e.clientY>p.y-B.m*.4&&e.clientY<p.y+B.ph+B.m*.4){
          p.held=true;drag[e.pointerId]={p:p,dx:e.clientX-p.x,dy:e.clientY-p.y};pieces.splice(i,1);pieces.push(p);api.tone(600,760,.06,'triangle',.15);return;}}
    });
    api.on(C.cv,'pointermove',function(e){var d=drag[e.pointerId];if(d){d.p.x=e.clientX-d.dx;d.p.y=e.clientY-d.dy;}});
    function drop(e){
      var d=drag[e.pointerId];if(!d)return;delete drag[e.pointerId];var p=d.p,hm=home(p);p.held=false;
      if(Math.hypot(p.x-hm.x,p.y-hm.y)<Math.max(B.pw,B.ph)*(grand?.3:.45)){
        p.done=true;p.x=hm.x;p.y=hm.y;p.pop=1;placed++;clack();sparkle(p.x+B.pw/2,p.y+B.ph/2,8,Math.max(.6,B.pw/90));
        if(placed===N){won=true;api.sfx.good();api.say('Bravo! Le casse-tête est fini!');
          for(var k=0;k<6;k++)sparkle(B.x+B.w*Math.random(),B.y+B.h*Math.random(),10,2);
          api.after(1800,function(){api.win(3,N+' morceaux');});}
      }else api.tone(420,360,.06,'triangle',.12);   // a soft "tock" when let go elsewhere
    }
    api.on(window,'pointerup',drop);api.on(window,'pointercancel',drop);
    api.say('Glisse les morceaux à leur place.');
    api.loop(function(dt,t){
      var i,p,sw=B.pw+2*B.m,sh=B.ph+2*B.m;
      g.drawImage(table,0,0,C.w,C.h);
      for(i=0;i<pieces.length;i++){p=pieces[i];if(p.done)g.drawImage(p.flat,p.x-B.m,p.y-B.m,sw,sh);}
      if(won)g.drawImage(im,B.x,B.y,B.w,B.h);   // finished: the seams disappear and the whole picture shows
      for(i=0;i<pieces.length;i++){p=pieces[i];if(p.done)continue;
        p.lift+=((p.held?1:0)-p.lift)*Math.min(1,dt*14);           // eased lift when picked up
        var s=1+.07*p.lift,cx=p.x+B.pw/2,cy=p.y+B.ph/2;
        g.save();g.translate(cx,cy-6*p.lift);g.scale(s,s);
        if(p.lift>.05){g.shadowColor='rgba(40,20,5,'+(.35*p.lift)+')';g.shadowBlur=16*p.lift;g.shadowOffsetY=12*p.lift;}
        g.drawImage(p.cv,-B.pw/2-B.m,-B.ph/2-B.m,sw,sh);g.restore();}
      for(i=0;i<pieces.length;i++){p=pieces[i];if(p.pop>0){p.pop-=dt*3;g.strokeStyle='rgba(255,224,102,'+Math.max(0,p.pop)+')';g.lineWidth=5;path(g,p,p.x,p.y);g.stroke();}}
      for(i=sparks.length-1;i>=0;i--){var q=sparks[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=60*dt;q.a-=dt*1.3;if(q.a<=0){sparks.splice(i,1);continue;}
        g.globalAlpha=q.a;g.fillStyle='#ffe07a';g.save();g.translate(q.x,q.y);g.rotate(t*3+i);g.beginPath();
        for(var k=0;k<8;k++){var rad=k%2?q.s*.35:q.s;g.lineTo(Math.cos(k*Math.PI/4)*rad,Math.sin(k*Math.PI/4)*rad);}g.fill();g.restore();g.globalAlpha=1;}
      var pw=150,px=(C.w-pw)/2+20;
      g.save();g.shadowColor='rgba(60,30,10,.3)';g.shadowBlur=10;g.shadowOffsetY=4;g.fillStyle=P.PAL.paper;U.rrect(g,px,14,pw,44,22);g.fill();g.restore();
      g.fillStyle=P.PAL.ink;g.font='800 22px '+U.FONT;g.textAlign='center';g.fillText(placed+' / '+N,px+pw/2,44);
    });
  }
}});
