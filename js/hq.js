import { supabase, AppState, escapeHTML } from './config.js';

let currentOpenId = null;
let autoSaveTimer = null;
let isDirty = false;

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
    grid.innerHTML = `<div class="empty-box" style="grid-column:1/-1">No ventures here. Click "+ New" to create one.</div>`;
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
          ${escapeHTML(v.description || 'Open dedicated page...')}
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

// Gather current form & editor payload
function collectWorkspacePayload() {
  return {
    title: document.getElementById('nd-title').value.trim() || 'Untitled',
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
}

function setSyncBadge(text, color = 'var(--muted)') {
  const badge = document.getElementById('sync-status-badge');
  if (badge) {
    badge.textContent = text;
    badge.style.color = color;
  }
}

// Instant Local Backup + 1.5s Debounced Cloud Sync
function triggerAutoSync() {
  if (!currentOpenId) return;
  isDirty = true;
  const payload = collectWorkspacePayload();

  // 1. Instant Local Save (0ms)
  localStorage.setItem(`mytrixo_draft_${currentOpenId}`, JSON.stringify(payload));
  setSyncBadge('Saving...', 'var(--amber)');

  // 2. Debounced Cloud Save to Supabase (1.5s after typing stops)
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => flushCloudSync(), 1500);
}

async function flushCloudSync() {
  if (!currentOpenId) return;
  clearTimeout(autoSaveTimer);
  const payload = collectWorkspacePayload();

  const { error } = await supabase
    .from('hq_ventures')
    .update(payload)
    .eq('id', currentOpenId);

  if (error) {
    setSyncBadge('Sync failed (Saved locally)', 'var(--red)');
    console.error('Supabase sync error:', error.message);
    return;
  }

  isDirty = false;
  localStorage.removeItem(`mytrixo_draft_${currentOpenId}`);
  const idx = AppState.ventures.findIndex((v) => v.id === currentOpenId);
  if (idx !== -1) AppState.ventures[idx] = { ...AppState.ventures[idx], ...payload };
  setSyncBadge('✓ Synced', 'var(--green)');
}

// Open Dedicated Full-Screen Notion Page (Hides Sidebar for Focus)
export function openNotionWorkspace(id, pushUrl = true) {
  const v = AppState.ventures.find((item) => item.id === id);
  if (!v) return;
  currentOpenId = id;
  isDirty = false;

  if (pushUrl) {
    const newUrl = `${window.location.pathname}?page=${encodeURIComponent(id)}`;
    window.history.pushState({ pageId: id }, '', newUrl);
  }

  // Recover newer local draft if offline/un-synced changes existed
  let activeData = v;
  const localRaw = localStorage.getItem(`mytrixo_draft_${id}`);
  if (localRaw) {
    try {
      const parsed = JSON.parse(localRaw);
      if (parsed.updated_at && (!v.updated_at || parsed.updated_at > v.updated_at)) {
        activeData = { ...v, ...parsed };
      }
    } catch (_) {}
  }

  document.getElementById('nd-title').value = activeData.title || '';
  document.getElementById('nd-desc').value = activeData.description || '';
  document.getElementById('nd-focus').value = activeData.focus_level || 'Medium';
  document.getElementById('nd-status').value = activeData.status || 'Active';
  document.getElementById('nd-phase').value = activeData.phase || 'Live';
  document.getElementById('nd-freq').value = activeData.target_freq || 'Daily';
  document.getElementById('nd-target').value = activeData.target_count ?? 5;
  document.getElementById('nd-done').value = activeData.completed_count ?? 0;
  document.getElementById('nd-prio').value = activeData.priority_rank ?? 1;
  document.getElementById('nd-income').value = activeData.income_timeline || '';
  document.getElementById('nd-monetize').value = activeData.monetization_pathway || '';
  document.getElementById('nd-strategy').value = activeData.strategy_notes || '';
  document.getElementById('nd-scale').value = activeData.scalability_score || '';
  document.getElementById('nd-editor').innerHTML = activeData.rich_doc_html || '';

  // Hide Sidebar & Topbar for Full Dedicated Notion Canvas
  document.body.classList.add('dedicated-page-mode');
  document.getElementById('view-hq').classList.remove('active');
  document.getElementById('notion-full-page').classList.remove('hidden');
  setSyncBadge('✓ Synced', 'var(--green)');
  window.scrollTo(0, 0);

  if (localRaw) flushCloudSync();
}

export async function closeNotionWorkspace(pushUrl = true) {
  if (isDirty) {
    await flushCloudSync();
  }
  currentOpenId = null;
  if (pushUrl) {
    window.history.pushState({}, '', window.location.pathname);
  }
  document.body.classList.remove('dedicated-page-mode');
  document.getElementById('notion-full-page').classList.add('hidden');
  document.getElementById('view-hq').classList.add('active');
  renderHQ();
}

// Attach Auto-Save Listeners to All Fields inside Dedicated Page
function bindAutoSaveListeners() {
  const fieldIds = [
    'nd-title', 'nd-desc', 'nd-status', 'nd-phase', 'nd-focus',
    'nd-prio', 'nd-freq', 'nd-target', 'nd-done', 'nd-income',
    'nd-monetize', 'nd-strategy', 'nd-scale'
  ];
  fieldIds.forEach((fid) => {
    const el = document.getElementById(fid);
    if (el) {
      el.addEventListener('input', triggerAutoSync);
      el.addEventListener('change', triggerAutoSync);
    }
  });
  const editor = document.getElementById('nd-editor');
  if (editor) {
    editor.addEventListener('input', triggerAutoSync);
  }
}
bindAutoSaveListeners();

// New Venture Modal
export function openNewVentureModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'New Page / Channel';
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
    <button id="nv-save-btn" class="btn-primary">Create & Open</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('nv-save-btn').onclick = async () => {
    const title = document.getElementById('nv-title').value.trim();
    if (!title) return alert('Title is required.');
    const { data } = await supabase.from('hq_ventures').insert([{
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
    }]).select().single();

    modal.classList.add('hidden');
    await loadHQData();
    if (data?.id) openNotionWorkspace(data.id, true);
  };
}

// PIN-Protected Delete Modal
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
    localStorage.removeItem(`mytrixo_draft_${currentOpenId}`);
    modal.classList.add('hidden');
    isDirty = false;
    await closeNotionWorkspace(true);
    await loadHQData();
  };
}

window.addEventListener('popstate', () => {
  const urlPageId = new URLSearchParams(window.location.search).get('page');
  if (urlPageId) openNotionWorkspace(urlPageId, false);
  else closeNotionWorkspace(false);
});

document.addEventListener('click', async (e) => {
  if (e.target.id === 'open-new-venture-btn') openNewVentureModal();
  if (e.target.id === 'nd-save-btn') await flushCloudSync();
  if (e.target.id === 'nd-close-btn') await closeNotionWorkspace(true);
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
