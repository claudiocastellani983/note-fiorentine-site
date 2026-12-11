// Feed delle ultime 6 immagini pubblicate su Instagram (@notefiorentine).
// Usa esclusivamente la API ufficiale Instagram Graph in lettura:
// nessuno scraping, nessun servizio a pagamento, nessuna credenziale nel codice pubblico.
// Il token va inserito in instagram.local.js (file non versionato).
(function(){
  'use strict';
  var LIMIT = 6;
  var PROFILE = 'https://www.instagram.com/notefiorentine/';
  var cfg = window.NF_INSTAGRAM_CONFIG || {};
  var token = cfg.accessToken || window.NF_INSTAGRAM_TOKEN || '';
  var userId = cfg.userId || window.NF_INSTAGRAM_USER_ID || 'me';
  var container = document.getElementById('instagramFeed');
  var note = document.getElementById('instagramFeedNote');
  if (!container) return;

  function lang(){
    var l = (document.documentElement.lang || 'it').replace('-CN', '');
    return window.NF_TRANSLATIONS && window.NF_TRANSLATIONS[l] ? l : 'it';
  }
  function tr(key){
    var dict = window.NF_TRANSLATIONS || {};
    var value = (dict[lang()] && dict[lang()][key]) || (dict.it && dict.it[key]) || key;
    return String(value);
  }
  function esc(s){
    return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  var last = {mode: 'loading', items: [], noteKeys: [], n: 0};

  function card(item){
    var img = (item.media_type === 'VIDEO' && item.thumbnail_url) ? item.thumbnail_url : (item.media_url || item.thumbnail_url || '');
    var cap = String(item.caption || '').split('\n')[0].trim();
    return '<figure class="gallery-item"><a href="' + esc(item.permalink || PROFILE) + '" target="_blank" rel="noopener">'
      + '<div class="gallery-thumb" role="img" aria-label="' + esc(cap || tr('socialFeedImageAlt')) + '" style="background-image:url(\'' + esc(img) + '\')"></div>'
      + '<figcaption>' + esc(cap || 'Instagram') + '</figcaption></a></figure>';
  }
  function render(){
    if (last.mode === 'loading') {
      container.innerHTML = '<p class="muted">' + esc(tr('socialFeedLoading')) + '</p>';
    } else if (last.mode === 'items') {
      container.innerHTML = last.items.map(card).join('');
    } else {
      container.innerHTML = '<p class="muted">' + esc(tr('socialFeedUnavailable')) + ' <a href="' + PROFILE + '" target="_blank" rel="noopener">' + esc(tr('socialFeedOpenProfile')) + '</a></p>';
    }
    if (note) {
      note.textContent = last.noteKeys.map(function(key){
        return tr(key).replace('{n}', String(last.n));
      }).join(' ');
    }
  }
  function setState(mode, items, noteKeys, n){
    last = {mode: mode, items: items || [], noteKeys: noteKeys || [], n: n || 0};
    render();
  }
  async function fallback(reason){
    if (reason) console.warn('Instagram feed:', reason);
    var supabase = window.NF_SUPABASE;
    var items = [];
    if (supabase && supabase.enabled){
      try {
        var rows = await supabase.getGalleryImages();
        var bucket = (window.NF_SUPABASE_CONFIG && window.NF_SUPABASE_CONFIG.bucket && window.NF_SUPABASE_CONFIG.bucket.siteMedia) || 'site-media';
        var captions = {restaurant: tr('socialFallbackRestaurant'), kitchen: tr('socialFallbackKitchen'), music: tr('socialFallbackMusic')};
        items = (Array.isArray(rows) ? rows : []).filter(function(x){ return x && x.image_path; }).slice(-LIMIT).reverse().map(function(x){
          return {
            media_url: supabase.storageUrl(bucket, x.image_path),
            permalink: PROFILE,
            caption: captions[x.category] || tr('socialFallbackGeneric')
          };
        });
      } catch(e){ items = []; }
    }
    if (!items.length){
      setState('empty', [], ['socialFeedNotConfigured']);
      return;
    }
    setState('items', items, ['socialFeedPreview', 'socialFeedNotConfigured']);
  }
  async function load(){
    if (!token){ setState('loading', [], []); await fallback('token Instagram non configurato.'); return; }
    try {
      setState('loading', [], []);
      var url = 'https://graph.instagram.com/' + encodeURIComponent(userId) + '/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=' + LIMIT + '&access_token=' + encodeURIComponent(token);
      var res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      var items = (data.data || []).filter(function(x){ return x && (x.media_url || x.thumbnail_url); }).slice(0, LIMIT);
      if (!items.length) throw new Error('nessun media restituito');
      setState('items', items, ['socialFeedAuto'], items.length);
    } catch(e){
      await fallback('API Instagram non disponibile (' + (e.message || e) + ').');
    }
  }
  document.addEventListener('nf-language-change', render);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load);
  else load();
})();
