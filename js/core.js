/* L'île aux jeux — core: game registry, shell menus (title, Adventure, Arcade, travel passport),
   shared audio/voice, win screen.
   A game is: Ile.register({id, title, sprite (optional img/<name>.webp for its card), start(api), stop()}).
   The api gives each game: level ('petit'|'grand'), stage (its DOM root), canvas(), loop(fn),
   on(target,type,fn), after(ms,fn), say(text), tone(), noise(), sfx, win(stars,text).
   Everything registered through the api is cleaned up automatically when the game stops. */
(function(){
'use strict';
var games=[],byId={},current=null;
var SPRITES=['turtle','crab','dolphin','hummingbird','fish_r','fish_y','fish_v','parrot','octopus','iguana','kid','boat','palm_a','volcano','castle',
  'menu_plane','menu_suitcase','menu_house','menu_tower','menu_drum','menu_passport'],imgs={};
// Card picture for each game (img/<name>.webp) when the game does not give its own `sprite`.
var ART={plage:'turtle',chateau:'castle',memoire:'parrot',peche:'fish_y',lettres:'octopus',course:'boat',puzzle:'hummingbird',
  valise:'menu_suitcase',hublot:'menu_plane',pilote:'menu_tower',tambour:'menu_drum'};
function img(name){if(!imgs[name]){imgs[name]=new Image();imgs[name].src='img/'+name+'.webp';}return imgs[name];}
// Saved progress. voyage = Adventure only: games finished from the campaign, and passport stamps per chapter.
var state={level:'petit',stars:{},voyage:{done:{},stamps:{}}};
try{var sv=JSON.parse(localStorage.getItem('ile-aux-jeux')||'{}');if(sv.level)state.level=sv.level;if(sv.stars)state.stars=sv.stars;
  if(sv.voyage)state.voyage={done:sv.voyage.done||{},stamps:sv.voyage.stamps||{}};}catch(e){}
function save(){try{localStorage.setItem('ile-aux-jeux',JSON.stringify(state));}catch(e){}}

/* ---------- audio ---------- */
var AC=null,master=null;
function audio(){
  if(AC){if(AC.state==='suspended')AC.resume();return;}
  try{AC=new (window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.5;master.connect(AC.destination);}catch(e){AC=null;}
}
function tone(f0,f1,dur,type,vol,delay){
  if(!AC)return;var t=AC.currentTime+(delay||0),o=AC.createOscillator(),g=AC.createGain();
  o.type=type||'sine';o.frequency.setValueAtTime(f0,t);if(f1)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol||.3,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.05);
}
function noise(dur,freq,vol,delay){
  if(!AC)return;var t=AC.currentTime+(delay||0),n=Math.floor(AC.sampleRate*dur),buf=AC.createBuffer(1,n,AC.sampleRate),d=buf.getChannelData(0);
  for(var i=0;i<n;i++)d[i]=Math.random()*2-1;
  var s=AC.createBufferSource();s.buffer=buf;var f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=freq||600;
  var g=AC.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol||.3,t+dur*.3);g.gain.linearRampToValueAtTime(0,t+dur);
  s.connect(f);f.connect(g);g.connect(master);s.start(t);
}
var sfx={
  tap:function(){tone(520,0,.07,'triangle',.2);},
  pop:function(){tone(700,1400,.1,'sine',.3);},
  good:function(){tone(660,0,.12,'triangle',.3);tone(880,0,.12,'triangle',.3,.1);tone(1320,0,.22,'triangle',.3,.2);},
  bad:function(){tone(260,180,.22,'sine',.25);},
  win:function(){[523,659,784,1047,1319].forEach(function(f,i){tone(f,0,.3,'triangle',.3,i*.12);});}
};

/* ---------- voice ----------
   Recorded narration first: voix/index.json maps each exact sentence to a clip in voix/ (made by
   tools/voix-elevenlabs.mjs, stored offline by the service worker). A sentence without a clip (e.g. one
   with a number in it) is spoken by the device's French voice instead. Parents can replace any clip
   with their own recording under the same file name. */
var voice=null;
function pickVoice(){try{var vs=speechSynthesis.getVoices();voice=vs.filter(function(v){return /^fr[-_]CA/i.test(v.lang);})[0]||vs.filter(function(v){return /^fr/i.test(v.lang);})[0]||null;}catch(e){}}
try{pickVoice();speechSynthesis.onvoiceschanged=pickVoice;}catch(e){}
var clips={},decoded={},clipSrc=null,voiceGain=null,sayId=0;
// Sentences spoken without a clip, for the developer: Ile.voixManquantes() lists them.
var manquantes={};
try{fetch('voix/index.json').then(function(r){return r.ok?r.json():{};}).then(function(j){clips=j||{};}).catch(function(){});}catch(e){}
/** Stop whatever is being said (clip or device voice). */
function hush(){sayId++;try{speechSynthesis.cancel();}catch(e){}if(clipSrc){try{clipSrc.stop();}catch(e){}clipSrc=null;}}
/** Speak with the device's French voice. */
function speak(txt){try{var u=new SpeechSynthesisUtterance(txt);u.lang=voice?voice.lang:'fr-CA';if(voice)u.voice=voice;u.rate=.92;u.pitch=1.1;speechSynthesis.speak(u);}catch(e){}}
/** Load and decode a clip once; resolves to an AudioBuffer, or null if it can't be played here. */
function clipBuffer(file){
  if(!decoded[file])decoded[file]=fetch('voix/'+file).then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();})
    .then(function(b){return new Promise(function(ok,ko){AC.decodeAudioData(b,ok,ko);});}).catch(function(){return null;});
  return decoded[file];
}
/** Say a sentence: the recorded clip if there is one, otherwise the device voice. A new say() interrupts the previous one. */
function say(txt){
  hush();var id=sayId,key=String(txt).trim(),file=clips[key];
  if(!file||!AC){if(!file)manquantes[key]=1;speak(key);return;}
  clipBuffer(file).then(function(buf){
    if(id!==sayId)return;                       // something else was said meanwhile
    if(!buf){speak(key);return;}                // could not decode: fall back to the device voice
    if(!voiceGain){voiceGain=AC.createGain();voiceGain.gain.value=1;voiceGain.connect(AC.destination);}
    var s=AC.createBufferSource();s.buffer=buf;s.connect(voiceGain);s.start();clipSrc=s;
  });
}


/* ---------- shell: screens ---------- */
var $=function(id){return document.getElementById(id);};
var SCREENS=['titre','aventure','arcade','carnet'],screen='titre',carnetFrom='titre';
// Where the running (or last) game was started from: the home button and the win screen go back there.
var origin={from:'arcade',chap:null};
var chapters=[];   // campaign chapters with their playable games resolved (filled at boot)

/** Three star glyphs, n of them lit. */
function stars(n){var s='';for(var i=0;i<3;i++)s+='<span class="'+(i<n?'on':'')+'">★</span>';return s;}
/** Picture name (img/<name>.webp) for a game's card. */
function artOf(id){var g=byId[id];return (g&&g.sprite)||ART[id]||'kid';}
/** HTML-escape a short string for innerHTML (titles come from game files and campaign data). */
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

/** Show one menu screen (or none while a game runs) and draw it. */
function show(name){
  screen=name;
  SCREENS.forEach(function(n){$(n).hidden=n!==name;});
  $('menu').hidden=false;$('jeu').hidden=true;
  render();
}
/** Redraw whichever menu screen is visible. */
function render(){
  if(screen==='titre')renderTitre();
  else if(screen==='aventure')renderAventure();
  else if(screen==='arcade')renderArcade();
  else if(screen==='carnet')renderCarnet();
}
/** Title: level toggle and the star total. */
function renderTitre(){
  var total=0;games.forEach(function(g){total+=state.stars[g.id]||0;});
  $('total').innerHTML='★ '+total+' / '+games.length*3;
  ['petit','grand'].forEach(function(l){$('lv-'+l).setAttribute('aria-pressed',state.level===l);});
}

/* ---------- Adventure progression ---------- */
/** Campaign games of a chapter finished from the Adventure. */
function doneCount(c){return c.jeux.filter(function(id){return state.voyage.done[id];}).length;}
/** A chapter is complete when enough of its games are done: one for the 3-year-old (never blocks), two for the 5-year-old. */
function complete(c){return doneCount(c)>=(state.level==='petit'?1:Math.min(2,c.jeux.length));}
/** Chapter i is open when it is the first, or the one before it is complete. */
function unlocked(i){return i===0||complete(chapters[i-1]);}
/** Index of the chapter the traveller is at: the first open one not complete yet (or the last). */
function currentChapter(){for(var i=0;i<chapters.length;i++)if(!complete(chapters[i]))return i;return chapters.length-1;}
/** True once every chapter has its passport stamp. */
function allStamped(){return chapters.every(function(c){return state.voyage.stamps[c.id];});}

/** Route map: chapter postcards along a dotted travel line, the child standing on the current stop. */
function renderAventure(){
  var box=$('etapes'),W=box.clientWidth,H=box.clientHeight,portrait=H>W*1.1,cur=currentChapter();
  // Postcard width: big enough to tap, small enough for five to fit along the route.
  var cw=portrait?Math.min(W*.46,230,H*.2):Math.min(W*.19,250,H*.42);
  var mx=cw*.6,my=cw*.48;
  var pts=chapters.map(function(c){
    return portrait?[mx+c.v*(W-2*mx),my+(1-c.u)*(H-2*my)]:[mx+(c.u-.1)/.8*(W-2*mx),my+c.v*(H-2*my)];
  });
  // Smooth dotted route through the stops (Catmull-Rom turned into cubic Bézier segments).
  var d='M'+pts[0][0]+' '+pts[0][1];
  for(var i=0;i<pts.length-1;i++){
    var p0=pts[Math.max(i-1,0)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(i+2,pts.length-1)];
    d+=' C'+(p1[0]+(p2[0]-p0[0])/6)+' '+(p1[1]+(p2[1]-p0[1])/6)+' '+(p2[0]-(p3[0]-p1[0])/6)+' '+(p2[1]-(p3[1]-p1[1])/6)+' '+p2[0]+' '+p2[1];
  }
  $('route').setAttribute('viewBox','0 0 '+W+' '+H);
  $('route').innerHTML='<path d="'+d+'" class="ombre"/><path d="'+d+'" class="trace"/>';
  box.innerHTML=chapters.map(function(c,i){
    var open=unlocked(i),st=state.voyage.stamps[c.id];
    return '<button class="etape'+(open?'':' ferme')+(i===cur?' ici':'')+'" data-i="'+i+'" style="left:'+pts[i][0]+'px;top:'+pts[i][1]+'px;width:'+cw+'px;--d:'+(i*.4)+'s">'+
      '<span class="photo" style="background-image:url(img/'+c.fond+'.jpg)"></span>'+
      '<img class="lutin" src="img/'+c.sprite+'.webp" alt="">'+
      '<b>'+esc(c.title)+'</b>'+
      (st?'<span class="mini-tampon" style="--c:'+c.stamp.color+'"><img src="img/'+c.stamp.sprite+'.webp" alt=""></span>':'')+
      (open?'':'<svg class="cadenas" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="3" fill="#fff6e4" stroke="#17324a" stroke-width="2"/><path d="M8 10V7a4 4 0 018 0v3" fill="none" stroke="#17324a" stroke-width="2.4"/></svg>')+
      '</button>';
  }).join('')+'<img id="voyageur" src="img/kid.webp" alt="" style="left:'+pts[cur][0]+'px;top:'+(pts[cur][1]-cw*.33)+'px;width:'+cw*.5+'px">';
}

/** Open a chapter: its painted backdrop, the story spoken, and its games as cards. */
function openChapter(i,quiet){
  var c=chapters[i];origin={from:'aventure',chap:i};
  $('chapitre').hidden=false;
  $('chap-fond').style.backgroundImage='url(img/'+c.fond+'.jpg)';
  $('chap-titre').textContent=c.title;
  $('chap-jeux').innerHTML=c.jeux.map(function(id){
    var g=byId[id];
    return '<button class="carte papier" data-id="'+id+'"><img src="img/'+artOf(id)+'.webp" alt=""><b>'+esc(g.title)+'</b>'+
      '<span class="etoiles">'+stars(state.stars[id]||0)+'</span>'+(state.voyage.done[id]?'<span class="fait">✓</span>':'')+'</button>';
  }).join('');
  if(!quiet)say(c.title+'. '+c.story);
}
/** Close the chapter panel, back to the route map. */
function closeChapter(){$('chapitre').hidden=true;origin.chap=null;}

/** Arcade: every registered game as a big painted card, free play. */
function renderArcade(){
  $('cartes').innerHTML=games.map(function(g){
    return '<button class="carte papier" data-id="'+g.id+'"><img src="img/'+artOf(g.id)+'.webp" alt=""><b>'+esc(g.title)+'</b><span class="etoiles">'+stars(state.stars[g.id]||0)+'</span></button>';
  }).join('');
}

/** One passport stamp (inked ring, sprite, label), or an empty dashed slot when not earned yet. */
function stampHTML(c,i,on){
  return '<div class="tampon'+(on?' on':'')+'" style="--c:'+c.stamp.color+';--r:'+((i*37)%17-8)+'deg">'+
    (on?'<img src="img/'+c.stamp.sprite+'.webp" alt=""><span>'+esc(c.stamp.label)+'</span>':'<span>?</span>')+'</div>';
}
/** Travel passport: one slot per chapter. */
function renderCarnet(){
  $('tampons').innerHTML=chapters.map(function(c,i){return stampHTML(c,i,!!state.voyage.stamps[c.id]);}).join('');
  $('reset').textContent='Nouveau voyage';$('reset').classList.remove('sur');
}

/* ---------- games ---------- */
/** Leave the running game and go back to where it was started (Arcade, or the Adventure chapter). */
function back(){
  if(current){current.stop();current=null;}
  $('gagne').hidden=true;
  if(origin.from==='aventure'){var ch=origin.chap;show('aventure');if(ch!=null)openChapter(ch,true);else closeChapter();}
  else show('arcade');
}
/** Win-screen "Suite" in the Adventure: the next unfinished game of the chapter, else the next chapter, else the finale. */
function suite(){
  var ci=origin.chap,c=chapters[ci],k=c.jeux.indexOf(current&&current.id);
  for(var s=1;s<=c.jeux.length;s++){var id=c.jeux[(k+s)%c.jeux.length];if(!state.voyage.done[id]){start(id);return;}}
  if(current){current.stop();current=null;}
  $('gagne').hidden=true;show('aventure');
  if(ci+1<chapters.length&&unlocked(ci+1))openChapter(ci+1);
  else{closeChapter();say(allStamped()?Ile.campagne.fin:Ile.campagne.bloque);}
}
/** Adventure bookkeeping on a win: mark the game done, stamp the passport the first time. Returns the newly stamped chapter or null. */
function voyageWin(id){
  if(origin.from!=='aventure'||origin.chap==null)return null;
  var c=chapters[origin.chap];state.voyage.done[id]=1;
  if(state.voyage.stamps[c.id])return null;
  state.voyage.stamps[c.id]=1;return c;
}

function start(id){
  var g=byId[id];if(!g)return;
  if(current){current.stop();current=null;}
  audio();
  var stage=$('scene'),stopped=false,listeners=[],timers=[],raf=0;
  stage.innerHTML='';$('menu').hidden=true;$('gagne').hidden=true;$('jeu').hidden=false;
  var api={
    level:state.level,stage:stage,say:say,tone:tone,noise:noise,sfx:sfx,
    audio:{get ctx(){return AC;},get master(){return master;}},
    on:function(t,ty,fn,o){t.addEventListener(ty,fn,o);listeners.push([t,ty,fn,o]);},
    after:function(ms,fn){var id=setTimeout(function(){if(!stopped)fn();},ms);timers.push(id);return id;},
    loop:function(fn){var last=performance.now(),t0=last;(function f(now){if(stopped)return;raf=requestAnimationFrame(f);var dt=Math.max(0,Math.min((now-last)/1000,.05));last=Math.max(last,now);fn(dt,Math.max(0,(now-t0)/1000));})(last);},
    canvas:function(){
      var cv=document.createElement('canvas');cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';stage.appendChild(cv);
      var o={cv:cv,ctx:cv.getContext('2d'),w:0,h:0};
      function rs(){var d=Math.min(devicePixelRatio||1,2);o.w=stage.clientWidth;o.h=stage.clientHeight;cv.width=o.w*d;cv.height=o.h*d;o.ctx.setTransform(d,0,0,d,0,0);}
      rs();api.on(window,'resize',rs);return o;
    },
    win:function(n,text){
      if(stopped)return;n=Math.max(1,Math.min(3,n||3));
      state.stars[id]=Math.max(state.stars[id]||0,n);
      var stamped=voyageWin(id);save();
      $('gagne-etoiles').innerHTML=stars(n);$('gagne-texte').textContent=text||'';
      $('gagne-suite').hidden=origin.from!=='aventure';
      $('gagne-tampon').innerHTML=stamped?stampHTML(stamped,0,true):'';
      $('gagne').hidden=false;sfx.win();
      if(stamped)api.after(1400,function(){say(Ile.campagne.tampon);});
    }
  };
  current={id:id,stop:function(){
    stopped=true;cancelAnimationFrame(raf);timers.forEach(clearTimeout);
    listeners.forEach(function(l){l[0].removeEventListener(l[1],l[2],l[3]);});
    try{if(g.stop)g.stop();}catch(e){}
    hush();
    stage.innerHTML='';
  }};
  g.start(api);
}

/** Resolve each chapter's game ids against the registry; unknown ids are skipped with a warning. */
function loadCampaign(){
  chapters=((Ile.campagne&&Ile.campagne.chapters)||[]).map(function(c){
    var o={},k;for(k in c)o[k]=c[k];
    o.jeux=c.games.filter(function(id){if(byId[id])return true;console.warn('campagne: jeu inconnu "'+id+'" ignoré ('+c.id+')');return false;});
    return o;
  }).filter(function(c){return c.jeux.length;});
}
/** Delegate clicks on the cards inside el (elements with data-<key>) to fn(value). */
function onCard(el,key,fn){el.addEventListener('click',function(e){var b=e.target.closest('[data-'+key+']');if(b&&el.contains(b)){audio();sfx.tap();fn(b.dataset[key],b);}});}

window.Ile=window.Ile||{};
Ile.register=function(g){games.push(g);byId[g.id]=g;};
/** Stable entry points used by tools/smoke tests and by menus: start a game by id (as free play), set the level.
    Keep these even if the menu changes. */
Ile.play=function(id){audio();origin={from:'arcade',chap:null};start(id);};
Ile.setLevel=function(l){state.level=l;save();if(!$('menu').hidden)render();};
Ile.games=function(){return games.map(function(g){return g.id;});};
Ile.voixManquantes=function(){return Object.keys(manquantes);};
Ile.boot=function(){
  SPRITES.forEach(img);loadCampaign();
  // Painted paper surface from the shared art kit, for every card.
  var css=document.createElement('style');css.textContent='.papier{'+Ile.paint.card+'}';document.head.appendChild(css);
  ['petit','grand'].forEach(function(l){$('lv-'+l).addEventListener('click',function(){audio();sfx.tap();Ile.setLevel(l);say(l==='petit'?'Niveau petit':'Niveau grand');});});
  $('go-aventure').addEventListener('click',function(){
    audio();sfx.tap();show('aventure');closeChapter();
    say(allStamped()?Ile.campagne.fin:'En voyage! Touche la prochaine étape.');
  });
  $('go-arcade').addEventListener('click',function(){audio();sfx.tap();show('arcade');say('L\'arcade! Choisis un jeu.');});
  Array.prototype.forEach.call(document.querySelectorAll('[data-vers]'),function(b){
    b.addEventListener('click',function(){audio();sfx.tap();
      var to=b.dataset.vers;if(to==='carnet'){carnetFrom=screen;say('Mon carnet de voyage');}else if(screen==='carnet')to=carnetFrom;
      show(to);if(to==='aventure')closeChapter();});
  });
  onCard($('etapes'),'i',function(v,b){
    var i=+v;if(!unlocked(i)){sfx.bad();b.classList.remove('non');void b.offsetWidth;b.classList.add('non');say(Ile.campagne.bloque);return;}
    openChapter(i);
  });
  onCard($('chap-jeux'),'id',function(id){say(byId[id].title);start(id);});
  $('chap-histoire').addEventListener('click',function(){audio();if(origin.chap!=null)say(chapters[origin.chap].story);});
  $('chap-fermer').addEventListener('click',function(){audio();sfx.tap();closeChapter();say('La carte du voyage');});
  onCard($('cartes'),'id',function(id){say(byId[id].title);origin={from:'arcade',chap:null};start(id);});
  // Starting a new trip clears the stamps (stars stay). Two taps, so a stray tap cannot erase the passport.
  $('reset').addEventListener('click',function(){
    var b=$('reset');audio();sfx.tap();
    if(!b.classList.contains('sur')){b.classList.add('sur');b.textContent='Toucher encore pour effacer';return;}
    state.voyage={done:{},stamps:{}};save();renderCarnet();say('Un nouveau voyage commence!');
  });
  $('retour').addEventListener('click',function(){sfx.tap();back();});
  $('gagne-menu').addEventListener('click',function(){sfx.tap();back();});
  $('gagne-suite').addEventListener('click',function(){sfx.tap();suite();});
  $('gagne-rejouer').addEventListener('click',function(){sfx.tap();if(current)start(current.id);});
  window.addEventListener('resize',function(){if(screen==='aventure'&&!$('menu').hidden)renderAventure();});
  show('titre');
};
Ile.util={
  img:img,
  rnd:function(a,b){return a+Math.random()*(b-a);},
  shuffle:function(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;},
  rrect:function(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();},
  FONT:'"Baloo 2","Avenir Next","Trebuchet MS",system-ui,sans-serif'
};
})();
