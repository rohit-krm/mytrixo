import { supabase, AppState, todayISO, escapeHTML } from './config.js';
import { refreshAllData } from './app.js';

function renderVaultAndCreate() {
  const vaultList = document.getElementById('vault-list');
  const prodList = document.getElementById('production-list');

  const activeVault = AppState.vault.filter((v) => v.status !== 'Used');
  vaultList.innerHTML = activeVault.length
    ? activeVault.map((v) => `
      <div class="card row">
        <div>
          <div style="font-weight:500;font-size:0.9rem;">${escapeHTML(v.raw_idea)}</div>
          <div class="muted" style="margin-top:4px;">${escapeHTML(v.niche_tag || 'General')} • ${v.energy_required} ${v.monetization_angle ? `• ${escapeHTML(v.monetization_angle)}` : ''}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn-secondary send-to-prod-btn" data-id="${v.id}">Create</button>
          <button class="btn-danger del-idea-btn" data-id="${v.id}">✕</button>
        </div>
      </div>
    `).join('')
    : `<div class="empty-box">No ideas yet. Click "+ Add Idea".</div>`;

  const todaysPosts = AppState.production.filter((p) => p.work_date === todayISO());
  prodList.innerHTML = todaysPosts.length
    ? todaysPosts.map((item) => {
      const page = AppState.pages.find((pg) => pg.id === item.page_id);
      const cp = item.cross_post_status || { FB: false, IG: false, YT: false };
      const done = item.stage === 'Published';
      return `
        <div class="card stack" style="gap:10px;">
          <div class="row">
            <span class="tag">${escapeHTML(page ? page.page_name : 'Channel')} • ${item.format}</span>
            <span class="tag" style="color:${done ? 'var(--green)' : 'var(--amber)'}">${item.stage}</span>
          </div>
          <div style="font-weight:600;font-size:0.95rem;">${escapeHTML(item.content_title)}</div>
          <div class="row" style="font-size:0.82rem;">
            <div style="display:flex;gap:12px;">
              <label><input type="checkbox" class="cp-toggle" data-id="${item.id}" data-plat="FB" ${cp.FB ? 'checked' : ''} style="width:auto"> FB</label>
              <label><input type="checkbox" class="cp-toggle" data-id="${item.id}" data-plat="IG" ${cp.IG ? 'checked' : ''} style="width:auto"> IG</label>
              <label><input type="checkbox" class="cp-toggle" data-id="${item.id}" data-plat="YT" ${cp.YT ? 'checked' : ''} style="width:auto"> YT</label>
            </div>
            <label style="color:#60a5fa;"><input type="checkbox" class="chk-toggle" data-id="${item.id}" ${item.checklist_completed ? 'checked' : ''} style="width:auto"> SOP Checked</label>
          </div>
          <div class="row">
            <button class="btn-primary pub-btn" data-id="${item.id}" ${!item.checklist_completed || done ? 'disabled style="opacity:0.45"' : ''}>
              ${done ? 'Published' : 'Publish'}
            </button>
            <button class="btn-danger del-prod-btn" data-id="${item.id}">Delete</button>
          </div>
        </div>
      `;
    }).join('')
    : `<div class="empty-box">No posts scheduled today.</div>`;
}

// Add Idea Modal
document.getElementById('open-add-idea-btn').addEventListener('click', () => {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Add Idea';
  document.getElementById('modal-body').innerHTML = `
    <textarea id="m-idea-text" rows="3" placeholder="Idea or hook..."></textarea>
    <input type="text" id="m-idea-tag" placeholder="Tag / Page" />
    <select id="m-idea-energy"><option value="High">High Energy</option><option value="Medium" selected>Medium Energy</option><option value="Low">Low Energy</option></select>
    <input type="text" id="m-idea-money" placeholder="Monetization angle (optional)" />
    <button id="m-save-idea" class="btn-primary">Save Idea</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('m-save-idea').onclick = async () => {
    const raw_idea = document.getElementById('m-idea-text').value.trim();
    if (!raw_idea) return;
    await supabase.from('inspiration_vault').insert([{
      raw_idea,
      niche_tag: document.getElementById('m-idea-tag').value.trim(),
      energy_required: document.getElementById('m-idea-energy').value,
      monetization_angle: document.getElementById('m-idea-money').value.trim()
    }]);
    modal.classList.add('hidden');
    await refreshAllData();
  };
});

// Add Production Post Modal
function openNewPostModal(prefillTitle = '', ideaId = null) {
  if (!AppState.pages.length) return alert('Add a channel in Boss tab first.');
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Schedule Post';
  const options = AppState.pages.map((p) => `<option value="${p.id}">${escapeHTML(p.page_name)}</option>`).join('');
  document.getElementById('modal-body').innerHTML = `
    <select id="m-prod-page">${options}</select>
    <input type="text" id="m-prod-title" placeholder="Topic title" value="${escapeHTML(prefillTitle)}" />
    <select id="m-prod-fmt"><option value="Reel">Reel</option><option value="Short">YT Short</option><option value="Long_Video">Long Video</option><option value="Post">Post</option></select>
    <div id="m-sop-hint" class="muted" style="background:var(--elevated);padding:8px;border-radius:8px;"></div>
    <button id="m-save-prod" class="btn-primary">Add to Board</button>
  `;
  modal.classList.remove('hidden');

  const updateHint = () => {
    const sop = AppState.sops.find((s) => s.page_id === document.getElementById('m-prod-page').value);
    document.getElementById('m-sop-hint').textContent = sop?.sop_rules ? `SOP: ${sop.sop_rules}` : 'No SOP set for this channel.';
  };
  updateHint();
  document.getElementById('m-prod-page').onchange = updateHint;

  document.getElementById('m-save-prod').onclick = async () => {
    const content_title = document.getElementById('m-prod-title').value.trim();
    if (!content_title) return;
    await supabase.from('daily_production_board').insert([{
      work_date: todayISO(),
      page_id: document.getElementById('m-prod-page').value,
      idea_id: ideaId,
      content_title,
      format: document.getElementById('m-prod-fmt').value
    }]);
    if (ideaId) await supabase.from('inspiration_vault').update({ status: 'In_Production' }).eq('id', ideaId);
    modal.classList.add('hidden');
    await refreshAllData();
  };
}

document.getElementById('open-add-prod-btn').addEventListener('click', () => openNewPostModal());

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('send-to-prod-btn')) {
    const idea = AppState.vault.find((v) => v.id === e.target.dataset.id);
    if (idea) openNewPostModal(idea.raw_idea, idea.id);
  }
  if (e.target.classList.contains('del-idea-btn')) {
    if (!confirm('Delete this idea?')) return;
    await supabase.from('inspiration_vault').delete().eq('id', e.target.dataset.id);
    await refreshAllData();
  }
  if (e.target.classList.contains('del-prod-btn')) {
    if (!confirm('Remove this post from board?')) return;
    await supabase.from('daily_production_board').delete().eq('id', e.target.dataset.id);
    await refreshAllData();
  }
  if (e.target.classList.contains('pub-btn')) {
    if (!confirm('Confirm mark as Published?')) return;
    const id = e.target.dataset.id;
    const post = AppState.production.find((p) => p.id === id);
    await supabase.from('daily_production_board').update({ stage: 'Published' }).eq('id', id);
    if (post?.idea_id) await supabase.from('inspiration_vault').update({ status: 'Used' }).eq('id', post.idea_id);
    await refreshAllData();
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.classList.contains('chk-toggle')) {
    await supabase.from('daily_production_board').update({ checklist_completed: e.target.checked }).eq('id', e.target.dataset.id);
    await refreshAllData();
  }
  if (e.target.classList.contains('cp-toggle')) {
    const item = AppState.production.find((p) => p.id === e.target.dataset.id);
    const updated = { ...(item.cross_post_status || {}), [e.target.dataset.plat]: e.target.checked };
    await supabase.from('daily_production_board').update({ cross_post_status: updated }).eq('id', e.target.dataset.id);
    await refreshAllData();
  }
});

window.addEventListener('mytrixo:data-updated', renderVaultAndCreate);import { supabase, AppState, todayISO, escapeHTML } from './config.js';
import { refreshAllData } from './app.js';

let selectedIdeaId = null;

// Save New Idea to Inspiration Vault
document.getElementById('save-vault-btn').addEventListener('click', async () => {
  const raw_idea = document.getElementById('vault-idea-input').value.trim();
  const niche_tag = document.getElementById('vault-niche-input').value.trim();
  const energy_required = document.getElementById('vault-energy-input').value;
  const monetization_angle = document.getElementById('vault-money-input').value.trim();

  if (!raw_idea) return;
  await supabase.from('inspiration_vault').insert([{
    raw_idea, niche_tag, energy_required, monetization_angle, status: 'Inbox'
  }]);

  document.getElementById('vault-idea-input').value = '';
  document.getElementById('vault-money-input').value = '';
  await refreshAllData();
});

// Render Vault & Production Board
function renderVaultAndCreate() {
  const vaultList = document.getElementById('vault-list');
  const vaultBadge = document.getElementById('vault-count-badge');
  const pageSelect = document.getElementById('prod-page-select');
  const prodList = document.getElementById('production-list');

  // Populate Page Dropdown
  pageSelect.innerHTML = AppState.pages.length
    ? AppState.pages.map((p) => `<option value="${p.id}">${escapeHTML(p.page_name)} (${p.platform})</option>`).join('')
    : `<option value="">Add a Page in Boss Tab First</option>`;

  updateSopPreview();

  const activeVault = AppState.vault.filter((v) => v.status !== 'Used');
  vaultBadge.textContent = `${activeVault.length} Ideas`;

  vaultList.innerHTML = activeVault.length
    ? activeVault.map((v) => `
      <div class="card row-between">
        <div>
          <div style="font-weight:600;font-size:0.92rem;">${escapeHTML(v.raw_idea)}</div>
          <div class="muted mt-10">${escapeHTML(v.niche_tag || 'General')} • ${v.energy_required} • ${escapeHTML(v.monetization_angle || '')}</div>
        </div>
        <button class="btn-small send-to-prod-btn" data-id="${v.id}">Move to Create</button>
      </div>
    `).join('')
    : `<div class="card muted">Vault is clean! Add ideas from Notion or quick notes above.</div>`;

  // Render Today's Production Board
  const today = todayISO();
  const items = AppState.production.filter((p) => p.work_date === today);

  prodList.innerHTML = items.length
    ? items.map((item) => {
      const page = AppState.pages.find((pg) => pg.id === item.page_id);
      const cp = item.cross_post_status || { FB: false, IG: false, YT: false };
      const isPublished = item.stage === 'Published';
      return `
        <div class="card">
          <div class="row-between">
            <span class="pill">${escapeHTML(page ? page.page_name : 'Page')} • ${item.format}</span>
            <span class="pill" style="color:${isPublished ? 'var(--success)' : 'var(--warning)'}">${item.stage}</span>
          </div>
          <div style="font-weight:600;margin-top:8px;">${escapeHTML(item.content_title)}</div>

          <!-- Cross-Post Checkboxes (1 Effort -> 3 Platforms) -->
          <div class="row-actions" style="flex-wrap:wrap;align-items:center;font-size:0.82rem;">
            <label><input type="checkbox" class="cp-toggle" data-id="${item.id}" data-plat="FB" ${cp.FB ? 'checked' : ''} style="width:auto;"> FB</label>
            <label><input type="checkbox" class="cp-toggle" data-id="${item.id}" data-plat="IG" ${cp.IG ? 'checked' : ''} style="width:auto;"> IG</label>
            <label><input type="checkbox" class="cp-toggle" data-id="${item.id}" data-plat="YT" ${cp.YT ? 'checked' : ''} style="width:auto;"> YT</label>
            <label style="margin-left:auto;color:var(--primary);">
              <input type="checkbox" class="chk-verify-toggle" data-id="${item.id}" ${item.checklist_completed ? 'checked' : ''} style="width:auto;"> SOP Checklist OK
            </label>
          </div>

          <div class="row-actions">
            <button class="btn-primary publish-btn" data-id="${item.id}" ${!item.checklist_completed || isPublished ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
              ${isPublished ? '✓ Published' : 'Mark Published'}
            </button>
          </div>
        </div>
      `;
    }).join('')
    : `<div class="card muted">No content queued for today yet. Start above!</div>`;
}

// Show Selected Page's SOP & Checklist inside Create Tab
function updateSopPreview() {
  const pageId = document.getElementById('prod-page-select').value;
  const box = document.getElementById('active-sop-preview');
  const sop = AppState.sops.find((s) => s.page_id === pageId);

  if (!sop || (!sop.sop_rules && !(sop.checklist_items || []).length)) {
    box.classList.add('hidden');
    return;
  }
  const checks = Array.isArray(sop.checklist_items) ? sop.checklist_items.join(' • ') : '';
  box.innerHTML = `
    <strong>📋 Page SOP:</strong> ${escapeHTML(sop.sop_rules || 'No rules set')}<br/>
    ${checks ? `<div class="mt-10"><strong>✅ Mandatory Checklist:</strong> ${escapeHTML(checks)}</div>` : ''}
  `;
  box.classList.remove('hidden');
}

document.getElementById('prod-page-select').addEventListener('change', updateSopPreview);

// Add Item to Today's Production Board
document.getElementById('save-prod-btn').addEventListener('click', async () => {
  const page_id = document.getElementById('prod-page-select').value;
  const content_title = document.getElementById('prod-title-input').value.trim();
  const format = document.getElementById('prod-format-select').value;
  const stage = document.getElementById('prod-stage-select').value;

  if (!page_id || !content_title) return;
  await supabase.from('daily_production_board').insert([{
    work_date: todayISO(),
    page_id,
    idea_id: selectedIdeaId,
    content_title,
    format,
    stage,
    checklist_completed: stage === 'Checklist_Verified' || stage === 'Published'
  }]);

  if (selectedIdeaId) {
    await supabase.from('inspiration_vault').update({ status: 'In_Production' }).eq('id', selectedIdeaId);
    selectedIdeaId = null;
  }

  document.getElementById('prod-title-input').value = '';
  await refreshAllData();
});

// Delegated Clicks (Move Idea -> Create, Cross-Post, Checklist Verify, Publish)
document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('send-to-prod-btn')) {
    const idea = AppState.vault.find((v) => v.id === e.target.dataset.id);
    if (!idea) return;
    selectedIdeaId = idea.id;
    document.getElementById('prod-title-input').value = idea.raw_idea;
    document.querySelector('.nav-item[data-target="tab-create"]').click();
  }

  if (e.target.classList.contains('publish-btn')) {
    const id = e.target.dataset.id;
    const post = AppState.production.find((p) => p.id === id);
    await supabase.from('daily_production_board').update({ stage: 'Published' }).eq('id', id);
    if (post && post.idea_id) {
      await supabase.from('inspiration_vault').update({ status: 'Used' }).eq('id', post.idea_id);
    }
    await refreshAllData();
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.classList.contains('chk-verify-toggle')) {
    await supabase.from('daily_production_board')
      .update({ checklist_completed: e.target.checked })
      .eq('id', e.target.dataset.id);
    await refreshAllData();
  }

  if (e.target.classList.contains('cp-toggle')) {
    const id = e.target.dataset.id;
    const plat = e.target.dataset.plat;
    const item = AppState.production.find((p) => p.id === id);
    const updated = { ...(item.cross_post_status || {}), [plat]: e.target.checked };
    await supabase.from('daily_production_board').update({ cross_post_status: updated }).eq('id', id);
    await refreshAllData();
  }
});

window.addEventListener('mytrixo:data-updated', renderVaultAndCreate);
