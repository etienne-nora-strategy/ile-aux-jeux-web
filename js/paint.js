/* L'île aux jeux — shared "painted diorama" art kit for the 2D games (canvas and DOM).
   One look across every game: warm sunlight, soft shadows, layered shaded clouds, textured sand and
   water, and a light paper grain on top so flat fills read as hand-painted. Our own style, made
   from our own Blender sprites; it does not copy any other game's art.

   Canvas use (g = 2D context, W/H = size in CSS px, t = seconds):
     var P=Ile.paint;
     P.sky(g,W,H,{horizon:H*.7, sun:[W*.8,H*.18]});      // gradient sky + glowing sun
     P.clouds(g,W,H,t);                                     // drifting shaded clouds
     P.sea(g,0,y,W,h,t);                                    // textured sea band with sparkles
     g.fillStyle=P.pattern(g,'sand'); ...fill a path...     // textured fills: 'sand' | 'grass' | 'paper'
     P.shade(g,x,y,w,h);                                    // soft top-light / bottom-shade over a shape's box
     P.shadow(g,x,y,rx);                                    // soft contact shadow under a sprite
     P.sprite(g,'turtle',x,y,size,{shadow:true,bob:t});     // Blender sprite, centered on x, feet at y
     P.finish(g,W,H);                                       // paper grain + warm vignette: call LAST each frame
   DOM use:  el.style.background = P.css('sand'|'paper'|'sea'|'sky'|'jungle'|'night');
             P.card  — CSS string for a painted card surface (paper texture, soft drop shadow). */
(function(){
'use strict';
// Shared palette: use these instead of ad-hoc colours so every game sits in the same world.
var PAL={
  ink:'#17324a', paper:'#fff6e4', sun:'#ffcf5a', sunGlow:'rgba(255,214,120,', coral:'#ff7b5c',
  skyTop:'#3fa9e0', skyBottom:'#cdeff3', sea:'#1fa8c0', seaDeep:'#0f7896', foam:'#f4fbf8',
  sand:'#f0cf8e', sandDark:'#d9ad64', grass:'#5dbb63', leaf:'#2f8f4e', wood:'#9c6b3f', night:'#1b2a55'
};

/** Seeded pseudo-random, so textures are identical on every launch (no flicker between frames). */
function rng(seed){return function(){seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};}

/** Build (once) a small tileable texture canvas for a material. */
var tiles={};
function tile(kind){
  if(tiles[kind])return tiles[kind];
  var S=256,c=document.createElement('canvas');c.width=c.height=S;var x=c.getContext('2d'),r=rng(kind.length*7919+13),i;
  var base={sand:PAL.sand,grass:PAL.grass,paper:PAL.paper,sea:PAL.sea}[kind]||PAL.paper;
  x.fillStyle=base;x.fillRect(0,0,S,S);
  // Broad soft blotches: the uneven wash of a painted surface.
  // Each blotch is also drawn shifted by ±S so it wraps across the tile edges (seamless tiling);
  // the gradient must be re-anchored at every shifted centre, or the copies paint the wrong shade.
  for(i=0;i<26;i++){var bx=r()*S,by=r()*S,br=20+r()*60,dark=r()<.5;
    for(var ox=-S;ox<=S;ox+=S)for(var oy=-S;oy<=S;oy+=S){
      var cx=bx+ox,cy=by+oy,gr=x.createRadialGradient(cx,cy,0,cx,cy,br);
      gr.addColorStop(0,dark?'rgba(120,80,30,.07)':'rgba(255,255,255,.10)');gr.addColorStop(1,'rgba(0,0,0,0)');
      x.fillStyle=gr;x.beginPath();x.arc(cx,cy,br,0,7);x.fill();}}
  // Fine speckles: sand grains, grass flecks, paper fibre.
  var n=kind==='sand'?900:kind==='grass'?500:kind==='sea'?160:400;
  for(i=0;i<n;i++){var px=r()*S,py=r()*S;
    if(kind==='grass'){x.strokeStyle=r()<.5?'rgba(30,90,40,.25)':'rgba(190,240,150,.25)';x.lineWidth=1.2;x.beginPath();x.moveTo(px,py);x.lineTo(px+r()*3-1.5,py-4-r()*4);x.stroke();}
    else if(kind==='sea'){x.strokeStyle='rgba(255,255,255,'+(.08+r()*.12)+')';x.lineWidth=1.5;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+6,py-2,px+12+r()*10,py);x.stroke();}
    else{x.fillStyle=r()<.5?'rgba(110,70,20,'+(.06+r()*.10)+')':'rgba(255,255,255,'+(.10+r()*.15)+')';x.fillRect(px,py,1+r()*1.6,1+r()*1.6);}}
  return tiles[kind]=c;
}
/** A repeating fill pattern of a material, for g.fillStyle. */
// createPattern copies its source each call (slow every frame): keep one pattern per context and material.
var patterns=typeof WeakMap!=='undefined'?new WeakMap():null;
function pattern(g,kind){
  if(!patterns)return g.createPattern(tile(kind),'repeat');
  var m=patterns.get(g);if(!m){m={};patterns.set(g,m);}
  return m[kind]||(m[kind]=g.createPattern(tile(kind),'repeat'));
}

/** Gradient sky with a glowing sun. opts: horizon (y), sun [x,y] or false, top/bottom colours. */
function sky(g,W,H,o){
  o=o||{};var hz=o.horizon||H*.7,s=g.createLinearGradient(0,0,0,hz);
  s.addColorStop(0,o.top||PAL.skyTop);s.addColorStop(1,o.bottom||PAL.skyBottom);g.fillStyle=s;g.fillRect(0,0,W,Math.max(hz,H));
  if(o.sun!==false){var sx=o.sun?o.sun[0]:W*.82,sy=o.sun?o.sun[1]:H*.16,sr=Math.min(W,H)*.07;
    var gl=g.createRadialGradient(sx,sy,sr*.6,sx,sy,sr*4);gl.addColorStop(0,PAL.sunGlow+'.55)');gl.addColorStop(1,PAL.sunGlow+'0)');
    g.fillStyle=gl;g.fillRect(sx-sr*4,sy-sr*4,sr*8,sr*8);
    var sd=g.createRadialGradient(sx-sr*.3,sy-sr*.3,sr*.1,sx,sy,sr);sd.addColorStop(0,'#fff3c4');sd.addColorStop(1,PAL.sun);
    g.fillStyle=sd;g.beginPath();g.arc(sx,sy,sr,0,7);g.fill();}
}

/** One puffy cloud: lit top, lavender-shaded base. */
function cloud(g,cx,cy,r){
  var gr=g.createLinearGradient(0,cy-r,0,cy+r*.7);gr.addColorStop(0,'#ffffff');gr.addColorStop(.6,'#f3f6ff');gr.addColorStop(1,'#cfd7ee');
  g.fillStyle=gr;g.beginPath();
  [[0,0,1],[r*.9,r*.15,.75],[-r*.9,r*.2,.7],[r*.35,-r*.35,.75],[-r*.4,-r*.2,.6]].forEach(function(b){g.moveTo(cx+b[0]+r*b[2],cy+b[1]);g.arc(cx+b[0],cy+b[1],r*b[2],0,7);});
  g.fill();
}
/** A few clouds drifting slowly across the top third. */
function clouds(g,W,H,t,count){
  var n=count||3;for(var i=0;i<n;i++){var sp=6+i*3,r=H*(.035+.012*((i*7)%3));
    cloud(g,((W*(.15+i*.33)+t*sp)%(W+r*6))-r*3,H*(.1+.07*((i*5)%3)),r);}
}

/** Sea band from y to y+h: depth gradient, painted ripples, sun sparkles. */
function sea(g,x,y,w,h,t){
  var gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,'#58cfe0');gr.addColorStop(1,PAL.seaDeep);
  g.fillStyle=gr;g.fillRect(x,y,w,h);
  g.save();g.globalAlpha=.6;g.translate(((t||0)*8)%256,0);g.fillStyle=pattern(g,'sea');g.fillRect(x-256,y,w+256,h);g.restore();
  g.fillStyle='rgba(255,255,255,.7)';
  for(var i=0;i<14;i++){var s=Math.sin((t||0)*2+i*1.7);if(s>.6){var px=x+((i*137.5)%w),py=y+((i*53.3)%h);g.fillRect(px,py,3+s*4,2);}}
}

/** Soft light-from-above over a shape's bounding box: highlight at top, shade at bottom. Use inside a clip or right after filling. */
function shade(g,x,y,w,h){
  var gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,'rgba(255,250,230,.35)');gr.addColorStop(.45,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(60,30,10,.22)');
  g.fillStyle=gr;g.fillRect(x,y,w,h);
}
/** Soft elliptical contact shadow centered at x, y. */
function shadow(g,x,y,rx){
  var gr=g.createRadialGradient(x,y,0,x,y,rx);gr.addColorStop(0,'rgba(40,25,10,.32)');gr.addColorStop(1,'rgba(40,25,10,0)');
  g.save();g.translate(x,y);g.scale(1,.32);g.translate(-x,-y);g.fillStyle=gr;g.beginPath();g.arc(x,y,rx,0,7);g.fill();g.restore();
}
/** Draw a Blender sprite (img/<name>.webp) centered on x with its base at y. opts: shadow, bob (time for a gentle bounce), flip. */
function sprite(g,name,x,y,size,o){
  o=o||{};var im=Ile.util.img(name);if(!im.complete||!im.naturalWidth)return;
  var b=o.bob!=null?Math.abs(Math.sin(o.bob*3))*size*.04:0;
  if(o.shadow!==false)shadow(g,x,y,size*.36);
  g.save();g.translate(x,y-b);if(o.flip)g.scale(-1,1);g.drawImage(im,-size/2,-size*.88,size,size);g.restore();
}

/** Final pass: paper grain and a warm vignette. Call last in each frame.
    Both are baked once per screen size into one transparent overlay, so each frame costs a single
    drawImage (no per-frame gradient, pattern or blend-mode fill: those are slow on full-screen canvases). */
var overlay=null,ovW=0,ovH=0;
function grainTile(){
  // Dark-only speckles and blotches on a transparent tile: reads like multiply-blended paper grain.
  var S=256,c=document.createElement('canvas');c.width=c.height=S;var x=c.getContext('2d'),r=rng(4241),i;
  for(i=0;i<1400;i++){x.fillStyle='rgba(90,55,20,'+(.03+r()*.07)+')';x.fillRect(r()*S,r()*S,1+r()*1.5,1+r()*1.5);}
  return c;
}
function finish(g,W,H){
  if(!overlay||ovW!==W||ovH!==H){
    ovW=W;ovH=H;overlay=document.createElement('canvas');overlay.width=Math.ceil(W);overlay.height=Math.ceil(H);
    var o=overlay.getContext('2d');
    o.fillStyle=o.createPattern(grainTile(),'repeat');o.fillRect(0,0,W,H);
    var v=o.createRadialGradient(W/2,H*.45,Math.min(W,H)*.45,W/2,H*.5,Math.max(W,H)*.78);
    v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(90,50,20,.22)');o.fillStyle=v;o.fillRect(0,0,W,H);
  }
  g.drawImage(overlay,0,0,W,H);
}

/** CSS background for DOM games: a material texture over a painted gradient. */
var urls={};
function url(kind){return urls[kind]||(urls[kind]='url('+tile(kind).toDataURL('image/png')+')');}
function css(kind){
  switch(kind){
    case 'sand': return url('sand')+' repeat, '+PAL.sand;
    case 'paper': return url('paper')+' repeat, '+PAL.paper;
    case 'sea': return url('sea')+' repeat, linear-gradient(#58cfe0,'+PAL.seaDeep+')';
    case 'sky': return 'radial-gradient(circle at 82% 14%, #fff3c4 0 4%, rgba(255,214,120,.5) 6%, rgba(255,214,120,0) 22%), linear-gradient('+PAL.skyTop+','+PAL.skyBottom+')';
    case 'jungle': return url('grass')+' repeat, linear-gradient(#7fd17a,'+PAL.leaf+')';
    case 'night': return 'radial-gradient(circle at 80% 18%, #fff7d6 0 3%, rgba(255,247,214,0) 10%), linear-gradient(#1b2a55,#3b4f8f)';
    default: return PAL.paper;
  }
}

window.Ile=window.Ile||{};
Ile.paint={PAL:PAL,pattern:pattern,tile:tile,sky:sky,cloud:cloud,clouds:clouds,sea:sea,shade:shade,shadow:shadow,sprite:sprite,finish:finish,css:css,
  get card(){return 'background:'+css('paper')+';border-radius:20px;box-shadow:0 6px 0 rgba(23,50,74,.18),0 14px 24px rgba(60,30,10,.18),inset 0 2px 0 rgba(255,255,255,.7);';}};
})();
