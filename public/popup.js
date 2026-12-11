/* ============================================================
   NOTE FIORENTINE — POPUP PROMOZIONALE
   Componente unico, riutilizzabile da tutte le pagine pubbliche
   e dal pannello admin (anteprima).

   Fonte dati: tabella Supabase `homepage_popup` (riga attiva).
   Media: bucket `site-media`, percorso `homepage-popup/...`.

   Regole di sicurezza:
   - nessun popup se la riga non è attiva;
   - nessun popup vuoto (serve titolo + testo oppure titolo + media);
   - nessun media esterno al progetto Supabase configurato;
   - nessun popup se il file non risponde (HEAD/immagine);
   - frequenza: mostrato a ogni apertura/refresh della homepage se attivo;
     la chiusura vale solo per la visualizzazione corrente (nessuna persistenza).
   ============================================================ */
(function(){
  'use strict';

  var SHOW_DELAY = 1200;
  var PROBE_TIMEOUT = 8000;

  var state = {
    node: null,
    lastFocus: null,
    row: null,
    options: null,
    keyHandler: null,
    inerted: [],
    closing: false,
    dismissedThisView: false
  };

  var I18N = {
    it: { close:'Chiudi', pdf:'Documento PDF', openPdf:'Apri il PDF', kicker:'NOTE FIORENTINE' },
    en: { close:'Close', pdf:'PDF document', openPdf:'Open the PDF', kicker:'NOTE FIORENTINE' },
    de: { close:'Schließen', pdf:'PDF-Dokument', openPdf:'PDF öffnen', kicker:'NOTE FIORENTINE' },
    fr: { close:'Fermer', pdf:'Document PDF', openPdf:'Ouvrir le PDF', kicker:'NOTE FIORENTINE' },
    es: { close:'Cerrar', pdf:'Documento PDF', openPdf:'Abrir el PDF', kicker:'NOTE FIORENTINE' },
    zh: { close:'关闭', pdf:'PDF 文件', openPdf:'打开 PDF', kicker:'NOTE FIORENTINE' },
    ru: { close:'Закрыть', pdf:'PDF-документ', openPdf:'Открыть PDF', kicker:'NOTE FIORENTINE' },
    pt: { close:'Fechar', pdf:'Documento PDF', openPdf:'Abrir o PDF', kicker:'NOTE FIORENTINE' },
    uk: { close:'Закрити', pdf:'PDF-документ', openPdf:'Відкрити PDF', kicker:'NOTE FIORENTINE' }
  };

  function t(key){
    var lang = currentLang();
    var dict = I18N[lang] || I18N.it;
    return dict[key] || I18N.it[key];
  }

  function currentLang(){
    var lang = '';
    try { lang = localStorage.getItem('nf-language') || ''; } catch(e){}
    if (!lang) lang = document.documentElement.lang || 'it';
    if (lang === 'zh-CN') lang = 'zh';
    return I18N[lang] ? lang : 'it';
  }

  function text(value){ return value == null ? '' : String(value).trim(); }

  function isAdminPage(){
    return /\/admin\//.test(location.pathname) || document.body.getAttribute('data-nf-popup') === 'off';
  }

  function storageUrl(path){
    var sb = window.NF_SUPABASE;
    if (!sb || typeof sb.storageUrl !== 'function') return '';
    return sb.storageUrl('site-media', String(path).replace(/^\/+/, ''));
  }

  function currentProjectOrigin(){
    var cfg = window.NF_SUPABASE_CONFIG || {};
    if (!cfg.url) return '';
    try { return new URL(cfg.url).origin; } catch(e){ return ''; }
  }

  function resolveMedia(row){
    var list = row && Array.isArray(row.media_files) ? row.media_files : [];
    var item = null;
    for (var i = 0; i < list.length; i++){
      if (list[i] && (list[i].url || list[i].path)) { item = list[i]; break; }
    }
    if (!item) return null;

    var path = text(item.path);
    var url = text(item.url);
    var origin = currentProjectOrigin();

    // L'URL memorizzato deve appartenere al progetto Supabase configurato.
    // Un URL legacy di un altro progetto viene scartato: non basta che il
    // path esista nel progetto corrente, perché potrebbe trattarsi di un
    // file diverso con lo stesso percorso.
    if (url){
      try { if (!origin || new URL(url).origin !== origin) return null; } catch(e){ return null; }
    }
    // Preferisco sempre il path del bucket configurato per ricostruire l'URL
    // corrente e evitare URL obsoleti con lo stesso progetto.
    if (path && origin){
      url = storageUrl(path);
    }
    if (!/^https?:\/\//i.test(url || '')) return null;

    var type = text(item.type).toLowerCase();
    var probe = (path + ' ' + url).toLowerCase();
    var isPdf = type === 'application/pdf' || /\.pdf(?:[?#\s]|$)/.test(probe);
    var isImage = /^image\//.test(type) || /\.(?:jpe?g|png|webp|gif|avif)(?:[?#\s]|$)/.test(probe);
    if (!isPdf && !isImage) return null;

    var trusted = true; // url ricostruito dal progetto corrente o gia' di tale origine

    return {
      url: url,
      name: text(item.name) || (path ? path.split('/').pop() : 'documento'),
      path: path,
      type: isPdf ? 'application/pdf' : (type || 'image/*'),
      kind: isPdf ? 'pdf' : 'image',
      trusted: trusted
    };
  }

  function localized(row){
    // Fonte unica: i campi italiani gestiti dal pannello admin.
    // Le traduzioni storiche della riga non vengono usate: dopo una modifica
    // del promo resterebbero obsolete e mostrerebbero contenuti vecchi.
    return {
      title: text(row && row.title_it),
      body: text(row && row.body_it),
      button: text(row && row.button_label_it)
    };
  }

  function validateContent(row){
    var errors = [];
    if (!row) errors.push('Nessun contenuto popup disponibile.');
    if (row && row.active === false) errors.push('Il popup è disattivato (active = false).');
    var copy = localized(row || {});
    var media = resolveMedia(row || {});
    if (!copy.title) errors.push('Il titolo è vuoto.');
    if (!copy.body && !media) errors.push('Inserisci un testo oppure un’immagine/PDF.');
    if (media && !media.trusted) errors.push('Il media punta a un progetto o dominio esterno: sostituiscilo con un file caricato nel progetto corrente.');
    return { ok: errors.length === 0, errors: errors, copy: copy, media: media };
  }

  function probe(url, kind){
    return new Promise(function(resolve){
      var done = false;
      var timer = setTimeout(function(){ finish(false); }, PROBE_TIMEOUT);
      function finish(value){
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      }
      if (!/^https?:\/\//i.test(url)) return finish(false);

      // 1) HEAD: veloce e non scarica il file. Se il server non lo supporta,
      //    per le immagini si prova comunque il caricamento reale.
      fetch(url, { method:'HEAD', cache:'no-store' }).then(function(res){
        if (res.ok) {
          var ct = (res.headers.get('content-type') || '').toLowerCase();
          if (kind === 'image' && ct && !/^image\//.test(ct)) return loadImage();
          if (kind === 'pdf' && ct && !/pdf|octet-stream/.test(ct)) return finish(false);
          return finish(true);
        }
        if (res.status === 404 || res.status === 410 || res.status === 400) return finish(false);
        if (kind === 'image') return loadImage();
        if (kind === 'pdf' && (res.status === 403 || res.status === 405 || res.status === 501)) return loadPdf();
        return finish(false);
      }).catch(function(){
        if (kind === 'image') return loadImage();
        if (kind === 'pdf') return loadPdf();
        return finish(false);
      });

      function loadImage(){
        var img = new Image();
        img.onload = function(){ finish(true); };
        img.onerror = function(){ finish(false); };
        img.src = url;
      }

      function loadPdf(){
        fetch(url, { method:'GET', headers:{ Range:'bytes=0-0' }, cache:'no-store' }).then(function(res){
          if (!(res.ok || res.status === 206)) return finish(false);
          var ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct && !/pdf|octet-stream/.test(ct)) return finish(false);
          finish(true);
        }).catch(function(){ finish(false); });
      }
    });
  }

  function seenKey(row){
    var id = text(row && row.id) || 'default';
    var stamp = text(row && row.updated_at) || text(row && row.title_it) || 'v1';
    return 'nf_popup_view_' + id + '_' + stamp.replace(/[^0-9a-z]/gi, '').slice(0, 40);
  }

  function wasSeen(){
    // Solo memoria della visualizzazione corrente: nessuna persistenza.
    // Un refresh crea una nuova visualizzazione, quindi il popup ricompare.
    return state.dismissedThisView === true;
  }

  function markSeen(){
    state.dismissedThisView = true;
  }

  function clearSeen(){
    state.dismissedThisView = false;
  }

  function buildCta(copy, row){
    var label = copy.button;
    if (!label) return null;
    var href = '';
    var email = text(row && row.contact_email);
    var link = text(row && row.button_url);
    if (link && /^https?:\/\//i.test(link)) href = link;
    else if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) href = 'mailto:' + email;
    if (!href) return null;
    var a = document.createElement('a');
    a.className = 'nf-popup-cta';
    a.href = href;
    if (!/^mailto:/i.test(href)){ a.target = '_blank'; a.rel = 'noopener'; }
    a.textContent = label + ' ';
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    a.appendChild(arrow);
    return a;
  }

  function buildMedia(media, copy){
    var wrap = document.createElement('div');
    wrap.className = 'nf-popup-media' + (media.kind === 'pdf' ? ' is-pdf' : ' is-image');

    if (media.kind === 'image'){
      var img = document.createElement('img');
      img.src = media.url;
      img.alt = copy.title ? ('Immagine promozionale: ' + copy.title) : 'Immagine promozionale';
      img.loading = 'eager';
      img.decoding = 'async';
      img.setAttribute('data-nf-popup-media', 'image');
      wrap.appendChild(img);
      return wrap;
    }

    var card = document.createElement('div');
    card.className = 'nf-popup-pdf';
    var badge = document.createElement('span');
    badge.className = 'nf-popup-pdf-badge';
    badge.textContent = 'PDF';
    badge.setAttribute('aria-hidden', 'true');
    var meta = document.createElement('div');
    meta.className = 'nf-popup-pdf-meta';
    var name = document.createElement('strong');
    name.textContent = media.name || t('pdf');
    var hint = document.createElement('span');
    hint.textContent = t('pdf');
    meta.appendChild(name);
    meta.appendChild(hint);
    var open = document.createElement('a');
    open.className = 'nf-popup-pdf-open';
    open.href = media.url;
    open.target = '_blank';
    open.rel = 'noopener';
    open.textContent = t('openPdf') + ' ↗';
    open.setAttribute('aria-label', t('openPdf') + ': ' + (media.name || t('pdf')) + ' (nuova scheda)');
    open.setAttribute('data-nf-popup-media', 'pdf');
    card.appendChild(badge);
    card.appendChild(meta);
    wrap.appendChild(card);
    wrap.appendChild(open);
    return wrap;
  }

  function render(row, options){
    var check = validateContent(row);
    if (!check.ok) return check;

    // Il media deve essere realmente raggiungibile. In anteprima admin è
    // ammesso un blob locale creato dal file selezionato.
    var media = check.media;
    var probePromise;
    if (media && options && options.allowLocal && /^blob:/i.test(media.url)){
      probePromise = Promise.resolve(true);
    } else if (media){
      probePromise = probe(media.url, media.kind);
    } else {
      probePromise = Promise.resolve(true);
    }

    return probePromise.then(function(available){
      if (media && !available){
        return { ok:false, errors:['Il file del popup non è raggiungibile o non esiste più. Carica un nuovo contenuto dal pannello.'], copy:check.copy, media:media };
      }
      show(row, check.copy, check.media, options || {});
      return { ok:true, errors:[], copy:check.copy, media:check.media };
    });
  }

  function focusableIn(root){
    var nodes = root.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]');
    return Array.prototype.filter.call(nodes, function(el){
      return el.getClientRects().length > 0;
    });
  }

  function show(row, copy, media, options){
    close(false);

    state.row = row;
    state.options = options;
    state.lastFocus = document.activeElement;
    state.closing = false;

    var root = document.createElement('div');
    root.className = 'nf-popup';
    root.setAttribute('data-nf-popup', 'open');
    if (options.preview) root.setAttribute('data-nf-popup-preview', 'true');

    var backdrop = document.createElement('div');
    backdrop.className = 'nf-popup-backdrop';
    backdrop.setAttribute('data-nf-popup-close', 'backdrop');
    backdrop.addEventListener('click', function(){ close(true); });

    var panel = document.createElement('div');
    panel.className = 'nf-popup-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'nf-popup-title');
    panel.setAttribute('tabindex', '-1');

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'nf-popup-close';
    closeBtn.setAttribute('aria-label', t('close'));
    closeBtn.setAttribute('data-nf-popup-close', 'button');
    closeBtn.innerHTML = '<span aria-hidden="true">×</span>';
    closeBtn.addEventListener('click', function(){ close(true); });

    var inner = document.createElement('div');
    inner.className = 'nf-popup-inner' + (media ? ' has-media' : ' no-media');

    if (media) inner.appendChild(buildMedia(media, copy));

    var body = document.createElement('div');
    body.className = 'nf-popup-body';
    var kicker = document.createElement('p');
    kicker.className = 'nf-popup-kicker';
    kicker.textContent = t('kicker');
    var title = document.createElement('h2');
    title.className = 'nf-popup-title';
    title.id = 'nf-popup-title';
    title.textContent = copy.title;
    body.appendChild(kicker);
    body.appendChild(title);
    if (copy.body){
      var p = document.createElement('p');
      p.className = 'nf-popup-text';
      p.id = 'nf-popup-text';
      p.textContent = copy.body;
      body.appendChild(p);
      panel.setAttribute('aria-describedby', 'nf-popup-text');
    }
    var cta = buildCta(copy, row);
    if (cta){
      cta.addEventListener('click', function(){
        markSeen(row);
        // Chiude dopo aver lasciato partire mailto/nuova scheda.
        setTimeout(function(){ close(false); }, 0);
      });
      body.appendChild(cta);
    }
    inner.appendChild(body);
    panel.appendChild(closeBtn);
    panel.appendChild(inner);
    root.appendChild(backdrop);
    root.appendChild(panel);
    document.body.appendChild(root);
    document.body.classList.add('nf-popup-open');
    document.documentElement.classList.add('nf-popup-open');

    // Rende inerte il resto della pagina: il focus e gli screen reader
    // non possono uscire dal dialog.
    state.inerted = [];
    Array.prototype.forEach.call(document.body.children, function(el){
      if (el === root) return;
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'LINK') return;
      if (!el.hasAttribute('inert')){
        el.setAttribute('inert', '');
        state.inerted.push(el);
      }
    });

    state.node = root;
    state.keyHandler = function(e){
      if (e.key === 'Escape'){ e.preventDefault(); close(true); return; }
      if (e.key !== 'Tab') return;
      var focusables = focusableIn(panel);
      if (!focusables.length){ e.preventDefault(); panel.focus(); return; }
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (!panel.contains(document.activeElement) || document.activeElement === panel){
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', state.keyHandler);

    // Il focus va al pulsante di chiusura: è sempre visibile e chiaro.
    requestAnimationFrame(function(){ closeBtn.focus(); });
    // Nessuna persistenza: la chiusura agisce solo sulla visualizzazione corrente.
  }

  function close(remember){
    if (state.node){
      state.node.parentNode && state.node.parentNode.removeChild(state.node);
      state.node = null;
    }
    document.body.classList.remove('nf-popup-open');
    document.documentElement.classList.remove('nf-popup-open');
    if (state.inerted && state.inerted.length){
      state.inerted.forEach(function(el){ el.removeAttribute('inert'); });
      state.inerted = [];
    }
    if (state.keyHandler){
      document.removeEventListener('keydown', state.keyHandler);
      state.keyHandler = null;
    }
    if (remember && state.row && !(state.options && state.options.preview)) markSeen(state.row);
    if (state.lastFocus && typeof state.lastFocus.focus === 'function'){
      try { state.lastFocus.focus(); } catch(e){}
    }
    state.lastFocus = null;
    state.options = null;
  }

  function isHomepagePage(){
    // Il popup promozionale è della homepage: viene mostrato solo in apertura
    // della homepage (path '/' o '/index.html'). Le altre pagine non lo
    // mostrano (evita visualizzazioni impreviste dopo navigazione.
    var p = (location.pathname || '').toLowerCase();
    if (p === '/' || p === '') return true;
    if (/(^|\/)index\.html?$/.test(p)) return true;
    if (/\/$/.test(p)) return true;
    return false;
  }

  function init(){
    if (isAdminPage()) return;
    if (!isHomepagePage()) return;
    var sb = window.NF_SUPABASE;
    if (!sb || !sb.enabled || !sb.enabled()) return;

    var start = function(){
      if (document.visibilityState === 'hidden') return;
      sb.getHomepagePopup().then(function(row){
        if (!row || row.active === false) return;
        var check = validateContent(row);
        if (!check.ok) return;
        if (wasSeen(row)) return;
        setTimeout(function(){
          if (wasSeen(row)) return;
          render(row, {});
        }, SHOW_DELAY);
      }).catch(function(){ /* nessun popup in caso di errore: il sito resta pulito */ });
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();

    document.addEventListener('nf-language-change', function(){
      if (state.node && state.row) {
        var opts = state.options || {};
        show(state.row, localized(state.row), resolveMedia(state.row), opts);
      }
    });
  }

  window.NF_POPUP = {
    init: init,
    validate: validateContent,
    preview: function(row){
      var check = validateContent(row);
      if (!check.ok) return Promise.resolve(check);
      return render(row, { preview:true });
    },
    open: function(row, options){ return render(row, options || {}); },
    close: function(remember){ close(remember !== false); },
    clearSeen: clearSeen,
    _resolveMedia: resolveMedia,
    _seenKey: seenKey
  };

  init();
})();
