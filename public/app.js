(function(){
  const language = document.getElementById('language');
  const menuToggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.main-nav');
  const metaDesc = document.querySelector('meta[name="description"][data-meta-desc]');
  const pageTitles = window.NF_PAGE_TITLES || {};
  const pageFile = (location.pathname.split('/').pop() || 'index.html');
  const ogTitles = document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"], meta[property="twitter:title"]');
  const ogDescriptions = document.querySelectorAll('meta[property="og:description"], meta[name="twitter:description"], meta[property="twitter:description"]');
  const ogLocale = document.querySelector('meta[property="og:locale"]');
  const localeMap = {it:'it_IT',en:'en_US',de:'de_DE',fr:'fr_FR',es:'es_ES',zh:'zh_CN',ru:'ru_RU',pt:'pt_PT',uk:'uk_UA'};
  const supported = ['it','en','de','fr','es','ru','pt','uk','zh'];
  let urlLang = null;
  try { urlLang = new URLSearchParams(location.search).get('lang'); } catch(e){ urlLang = null; }
  if(supported.indexOf(urlLang) === -1) urlLang = null;
  const saved = urlLang || localStorage.getItem('nf-language') || 'it';
  let currentLang = saved;

  function translations(lang){
    return (window.NF_TRANSLATIONS && (window.NF_TRANSLATIONS[lang] || window.NF_TRANSLATIONS.it)) || {};
  }
  function a11yLabels(lang){
    return (window.NF_A11Y && (window.NF_A11Y[lang] || window.NF_A11Y.it)) || {};
  }

  function applyLanguage(lang){
    const dict = translations(lang);
    const a11y = a11yLabels(lang);
    currentLang = lang;

    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;

    document.querySelectorAll('[data-i18n]').forEach(el=>{
      const key=el.getAttribute('data-i18n');
      if(dict[key] !== undefined) el.textContent=dict[key];
    });
    document.querySelectorAll('[data-i18n-html]').forEach(el=>{
      const key=el.getAttribute('data-i18n-html');
      if(dict[key] !== undefined) el.innerHTML=dict[key];
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el=>{
      const key=el.getAttribute('data-i18n-aria-label');
      if(a11y[key] !== undefined) el.setAttribute('aria-label', a11y[key]);
    });
    document.querySelectorAll('[data-i18n-alt]').forEach(el=>{
      const key=el.getAttribute('data-i18n-alt');
      if(a11y[key] !== undefined) el.setAttribute('alt', a11y[key]);
    });

    const pageTitle = pageTitles[pageFile] && pageTitles[pageFile][lang];
    if (pageTitle) document.title = pageTitle;
    if (ogTitles.length) {
      ogTitles.forEach(el => {
        if (pageTitle) el.setAttribute('content', pageTitle);
      });
    }

    if(metaDesc){
      const key=metaDesc.getAttribute('data-meta-desc');
      if(dict[key] !== undefined) {
        metaDesc.setAttribute('content', dict[key]);
        ogDescriptions.forEach(el => el.setAttribute('content', dict[key]));
      }
    }
    if (ogLocale && localeMap[lang]) ogLocale.setAttribute('content', localeMap[lang]);

    if(language) language.value=lang;

    if(menuToggle){
      const open = !!(nav && nav.classList.contains('open'));
      const label = a11y[open ? 'closeMenu' : 'openMenu'];
      if(label !== undefined) menuToggle.setAttribute('aria-label', label);
    }

    localStorage.setItem('nf-language',lang);

    // Mantiene l'URL coerente con la lingua scelta (?lang=xx), come in produzione.
    try {
      const url = new URL(location.href);
      if (lang === 'it') url.searchParams.delete('lang');
      else url.searchParams.set('lang', lang);
      if (history.replaceState) history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch(e){}

    document.dispatchEvent(new CustomEvent('nf-language-change',{detail:{lang:lang}}));
  }

  if(language){ language.value=saved; language.addEventListener('change',e=>applyLanguage(e.target.value)); }

  if(menuToggle && nav){
    function setMenuLabel(open){
      const a11y = a11yLabels(currentLang);
      const label = a11y[open ? 'closeMenu' : 'openMenu'];
      if(label !== undefined) menuToggle.setAttribute('aria-label', label);
    }
    function openMenu(){
      nav.classList.add('open');
      menuToggle.setAttribute('aria-expanded','true');
      document.body.style.overflow = 'hidden';
      setMenuLabel(true);
    }
    function closeMenu(focusToggle){
      if(!nav.classList.contains('open')) return;
      nav.classList.remove('open');
      menuToggle.setAttribute('aria-expanded','false');
      document.body.style.overflow = '';
      setMenuLabel(false);
      if(focusToggle) menuToggle.focus();
    }

    menuToggle.setAttribute('aria-expanded','false');
    menuToggle.addEventListener('click',()=>{
      if(nav.classList.contains('open')) closeMenu(false);
      else openMenu();
    });

    // Chiusura cliccando/toccando all'esterno del menu e del pulsante che lo apre.
    // Un solo listener sul documento, registrato una volta: nessun duplicato
    // dopo riaperture o navigazioni. contains() mantiene aperto il menu per
    // le interazioni interne (non-link) e non tocca altri menu/modali.
    function isInsideMenu(target){
      return !!(target && (nav.contains(target) || menuToggle.contains(target)));
    }
    function handleOutsidePointer(e){
      if(!nav.classList.contains('open')) return;
      if(isInsideMenu(e.target)) return;
      closeMenu(false);
    }
    document.addEventListener('pointerdown', handleOutsidePointer, {passive:true});
    // Fallback per browser senza Pointer Events (touch Android datati).
    if(!window.PointerEvent){
      document.addEventListener('touchstart', handleOutsidePointer, {passive:true});
    }
    document.addEventListener('click', handleOutsidePointer);

    // Selezione di una voce: chiudi il menu prima della navigazione.
    nav.addEventListener('click', function(e){
      const el = (e.target && e.target.nodeType === 1) ? e.target : null;
      const link = el && el.closest ? el.closest('a') : null;
      if(link && nav.contains(link)) closeMenu(false);
    });

    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && nav.classList.contains('open')){
        const a11y = a11yLabels(currentLang);
        const label = a11y.openMenu;
        if(label !== undefined) menuToggle.setAttribute('aria-label', label);
        closeMenu(true);
      }
    });
  }

  // Evidenzia la voce di navigazione della pagina corrente.
  const currentFile = (location.pathname.split('/').pop() || 'index.html');
  document.querySelectorAll('.main-nav a').forEach(a=>{
    if(a.getAttribute('href') === currentFile) a.setAttribute('aria-current','page');
  });

  const year=document.getElementById('year'); if(year) year.textContent=new Date().getFullYear();
  applyLanguage(saved);

  // Modulo contatto via email (mailto only, zero backend) — Note Fiorentine.
  const form = document.getElementById('contactForm');
  if (form) {
    const occasionSelect = document.getElementById('contactOccasion');
    const formStatus = document.getElementById('contactFormStatus');
    const recipient = 'notefiorentine.firenze@gmail.com';
    const occasionSubjects = {
      'generico': 'contactFormSubjectGeneric',
      'cena-aziendali': 'contactFormSubjectCorporate',
      'lauree': 'contactFormSubjectGraduation',
      'feste-private': 'contactFormSubjectPrivate'
    };

    function currentLang(){
      const langSelect = document.getElementById('language');
      let lang = langSelect ? langSelect.value : 'it';
      if (!(window.NF_TRANSLATIONS && window.NF_TRANSLATIONS[lang])) lang = 'it';
      return lang;
    }

    function translate(key){
      const dict = window.NF_TRANSLATIONS || {};
      const lang = currentLang();
      const value = (dict[lang] && dict[lang][key]) || (dict.it && dict.it[key]) || key;
      return String(value);
    }

    function setStatus(key, isError){
      if (!formStatus) return;
      formStatus.textContent = translate(key);
      formStatus.classList.toggle('is-error', !!isError);
      formStatus.classList.toggle('is-success', !isError);
    }

    function buildMailto(){
      const occasionValue = occasionSelect && occasionSubjects[occasionSelect.value] ? occasionSelect.value : 'generico';
      const subject = translate(occasionSubjects[occasionValue]);
      const name = document.getElementById('contactName');
      const email = document.getElementById('contactEmail');
      const date = document.getElementById('contactDate');
      const people = document.getElementById('contactPeople');
      const notes = document.getElementById('contactNotes');
      const occasionLabel = occasionSelect
        ? ((occasionSelect.options[occasionSelect.selectedIndex] || {}).label || translate('contactFormOccasion'))
        : translate('contactFormOccasion');
      const lines = [];
      function add(label, value){
        const v = (value === null || value === undefined) ? '' : String(value).trim();
        if (v !== '') lines.push(label + ': ' + v);
      }
      add(translate('contactFormName'), name ? name.value : '');
      add(translate('contactFormEmail'), email ? email.value : '');
      add(translate('contactFormOccasion'), occasionLabel);
      add(translate('contactFormDate'), date ? date.value : '');
      add(translate('contactFormPeople'), people ? people.value : '');
      add(translate('contactFormNotes'), notes ? notes.value : '');
      const body = lines.join('\n');
      return 'mailto:' + recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    }

    form.addEventListener('submit', function(e){
      e.preventDefault();
      if (!form.checkValidity()) {
        setStatus('contactFormStatusError', true);
        if (typeof form.reportValidity === 'function') form.reportValidity();
        return;
      }
      setStatus('contactFormStatusSuccess', false);
      window.location.href = buildMailto();
    });

    form.addEventListener('input', function(){
      if (formStatus && formStatus.textContent) {
        formStatus.textContent = '';
        formStatus.classList.remove('is-error', 'is-success');
      }
    });

    let params;
    try { params = new URLSearchParams(location.search); } catch (err) { params = null; }
    if (occasionSelect && params) {
      const occasionParam = params.get('occasion');
      if (occasionParam) {
        for (let i = 0; i < occasionSelect.options.length; i++) {
          if (occasionSelect.options[i].value === occasionParam) {
            occasionSelect.value = occasionParam;
            break;
          }
        }
      }
    }
  }

  const contactSection = document.getElementById('contact');
  if (contactSection && location.hash === '#contact') {
    try { contactSection.scrollIntoView(); } catch (e) {}
  }
})();
