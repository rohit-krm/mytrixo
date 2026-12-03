import { supabase, AppState, todayISO, escapeHTML } from './config.js';

// Tab Switching
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.target)?.classList.add('active');
    document.getElementById('topbar-title').textContent = btn.dataset.title;
  });
});

document.getElementById('close-modal-btn').addEventListener('click', () => {
  document.getElementById('action-modal').classList.add('hidden');
});

export async function refreshAllData() {
  const [pagesRes, sopsRes, vaultRes, prodRes, remRes] = await Promise.all([
    supabase.from('pages_and_channels').select('*').order('priority_rank', { ascending: true }),
    supabase.from('sop_and_checklists').select('*'),
    supabase.from('inspiration_vault').select('*').order('created_at', { ascending: false }),
    supabase.from('daily_production_board').select('*').order('created_at', { ascending: false }),
    supabase.from('ai_reminders_and_logs').select('*').order('created_at', { ascending: false })
  ]);

  AppState.pages = pagesRes.data || [];
  AppState.sops = sopsRes.data || [];
  AppState.vault = vaultRes.data || [];
  AppState.production = prodRes.data || [];
  AppState.reminders = remRes.data || [];

  renderBossDashboard();
  window.dispatchEvent(new Event('mytrixo:data-updated'));
}

export function renderBossDashboard() {
  const grid = document.getElementById('page-cards-grid');
  const queueList = document.getElementById('dashboard-queue-list');
  const energyFilter = document.getElementById('energy-filter').value;
  const today = todayISO();

  const todaysPosts = AppState.production.filter((p) => p.work_date === today);
  const todayEarning = todaysPosts.reduce((sum, p) => sum + Number(p.earning_inr || 0), 0);
  const totalTarget = AppState.pages.reduce((s, p) => s + Number(p.daily_target || 0), 0);
  const totalDone = todaysPosts.filter((p) => p.stage === 'Published').length;

  document.getElementById('header-earning-badge').textContent = `₹${todayEarning.toLocaleString('en-IN')}`;
  document.getElementById('kpi-pages').textContent = AppState.pages.length;
  document.getElementById('kpi-done').textContent = `${totalDone}/${totalTarget}`;
  document.getElementById('kpi-vault').textContent = AppState.vault.filter((v) => v.status !== 'Used').length;
  document.getElementById('kpi-earn').textContent = `₹${todayEarning.toLocaleString('en-IN')}`;

  if (!AppState.pages.length) {
    grid.innerHTML = `<div class="empty-box" style="grid-column:1/-1">No channels added. Click "+ Add Channel".</div>`;
  } else {
    grid.innerHTML = AppState.pages.map((page) => {
      const done = todaysPosts.filter((p) => p.page_id === page.id && p.stage === 'Published').length;
      const target = page.daily_target || 1;
      const pct = Math.min(100, Math.round((done / target) * 100));
      return `
        <div class="card page-card">
          <div class="row">
            <span class="tag">#${page.priority_rank} • ${escapeHTML(page.platform)}</span>
            <strong style="font-size:0.84rem;color:${done >= target ? 'var(--green)' : 'var(--text)'}">${done}/${target}</strong>
          </div>
          <div style="font-weight:600;font-size:0.95rem;">${escapeHTML(page.page_name)}</div>
          <div class="row">
            <span class="muted">${escapeHTML(page.niche || 'General')}</span>
            <button class="btn-ghost del-page-btn" data-id="${page.id}" style="padding:2px 6px;font-size:0.75rem;">Delete</button>
          </div>
          <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');
  }

  const queue = AppState.vault.filter((v) => v.status !== 'Used' && (energyFilter === 'ALL' || v.energy_required === energyFilter)).slice(0, 6);
  queueList.innerHTML = queue.length
    ? queue.map((item) => `
      <div class="card row">
        <div>
          <div style="font-weight:500;font-size:0.9rem;">${escapeHTML(item.raw_idea)}</div>
          <div class="muted" style="margin-top:4px;">${escapeHTML(item.niche_tag || 'General')} • ${item.energy_required}</div>
        </div>
        <button class="btn-secondary send-to-prod-btn" data-id="${item.id}">Create</button>
      </div>
    `).join('')
    : `<div class="empty-box">Queue empty.</div>`;
}

// Add Channel Modal
document.getElementById('open-add-page-btn').addEventListener('click', () => {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Add Channel';
  document.getElementById('modal-body').innerHTML = `
    <input type="text" id="m-page-name" placeholder="Page Name" />
    <select id="m-page-plat"><option value="FB">Facebook</option><option value="YT">YouTube</option><option value="IG">Instagram</option></select>
    <input type="text" id="m-page-niche" placeholder="Niche" />
    <input type="number" id="m-page-target" placeholder="Daily Target" value="5" />
    <input type="number" id="m-page-prio" placeholder="Priority (1 = Top)" value="1" />
    <button id="m-save-page" class="btn-primary">Save Channel</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('m-save-page').onclick = async () => {
    const page_name = document.getElementById('m-page-name').value.trim();
    if (!page_name) return;
    await supabase.from('pages_and_channels').insert([{
      page_name,
      platform: document.getElementById('m-page-plat').value,
      niche: document.getElementById('m-page-niche').value.trim(),
      daily_target: parseInt(document.getElementById('m-page-target').value, 10) || 5,
      priority_rank: parseInt(document.getElementById('m-page-prio').value, 10) || 1
    }]);
    modal.classList.add('hidden');
    await refreshAllData();
  };
});

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('del-page-btn')) {
    if (!confirm('Delete this channel and its logs?')) return;
    await supabase.from('pages_and_channels').delete().eq('id', e.target.dataset.id);
    await refreshAllData();
  }
});

document.getElementById('energy-filter').addEventListener('change', renderBossDashboard);
