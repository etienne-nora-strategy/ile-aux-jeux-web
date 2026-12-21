/* L'île aux jeux — the Adventure campaign: a trip told as chapters along a painted route.
   Data only; the shell in core.js draws the route, runs the progression and stamps the
   travel passport (carnet de voyage).

   Each chapter:
     id      stable key, saved in localStorage (do not rename once shipped)
     title   shown on the chapter's postcard (the 3-year-old never needs to read it)
     story   one short line in Quebec French, spoken when the chapter is opened
     fond    the chapter's painted backdrop (img/<fond>.jpg)
     sprite  Blender sprite standing on the postcard (img/<sprite>.webp)
     games   game ids, played in this order by the "Suite" button; unknown ids are skipped
     stamp   the passport stamp earned by finishing any game of the chapter:
             sprite (img/<sprite>.webp), ink colour, short label
     u, v    where the postcard sits on the route: u runs along the journey (0 start, 1 end),
             v across it (0..1). Landscape: u goes left to right; portrait: bottom to top.
   Facts must stay true: Martinique is an island of the Lesser Antilles; Montagne Pelée is its volcano;
   the bèlè drum (tanbou bèlè) is a traditional Martinique drum. */
(function(){
'use strict';
window.Ile=window.Ile||{};
Ile.campagne={
  chapters:[
    {id:'maison',title:'La maison',fond:'fond_maison',sprite:'menu_suitcase',u:.1,v:.7,
     story:'C\'est le grand départ! On prépare la valise pour partir en voyage.',
     games:['valise'],
     stamp:{sprite:'menu_suitcase',color:'#d0662a',label:'Départ'}},
    {id:'aeroport',title:'L\'avion',fond:'fond_aeroport',sprite:'menu_plane',u:.3,v:.3,
     story:'À l\'aéroport, on monte dans l\'avion. Regarde les nuages par le hublot!',
     games:['hublot','pilote'],
     stamp:{sprite:'menu_plane',color:'#2f6fc0',label:'Avion'}},
    {id:'ile',title:'La Martinique',fond:'fond_ile',sprite:'turtle',u:.5,v:.7,
     story:'Nous voici en Martinique, une île des Antilles. Il fait chaud, et on voit la montagne Pelée, un volcan!',
     games:['plage','chateau','peche','memoire'],
     stamp:{sprite:'turtle',color:'#12806f',label:'Martinique'}},
    {id:'village',title:'Le village',fond:'fond_village',sprite:'menu_drum',u:.7,v:.3,
     story:'Au village, on joue du tambour bèlè et on s\'amuse avec les lettres.',
     games:['tambour','lettres','puzzle'],
     stamp:{sprite:'menu_drum',color:'#a8492a',label:'Village'}},
    {id:'fete',title:'La fête',fond:'fond_fete',sprite:'parrot',u:.9,v:.7,
     story:'C\'est la fête sur la plage! Faites la course à deux, avec un ami.',
     games:['course'],
     stamp:{sprite:'parrot',color:'#c8302a',label:'Fête'}}
  ],
  /** Spoken on the route map once every chapter has its stamp. */
  fin:'Bravo! Ton carnet de voyage est plein de tampons. Bon voyage!',
  /** Spoken when a locked stop is tapped (never a failure: it just points back along the route). */
  bloque:'Joue d\'abord à l\'étape d\'avant!',
  /** Spoken on the win screen when a new stamp lands in the passport. */
  tampon:'Un nouveau tampon dans ton carnet de voyage!'
};
})();
