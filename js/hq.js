import { supabase, AppState, syncWorkspace, escapeHTML } from './config.js';

let currentOpenId = null;
let autoSaveTimer = null;
let isDirty = false;

// Clean max 15-char URL slug generator
function makeCleanSlug(title = '') {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 15)
    .replace(/-+$/, '');
  return base || ('pg-' + Math.random().toString(36).slice(2, 8));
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

  const kpiActive = document.getElementById('kpi-active-count');
  const kpiDaily = document.getElementById('kpi-daily-target');
  const kpiWeekly = document.getElementById('kpi-weekly-target');

  if (kpiActive) kpiActive.textContent = activeItems.length;
  if (kpiDaily) kpiDaily.textContent = `${dailyDone}/${dailyTotal}`;
  if (kpiWeekly) kpiWeekly.textContent = `${weeklyDone}/${weeklyTotal}`;

  const visible = AppState.ventures.filter((v) =>
    filterStatus === 'ALL' ? true : v.status === filterStatus
  );

  if (!visible.length) {
    grid.innerHTML = `<div class="empty-box" style="grid-column:1/-1">No channels in this view. Click "+ New Channel" to create one.</div>`;
    return;
  }

  grid.innerHTML = visible.map((v) => {
    const pct = v.target_count > 0 ? Math.min(100, Math.round((v.completed_count / v.target_count) * 100)) : 0;
    const statusColor = v.status === 'Active' ? '#0f766e' : v.status === 'Hold' ? '#d97706' : '#64748b';
    return `
      <div class="card page-card hq-card" data-id="${v.id}" style="cursor:pointer;">
        <div class="row">
          <span class="tag">#${v.priority_rank} • ${escapeHTML(v.phase)}</span>
          <span class="tag" style="color:${statusColor};border-color:${statusColor}44;">${escapeHTML(v.status)}</span>
        </div>
        <div style="font-weight:700;font-size:0.98rem;color:#0f172a;margin-top:2px;">${escapeHTML(v.title)}</div>
        <div class="muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
          ${escapeHTML(v.description || 'Open dedicated workspace...')}
        </div>
        <div class="row" style="margin-top:4px;font-size:0.78rem;">
          <span class="muted">Focus: <strong style="color:#0f172a">${escapeHTML(v.focus_level)}</strong></span>
          <span style="font-weight:700;color:#0f172a;">${v.completed_count}/${v.target_count} (${v.target_freq})</span>
        </div>
        <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
        <div class="row" style="margin-top:6px;">
          <span class="muted" style="font-size:0.75rem;">${v.income_timeline ? `⏱ ${escapeHTML(v.income_timeline)}` : 'Open Page →'}</span>
          <button class="btn-secondary inc-target-btn" data-id="${v.id}" style="padding:4px 11px;font-size:0.76rem;">+1 Done</button>
        </div>
      </div>
    `;
  }).join('');

  if (currentOpenId) renderLinkedViews(currentOpenId);
}

// Render Relational Linked Databases inside Dedicated Channel Page
function renderLinkedViews(ventureId) {
  const modelsBox = document.getElementById('nd-linked-models');
  const pipeBox = document.getElementById('nd-linked-pipeline');
  if (!modelsBox || !pipeBox) return;

  const linkedModels = AppState.models.filter((m) => m.venture_id === ventureId);
  modelsBox.innerHTML = linkedModels.length
    ? linkedModels.map((m) => `
      <div class="card row">
        <div>
          <div style="font-weight:600;font-size:0.86rem;color:#0f172a;">${escapeHTML(m.model_name)}</div>
          <div class="muted">${escapeHTML(m.format)}</div>
        </div>
        <button class="btn-secondary copy-prompt-btn" data-id="${m.id}">Copy Prompt</button>
      </div>
    `).join('')
    : `<div class="empty-box">No models linked yet.</div>`;

  const linkedPipe = AppState.pipeline.filter((p) => p.venture_id === ventureId).slice(0, 8);
  pipeBox.innerHTML = linkedPipe.length
    ? linkedPipe.map((p) => `
      <div class="card row">
        <div>
          <div style="font-weight:500;font-size:0.86rem;color:#0f172a;">${escapeHTML(p.topic)}</div>
          <div class="muted">${escapeHTML(p.format)} • ${escapeHTML(p.stage)}</div>
        </div>
        <span class="tag">${escapeHTML(p.stage)}</span>
      </div>
    `).join('')
    : `<div class="empty-box">No content linked yet.</div>`;
}

function collectWorkspacePayload() {
  const title = document.getElementById('nd-title').value.trim() || 'Untitled';
  return {
    title,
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

function setSyncBadge(text, color = '#d1fae5') {
  const badge = document.getElementById('sync-status-badge');
  if (badge) {
    badge.textContent = text;
    badge.style.color = color;
  }
}

function triggerAutoSync() {
  if (!currentOpenId) return;
  isDirty = true;
  localStorage.setItem(`mytrixo_draft_${currentOpenId}`, JSON.stringify(collectWorkspacePayload()));
  setSyncBadge('Saving...', '#fde047');
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => flushCloudSync(), 1400);
}

async function flushCloudSync() {
  if (!currentOpenId) return;
  clearTimeout(autoSaveTimer);
  const payload = collectWorkspacePayload();

  const { error } = await supabase.from('hq_ventures').update(payload).eq('id', currentOpenId);
  if (error) {
    setSyncBadge('Saved Locally', '#fecaca');
    return;
  }

  isDirty = false;
  localStorage.removeItem(`mytrixo_draft_${currentOpenId}`);
  const idx = AppState.ventures.findIndex((v) => v.id === currentOpenId);
  if (idx !== -1) AppState.ventures[idx] = { ...AppState.ventures[idx], ...payload };
  const crumb = document.getElementById('nd-header-crumb');
  if (crumb) crumb.textContent = payload.title;
  setSyncBadge('✓ Synced', '#d1fae5');
}

export function openNotionWorkspace(idOrSlug, pushUrl = true) {
  const v = AppState.ventures.find((item) => item.id === idOrSlug || item.slug === idOrSlug);
  if (!v) return;
  currentOpenId = v.id;
  isDirty = false;

  const cleanSlug = v.slug || makeCleanSlug(v.title);
  if (pushUrl) {
    const targetPath = `/hq/${cleanSlug}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ path: targetPath }, '', targetPath);
    }
  }

  let activeData = v;
  const localRaw = localStorage.getItem(`mytrixo_draft_${v.id}`);
  if (localRaw) {
    try {
      const parsed = JSON.parse(localRaw);
      if (parsed.updated_at && (!v.updated_at || parsed.updated_at > v.updated_at)) {
        activeData = { ...v, ...parsed };
      }
    } catch (_) {}
  }

  const crumb = document.getElementById('nd-header-crumb');
  if (crumb) crumb.textContent = activeData.title || 'Channel Workspace';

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

  renderLinkedViews(v.id);
  document.body.classList.add('dedicated-page-mode');
  document.querySelectorAll('.view').forEach((sec) => sec.classList.remove('active'));
  document.getElementById('notion-full-page').classList.remove('hidden');
  setSyncBadge('✓ Synced', '#d1fae5');
  window.scrollTo(0, 0);

  if (localRaw) flushCloudSync();
}

export async function closeNotionWorkspace(pushUrl = true) {
  if (isDirty) await flushCloudSync();
  currentOpenId = null;
  if (pushUrl && window.location.pathname !== '/hq') {
    window.history.pushState({ path: '/hq' }, '', '/hq');
  }
  document.body.classList.remove('dedicated-page-mode');
  document.getElementById('notion-full-page').classList.add('hidden');
  document.getElementById('view-hq').classList.add('active');
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.route === '/hq');
  });
  renderHQ();
}

// Auto-Save Listeners
[
  'nd-title', 'nd-desc', 'nd-status', 'nd-phase', 'nd-focus',
  'nd-prio', 'nd-freq', 'nd-target', 'nd-done', 'nd-income',
  'nd-monetize', 'nd-strategy', 'nd-scale'
].forEach((fid) => {
  const el = document.getElementById(fid);
  if (el) {
    el.addEventListener('input', triggerAutoSync);
    el.addEventListener('change', triggerAutoSync);
  }
});
document.getElementById('nd-editor')?.addEventListener('input', triggerAutoSync);

export function openNewVentureModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'New Channel / Venture';
  document.getElementById('modal-body').innerHTML = `
    <input type="text" id="nv-title" placeholder="Channel Name (e.g. Jaunpur ki Life)" />
    <textarea id="nv-desc" rows="2" placeholder="Core objective..."></textarea>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <select id="nv-focus"><option value="High">High Focus</option><option value="Medium" selected>Medium Focus</option><option value="Low">Low Focus</option></select>
      <select id="nv-status"><option value="Active" selected>Active</option><option value="Hold">Hold</option><option value="Inactive">Inactive</option></select>
      <select id="nv-phase"><option value="Idea">Phase: Idea</option><option value="Building">Phase: Building</option><option value="Live" selected>Phase: Live</option><option value="Archived">Phase: Archived</option></select>
      <input type="number" id="nv-prio" placeholder="Priority Rank" value="1" />
      <select id="nv-freq"><option value="Daily" selected>Daily Target</option><option value="Weekly">Weekly Target</option></select>
      <input type="number" id="nv-target" placeholder="Target Count" value="5" />
    </div>
    <input type="text" id="nv-income" placeholder="Milestone / Timeline (e.g. 30 Days)" />
    <input type="text" id="nv-monetize" placeholder="Growth Pathway (e.g. Organic Reels, Leads)" />
    <button id="nv-save-btn" class="btn-primary">Create & Open</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('nv-save-btn').onclick = async () => {
    const title = document.getElementById('nv-title').value.trim();
    if (!title) return alert('Title is required.');

    let slug = makeCleanSlug(title);
    if (AppState.ventures.some((v) => v.slug === slug)) {
      slug = (slug.slice(0, 11) + '-' + Math.random().toString(36).slice(2, 5)).slice(0, 15);
    }

    const { data, error } = await supabase.from('hq_ventures').insert([{
      title,
      slug,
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

    if (error) return alert(error.message);

    modal.classList.add('hidden');
    await syncWorkspace();
    if (data?.id) openNotionWorkspace(data.id, true);
  };
}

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
    await syncWorkspace();
  };
}

window.addEventListener('mytrixo:open-slug', (e) => {
  const { slug, pushUrl } = e.detail || {};
  if (slug) openNotionWorkspace(slug, pushUrl);
});

document.addEventListener('click', async (e) => {
  if (e.target.closest('#open-new-venture-btn')) openNewVentureModal();
  if (e.target.closest('#nd-save-btn')) await flushCloudSync();
  if (e.target.closest('#nd-close-btn')) await closeNotionWorkspace(true);
  if (e.target.closest('#nd-delete-btn')) openPinDeleteGuard();

  const incBtn = e.target.closest('.inc-target-btn');
  if (incBtn) {
    e.stopPropagation();
    const id = incBtn.dataset.id;
    const item = AppState.ventures.find((v) => v.id === id);
    if (!item) return;
    await supabase.from('hq_ventures').update({ completed_count: (item.completed_count || 0) + 1 }).eq('id', id);
    await syncWorkspace();
    return;
  }

  const card = e.target.closest('.hq-card');
  if (card) openNotionWorkspace(card.dataset.id, true);
});

document.getElementById('hq-status-filter')?.addEventListener('change', renderHQ);

window.addEventListener('mytrixo:synced', () => {
  renderHQ();
  const slugMatch = window.location.pathname.match(/^\/hq\/([a-zA-Z0-9_-]{1,15})\/?$/);
  if (slugMatch && !currentOpenId) {
    openNotionWorkspace(slugMatch[1], false);
  }
});
