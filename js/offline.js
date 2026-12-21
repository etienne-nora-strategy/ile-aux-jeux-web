/* Offline support, page side: registers the service worker (sw.js), asks the browser to keep the
   stored files, and shows a small badge for the parents on the map menu:
     "✈ Prêt pour l'avion"  every file is stored on this device: airplane mode is safe;
     "⏳ Téléchargement…"   still storing, keep the app open and online;
     "⚠ Pas prêt"           something failed: open the app again while online. */
(function(){
'use strict';
var badge=document.getElementById('horsligne');
/** Show the badge with a state class ('', 'ok' or 'ko') and text. */
function show(cls,text){badge.hidden=false;badge.className=cls;badge.textContent=text;}
if(!('serviceWorker' in navigator)){show('ko','⚠ Hors ligne impossible ici');return;}
// file:// and plain http (other than localhost) cannot run a service worker.
if(!window.isSecureContext){show('ko','⚠ Pas prêt (adresse non sécurisée)');return;}

/** Ask the active service worker whether every file is stored. */
function check(){
  var sw=navigator.serviceWorker.controller;
  if(sw)sw.postMessage({type:'status'});
}
navigator.serviceWorker.addEventListener('message',function(e){
  var d=e.data;if(!d||d.type!=='status')return;
  if(d.missing.length===0)show('ok','✈ Prêt pour l\'avion');
  else show('ko','⚠ Pas prêt ('+d.missing.length+' fichiers manquants)');
});
// A new controller means a new version finished installing: re-check.
navigator.serviceWorker.addEventListener('controllerchange',check);

show('','⏳ Téléchargement…');
navigator.serviceWorker.register('sw.js').then(function(reg){
  // Without a controller yet (first visit), the check runs on controllerchange once install completes.
  if(navigator.serviceWorker.controller)check();
  // Look for a newer version each time the app is opened while online.
  // Offline, this rejects: expected, the stored version keeps running.
  reg.update().catch(function(){});
}).catch(function(){show('ko','⚠ Pas prêt (installation échouée)');});

// Ask the browser not to evict our stored files under storage pressure (best effort).
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){}
})();
