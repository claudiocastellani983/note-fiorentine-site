// Configurazione Supabase — sola lettura.
// I valori vanno recuperati dalla Dashboard Supabase del progetto tbpcaqfaazajlkqfgwva
// e inseriti in un file .env.local (non versionato) o forniti dall'ambiente di hosting.
// Non inserire mai service_role key né chiavi segrete in questo file.
// Nomi supportati: NF_SUPABASE_URL / NF_SUPABASE_ANON_KEY (preferiti)
// oppure NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
// se l'ambiente di hosting inietta già le variabili con quel prefisso.
window.NF_SUPABASE_CONFIG = {
  url: (typeof NF_SUPABASE_URL !== 'undefined' ? NF_SUPABASE_URL
    : (typeof NEXT_PUBLIC_SUPABASE_URL !== 'undefined' ? NEXT_PUBLIC_SUPABASE_URL : '')) || '',
  anonKey: (typeof NF_SUPABASE_ANON_KEY !== 'undefined' ? NF_SUPABASE_ANON_KEY
    : (typeof NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'undefined' ? NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    : (typeof NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'undefined' ? NEXT_PUBLIC_SUPABASE_ANON_KEY : ''))) || '',
  projectRef: 'tbpcaqfaazajlkqfgwva',
  bucket: {
    siteMedia: 'site-media',
    performanceVideos: 'performance-videos',
  },
  // Tabelle pubbliche accessibili in lettura (RLS abilitato, policy pubbliche)
  tables: [
    'site_images', 'gallery_images', 'menu_categories', 'menu_items',
    'artist_images', 'performance_videos', 'restaurant_videos',
    'site_content', 'homepage_popup', 'events'
  ]
};
