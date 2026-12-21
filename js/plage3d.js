/* La plage : exploration 3D (three.js r128). Ramasser les déchets, toucher les animaux.
   The child, the animals, the palms, rocks, driftwood and Montagne Pelée are the Blender models in
   models/*.glb (vertex colours, no textures). Jointed parts are separate nodes with the pivot at the
   joint, so they are animated by rotating that node: kid armL/R legL/R, turtle flipperFL/FR/RL/RR,
   crab clawL/R, hummingbird wingL/R.
   The GLTF loader (vendor/GLTFLoader.js) is a local file inserted once on first play; every model is
   parsed once per page and cloned for each instance. If the loader or a model fails to load, that
   one object falls back to a primitive version, so the game always stays playable offline.
   Look: warm soft-lit "painted diorama" — sky gradient, warm key light with soft shadows, gentle
   fog, toon shading with a soft warm-brown outline, a sea shader with foam at the shore. */
(function(){
'use strict';

/* ---------- model loading (shared by every play of the game) ---------- */
var MODELS=['kid','turtle','crab','hummingbird','dolphin','palm_a','palm_b','rock_a','rock_b','driftwood','volcano'];
var cache={};          // model name -> parsed THREE.Object3D (never added to a scene; instances are clones)
var LOAD_TIMEOUT=8000; // ms; after this the game starts with whatever has loaded (the rest uses primitives)

/** Inserts <script src="vendor/GLTFLoader.js"> once and calls done(ok) when THREE.GLTFLoader exists.
    On error the element is removed so the next play retries. */
function loadLoaderScript(done){
  if(THREE.GLTFLoader)return done(true);
  var s=document.getElementById('gltf-loader-js');
  if(!s){s=document.createElement('script');s.id='gltf-loader-js';s.src='vendor/GLTFLoader.js';document.head.appendChild(s);}
  s.addEventListener('load',function(){done(!!THREE.GLTFLoader);});
  s.addEventListener('error',function(){if(s.parentNode)s.parentNode.removeChild(s);done(false);});
}

/** Loads every model not yet cached, then calls done() once: when all have settled or after LOAD_TIMEOUT.
    A model that arrives after the timeout is still cached for the next play. */
function loadModels(done){
  var finished=false,timer=setTimeout(finish,LOAD_TIMEOUT);
  function finish(){if(finished)return;finished=true;clearTimeout(timer);done();}
  loadLoaderScript(function(ok){
    if(!ok)return finish();
    var loader=new THREE.GLTFLoader(),left=0;
    function settle(){if(--left===0)finish();}
    MODELS.forEach(function(n){
      if(cache[n])return;left++;
      loader.load('models/'+n+'.glb',function(g){cache[n]=g.scene;settle();},undefined,settle);
    });
    if(left===0)finish();
  });
}

/** Picks a pixel ratio for the canvas: at most 2, and low enough that the drawing buffer stays near
    2.4 million pixels (an 11-inch iPad in landscape gets about 1.55; an iPhone gets 2). */
function pixelRatio(w,h){return Math.max(1,Math.min(devicePixelRatio||1,2,Math.sqrt(2.4e6/Math.max(1,w*h))));}

Ile.register({id:'plage',title:'La plage',
art:'<svg viewBox="0 0 200 130"><rect width="200" height="130" fill="#7fd3f0"/><circle cx="160" cy="28" r="16" fill="#ffd95a"/><path d="M0 62h200v30H0z" fill="#1fb5c9"/><path d="M0 84q50-12 100 0t100 0v46H0z" fill="#f2d595"/><path d="M48 108q4-40 14-58" stroke="#9c6b3f" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M62 50q-22-14-36 2M62 50q-8-24-28-22M62 50q14-22 34-14M62 50q22-6 32 10" stroke="#2fa35a" stroke-width="7" fill="none" stroke-linecap="round"/><text x="128" y="114" font-size="30">🦀</text></svg>',

/** Shows the HUD and a loading sun, loads the models, then builds the beach (unless the child has
    already gone back to the map). */
start:function(api){
  var self=this,alive=true,stage=api.stage;
  self._stop=function(){alive=false;};
  if(!window.THREE){stage.insertAdjacentHTML('beforeend','<p style="position:absolute;inset:0;display:grid;place-items:center;font-size:22px;padding:24px;text-align:center">Oups! La plage n\'a pas pu se charger.</p>');return;}
  stage.insertAdjacentHTML('beforeend','<style>'+
  '#hud{position:absolute;top:max(14px,env(safe-area-inset-top));left:calc(max(12px,env(safe-area-inset-left)) + 72px);z-index:5;pointer-events:none}'+
  '#hud .pill{background:var(--card);border-radius:999px;padding:8px 16px;box-shadow:0 4px 0 rgba(23,50,74,.25);display:flex;align-items:center;gap:8px}'+
  '#hud svg{width:28px;height:28px}#dots{display:flex;gap:5px}'+
  '#dots i{width:14px;height:14px;border-radius:50%;background:#d9d2c0;display:block;transition:background .3s,transform .3s}#dots i.on{background:#35b36b;transform:scale(1.2)}'+
  '#card{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translate(-50%,140%);width:min(92vw,560px);background:var(--card);border-radius:24px;padding:16px 20px;box-shadow:0 6px 0 rgba(23,50,74,.25);z-index:6;transition:transform .45s cubic-bezier(.2,1.3,.4,1);pointer-events:none}'+
  '#card.show{transform:translate(-50%,0)}#card h2{margin:0 0 4px;font-size:26px;color:#e85d04}#card p{margin:0;font-size:19px;line-height:1.35}'+
  '#charge{position:absolute;inset:0;display:grid;place-items:center;background:linear-gradient(#7fc8f0,#ffe3b8);z-index:4}'+
  '#charge i{width:90px;height:90px;border-radius:50%;background:#ffd95a;box-shadow:0 0 0 14px rgba(255,217,90,.35);animation:soleil 1.2s ease-in-out infinite alternate}'+
  '@keyframes soleil{to{transform:scale(1.15);box-shadow:0 0 0 26px rgba(255,217,90,.15)}}'+
  '</style><div id="hud"><div class="pill"><svg viewBox="0 0 24 24" fill="none" stroke="#17324a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg><div id="dots"></div></div></div>'+
  '<div id="card" role="status" aria-live="polite"><h2 id="cardT"></h2><p id="cardP"></p></div><div id="charge"><i></i></div>');
  loadModels(function(){if(alive)build(api,self);});
},
stop:function(){if(this._stop){this._stop();this._stop=null;}}
});

/** Builds the whole beach scene and runs the game. game._stop is replaced with the WebGL cleanup. */
function build(api,game){
var stage=api.stage,grand=api.level==='grand';
var charge=document.getElementById('charge');if(charge)charge.parentNode.removeChild(charge);

/* ---------- renderer, scene, camera ---------- */
var W=stage.clientWidth||innerWidth,H=stage.clientHeight||innerHeight;
var renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(pixelRatio(W,H));
renderer.setSize(W,H);
stage.appendChild(renderer.domElement);renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=0.95;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;     // shadows are re-rendered only when something that casts them moves (see loop)
var scene=new THREE.Scene();
var FOG=new THREE.Color(0xf3e2c6).convertSRGBToLinear();
scene.fog=new THREE.Fog(FOG,70,360);

// Every object added to the scene gets linear colours, casts a soft shadow and gets an ink outline
// (an inflated back-face copy). Small flat decor opts out with userData.noOutline / noCast.
var seenMat=new WeakSet(),sceneAdd=scene.add.bind(scene);
var OUTLINE=new THREE.ShaderMaterial({side:THREE.BackSide,
  vertexShader:'void main(){vec3 p=position+normalize(normal)*0.03;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
  fragmentShader:'void main(){gl_FragColor=vec4(.33,.2,.13,1.);}'});
var FLAT={PlaneGeometry:1,RingGeometry:1,CircleGeometry:1};
/** Converts colours to linear once per material, turns on shadows and adds outlines under root. */
function prep(root){
  var ink=[],skip=root.userData.noOutline;
  root.traverse(function(o){
    var m=o.material;if(!m||o.userData.outline)return;
    if(!seenMat.has(m)){seenMat.add(m);if(m.color&&!m.vertexColors)m.color.convertSRGBToLinear();}
    if(o.isMesh&&!m.transparent&&!o.userData.noCast&&!root.userData.noCast){o.castShadow=true;if(!skip&&!FLAT[o.geometry.type]&&!o.userData.inked)ink.push(o);}
  });
  ink.forEach(function(o){o.userData.inked=true;var l=new THREE.Mesh(o.geometry,OUTLINE);l.userData.outline=true;l.raycast=function(){};o.add(l);});
}
scene.add=function(){for(var i=0;i<arguments.length;i++){prep(arguments[i]);sceneAdd(arguments[i]);}return scene;};
var camera=new THREE.PerspectiveCamera(W<H?68:50,W/H,0.1,500); // wider lens in portrait so the beach fits a phone

// Sky: soft gradient from a clear blue overhead to a warm peach haze on the horizon.
var skyTex=(function(){
  var c=document.createElement('canvas');c.width=8;c.height=256;var g=c.getContext('2d');
  var gr=g.createLinearGradient(0,0,0,256);
  gr.addColorStop(0,'#4aa6e8');gr.addColorStop(.45,'#9fdaf5');gr.addColorStop(.75,'#ffe8c8');gr.addColorStop(1,'#ffd3a3');
  g.fillStyle=gr;g.fillRect(0,0,8,256);
  var bg=new THREE.CanvasTexture(c);bg.encoding=THREE.sRGBEncoding;return bg;
})();
scene.background=skyTex;

// Lights: cool sky / warm sand fill, and a warm low-ish sun with a small soft shadow map.
scene.add(new THREE.HemisphereLight(0xd8efff,0xffcf94,0.55));
var sun=new THREE.DirectionalLight(0xffe2b8,1.0);sun.position.set(26,40,22);
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-0.0008;sun.shadow.normalBias=0.04;
var sc=sun.shadow.camera;sc.left=-38;sc.right=38;sc.top=24;sc.bottom=-24;sc.near=1;sc.far=130;
sun.target.position.set(0,0,2);scene.add(sun);scene.add(sun.target);
var SUN_DIR=sun.position.clone().normalize();

// Toon ramp: four soft steps rather than three hard ones, so the rounded models read as painted toys.
var GRAD=new THREE.DataTexture(new Uint8Array([120,120,120,255, 170,170,170,255, 220,220,220,255, 255,255,255,255]),4,1,THREE.RGBAFormat);
GRAD.minFilter=GRAD.magFilter=THREE.NearestFilter;GRAD.needsUpdate=true;
/** Toon material in an sRGB hex colour (converted to linear by prep). */
function mat(color,opts){var o={color:color,gradientMap:GRAD};if(opts)for(var k in opts)o[k]=opts[k];return new THREE.MeshToonMaterial(o);}
/** Mesh at a position. */
function mesh(geo,m,x,y,z){var o=new THREE.Mesh(geo,m);o.position.set(x||0,y||0,z||0);return o;}
/** Random number in [a,b). */
function rnd(a,b){return a+Math.random()*(b-a);}

/* ---------- Blender models ---------- */
var VCOL=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:GRAD}); // one material for every model: colour is in the vertices
/** Clone of a cached model, wrapped so it faces +Z like the rest of the scene (the models face +X;
    `turn` overrides that). Returns null if the model did not load. part(name) finds a jointed node. */
function inst(name,scale,turn){
  var src=cache[name];if(!src)return null;
  var o=src.clone(true);
  o.traverse(function(m){if(m.isMesh)m.material=VCOL;});
  o.rotation.y=turn==null?-Math.PI/2:turn;
  var g=new THREE.Group();g.add(o);g.scale.setScalar(scale||1);
  g.userData.part=function(n){return o.getObjectByName(n);};
  return g;
}

/* ---------- terrain ---------- */
var BX=28,ZMIN=-7.2,ZMAX=11;
/** Sand height at (x,z): gentle ripples, a slope into the sea and a dune at the back. */
function hgt(x,z){
  var n=Math.sin(x*0.35)*Math.cos(z*0.4)*0.12+Math.sin(x*0.13+z*0.21)*0.1;
  var slope=z<-5?(z+5)*0.13:0;
  var dune=z>9?(z-9)*0.25:0;
  return n+slope+dune;
}
(function(){
  var g=new THREE.PlaneGeometry(160,70,80,35);g.rotateX(-Math.PI/2);g.translate(0,0,5);
  var p=g.attributes.position;
  for(var i=0;i<p.count;i++)p.setY(i,hgt(p.getX(i),p.getZ(i)));
  g.computeVertexNormals();
  // dry golden sand, darker wet sand near the water, a little painterly speckle
  var dry=new THREE.Color(0xe9b467).convertSRGBToLinear(),wet=new THREE.Color(0xb98042).convertSRGBToLinear(),cc=new THREE.Color(),cols=[];
  for(i=0;i<p.count;i++){var zz=p.getZ(i),k=Math.max(0,Math.min(1,(-4.5-zz)/3.5));cc.copy(dry).lerp(wet,k).multiplyScalar(.95+Math.random()*.08);cols.push(cc.r,cc.g,cc.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
  var sand=new THREE.Mesh(g,new THREE.MeshToonMaterial({vertexColors:true,gradientMap:GRAD}));
  sand.userData.noCast=true;sand.receiveShadow=true;scene.add(sand);
})();

// Sea: shader with depth colours, sun glints, painted bands and foam at the shore.
var seaGeo=new THREE.PlaneGeometry(400,220,80,44);seaGeo.rotateX(-Math.PI/2);seaGeo.translate(0,0,-116);
var seaU={uTime:{value:0},uSun:{value:SUN_DIR},uFog:{value:new THREE.Vector3(FOG.r,FOG.g,FOG.b)}};
var sea=new THREE.Mesh(seaGeo,new THREE.ShaderMaterial({transparent:true,uniforms:seaU,
vertexShader:[
'uniform float uTime;varying vec3 vW;',
'void main(){vec3 p=position;',
' float calm=1.-smoothstep(-26.,-9.,p.z);',
' p.y+=(sin(p.x*.12+uTime*1.1)*.22+sin(p.z*.2+uTime*1.5)*.18)*calm;',
' vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}'].join('\n'),
fragmentShader:[
'uniform float uTime;uniform vec3 uSun;uniform vec3 uFog;varying vec3 vW;',
'float wave(vec2 p){return sin(p.x*.12+uTime*1.1)*.22+sin(p.y*.2+uTime*1.5)*.18+sin(p.x*.9+p.y*.7+uTime*2.)*.035+sin(p.x*1.7-p.y*1.3+uTime*2.6)*.025;}',
'void main(){',
' vec2 p=vW.xz;float e=.15;float h=wave(p),hx=wave(p+vec2(e,0.)),hz=wave(p+vec2(0.,e));',
' float dist=length(cameraPosition-vW);float det=1.6*(1.-smoothstep(40.,160.,dist))+.25;',
' vec3 n=normalize(vec3(-(hx-h)/e*det,1.,-(hz-h)/e*det));',
' float depth=1.-smoothstep(-45.,-8.,vW.z);',
' vec3 col=mix(vec3(.2,.82,.74),vec3(.04,.52,.72),smoothstep(0.,.3,depth));',
' col=mix(col,vec3(.05,.27,.55),smoothstep(.25,.9,depth));',
' float bd=depth*5.+sin(vW.x*.25+uTime*.5)*.25;col*=.9+.2*(floor(bd)/5.-depth)+.06*smoothstep(.9,1.,fract(bd));',
' vec3 V=normalize(cameraPosition-vW);',
' float fres=pow(1.-max(dot(n,V),0.),3.);col=mix(col,vec3(.55,.82,.95),fres*.3);',
' col*=.72+.38*max(dot(n,uSun),0.);',
' vec3 hv=normalize(uSun+V);col+=vec3(1.,.9,.7)*pow(max(dot(n,hv),0.),140.)*1.6;',
' float shore=vW.z+8.5+sin(vW.x*.5+uTime*.8)*.35+sin(vW.x*1.7+uTime*.3)*.15;',
' float foam=smoothstep(-1.1,0.,shore)*(.65+.35*sin(vW.x*3.+uTime*2.));',
' float band=(1.-smoothstep(0.,.22,abs(fract(shore*.3+uTime*.12)-.5)))*smoothstep(-10.,-1.,shore)*.3;',
' col=mix(col,vec3(1.,.98,.93),clamp(foam+band,0.,1.));',
' col=mix(col,uFog,smoothstep(150.,380.,dist)*.75);',
' float a=max(mix(.5,.97,smoothstep(0.,.22,depth)),foam);',
' gl_FragColor=vec4(col,a);',
' #include <tonemapping_fragment>',
' #include <encodings_fragment>',
'}'].join('\n')}));
sea.position.y=-0.42;scene.add(sea);

// Montagne Pelée across the bay (the Blender island-volcano, stretched up), with low hills either side.
var volcano=new THREE.Group();volcano.userData.noOutline=true;volcano.userData.noCast=true;
(function(){
  var v=inst('volcano',1,0);
  if(v){v.scale.set(62,82,56);volcano.add(v);}
  else{volcano.add(mesh(new THREE.ConeGeometry(60,46,24,1),mat(0x2f9e5a),0,20,0));volcano.add(mesh(new THREE.ConeGeometry(22,17,24,1),mat(0x6f7f66),0,35,0));}
  var dome=new THREE.SphereGeometry(1,24,8,0,Math.PI*2,0,Math.PI/2);
  [[-82,22,48,15,26,0x4f9a68],[88,26,54,12,28,0x5aa377],[-140,10,40,9,20,0x6aa985]].forEach(function(h){var m=mesh(dome,mat(h[5]),h[0],0,h[1]);m.scale.set(h[2],h[3],h[4]);volcano.add(m);});
  var hit=mesh(new THREE.SphereGeometry(40,12,8),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),0,22,0);volcano.add(hit);
  volcano.position.set(-18,-1.2,-185);scene.add(volcano);
})();

// Sun disc with a soft glow.
(function(){var d=mesh(new THREE.SphereGeometry(9,16,10),new THREE.MeshBasicMaterial({color:0xfff6c8,fog:false,toneMapped:false,transparent:true}),70,95,-200);scene.add(d);
  var gl=mesh(new THREE.SphereGeometry(16,16,10),new THREE.MeshBasicMaterial({color:0xfff2b0,fog:false,toneMapped:false,transparent:true,opacity:.25}),70,95,-201);scene.add(gl);})();
// Clouds: soft white puffs drifting slowly.
var clouds=[],cloudMat=mat(0xffffff,{fog:false});
/** Adds one cloud of four puffs at (x,y,z) scaled by s. */
function cloud(x,y,z,s){
  var g=new THREE.Group();g.userData.noOutline=true;g.userData.noCast=true;
  [[0,0,0,1],[1.1,.2,0,.8],[-1.1,.1,0,.75],[.4,.5,.2,.7]].forEach(function(a){g.add(mesh(new THREE.IcosahedronGeometry(a[3],2),cloudMat,a[0],a[1],a[2]));});
  g.position.set(x,y,z);g.scale.setScalar(s);scene.add(g);clouds.push(g);
}
cloud(-18,48,-175,9);cloud(-60,40,-150,6);cloud(40,44,-160,7);cloud(90,36,-140,5);cloud(-110,34,-130,5);

/* ---------- palms ---------- */
var palms=[];
/** Primitive palm (fallback): segmented trunk and a crown of flattened cones. */
function primitivePalm(s,lean){
  var g=new THREE.Group(),tm=mat(0xb8763a),lm=mat(0x28b463),n=7,px=0,py=0;
  for(var i=0;i<n;i++){
    var seg=mesh(new THREE.CylinderGeometry(.22-.012*i,.26-.012*i,.95,12),tm,px,py+.45,0);
    seg.rotation.z=-lean*i*0.05;g.add(seg);px+=lean*i*0.045;py+=.88;
  }
  var crown=new THREE.Group();crown.position.set(px,py,0);
  for(var k=0;k<7;k++){
    var leaf=new THREE.Group();
    var l=mesh(new THREE.ConeGeometry(.5,3.2,4,1),lm,0,0,1.5);l.rotation.x=Math.PI/2;l.scale.set(1,1,.18);
    leaf.add(l);leaf.rotation.y=k/7*Math.PI*2;leaf.rotation.x=.45;crown.add(leaf);
  }
  g.add(crown);g.scale.setScalar(s);return g;
}
/** Plants a palm at (x,z): the Blender palm (alternating the two shapes) or the primitive one. */
function palm(x,z,s,lean){
  var g=inst(palms.length%2?'palm_b':'palm_a',s*.62,rnd(0,6))||primitivePalm(s,lean);
  g.position.set(x,hgt(x,z)-.05,z);scene.add(g);palms.push(g);
}
palm(-25,6,1.5,1);palm(-29,1,1.3,-1);palm(-31,8,1.7,1);palm(24,6,1.6,-1);palm(29,2,1.25,1);palm(31,9,1.5,1);palm(-33,-3,1.1,1);palm(33,-2,1.2,-1);

/* ---------- rocks, driftwood, shells, starfish (decor) ---------- */
(function(){
  var rm=mat(0x8f9bb3);
  [[-12,-6.2,1.1,'rock_a'],[-13.6,-6.8,.8,'rock_b'],[19,-6.4,1.2,'rock_a'],[20.6,-7,.9,'rock_b']].forEach(function(r){
    var m=inst(r[3],r[2],rnd(0,6));
    if(m)m.position.set(r[0],hgt(r[0],r[1])+.1*r[2],r[1]);
    else{m=mesh(new THREE.DodecahedronGeometry(r[2],0),rm,r[0],hgt(r[0],r[1])+r[2]*.3,r[1]);m.rotation.set(rnd(0,3),rnd(0,3),0);}
    scene.add(m);
  });
  [[-16,8.6,.9,.4],[14,9.4,.8,2.6]].forEach(function(d){var w=inst('driftwood',d[2],d[3]);if(w){w.position.set(d[0],hgt(d[0],d[1]),d[1]);scene.add(w);}});
  // shells and starfish: tiny, so no outline and no shadow (saves draw calls)
  var deco=new THREE.Group();deco.userData.noOutline=true;deco.userData.noCast=true;
  var sm=mat(0xff8fa3),pm=mat(0xfff1e0),starG=new THREE.CylinderGeometry(.28,.28,.07,5),shellG=new THREE.SphereGeometry(.16,10,6,0,Math.PI*2,0,Math.PI/2);
  for(var i=0;i<14;i++){
    var x=rnd(-BX,BX),z=rnd(-6.5,8);
    var o=i%3===0?mesh(starG,sm,x,hgt(x,z)+.04,z):mesh(shellG,pm,x,hgt(x,z),z);o.rotation.y=rnd(0,6);deco.add(o);
  }
  scene.add(deco);
})();

// Hibiscus bush for the hummingbird.
var bushPos=new THREE.Vector3(-20,0,5);
(function(){
  var g=new THREE.Group(),lm=mat(0x2a8f4f),fm=mat(0xe63946,{side:THREE.DoubleSide}),ym=mat(0xffd166);
  [[0,.8,0,1.1],[.9,.6,.2,.8],[-.8,.7,-.2,.85],[.1,1.5,.1,.7]].forEach(function(a){g.add(mesh(new THREE.IcosahedronGeometry(a[3],2),lm,a[0],a[1],a[2]));});
  [[.6,1.5,.7],[-.7,1.2,.6],[.2,2.1,.4],[1.3,.9,.6],[-.2,.7,1]].forEach(function(a){
    var f=mesh(new THREE.ConeGeometry(.3,.3,12,1,true),fm,a[0],a[1],a[2]);f.rotation.x=-Math.PI/2;f.userData.noCast=true;g.add(f);
    var c=mesh(new THREE.SphereGeometry(.07,8,6),ym,a[0],a[1],a[2]+.12);c.userData.noCast=true;g.add(c);
  });
  g.position.set(bushPos.x,hgt(bushPos.x,bushPos.z),bushPos.z);scene.add(g);
})();

/* ---------- hero (the child) ---------- */
// pose(swing) sets the walk pose: swing in radians, 0 = standing.
var hero=inst('kid',2.1),heroPose;
if(hero){
  var legL=hero.userData.part('legL'),legR=hero.userData.part('legR'),armL=hero.userData.part('armL'),armR=hero.userData.part('armR');
  // the kid model faces +X; its legs and arms swing forward/back about their local Z axis
  heroPose=function(sw){legL.rotation.z=sw;legR.rotation.z=-sw;armL.rotation.z=-sw*.8;armR.rotation.z=sw*.8;};
}else{
  hero=new THREE.Group();
  var parts={};
  (function(){
    var skin=mat(0xd99a6c),shirt=mat(0xffc300),shorts=mat(0x1d7fd6),hat=mat(0xf7dc8f),band=mat(0xff4d6d),dark=mat(0x2b2118),white=mat(0xffffff);
    var body=mesh(new THREE.SphereGeometry(.5,16,12),shirt,0,.95,0);body.scale.set(1,1.15,.95);hero.add(body);
    var sh=mesh(new THREE.SphereGeometry(.46,16,12),shorts,0,.62,0);sh.scale.set(1.02,.6,.97);hero.add(sh);
    hero.add(mesh(new THREE.SphereGeometry(.7,20,14),skin,0,2.0,0));
    [-1,1].forEach(function(s){
      var e=mesh(new THREE.SphereGeometry(.17,12,8),white,s*.27,2.06,.6);e.scale.set(1,1.2,.5);hero.add(e);
      var p=mesh(new THREE.SphereGeometry(.1,12,8),dark,s*.27,2.05,.67);p.scale.set(1,1.2,.5);hero.add(p);
    });
    hero.add(mesh(new THREE.CylinderGeometry(1.15,1.15,.07,20),hat,0,2.5,0));
    var crown=mesh(new THREE.SphereGeometry(.62,16,10,0,Math.PI*2,0,Math.PI/2),hat,0,2.5,0);crown.scale.y=.75;hero.add(crown);
    hero.add(mesh(new THREE.CylinderGeometry(.64,.64,.13,20),band,0,2.58,0));
    /** Limb hanging from a pivot group at (x,y). */
    function limb(x,y,len,m,r){var p=new THREE.Group();p.position.set(x,y,0);p.add(mesh(new THREE.CylinderGeometry(r,r,len,10),m,0,-len/2,0));p.add(mesh(new THREE.SphereGeometry(r*1.25,10,8),m,0,-len,0));hero.add(p);return p;}
    parts.lL=limb(-.22,.48,.4,skin,.12);parts.lR=limb(.22,.48,.4,skin,.12);
    parts.aL=limb(-.55,1.3,.5,skin,.11);parts.aR=limb(.55,1.3,.5,skin,.11);
    parts.aL.rotation.z=-.3;parts.aR.rotation.z=.3;
  })();
  heroPose=function(sw){parts.lL.rotation.x=sw;parts.lR.rotation.x=-sw;parts.aL.rotation.x=-sw*.8;parts.aR.rotation.x=sw*.8;};
}
hero.position.set(0,0,4);scene.add(hero);
var target=new THREE.Vector3(0,0,4),walking=false,walkT=0;
var marker=mesh(new THREE.RingGeometry(.35,.5,20),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,side:THREE.DoubleSide}),0,0,0);
marker.rotation.x=-Math.PI/2;scene.add(marker);

/* ---------- animals ---------- */
// Each animal is a group with an invisible, generous hit sphere (small fingers miss small targets)
// and userData.anim(t,excited) for its idle / tapped animation.
var animals=[],hitMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),hitGeo=new THREE.SphereGeometry(1,10,8);
/** Registers g as tappable animal `key` with a hit sphere of radius r at height hy. */
function reg(g,key,r,hy){var h=new THREE.Mesh(hitGeo,hitMat);h.scale.setScalar(r/g.scale.x);h.position.y=(hy||0)/g.scale.x;h.userData.noCast=true;g.add(h);g.userData.animal=key;g.userData.hop=0;scene.add(g);animals.push(g);return g;}

/** A leatherback turtle, size 1 = adult. anim(t,speed) paddles the flippers. */
function makeTurtle(size){
  var g=inst('turtle',1.5*size);
  if(g){
    var fl=['flipperFL','flipperFR','flipperRL','flipperRR'].map(g.userData.part);
    // front flippers flap up/down (about X, mirrored left/right) with a little sweep; rear ones follow softly
    g.userData.anim=function(t,sp){var s=Math.sin(t*sp);fl[0].rotation.x=s*.45;fl[1].rotation.x=-s*.45;fl[0].rotation.y=s*.25;fl[1].rotation.y=-s*.25;
      var r=Math.sin(t*sp+1.5)*.2;fl[2].rotation.x=r;fl[3].rotation.x=-r;};
    return g;
  }
  g=new THREE.Group();var sm=mat(0x2a4a5f),bm=mat(0x52838f),dark=mat(0x10222e),pfl=[];
  var sh=mesh(new THREE.SphereGeometry(1,16,12),sm,0,.42,0);sh.scale.set(.9,.45,1.25);g.add(sh);
  g.add(mesh(new THREE.SphereGeometry(.3,12,8),bm,0,.38,1.4));
  g.add(mesh(new THREE.SphereGeometry(.05,8,6),dark,-.16,.47,1.62));g.add(mesh(new THREE.SphereGeometry(.05,8,6),dark,.16,.47,1.62));
  [[-1,.75,1.3,.5],[1,.75,1.3,.5],[-1,-.8,.7,.35],[1,-.8,.7,.35]].forEach(function(a){
    var p=new THREE.Group();p.position.set(a[0]*.75,.25,a[1]);
    var f=mesh(new THREE.SphereGeometry(1,12,8),bm,a[0]*a[2]*.5,0,0);f.scale.set(a[2]*.55,.08,a[3]);p.add(f);g.add(p);pfl.push(p);
  });
  g.userData.anim=function(t,sp){pfl.forEach(function(f,j){f.rotation.y=Math.sin(t*sp+j*1.5)*.35;});};
  g.scale.setScalar(size);return g;
}
var turtle=reg(makeTurtle(1),'tortue',1.9,.5);turtle.position.set(9,hgt(9,-4.6)+.02,-4.6);turtle.rotation.y=Math.PI*.85;

/** The crab: the model faces the camera (+Z). anim(t,ex) snaps the claws, faster when tapped. */
var crab=inst('crab',1.05,0);
if(crab){
  var clawL=crab.userData.part('clawL'),clawR=crab.userData.part('clawR');
  crab.userData.anim=function(t,ex){var s=Math.sin(t*3)*.15+(ex>0?Math.max(0,Math.sin(t*22))*.6:0);clawL.rotation.x=s;clawR.rotation.x=Math.sin(t*3+1)*.15+(ex>0?Math.max(0,Math.sin(t*22+1.5))*.6:0);};
}else{
  crab=new THREE.Group();
  (function(){
    var rm=mat(0xff5a36),dm=mat(0xb5301c),wm=mat(0xffffff),bk=mat(0x111111),claws=[];
    var b=mesh(new THREE.SphereGeometry(.55,16,12),rm,0,.42,0);b.scale.set(1.25,.6,.85);crab.add(b);
    [-1,1].forEach(function(s){
      crab.add(mesh(new THREE.SphereGeometry(.17,10,8),wm,s*.22,1.05,.3));
      crab.add(mesh(new THREE.SphereGeometry(.085,8,6),bk,s*.22,1.06,.43));
      var claw=new THREE.Group();claw.position.set(s*.75,.5,.4);
      claw.add(mesh(new THREE.SphereGeometry(.24,12,8),rm,s*.12,0,.1));crab.add(claw);claws.push(claw);
      for(var i=0;i<3;i++){var l=mesh(new THREE.CylinderGeometry(.04,.03,.55,6),dm,s*(.72+i*.03),.22,-.25+i*.22);l.rotation.z=s*-.9;crab.add(l);}
    });
    crab.userData.anim=function(t,ex){claws.forEach(function(c,j){c.rotation.z=(j?1:-1)*(Math.sin(t*3+j)*.2+(ex>0?Math.sin(t*25)*.5:0));});};
  })();
}
reg(crab,'crabe',1.3,.5);crab.position.set(-6,hgt(-6,-2),-2);

/** The purple-throated carib hummingbird. anim(t) beats the wings very fast. */
var bird=inst('hummingbird',1.3);
if(bird){
  var wingL=bird.userData.part('wingL'),wingR=bird.userData.part('wingR');
  bird.userData.anim=function(t){var s=Math.sin(t*55)*.9;wingL.rotation.x=s;wingR.rotation.x=-s;};
}else{
  bird=new THREE.Group();
  (function(){
    var gm=mat(0x12806a),pm=mat(0x9b2d8f),bm=mat(0x1b1b1b),wm=mat(0x1f4f60,{side:THREE.DoubleSide}),wings=[];
    var b=mesh(new THREE.SphereGeometry(.2,12,8),gm);b.scale.set(1,1,1.6);bird.add(b);
    bird.add(mesh(new THREE.SphereGeometry(.15,12,8),gm,0,.12,.28));
    bird.add(mesh(new THREE.SphereGeometry(.1,12,8),pm,0,.03,.3));
    var beak=mesh(new THREE.ConeGeometry(.025,.42,8),bm,0,.12,.6);beak.rotation.x=Math.PI/2;bird.add(beak);
    [-1,1].forEach(function(s){var p=new THREE.Group();p.position.set(s*.12,.08,0);var w=mesh(new THREE.PlaneGeometry(.55,.22),wm,s*.28,0,0);w.rotation.x=-Math.PI/2;p.add(w);bird.add(p);wings.push(p);});
    bird.scale.setScalar(1.7);
    bird.userData.anim=function(t){wings.forEach(function(w,j){w.rotation.z=(j?-1:1)*Math.sin(t*55);});};
  })();
}
reg(bird,'colibri',1.2,0);bird.position.set(bushPos.x+1.6,2.6,bushPos.z+1.4);

/** The dolphin jumps out of the bay now and then (forward = +Z inside its pivot). */
var dolphin=inst('dolphin',1.5);
if(!dolphin){
  dolphin=new THREE.Group();
  (function(){
    var gm=mat(0x5f7f9c),lm=mat(0xdfe8ee),bk=mat(0x111111);
    var b=mesh(new THREE.SphereGeometry(1,16,12),gm);b.scale.set(.55,.55,1.8);dolphin.add(b);
    var belly=mesh(new THREE.SphereGeometry(1,16,12),lm,0,-.14,.1);belly.scale.set(.45,.42,1.5);dolphin.add(belly);
    var nose=mesh(new THREE.ConeGeometry(.2,.7,12),gm,0,-.05,1.95);nose.rotation.x=Math.PI/2;dolphin.add(nose);
    var fin=mesh(new THREE.ConeGeometry(.28,.7,4),gm,0,.7,-.1);fin.rotation.x=-.5;fin.scale.x=.3;dolphin.add(fin);
    dolphin.add(mesh(new THREE.BoxGeometry(.8,.06,.45),gm,.4,0,-2.05),mesh(new THREE.BoxGeometry(.8,.06,.45),gm,-.4,0,-2.05));
    dolphin.add(mesh(new THREE.SphereGeometry(.06,8,6),bk,.42,.12,1.2),mesh(new THREE.SphereGeometry(.06,8,6),bk,-.42,.12,1.2));
    dolphin.scale.setScalar(1.25);
  })();
}
var dolphinPivot=new THREE.Group();dolphinPivot.add(dolphin);
reg(dolphinPivot,'dauphin',4.2,1);dolphinPivot.position.set(12,-.4,-24);
var dolphinT=3;

// True facts, in Quebec French, read aloud so the 3-year-old does not need to read.
var FACTS={
  crabe:{t:'Le crabe',p:'Le crabe marche de côté! Il a dix pattes, dont deux grosses pinces.',walk:true},
  tortue:{t:'La tortue luth',p:'C\'est la plus grande tortue du monde. Elle vient pondre ses œufs sur les plages de la Martinique.',walk:true},
  colibri:{t:'Le colibri madère',p:'Il a la gorge violette. Il bat des ailes si vite qu\'on entend un bourdonnement, et il boit le nectar des fleurs.',walk:true},
  dauphin:{t:'Le dauphin',p:'Les dauphins vivent en groupe. Ils se parlent avec des sifflements!',walk:false},
  volcan:{t:'La montagne Pelée',p:'C\'est le grand volcan de la Martinique. Il dort, mais les savants le surveillent tout le temps.',walk:false}
};

/* ---------- trash ---------- */
// petit: 5 pieces and a wider pick-up reach; grand: 8 pieces.
var TOTAL=grand?8:5,REACH=grand?1.15:1.6,trash=[],collected=0,flying=[];
var dots=document.getElementById('dots');
for(var di=0;di<TOTAL;di++)dots.appendChild(document.createElement('i'));
var ringMat=new THREE.MeshBasicMaterial({color:0xffe066,transparent:true,opacity:.8,side:THREE.DoubleSide}),ringGeo=new THREE.RingGeometry(.5,.62,18);
/** One piece of litter: 0 bottle, 1 can, 2 plastic bag; with a glowing ring under it. */
function makeTrash(kind){
  var g=new THREE.Group(),o;
  if(kind===0){o=mesh(new THREE.CylinderGeometry(.16,.16,.55,12),mat(0x6fc3ff,{transparent:true,opacity:.75}));g.add(o);g.add(mesh(new THREE.CylinderGeometry(.07,.09,.16,10),mat(0x1565c0),0,.34,0));g.rotation.z=1.35;g.userData.y=.18;}
  else if(kind===1){o=mesh(new THREE.CylinderGeometry(.17,.17,.42,12),mat(0xd62828));g.add(o);g.add(mesh(new THREE.CylinderGeometry(.171,.171,.12,12),mat(0xf1f1f1)));g.rotation.z=1.5;g.rotation.y=.6;g.userData.y=.18;}
  else{o=mesh(new THREE.IcosahedronGeometry(.3,1),mat(0xf4f4f4));o.scale.set(1,.55,.8);g.add(o);g.add(mesh(new THREE.TorusGeometry(.1,.025,4,6),mat(0xf4f4f4),0,.2,0));g.userData.y=.2;}
  var ring=new THREE.Mesh(ringGeo,ringMat);ring.rotation.x=-Math.PI/2;g.userData.ring=ring;
  return g;
}
/** Scatters TOTAL pieces of litter away from the child, the turtle, the bush and each other. */
function spawnTrash(){
  for(var i=0;i<TOTAL;i++){
    var t=makeTrash(i%3),x,z,ok,tries=0;
    do{x=rnd(-BX+2,BX-2);z=rnd(-5,8.5);ok=Math.hypot(x-hero.position.x,z-hero.position.z)>4;
      for(var j=0;j<trash.length;j++)if(Math.hypot(x-trash[j].position.x,z-trash[j].position.z)<3.5)ok=false;
      if(Math.hypot(x-9,z+4.6)<3||Math.hypot(x-bushPos.x,z-bushPos.z)<3)ok=false;
    }while(!ok&&++tries<60);
    t.position.set(x,hgt(x,z)+t.userData.y,z);t.userData.ring.position.set(x,hgt(x,z)+.06,z);
    scene.add(t);scene.add(t.userData.ring);trash.push(t);
  }
  updateDots();
}
/** Fills one HUD dot per collected piece. */
function updateDots(){for(var i=0;i<TOTAL;i++)dots.children[i].className=i<collected?'on':'';}

/* ---------- audio & voice (shared context from the core) ---------- */
var AC=api.audio.ctx,master=api.audio.master,amb=null,lfo=null;
(function(){ // ambient surf: filtered noise swelling slowly
  if(!AC)return;
  try{
    var buf=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),d=buf.getChannelData(0);for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    amb=AC.createBufferSource();amb.buffer=buf;amb.loop=true;
    var lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=650;
    var g=AC.createGain();g.gain.value=.12;
    lfo=AC.createOscillator();var lg=AC.createGain();lfo.frequency.value=.13;lg.gain.value=.09;lfo.connect(lg);lg.connect(g.gain);
    amb.connect(lp);lp.connect(g);g.connect(master);amb.start();lfo.start();
  }catch(e){amb=null;}
})();
var tone=api.tone,say=api.say;
var SFX={
  pick:function(){tone(660,0,.12,'triangle',.3);tone(990,0,.18,'triangle',.3,.09);},
  win:function(){[523,659,784,1047].forEach(function(f,i){tone(f,0,.3,'triangle',.3,i*.13);});},
  crabe:function(){for(var i=0;i<5;i++)tone(1800,900,.04,'square',.12,i*.09);},
  tortue:function(){tone(140,90,.5,'sine',.4);tone(120,80,.5,'sine',.3,.35);},
  colibri:function(){for(var i=0;i<14;i++)tone(95,90,.035,'sawtooth',.18,i*.04);tone(3200,3600,.12,'sine',.08,.6);},
  dauphin:function(){tone(1400,2800,.25,'sine',.25);tone(2600,1500,.2,'sine',.25,.27);tone(1800,3000,.22,'sine',.22,.5);},
  volcan:function(){tone(60,40,.9,'sawtooth',.25);}
};

/* ---------- fact card ---------- */
var card=document.getElementById('card'),cardTimer=0;
/** Shows and reads aloud the fact card for animal `key`, with its sound. */
function showCard(key){
  var f=FACTS[key];document.getElementById('cardT').textContent=f.t;document.getElementById('cardP').textContent=f.p;
  card.classList.add('show');clearTimeout(cardTimer);cardTimer=api.after(9000,function(){card.classList.remove('show');});
  if(SFX[key])SFX[key]();api.after(500,function(){say(f.t+'. '+f.p);});
}

/* ---------- input: tap the sand to walk there (or drag), tap an animal to meet it ---------- */
var ray=new THREE.Raycaster(),ptr=new THREE.Vector2(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0),tmp=new THREE.Vector3(),down=false;
/** Aims the ray at the pointer position. */
function setPtr(e){var r=renderer.domElement.getBoundingClientRect();ptr.x=(e.clientX-r.left)/r.width*2-1;ptr.y=-((e.clientY-r.top)/r.height)*2+1;ray.setFromCamera(ptr,camera);}
/** Sets the walk target where the ray meets the beach, and shows the ripple marker there. */
function moveTo(){
  if(ray.ray.intersectPlane(ground,tmp)){
    target.set(Math.max(-BX,Math.min(BX,tmp.x)),0,Math.max(ZMIN,Math.min(ZMAX,tmp.z)));
    marker.position.set(target.x,hgt(target.x,target.z)+.08,target.z);marker.material.opacity=.9;marker.scale.setScalar(1);
  }
}
/** Pointer down: an animal or the volcano shows its card (and the child walks up to it), else walk. */
function onDown(e){
  setPtr(e);
  var hits=ray.intersectObjects(animals.concat([volcano]),true);
  if(hits.length){
    var o=hits[0].object;while(o&&!o.userData.animal&&o!==volcano)o=o.parent;
    if(o===volcano){showCard('volcan');return;}
    if(o){var k=o.userData.animal;o.userData.hop=1;showCard(k);
      if(FACTS[k].walk){var dx=hero.position.x-o.position.x,dz=hero.position.z-o.position.z,d=Math.hypot(dx,dz)||1;
        target.set(Math.max(-BX,Math.min(BX,o.position.x+dx/d*2.4)),0,Math.max(ZMIN,Math.min(ZMAX,o.position.z+dz/d*2.4)));}
      return;}
  }
  down=true;moveTo();
}
var cv=renderer.domElement;
api.on(cv,'pointerdown',onDown);
api.on(cv,'pointermove',function(e){if(down){setPtr(e);moveTo();}});
api.on(window,'pointerup',function(){down=false;});api.on(window,'pointercancel',function(){down=false;});
api.on(window,'resize',function(){W=stage.clientWidth||innerWidth;H=stage.clientHeight||innerHeight;renderer.setPixelRatio(pixelRatio(W,H));renderer.setSize(W,H);camera.aspect=W/H;camera.fov=W<H?68:50;camera.updateProjectionMatrix();});

/* ---------- win: confetti + baby turtles heading to the sea ---------- */
var confetti=[],babies=[],won=false,confGeo=new THREE.PlaneGeometry(.18,.18);
/** Plays the win: sound, voice, confetti, six baby turtles crawling to the sea, then the win screen. */
function celebrate(){
  won=true;SFX.win();api.after(5000,function(){api.win(3,'La plage est propre!');});
  api.after(700,function(){say('Bravo! La plage est propre. Les bébés tortues peuvent rejoindre la mer!');});
  var cols=[0xff595e,0xffca3a,0x8ac926,0x1982c4,0xff99c8];
  for(var i=0;i<60;i++){var c=mesh(confGeo,new THREE.MeshBasicMaterial({color:cols[i%5],side:THREE.DoubleSide}),hero.position.x+rnd(-1,1),3,hero.position.z+rnd(-1,1));
    c.userData.v=new THREE.Vector3(rnd(-4,4),rnd(6,12),rnd(-4,4));c.userData.r=new THREE.Vector3(rnd(-8,8),rnd(-8,8),rnd(-8,8));scene.add(c);confetti.push(c);}
  for(var b=0;b<6;b++){var t=makeTurtle(.3);t.position.set(rnd(-4,4)+hero.position.x*.5,0,8+rnd(0,1.5));t.rotation.y=Math.PI;t.userData.sp=rnd(1.3,2);t.userData.ph=rnd(0,6);t.userData.noOutline=true;scene.add(t);babies.push(t);}
}
api.say(grand?'Ramasse tous les déchets et va voir les animaux!':'Ramasse les déchets et va voir les animaux!');

/* ---------- loop ---------- */
spawnTrash();
var camPos=new THREE.Vector3(0,7,18),look=new THREE.Vector3(0,2,-1),shadowT=0;
camera.position.copy(camPos);
api.loop(function(dt,t){
  var i;
  // core's loop can pass a negative dt on the first frame (rAF timestamps predate its start time); a
  // negative lerp factor would fling the camera under the sand, so clamp it here.
  dt=Math.max(0,dt);

  // hero walk
  var dx=target.x-hero.position.x,dz=target.z-hero.position.z,d=Math.hypot(dx,dz);
  walking=d>.15;
  if(walking){
    var sp=Math.min(6.5*dt,d);hero.position.x+=dx/d*sp;hero.position.z+=dz/d*sp;
    var ang=Math.atan2(dx,dz),da=ang-hero.rotation.y;while(da>Math.PI)da-=Math.PI*2;while(da<-Math.PI)da+=Math.PI*2;hero.rotation.y+=da*Math.min(1,dt*10);
    walkT+=dt*11;
  }else walkT*=.8;
  heroPose(walking?Math.sin(walkT)*.7:0);
  hero.position.y=hgt(hero.position.x,hero.position.z)+(walking?Math.abs(Math.sin(walkT))*.12:Math.sin(t*2)*.02);
  if(marker.material.opacity>0){marker.material.opacity=Math.max(0,marker.material.opacity-dt*1.2);marker.scale.multiplyScalar(1+dt*.8);}

  // trash: the child picks up anything within reach
  for(i=trash.length-1;i>=0;i--){
    var tr=trash[i];tr.userData.ring.scale.setScalar(1+Math.sin(t*4+i)*.15);tr.rotation.y+=dt*.6;
    if(Math.hypot(tr.position.x-hero.position.x,tr.position.z-hero.position.z)<REACH){
      scene.remove(tr.userData.ring);trash.splice(i,1);tr.userData.fly=0;flying.push(tr);collected++;updateDots();SFX.pick();
      if(collected===TOTAL)api.after(500,celebrate);
    }
  }
  for(i=flying.length-1;i>=0;i--){var f=flying[i];f.userData.fly+=dt*2.2;f.position.y+=dt*7;f.rotation.x+=dt*10;f.scale.setScalar(Math.max(.01,1-f.userData.fly));if(f.userData.fly>=1){scene.remove(f);flying.splice(i,1);}}

  // sea
  seaU.uTime.value=t;sea.position.y=-0.42+Math.sin(t*.8)*.05;

  // decor: clouds drift, palms sway gently from the base
  for(i=0;i<clouds.length;i++){clouds[i].position.x+=dt*(.6+i*.1);if(clouds[i].position.x>170)clouds[i].position.x=-170;}
  for(i=0;i<palms.length;i++)palms[i].rotation.z=Math.sin(t*1.1+i)*.012;

  // animals
  for(i=0;i<animals.length;i++){var a=animals[i];if(a.userData.hop>0)a.userData.hop=Math.max(0,a.userData.hop-dt*1.6);}
  var ch=crab.userData.hop;crab.position.x=-6+Math.sin(t*.7)*4;crab.position.y=hgt(crab.position.x,-2)+Math.sin(ch*Math.PI)*1.2+Math.abs(Math.sin(t*9))*.04;
  crab.userData.anim(t,ch);
  var th=turtle.userData.hop;turtle.position.y=hgt(9,-4.6)+.02+Math.sin(th*Math.PI)*.5;
  turtle.userData.anim(t,th>0?9:1.4);
  var bh=bird.userData.hop;bird.position.set(bushPos.x+1.6+Math.sin(t*.9)*.8,2.5+Math.sin(t*2.3)*.25+Math.sin(bh*Math.PI)*1.2,bushPos.z+1.4+Math.cos(t*.7)*.5);
  bird.rotation.y=-2.2+Math.sin(t*.9)*.4+bh*Math.PI*2;
  bird.userData.anim(t);
  dolphinT-=dt;var dh=dolphinPivot.userData.hop;if(dh>.95)dolphinT=Math.min(dolphinT,0);
  var cyc=1.6,ph=-dolphinT/cyc;
  if(ph>=0&&ph<=1){dolphin.position.set(0,Math.sin(ph*Math.PI)*4.2-.8,(.5-ph)*-9);dolphin.rotation.x=-(.5-ph)*2.2;dolphin.visible=true;}
  else{dolphin.visible=false;if(ph>1){dolphinT=rnd(4,7);dolphinPivot.rotation.y=rnd(1.2,1.9)*(Math.random()<.5?1:-1);}}

  // win extras
  for(i=confetti.length-1;i>=0;i--){var c=confetti[i];c.userData.v.y-=14*dt;c.position.addScaledVector(c.userData.v,dt);c.rotation.x+=c.userData.r.x*dt;c.rotation.y+=c.userData.r.y*dt;if(c.position.y<-.5){scene.remove(c);c.material.dispose();confetti.splice(i,1);}}
  for(i=babies.length-1;i>=0;i--){var b=babies[i];b.position.z-=b.userData.sp*dt;b.position.x+=Math.sin(t*3+b.userData.ph)*dt*.6;b.position.y=hgt(b.position.x,b.position.z)+.02;
    b.userData.anim(t+b.userData.ph,12);if(b.position.z<-9.5){scene.remove(b);babies.splice(i,1);}}

  // camera follows the child (further back and higher in portrait so the beach still fits)
  var portrait=camera.aspect<1,back=portrait?20:14,up=portrait?15:7;
  camPos.set(hero.position.x*.85,up,hero.position.z+back);
  camera.position.lerp(camPos,Math.min(1,dt*3));
  look.lerp(tmp.set(hero.position.x,portrait?1.2:2,hero.position.z-(portrait?7:5)),Math.min(1,dt*4));
  camera.lookAt(look);

  // Shadows: the shadow map is the costliest pass, so refresh it at ~20 fps instead of every frame.
  shadowT-=dt;if(shadowT<=0){renderer.shadowMap.needsUpdate=true;shadowT=.05;}
  renderer.render(scene,camera);
});

/** Frees every geometry, material and texture, then the WebGL context (iOS caps live contexts). */
game._stop=function(){
  try{if(amb)amb.stop();if(lfo)lfo.stop();}catch(e){}
  var geos=[],mats=[];
  /** Collects geometry and material of o once each. */
  function collect(o){if(o.geometry&&geos.indexOf(o.geometry)<0)geos.push(o.geometry);if(o.material&&mats.indexOf(o.material)<0)mats.push(o.material);}
  scene.traverse(collect);flying.concat(confetti,babies).forEach(function(o){o.traverse(collect);});
  geos.forEach(function(g){g.dispose();});
  mats.forEach(function(m){m.dispose();});
  skyTex.dispose();GRAD.dispose();
  renderer.dispose();try{renderer.forceContextLoss();}catch(e){}
};
}
})();
