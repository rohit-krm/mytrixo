export const SUPABASE_URL = 'https://ssxzabgoghaviowqthau.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_uQ1RDrooCxU5PpPJspeb8g_sSCOk6fV';

export const ALLOWED_EMAILS = [
  'mr.rohit.krm@gmail.com',
  'mauryarohit2052018@gmail.com'
];

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Shared live state across all modules
export const AppState = {
  user: null,
  cloudPin: null,
  geminiKey: '',
  ventures: [],
  pages: [],
  sops: [],
  vault: [],
  production: [],
  reminders: []
};

export function todayISO() {
  return new Date().toISOString().split('T')[0];
}

export function escapeHTML(str = '') {
  return String(str).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}
