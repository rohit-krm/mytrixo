import { supabase, AppState, todayISO, escapeHTML } from './config.js';

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    const target = document.getElementById(btn.dataset.target);
    if (target) target.classList.add('active');
  });
});

export async function refreshAllData() {
  const [pagesRes, sopsRes, vaultRes, prodRes, remRes] = await Promise.all([
    supabase.from('pages_and_channels').select('*').order('priority_rank', { ascending: true }),
    supabase.from('sop_and_checklists').select('*'),
    supabase.from('inspiration_vault').select('*').order('created_at', { ascending: false }),
    supabase.from('daily_production_board').select('*').order('created_at', { ascending: false }),
    supabase.from('ai_reminders_and_logs').select('*').order('created_at', { ascending: false })
  ]);

  if (pagesRes.error) {
    console.error('Supabase error:', pagesRes.error.message);
  }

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
  const earningBadge = document.getElementById('header-earning-badge');
  const energyFilter = document.getElementById('energy-filter').value;
  const today = todayISO();

  const todaysPosts = AppState.production.filter((p) => p.work_date === today);
  const todayEarning = todaysPosts.reduce((sum, p) => sum + Number(p.earning_inr || 0), 0);
  earningBadge.textContent = `₹${todayEarning.toLocaleString('en-IN')} Today`;

  const totalTarget = AppState.pages.reduce((s, p) => s + Number(p.daily_target || 0), 0);
  const totalDone = todaysPosts.filter((p) => p.stage === 'Published').length;
  document.getElementById('kpi-pages-count').textContent = AppState.pages.length;
  document.getElementById('kpi-done-count').textContent = `${totalDone} / ${totalTarget}`;
  document.getElementById('kpi-vault-count').textContent = AppState.vault.filter((v) => v.status !== 'Used').length;
  document.getElementById('kpi-earn-val').textContent = `₹${todayEarning.toLocaleString('en-IN')}`;

  if (!AppState.pages.length) {
    grid.innerHTML = `
      <div class="card" style="grid-column:1/-1;text-align:center;padding:24px;">
        <p style="font-weight:600;margin-bottom:6px;">No Pages / Channels Configured Yet</p>
        <p class="muted">Click "+ Add Page" above to add your Facebook Pages, YouTube, or Instagram accounts.</p>
      </div>`;
  } else {
    grid.innerHTML = AppState.pages.map((page) => {
      const doneCount = todaysPosts.filter(
        (p) => p.page_id === page.id && p.stage === 'Published'
      ).length;
      const target = page.daily_target || 1;
      const pct = Math.min(100, Math.round((doneCount / target) * 100));
      return `
        <div class="page-target-card">
          <div class="row-between">
            <span class="pill">#${page.priority_rank} • ${escapeHTML(page.platform)}</span>
            <strong style="font-size:0.85rem;color:${doneCount >= target ? 'var(--success)' : 'var(--text-main)'}">
              [${doneCount}/${target} Done]
            </strong>
          </div>
          <div style="font-weight:600;font-size:0.98rem;">${escapeHTML(page.page_name)}</div>
          <div class="muted">${escapeHTML(page.niche || 'General')}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');
  }

  const pendingVault = AppState.vault.filter((v) => {
    if (v.status === 'Used') return false;
    if (energyFilter !== 'ALL' && v.energy_required !== energyFilter) return false;
    return true;
  }).slice(0, 8);

  if (!pendingVault.length) {
    queueList.innerHTML = `
      <div class="card muted" style="text-align:center;padding:20px;">
        No pending ideas in queue. Go to <strong>💡 Vault</strong> tab to add your Notion ideas!
      </div>`;
  } else {
    queueList.innerHTML = pendingVault.map((item) => `
      <div class="card row-between">
        <div>
          <div style="font-weight:600;font-size:0.92rem;">${escapeHTML(item.raw_idea)}</div>
          <div class="muted mt-10">
            ${escapeHTML(item.niche_tag || 'Untagged')} • ${item.energy_required} Energy
            ${item.monetization_angle ? `• 💰 ${escapeHTML(item.monetization_angle)}` : ''}
          </div>
        </div>
        <button class="btn-small send-to-prod-btn" data-id="${item.id}">Create →</button>
      </div>
    `).join('');
  }
}

const addPageBox = document.getElementById('add-page-box');
document.getElementById('open-add-page-btn').addEventListener('click', () => addPageBox.classList.remove('hidden'));
document.getElementById('cancel-page-btn').addEventListener('click', () => addPageBox.classList.add('hidden'));

document.getElementById('save-page-btn').addEventListener('click', async () => {
  const page_name = document.getElementById('new-page-name').value.trim();
  const platform = document.getElementById('new-page-platform').value;
  const niche = document.getElementById('new-page-niche').value.trim();
  const daily_target = parseInt(document.getElementById('new-page-target').value, 10) || 5;
  const priority_rank = parseInt(document.getElementById('new-page-priority').value, 10) || 1;

  if (!page_name) {
    alert('Please enter a Page Name first.');
    return;
  }
  const { error } = await supabase
    .from('pages_and_channels')
    .insert([{ page_name, platform, niche, daily_target, priority_rank }]);

  if (error) {
    alert('Error saving page: ' + error.message);
    return;
  }

  document.getElementById('new-page-name').value = '';
  document.getElementById('new-page-niche').value = '';
  addPageBox.classList.add('hidden');
  await refreshAllData();
});

document.getElementById('energy-filter').addEventListener('change', renderBossDashboard);
