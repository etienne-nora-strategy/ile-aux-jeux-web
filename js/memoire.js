/* La mémoire des animaux : find the pairs. Each card says the animal's name when it turns.
   Petit: 3 pairs. Grand: 6 pairs. Built with DOM cards and CSS 3D flips (no canvas).
   Look: painted paper cards laid on the hand-painted beach (img/fond_ile.jpg, softened), with the
   little travel plane printed on every card back; flips bounce, pairs glow and burst into sparkles. */
Ile.register({id:'memoire',title:'La mémoire des animaux',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#2ec4b6"/><g transform="rotate(-8 70 65)"><rect x="34" y="22" width="62" height="86" rx="10" fill="#fffaf0"/><text x="65" y="80" font-size="40" text-anchor="middle">🐢</text></g><g transform="rotate(7 135 65)"><rect x="104" y="22" width="62" height="86" rx="10" fill="#ff9f1c"/><text x="135" y="82" font-size="44" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="800">?</text></g></svg>',
start:function(api){
  'use strict';
  var U=Ile.util,P=Ile.paint,grand=api.level==='grand',pairs=grand?6:3;
  var ANIMAUX=[['turtle','la tortue'],['crab','le crabe'],['dolphin','le dauphin'],['fish_y','le poisson'],['parrot','le perroquet'],['octopus','la pieuvre'],['iguana','l\'iguane'],['hummingbird','le colibri']];
  var pick=U.shuffle(ANIMAUX).slice(0,pairs),deck=U.shuffle(pick.concat(pick)),open=[],lock=false,found=0,moves=0;
  // Each card lies slightly askew, like real cards on a beach towel.
  var tilt=deck.map(function(){return U.rnd(-3,3).toFixed(1);});
  api.stage.insertAdjacentHTML('beforeend','<style>'+
    '.mem{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;box-sizing:border-box;'+
      'padding:max(84px,calc(env(safe-area-inset-top) + 74px)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}'+
    // Painted backdrop, softened so the cards stay the brightest thing on screen; warm wash and vignette on top.
    '.mem-bg{position:absolute;inset:-12px;background:url(img/fond_ile.jpg) center/cover,'+P.PAL.sand+';filter:blur(2px) saturate(1.05)}'+
    '.mem-wash{position:absolute;inset:0;background:linear-gradient(rgba(255,246,228,.18),rgba(255,226,170,.35)),radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 50%,rgba(90,50,20,.32))}'+
    '.mem-grid{position:relative;display:grid;gap:14px}'+
    '.mem-c{border:0;background:none;padding:0;perspective:900px;cursor:pointer;transform:rotate(var(--r));transition:transform .25s}'+
    '.mem-c:active{transform:rotate(var(--r)) scale(.96)}'+
    '.mem-in{position:relative;width:100%;height:100%;transition:transform .6s cubic-bezier(.34,1.56,.64,1);transform-style:preserve-3d}'+
    '.mem-c.on .mem-in{transform:rotateY(180deg)}'+
    '.mem-c.on{animation:memlift .6s}'+
    '@keyframes memlift{40%{transform:rotate(var(--r)) translateY(-10px) scale(1.06)}}'+
    '.mem-f{position:absolute;inset:0;border-radius:18px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;'+
      'box-shadow:0 5px 0 rgba(23,50,74,.2),0 14px 20px rgba(60,30,10,.3),inset 0 2px 0 rgba(255,255,255,.6)}'+
    // Card back: sunset-orange painted panel with paper grain, a stitched border and the travel plane as emblem.
    '.mem-b{background:radial-gradient(circle at 30% 22%,rgba(255,240,200,.6),rgba(255,240,200,0) 55%),'+P.css('paper')+';background-blend-mode:normal,multiply}'+
    '.mem-b::after{content:"";position:absolute;inset:0;background:linear-gradient(160deg,#ffb45a,#f07a3a 60%,#d9572b);mix-blend-mode:multiply}'+
    '.mem-b::before{content:"";position:absolute;inset:7%;border:3px dashed rgba(255,246,228,.8);border-radius:12px;z-index:1}'+
    '.mem-b img{position:relative;z-index:1;width:72%;height:auto;filter:drop-shadow(0 5px 3px rgba(120,40,0,.35))}'+
    '.mem-a{'+P.card+'transform:rotateY(180deg);color:'+P.PAL.ink+';font-weight:800}'+
    '.mem-a img{width:84%;height:auto;margin-top:-4%;filter:drop-shadow(0 8px 5px rgba(60,30,10,.28))}'+
    '.mem-a small{font-size:.24em;line-height:1;background:rgba(255,207,90,.55);border-radius:999px;padding:.25em .7em .15em}'+
    '.mem-c.ok .mem-a{box-shadow:0 0 0 5px #ffcf5a,0 0 26px 8px rgba(255,214,120,.85),0 12px 18px rgba(60,30,10,.22)}'+
    '.mem-c.ok{animation:memok .7s cubic-bezier(.34,1.56,.64,1)}'+
    '@keyframes memok{40%{transform:rotate(var(--r)) scale(1.14) rotate(4deg)}}'+
    '.mem-c.non .mem-in{animation:memnon .45s}'+
    '@keyframes memnon{25%{translate:-6px 0}75%{translate:6px 0}}'+
    '.mem-sp{position:absolute;left:0;top:0;width:20px;height:20px;margin:-10px 0 0 -10px;pointer-events:none;background:#ffe07a;'+
      'clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%);animation:memsp .9s ease-out forwards}'+
    '@keyframes memsp{from{transform:translate(0,0) scale(.4) rotate(0)}to{transform:translate(var(--dx),var(--dy)) scale(1.2) rotate(160deg);opacity:0}}'+
    '</style><div class="mem" id="mem"><div class="mem-bg"></div><div class="mem-wash"></div><div class="mem-grid" id="mem-grid"></div></div>');
  var grid=document.getElementById('mem-grid'),root=document.getElementById('mem');

  /** Fit the grid to the screen: wide layout in landscape, tall layout in portrait (iPhone). */
  function size(){
    var W=api.stage.clientWidth,H=api.stage.clientHeight,portrait=H>W;
    var cols=grand?(portrait?3:4):(portrait?2:3),rows=pairs*2/cols;
    var w=Math.min((W-32-14*(cols-1))/cols,(H-116-14*(rows-1))/rows*.78);
    grid.style.gridTemplateColumns='repeat('+cols+','+w+'px)';grid.style.gridAutoRows=(w/.78)+'px';
    grid.style.fontSize=(w*.5)+'px';
  }
  size();api.on(window,'resize',size);
  grid.innerHTML=deck.map(function(a,i){return '<button class="mem-c" data-i="'+i+'" style="--r:'+tilt[i]+'deg" aria-label="Carte"><div class="mem-in">'+
    '<div class="mem-f mem-b"><img src="img/rb_avion.webp" alt=""></div>'+
    '<div class="mem-f mem-a"><img src="img/'+a[0]+'.webp" alt=""><small>'+a[1]+'</small></div></div></button>';}).join('');

  /** A soft "whoosh" for a turning card: filtered noise and a little rising tone. */
  function whoosh(){api.noise(.18,1800,.12);api.tone(380,640,.12,'sine',.08);}
  /** Burst of golden sparkles from the centre of a card (DOM stars, removed after their animation). */
  function sparkle(card){
    var r=card.getBoundingClientRect(),o=root.getBoundingClientRect(),cx=r.left-o.left+r.width/2,cy=r.top-o.top+r.height/2,made=[];
    for(var k=0;k<10;k++){
      var s=document.createElement('i'),a=k/10*Math.PI*2,d=r.width*U.rnd(.55,.9);
      s.className='mem-sp';s.style.left=cx+'px';s.style.top=cy+'px';
      s.style.setProperty('--dx',(Math.cos(a)*d).toFixed(0)+'px');s.style.setProperty('--dy',(Math.sin(a)*d).toFixed(0)+'px');
      root.appendChild(s);made.push(s);
    }
    api.after(1000,function(){made.forEach(function(n){n.remove();});});
  }

  api.on(grid,'click',function(e){
    var c=e.target.closest('.mem-c');if(!c||lock||c.classList.contains('on'))return;
    var a=deck[+c.dataset.i];c.classList.add('on');whoosh();api.say(a[1]);open.push(c);
    if(open.length<2)return;
    moves++;lock=true;var x=open[0],y=open[1];open=[];
    if(deck[+x.dataset.i]===deck[+y.dataset.i]){
      api.after(600,function(){x.classList.add('ok');y.classList.add('ok');api.sfx.good();sparkle(x);sparkle(y);found++;lock=false;
        if(found===pairs)api.after(1000,function(){api.win(moves<=pairs*2?3:moves<=pairs*3?2:1,'Toutes les paires en '+moves+' essais');});});
    }else api.after(1300,function(){
      // Not a pair: a small gentle shake, then both cards turn back.
      x.classList.add('non');y.classList.add('non');
      api.after(450,function(){x.classList.remove('on','non');y.classList.remove('on','non');whoosh();lock=false;});
    });
  });
  api.say('Trouve les deux cartes pareilles.');
}});
