import { supabase, AppState, escapeHTML } from './config.js';

let currentOpenId = null;

export async function loadHQData() {
  const { data, error } = await supabase
    .from('hq_ventures')
    .select('*')
    .order('priority_rank', { ascending: true });

  if (error) {
    console.error('HQ Load Error:', error.message);
    return;
  }
  AppState.ventures = data || [];
  renderHQ();

  // Check if URL has ?page=<id> and auto-open full Notion page
  const urlPageId = new URLSearchParams(window.location.search).get('page');
  if (urlPageId && AppState.ventures.some((v) => v.id === urlPageId)) {
    openNotionWorkspace(urlPageId, false);
  }
}

export function renderHQ() {
  const grid = document.getElementById('hq-cards-grid');
  const filterStatus = document.getElementById('hq-status-filter')?.value || 'ALL';
  if (!grid) return;

  const activeItems = AppState.ventures.filter((v) => v.status === 'Active');
  const dailyItems = activeItems.filter((v) => v.target_freq === 'Daily');
  const weeklyItems = activeItems.filter((v) => v.target_freq === 'Weekly');

  const dailyDone = dailyItems.reduce((s, v) => s + (v.completed_count || 0), 0);
  const dailyTotal = dailyItems.reduce((s, v) => s + (v.target_count || 0), 0);
  const weeklyDone = weeklyItems.reduce((s, v) => s + (v.completed_count || 0), 0);
  const weeklyTotal = weeklyItems.reduce((s, v) => s + (v.target_count || 0), 0);

  document.getElementById('kpi-active-count').textContent = activeItems.length;
  document.getElementById('kpi-daily-target').textContent = `${dailyDone}/${dailyTotal}`;
  document.getElementById('kpi-weekly-target').textContent = `${weeklyDone}/${weeklyTotal}`;

  const visible = AppState.ventures.filter((v) =>
    filterStatus === 'ALL' ? true : v.status === filterStatus
  );

  if (!visible.length) {
    grid.innerHTML = `<div class="empty-box" style="grid-column:1/-1">No ventures in this view. Click "+ New" to add.</div>`;
    return;
  }

  grid.innerHTML = visible.map((v) => {
    const pct = v.target_count > 0 ? Math.min(100, Math.round((v.completed_count / v.target_count) * 100)) : 0;
    const statusColor = v.status === 'Active' ? 'var(--green)' : v.status === 'Hold' ? 'var(--amber)' : 'var(--muted)';
    return `
      <div class="card page-card hq-card" data-id="${v.id}" style="cursor:pointer;">
        <div class="row">
          <span class="tag">#${v.priority_rank} • ${escapeHTML(v.phase)}</span>
          <span class="tag" style="color:${statusColor};border-color:${statusColor}44;">${escapeHTML(v.status)}</span>
        </div>

        <div style="font-weight:600;font-size:1rem;margin-top:2px;">${escapeHTML(v.title)}</div>
        <div class="muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
          ${escapeHTML(v.description || 'Open page...')}
        </div>

        <div class="row" style="margin-top:4px;font-size:0.78rem;">
          <span class="muted">Focus: <strong style="color:var(--text)">${escapeHTML(v.focus_level)}</strong></span>
          <span style="font-weight:600;">${v.completed_count}/${v.target_count} (${v.target_freq})</span>
        </div>
        <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>

        <div class="row" style="margin-top:6px;">
          <span class="muted" style="font-size:0.75rem;">${v.income_timeline ? `⏱ ${escapeHTML(v.income_timeline)}` : 'Open →'}</span>
          <button class="btn-secondary inc-target-btn" data-id="${v.id}" style="padding:4px 10px;font-size:0.78rem;">+1 Done</button>
        </div>
      </div>
    `;
  }).join('');
}

// Open New Venture Modal
export function openNewVentureModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'New Venture / Channel';
  document.getElementById('modal-body').innerHTML = `
    <input type="text" id="nv-title" placeholder="Title (e.g. Jaunpur ki Life)" />
    <textarea id="nv-desc" rows="2" placeholder="Short description..."></textarea>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <select id="nv-focus"><option value="High">High Focus</option><option value="Medium" selected>Medium Focus</option><option value="Low">Low Focus</option></select>
      <select id="nv-status"><option value="Active" selected>Active</option><option value="Hold">Hold</option><option value="Inactive">Inactive</option></select>
      <select id="nv-phase"><option value="Idea">Phase: Idea</option><option value="Building">Phase: Building</option><option value="Live" selected>Phase: Live</option><option value="Archived">Phase: Archived</option></select>
      <input type="number" id="nv-prio" placeholder="Priority Rank" value="1" />
      <select id="nv-freq"><option value="Daily" selected>Daily Target</option><option value="Weekly">Weekly Target</option></select>
      <input type="number" id="nv-target" placeholder="Target Count" value="5" />
    </div>
    <input type="text" id="nv-income" placeholder="Income Timeline (e.g. 30 Days)" />
    <input type="text" id="nv-monetize" placeholder="Monetization Pathway" />
    <button id="nv-save-btn" class="btn-primary">Create Page</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('nv-save-btn').onclick = async () => {
    const title = document.getElementById('nv-title').value.trim();
    if (!title) return alert('Title is required.');
    await supabase.from('hq_ventures').insert([{
      title,
      description: document.getElementById('nv-desc').value.trim(),
      focus_level: document.getElementById('nv-focus').value,
      status: document.getElementById('nv-status').value,
      phase: document.getElementById('nv-phase').value,
      priority_rank: parseInt(document.getElementById('nv-prio').value, 10) || 1,
      target_freq: document.getElementById('nv-freq').value,
      target_count: parseInt(document.getElementById('nv-target').value, 10) || 5,
      income_timeline: document.getElementById('nv-income').value.trim(),
      monetization_pathway: document.getElementById('nv-monetize').value.trim()
    }]);
    modal.classList.add('hidden');
    await loadHQData();
  };
}

// Full-Screen Notion Page View + Unique URL (?page=<id>)
export function openNotionWorkspace(id, pushUrl = true) {
  const v = AppState.ventures.find((item) => item.id === id);
  if (!v) return;
  currentOpenId = id;

  if (pushUrl) {
    const newUrl = `${window.location.pathname}?page=${encodeURIComponent(id)}`;
    window.history.pushState({ pageId: id }, '', newUrl);
  }

  document.getElementById('nd-title').value = v.title;
  document.getElementById('nd-desc').value = v.description || '';
  document.getElementById('nd-focus').value = v.focus_level;
  document.getElementById('nd-status').value = v.status;
  document.getElementById('nd-phase').value = v.phase;
  document.getElementById('nd-freq').value = v.target_freq;
  document.getElementById('nd-target').value = v.target_count;
  document.getElementById('nd-done').value = v.completed_count;
  document.getElementById('nd-prio').value = v.priority_rank;
  document.getElementById('nd-income').value = v.income_timeline || '';
  document.getElementById('nd-monetize').value = v.monetization_pathway || '';
  document.getElementById('nd-strategy').value = v.strategy_notes || '';
  document.getElementById('nd-scale').value = v.scalability_score || '';
  document.getElementById('nd-editor').innerHTML = v.rich_doc_html || '<p>Write open notes, links, SOPs, or decisions here...</p>';

  // Switch cleanly from HQ Grid to Full-Screen Notion Page
  document.getElementById('view-hq').classList.remove('active');
  document.getElementById('notion-full-page').classList.remove('hidden');
  document.getElementById('topbar-title').textContent = `HQ / ${v.title}`;
  window.scrollTo(0, 0);
}

export function closeNotionWorkspace(pushUrl = true) {
  currentOpenId = null;
  if (pushUrl) {
    window.history.pushState({}, '', window.location.pathname);
  }
  document.getElementById('notion-full-page').classList.add('hidden');
  document.getElementById('view-hq').classList.add('active');
  document.getElementById('topbar-title').textContent = 'HQ Overview';
}

// Browser Back Button Support
window.addEventListener('popstate', () => {
  const urlPageId = new URLSearchParams(window.location.search).get('page');
  if (urlPageId) {
    openNotionWorkspace(urlPageId, false);
  } else {
    closeNotionWorkspace(false);
  }
});

// Save Notion Workspace Changes
export async function saveNotionWorkspace() {
  if (!currentOpenId) return;
  if (!confirm('Save changes to this page?')) return;

  const payload = {
    title: document.getElementById('nd-title').value.trim(),
    description: document.getElementById('nd-desc').value.trim(),
    focus_level: document.getElementById('nd-focus').value,
    status: document.getElementById('nd-status').value,
    phase: document.getElementById('nd-phase').value,
    target_freq: document.getElementById('nd-freq').value,
    target_count: parseInt(document.getElementById('nd-target').value, 10) || 0,
    completed_count: parseInt(document.getElementById('nd-done').value, 10) || 0,
    priority_rank: parseInt(document.getElementById('nd-prio').value, 10) || 1,
    income_timeline: document.getElementById('nd-income').value.trim(),
    monetization_pathway: document.getElementById('nd-monetize').value.trim(),
    strategy_notes: document.getElementById('nd-strategy').value.trim(),
    scalability_score: document.getElementById('nd-scale').value.trim(),
    rich_doc_html: document.getElementById('nd-editor').innerHTML,
    updated_at: new Date().toISOString()
  };

  await supabase.from('hq_ventures').update(payload).eq('id', currentOpenId);
  await loadHQData();
  alert('Saved!');
}

// PIN-Protected Delete Modal (Requires Supabase Cloud PIN)
function openPinDeleteGuard() {
  if (!currentOpenId) return;
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Confirm Delete with PIN';
  document.getElementById('modal-body').innerHTML = `
    <p class="muted">Enter your 4-digit Security PIN to permanently delete this page.</p>
    <input type="password" id="del-pin-verify" maxlength="4" inputmode="numeric" placeholder="••••" class="pin-input" />
    <button id="confirm-pin-delete-btn" class="btn-danger" style="padding:10px;font-weight:600;">Verify PIN & Delete</button>
  `;
  modal.classList.remove('hidden');
  document.getElementById('del-pin-verify').focus();

  document.getElementById('confirm-pin-delete-btn').onclick = async () => {
    const entered = document.getElementById('del-pin-verify').value.trim();
    if (!AppState.cloudPin || entered !== AppState.cloudPin) {
      alert('Incorrect PIN! Deletion blocked.');
      return;
    }
    await supabase.from('hq_ventures').delete().eq('id', currentOpenId);
    modal.classList.add('hidden');
    closeNotionWorkspace(true);
    await loadHQData();
  };
}

// Click Listeners
document.addEventListener('click', async (e) => {
  if (e.target.id === 'open-new-venture-btn') openNewVentureModal();
  if (e.target.id === 'nd-save-btn') await saveNotionWorkspace();
  if (e.target.id === 'nd-close-btn') closeNotionWorkspace(true);
  if (e.target.id === 'nd-delete-btn') openPinDeleteGuard();

  if (e.target.classList.contains('inc-target-btn')) {
    e.stopPropagation();
    const id = e.target.dataset.id;
    const item = AppState.ventures.find((v) => v.id === id);
    if (!item) return;
    await supabase.from('hq_ventures').update({ completed_count: (item.completed_count || 0) + 1 }).eq('id', id);
    await loadHQData();
    return;
  }

  const card = e.target.closest('.hq-card');
  if (card) openNotionWorkspace(card.dataset.id, true);
});

document.getElementById('hq-status-filter')?.addEventListener('change', renderHQ);
