// Client Supabase — SOLETTA LETTURA.
// Utilizza esclusivamente la chiave anon/publishable inviata via header apikey.
// Mai service_role. Nessuna scrittura, nessuna migrazione, nessun upload.
// Se URL o key sono mancanti, le funzioni restituiscono array/object vuoti e
// il sito continua a funzionare con i contenuti statici di fallback.
(function(){
  'use strict';

  const cfg = window.NF_SUPABASE_CONFIG || {};
  const BASE = cfg.url ? cfg.url.replace(/\/$/,'') : '';
  const ANON_KEY = cfg.anonKey || '';

  function headers(){
    const h = {
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };
    if (ANON_KEY) h['apikey'] = ANON_KEY;
    if (ANON_KEY) h['Authorization'] = 'Bearer ' + ANON_KEY;
    return h;
  }

  function enabled(){
    return Boolean(BASE && ANON_KEY);
  }

  async function fetchJson(path, options){
    if (!enabled()) return null;
    try {
      const res = await fetch(BASE + path, Object.assign({ headers: headers() }, options || {}));
      if (!res.ok) return null;
      return await res.json();
    } catch (err){
      // errore di rete o CORS: restituisce null, il sito usa il fallback
      return null;
    }
  }

  // REST Supabase: /rest/v1/<tabella>?select=*&colonna=eq.valore&order=sort_order.asc
  async function readTable(table, filters, order){
    if (!enabled()) return [];
    let url = '/rest/v1/' + table + '?select=*';
    if (filters){
      Object.keys(filters).forEach(function(k){
        url += '&' + k + '=eq.' + encodeURIComponent(filters[k]);
      });
    }
    if (order) url += '&order=' + order + '.asc';
    const data = await fetchJson(url);
    return Array.isArray(data) ? data : [];
  }

  async function readSingle(table, filters){
    const rows = await readTable(table, filters);
    return rows.length ? rows[0] : null;
  }

  // URL completo di un file nel bucket Storage pubblico
  function storageUrl(bucket, objectPath){
    if (!BASE) return objectPath || '';
    if (!objectPath) return '';
    return BASE + '/storage/v1/object/public/' + bucket + '/' + objectPath;
  }

  // --- API di lettura contenuti ---

  async function getSiteImages(){
    return await readTable('site_images', { is_active: 'true' }, 'sort_order');
  }

  async function getGalleryImages(){
    return await readTable('gallery_images', { is_published: 'true' }, 'sort_order');
  }

  async function getMenuCategories(){
    return await readTable('menu_categories', { is_published: 'true' }, 'sort_order');
  }

  async function getMenuItems(){
    return await readTable('menu_items', { is_published: 'true' }, 'sort_order');
  }

  async function getArtistImages(){
    return await readTable('artist_images', { is_published: 'true' }, 'sort_order');
  }

  async function getPerformanceVideos(){
    return await readTable('performance_videos', { is_published: 'true' }, 'sort_order');
  }

  async function getRestaurantVideos(){
    return await readTable('restaurant_videos', { is_published: 'true' }, 'sort_order');
  }

  async function getSiteContent(){
    return await readTable('site_content', {}, 'content_key');
  }

  async function getHomepagePopup(){
    return await readSingle('homepage_popup', { active: 'true' });
  }

  // Esporta su window per uso nelle pagine
  window.NF_SUPABASE = {
    enabled: enabled,
    config: cfg,
    storageUrl: storageUrl,
    getSiteImages: getSiteImages,
    getGalleryImages: getGalleryImages,
    getMenuCategories: getMenuCategories,
    getMenuItems: getMenuItems,
    getArtistImages: getArtistImages,
    getPerformanceVideos: getPerformanceVideos,
    getRestaurantVideos: getRestaurantVideos,
    getSiteContent: getSiteContent,
    getHomepagePopup: getHomepagePopup,
    readTable: readTable,
    readSingle: readSingle
  };

})();
