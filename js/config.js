export const SUPABASE_URL = 'https://ssxzabgoghaviowqthau.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_uQ1RDrooCxU5PpPJspeb8g_sSCOk6fV';


export const ALLOWED_EMAILS = [
  'mr.rohit.krm@gmail.com',
  'mauryarohit2052018@gmail.com'
];

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Shared Relational State across HQ, Pipeline, Models & AI
export const AppState = {
  user: null,
  cloudPin: null,
  ventures: [],
  pipeline: [],
  models: [],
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

// Master Relational Loader (Loads all 4 tables in parallel)
export async function syncWorkspace() {
  const [vRes, pRes, mRes, rRes] = await Promise.all([
    supabase.from('hq_ventures').select('*').order('priority_rank', { ascending: true }),
    supabase.from('content_pipeline').select('*').order('created_at', { ascending: false }),
    supabase.from('creation_models').select('*').order('updated_at', { ascending: false }),
    supabase.from('ai_reminders_and_logs').select('*').order('created_at', { ascending: false })
  ]);

  AppState.ventures = vRes.data || [];
  AppState.pipeline = pRes.data || [];
  AppState.models = mRes.data || [];
  AppState.reminders = rRes.data || [];

  window.dispatchEvent(new Event('mytrixo:synced'));
}
