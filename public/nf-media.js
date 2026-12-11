// Gestione immagini e media da Supabase con fallback.
// Applica l'immagine reale dal bucket site-media agli elementi che hanno
// l'attributo data-nf-image-key. Se Supabase non è configurato o non risponde,
// usa l'URL di fallback in data-nf-fallback, se presente; altrimenti applica placeholder SVG eleganti.
(function(){
  'use strict';

  var imagesByKey = {};
  var galleryByCategory = {};
  var loaded = false;

  // Placeholder SVG data-URI (palette: --ink:#1d2927, --lime:#d5dc8c, --red:#b84b35, --paper:#f2eee6)
  var PLACEHOLDER = {
    hero: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect fill="#1d2927" width="100%" height="100%"/><defs><pattern id="grain" width="4" height="4" patternUnits="userSpaceOnUse"><rect fill="#1a2220" x="0" y="0" width="4" height="4"/><circle fill="#263f49" cx="1" cy="1" r="1"/><circle fill="#263f49" cx="3" cy="3" r="1"/></pattern></defs><rect fill="url(#grain)" width="100%" height="100%"/><text x="600" y="360" text-anchor="middle" font-family="Georgia, serif" font-size="48" font-weight="600" fill="#d5dc8c" letter-spacing="0.02em">NOTE</text><text x="600" y="420" text-anchor="middle" font-family="Georgia, serif" font-size="72" font-weight="600" fill="#f2eee6" letter-spacing="0.01em">Fiorentine</text><text x="600" y="480" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="16" font-weight="400" fill="#68716a" letter-spacing="0.15em">RISTORANTE TOSCANO &amp; LIVE MUSIC</text><line x1="450" y1="530" x2="750" y2="530" stroke="#d5dc8c" stroke-width="2" stroke-linecap="round"/></svg>'),
    strip: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect fill="#1d2927" width="100%" height="100%"/><defs><pattern id="grain" width="4" height="4" patternUnits="userSpaceOnUse"><rect fill="#1a2220" x="0" y="0" width="4" height="4"/><circle fill="#263f49" cx="1" cy="1" r="1"/><circle fill="#263f49" cx="3" cy="3" r="1"/></pattern></defs><rect fill="url(#grain)" width="100%" height="100%"/><circle cx="200" cy="200" r="80" fill="none" stroke="#d5dc8c" stroke-width="2"/><text x="200" y="350" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="14" font-weight="500" fill="#d5dc8c" letter-spacing="0.1em">GALLERIA</text><text x="200" y="380" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#68716a">NOTE Fiorentine</text></svg>'),
    gallery: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect fill="#1d2927" width="100%" height="100%"/><defs><pattern id="grain" width="4" height="4" patternUnits="userSpaceOnUse"><rect fill="#1a2220" x="0" y="0" width="4" height="4"/><circle fill="#263f49" cx="1" cy="1" r="1"/><circle fill="#263f49" cx="3" cy="3" r="1"/></pattern></defs><rect fill="url(#grain)" width="100%" height="100%"/><circle cx="200" cy="120" r="60" fill="none" stroke="#d5dc8c" stroke-width="2"/><text x="200" y="220" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="13" font-weight="500" fill="#d5dc8c" letter-spacing="0.1em">GALLERIA</text><text x="200" y="245" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#68716a">NOTE Fiorentine</text></svg>')
  };

  function getPlaceholderType(el) {
    var cls = el.className || '';
    if (cls.indexOf('hero') !== -1) return 'hero';
    if (cls.indexOf('occasion-card-image') !== -1) return 'gallery';
    if (cls.indexOf('gallery-thumb') !== -1) return 'strip';
    if (cls.indexOf('gallery-grid') !== -1 || cls.indexOf('gallery-item') !== -1) return 'gallery';
    return 'strip';
  }

  function buildImageUrl(supabase, objectPath){
    if (!objectPath) return '';
    return supabase.storageUrl(supabase.config.bucket.siteMedia, objectPath);
  }

  function clamp(v,min,max){ v=Number(v); if(isNaN(v)) return min; return Math.min(max, Math.max(min,v)); }

  function applyFocal(el, focal, naturalW, naturalH){
    if (!focal) return;
    var x = focal.focal_x, y = focal.focal_y, z = focal.focal_zoom;
    var hasX = !(x === null || x === undefined || x === '');
    var hasY = !(y === null || y === undefined || y === '');
    var hasZ = !(z === null || z === undefined || z === '' || Number(z) <= 1);
    if (!hasX && !hasY && !hasZ) return;
    if (!hasX) x = 50;
    if (!hasY) y = 50;
    el.style.backgroundPosition = clamp(x,0,100) + '% ' + clamp(y,0,100) + '%';
    if (hasZ){
      z = clamp(z,1,3);
      var rect = el.getBoundingClientRect();
      var elW = rect.width || el.offsetWidth || 0;
      var elH = rect.height || el.offsetHeight || 0;
      if (naturalW && naturalH && elW && elH){
        var imgRatio = naturalW / naturalH;
        var elRatio = elW / elH;
        // base "cover" size, then scale by z
        var baseW, baseH;
        if (imgRatio > elRatio) { baseH = elH; baseW = elH * imgRatio; }
        else { baseW = elW; baseH = elW / imgRatio; }
        el.style.backgroundSize = (baseW * z) + 'px ' + (baseH * z) + 'px';
      } else {
        // fallback: ensure fill by using percentage that covers in both axes
        el.style.backgroundSize = (z * 100) + '%';
      }
      el.style.backgroundRepeat = 'no-repeat';
    } else {
      // no zoom: keep cover (default) but preserve position
      el.style.backgroundSize = '';
    }
  }

  function applyBackground(el, url, fallback, focal){
    if (!url){
      if (fallback){
        el.style.backgroundImage = "url('" + fallback + "')";
      } else {
        // Placeholder SVG elegante quando non c'è URL né fallback
        var phType = getPlaceholderType(el);
        el.style.backgroundImage = "url('" + PLACEHOLDER[phType] + "')";
      }
      if (focal) applyFocal(el, focal);
      return;
    }
    var img = new Image();
    img.src = url;
    img.onload = function(){
      el.style.backgroundImage = "url('" + url + "')";
      applyFocal(el, focal, img.naturalWidth, img.naturalHeight);
    };
    img.onerror = function(){
      if (fallback){
        el.style.backgroundImage = "url('" + fallback + "')";
      } else {
        var phType = getPlaceholderType(el);
        el.style.backgroundImage = "url('" + PLACEHOLDER[phType] + "')";
      }
      applyFocal(el, focal);
    };
  }

  function pickGalleryImage(category, index){
    var list = galleryByCategory[category] || [];
    if (!list.length) return null;
    var i = parseInt(index, 10);
    if (isNaN(i) || i < 0) i = 0;
    return list[i % list.length] || null;
  }

  async function init(){
    if (loaded) return;
    loaded = true;
    var supabase = window.NF_SUPABASE;
    var supabaseEnabled = supabase && supabase.enabled;

    // Carica site_images (immagini principali del sito) se Supabase disponibile
    if (supabaseEnabled){
      try {
        var siteImages = await supabase.getSiteImages();
        siteImages.forEach(function(img){
          imagesByKey[img.image_key] = img;
        });
      } catch (e){
        imagesByKey = {};
      }

      // Carica gallery_images (per galleria)
      try {
        var galleryImages = await supabase.getGalleryImages();
        galleryImages.forEach(function(img){
          var cat = img.category || 'restaurant';
          if (!galleryByCategory[cat]) galleryByCategory[cat] = [];
          galleryByCategory[cat].push(img);
        });
      } catch (e){
        galleryByCategory = {};
      }
    }

    // Priorità 1: slot espliciti gestibili da admin (site_images.image_key = data-nf-slot)
    // Se esiste una riga per lo slot, il DB è la fonte di verità (anche se rimosso/disattivato).
    // Se non esiste, si passa al fallback legacy sotto.
    document.querySelectorAll('[data-nf-slot]').forEach(function(el){
      var slot = el.getAttribute('data-nf-slot');
      var img = slot && imagesByKey[slot];
      if (img){
        el.__nfSlotManaged = true;
        if (img.image_path && img.is_active !== false){
          el.__nfSlotApplied = true;
          if (supabaseEnabled){
            applyBackground(el, buildImageUrl(supabase, img.image_path), el.getAttribute('data-nf-fallback') || '', img);
          } else {
            applyBackground(el, '', el.getAttribute('data-nf-fallback') || '', img);
          }
          if (img.alt_text && el.getAttribute('role') === 'img') el.setAttribute('aria-label', img.alt_text);
        } else {
          // slot esplicitamente rimosso: applica placeholder
          applyBackground(el, '', '', null);
        }
      } else if (!supabaseEnabled) {
        // Slot non gestito da admin e Supabase non configurato: applica placeholder
        applyBackground(el, '', '', null);
      }
    });

    // Fallback legacy: data-nf-image-key
    document.querySelectorAll('[data-nf-image-key]').forEach(function(el){
      if (el.__nfSlotApplied) return;
      var key = el.getAttribute('data-nf-image-key');
      var fallback = el.getAttribute('data-nf-fallback') || '';
      var img = imagesByKey[key];
      if (img && img.image_path){
        if (supabaseEnabled){
          applyBackground(el, buildImageUrl(supabase, img.image_path), fallback, img);
        } else {
          applyBackground(el, '', fallback, img);
        }
        if (img.alt_text && el.getAttribute('role') === 'img') el.setAttribute('aria-label', img.alt_text);
      } else {
        // Nessuna immagine trovata: applica placeholder se non c'è fallback
        if (!fallback){
          applyBackground(el, '', '', null);
        } else {
          el.style.backgroundImage = "url('" + fallback + "')";
        }
      }
    });

    // Fallback legacy: gallery_images per categoria + indice
    document.querySelectorAll('[data-nf-gallery-category]').forEach(function(el){
      if (el.__nfSlotApplied) return;
      var cat = el.getAttribute('data-nf-gallery-category');
      var idx = el.getAttribute('data-nf-gallery-index') || '0';
      var fallback = el.getAttribute('data-nf-fallback') || '';
      var img = pickGalleryImage(cat, idx);
      if (img && img.image_path){
        if (supabaseEnabled){
          applyBackground(el, buildImageUrl(supabase, img.image_path), fallback, img);
        } else {
          applyBackground(el, '', fallback, img);
        }
        var alt = img.alt_text || img.title || '';
        if (alt && !/^\d{6,}$/.test(String(alt).trim()) && el.getAttribute('role') === 'img'){
          el.setAttribute('aria-label', alt);
        }
      } else {
        if (!fallback){
          applyBackground(el, '', '', null);
        } else {
          el.style.backgroundImage = "url('" + fallback + "')";
        }
      }
    });

    // Fallback legacy: artist_images per indice
    try {
      if (supabaseEnabled){
        var artistImages = await supabase.getArtistImages();
        window.NF_ARTIST_IMAGES = artistImages || [];
      } else {
        window.NF_ARTIST_IMAGES = [];
      }
      document.querySelectorAll('[data-nf-artist-index]').forEach(function(el){
        if (el.__nfSlotApplied) return;
        var idx = parseInt(el.getAttribute('data-nf-artist-index') || '0', 10);
        var fallback = el.getAttribute('data-nf-fallback') || '';
        var img = (window.NF_ARTIST_IMAGES || [])[isNaN(idx)?0:idx];
        if (img && img.image_path){
          if (supabaseEnabled){
            applyBackground(el, buildImageUrl(supabase, img.image_path), fallback, img);
          } else {
            applyBackground(el, '', fallback, img);
          }
        } else if (!fallback){
          applyBackground(el, '', '', null);
        } else {
          el.style.backgroundImage = "url('" + fallback + "')";
        }
      });
    } catch(e){
      window.NF_ARTIST_IMAGES = [];
    }

    // Espone dati galleria per uso nelle pagine
    window.NF_GALLERY = {
      byCategory: galleryByCategory,
      all: Object.values(galleryByCategory).flat()
    };
  }

  // Avvio automatico quando il DOM è pronto
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.NF_MEDIA = {
    imagesByKey: imagesByKey,
    galleryByCategory: galleryByCategory,
    init: init,
    buildImageUrl: buildImageUrl
  };

})();
