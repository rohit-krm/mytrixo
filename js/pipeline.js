import { supabase, AppState, syncWorkspace, escapeHTML } from './config.js';

function populateVentureFilter() {
  const sel = document.getElementById('insp-venture-filter');
  if (!sel) return;
  const current = sel.value || 'ALL';
  sel.innerHTML = `<option value="ALL">All Channels</option>` +
    AppState.ventures.map((v) => `<option value="${v.id}">${escapeHTML(v.title)}</option>`).join('');
  sel.value = current;
}

export function renderPipeline() {
  populateVentureFilter();

  // 1. Pillar 2: Inspiration Inbox
  const inspList = document.getElementById('inspiration-list');
  const vFilter = document.getElementById('insp-venture-filter')?.value || 'ALL';
  const inboxItems = AppState.pipeline.filter((p) =>
    p.stage === 'Inbox' && (vFilter === 'ALL' || p.venture_id === vFilter)
  );

  inspList.innerHTML = inboxItems.length
    ? inboxItems.map((item) => {
      const venture = AppState.ventures.find((v) => v.id === item.venture_id);
      return `
        <div class="card row">
          <div>
            <div style="font-weight:600;font-size:0.92rem;color:#0f172a;">${escapeHTML(item.topic)}</div>
            <div class="muted" style="margin-top:3px;">
              ${escapeHTML(venture ? venture.title : 'Unassigned')} • ${escapeHTML(item.format)} • ${item.energy_level} Energy
              ${item.source_link ? `• <a href="${escapeHTML(item.source_link)}" target="_blank" style="color:#0f766e;font-weight:600;">Ref ↗</a>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;shrink-0;">
            <button class="btn-primary approve-idea-btn" data-id="${item.id}">Approve</button>
            <button class="btn-danger skip-idea-btn" data-id="${item.id}">Skip</button>
          </div>
        </div>
      `;
    }).join('')
    : `<div class="empty-box">Inspiration inbox clean! Click "+ Capture" to save a quick idea or link.</div>`;

  // 2. Pillar 3: Execution Board
  const execList = document.getElementById('execution-list');
  const stageFilter = document.getElementById('exec-stage-filter')?.value || 'ACTIVE';
  const execItems = AppState.pipeline.filter((p) => {
    if (p.stage === 'Inbox' || p.stage === 'Skipped') return false;
    if (stageFilter === 'ACTIVE') return p.stage === 'Approved' || p.stage === 'In_Progress';
    if (stageFilter === 'Live') return p.stage === 'Live';
    return true;
  });

  execList.innerHTML = execItems.length
    ? execItems.map((item) => {
      const venture = AppState.ventures.find((v) => v.id === item.venture_id);
      const model = AppState.models.find((m) => m.venture_id === item.venture_id && m.format === item.format);
      const cp = item.cross_post || { FB: false, IG: false, YT: false };
      const isLive = item.stage === 'Live';

      return `
        <div class="card stack" style="gap:10px;">
          <div class="row">
            <span class="tag">${escapeHTML(venture ? venture.title : 'Channel')} • ${escapeHTML(item.format)}</span>
            <span class="tag" style="color:${isLive ? '#0f766e' : '#d97706'}">${escapeHTML(item.stage)}</span>
          </div>

          <div>
            <div style="font-weight:700;font-size:0.95rem;color:#0f172a;">${escapeHTML(item.topic)}</div>
            ${item.hook ? `<div class="muted" style="margin-top:3px;"><strong>Hook:</strong> ${escapeHTML(item.hook)}</div>` : ''}
            ${item.reason_to_watch ? `<div class="muted"><strong>Why Watch:</strong> ${escapeHTML(item.reason_to_watch)}</div>` : ''}
            ${item.feedback_note ? `<div style="margin-top:5px;font-size:0.78rem;color:#0f766e;background:#f0fdfa;padding:5px 9px;border-radius:8px;border:1px solid #ccfbf1;"><strong>Lesson:</strong> ${escapeHTML(item.feedback_note)}</div>` : ''}
          </div>

          <div class="row" style="font-size:0.8rem;flex-wrap:wrap;">
            <div style="display:flex;gap:14px;color:#334155;font-weight:600;">
              <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" class="cp-box" data-id="${item.id}" data-plat="FB" ${cp.FB ? 'checked' : ''} style="width:auto"> FB</label>
              <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" class="cp-box" data-id="${item.id}" data-plat="IG" ${cp.IG ? 'checked' : ''} style="width:auto"> IG</label>
              <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" class="cp-box" data-id="${item.id}" data-plat="YT" ${cp.YT ? 'checked' : ''} style="width:auto"> YT</label>
            </div>
            <span class="muted">${item.views_count || 0} views</span>
          </div>

          <div class="row" style="flex-wrap:wrap;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${model ? `<button class="btn-secondary copy-prompt-btn" data-id="${model.id}">📋 Copy Prompt</button>` : ''}
              ${!isLive ? `<button class="btn-primary go-live-btn" data-id="${item.id}" data-vid="${item.venture_id || ''}">Mark Live</button>` : ''}
              <button class="btn-secondary log-result-btn" data-id="${item.id}">Log Feedback</button>
            </div>
            <button class="btn-danger del-pipe-btn" data-id="${item.id}">✕</button>
          </div>
        </div>
      `;
    }).join('')
    : `<div class="empty-box">No active content in execution. Approve ideas from Inspiration or click "+ New Post".</div>`;
}

function openCaptureModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Quick Capture';
  const vOpts = `<option value="">Unassigned</option>` +
    AppState.ventures.map((v) => `<option value="${v.id}">${escapeHTML(v.title)}</option>`).join('');

  document.getElementById('modal-body').innerHTML = `
    <select id="cap-venture">${vOpts}</select>
    <input type="text" id="cap-topic" placeholder="Idea / Topic..." />
    <input type="url" id="cap-link" placeholder="Reference link (optional)" />
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <select id="cap-format"><option value="Reel">Reel</option><option value="Short">YT Short</option><option value="Long_Video">Long Video</option><option value="Post">Post</option><option value="Story">Story</option></select>
      <select id="cap-energy"><option value="High">High Energy</option><option value="Medium" selected>Medium Energy</option><option value="Low">Low Energy</option></select>
    </div>
    <button id="cap-save-btn" class="btn-primary">Save to Inbox</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('cap-save-btn').onclick = async () => {
    const topic = document.getElementById('cap-topic').value.trim();
    if (!topic) return alert('Enter idea topic.');
    await supabase.from('content_pipeline').insert([{
      venture_id: document.getElementById('cap-venture').value || null,
      topic,
      source_link: document.getElementById('cap-link').value.trim(),
      format: document.getElementById('cap-format').value,
      energy_level: document.getElementById('cap-energy').value,
      stage: 'Inbox'
    }]);
    modal.classList.add('hidden');
    await syncWorkspace();
  };
}

function openNewExecModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'New Content Execution';
  const vOpts = AppState.ventures.map((v) => `<option value="${v.id}">${escapeHTML(v.title)}</option>`).join('');

  document.getElementById('modal-body').innerHTML = `
    <select id="ex-venture">${vOpts}</select>
    <input type="text" id="ex-topic" placeholder="Topic..." />
    <input type="text" id="ex-hook" placeholder="3-Second Hook..." />
    <input type="text" id="ex-reason" placeholder="Core reason to watch..." />
    <select id="ex-format"><option value="Reel">Reel</option><option value="Short">YT Short</option><option value="Long_Video">Long Video</option><option value="Post">Post</option><option value="Story">Story</option></select>
    <button id="ex-save-btn" class="btn-primary">Add to Execution</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('ex-save-btn').onclick = async () => {
    const topic = document.getElementById('ex-topic').value.trim();
    if (!topic) return alert('Topic required.');
    await supabase.from('content_pipeline').insert([{
      venture_id: document.getElementById('ex-venture').value || null,
      topic,
      hook: document.getElementById('ex-hook').value.trim(),
      reason_to_watch: document.getElementById('ex-reason').value.trim(),
      format: document.getElementById('ex-format').value,
      stage: 'Approved'
    }]);
    modal.classList.add('hidden');
    await syncWorkspace();
  };
}

function openLogResultModal(id) {
  const item = AppState.pipeline.find((p) => p.id === id);
  if (!item) return;
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Performance & Feedback';
  document.getElementById('modal-body').innerHTML = `
    <div class="field-group">
      <span class="field-label">Views Count</span>
      <input type="number" id="res-views" placeholder="Views" value="${item.views_count || 0}" />
    </div>
    <div class="field-group">
      <span class="field-label">Feedback / Lesson (What worked or failed?)</span>
      <textarea id="res-fb" rows="3" placeholder="Write key takeaway...">${escapeHTML(item.feedback_note || '')}</textarea>
    </div>
    <button id="res-save-btn" class="btn-primary">Save Feedback</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('res-save-btn').onclick = async () => {
    if (!confirm('Save updated feedback?')) return;
    await supabase.from('content_pipeline').update({
      views_count: parseInt(document.getElementById('res-views').value, 10) || 0,
      feedback_note: document.getElementById('res-fb').value.trim()
    }).eq('id', id);
    modal.classList.add('hidden');
    await syncWorkspace();
  };
}

document.addEventListener('click', async (e) => {
  if (e.target.closest('#open-capture-btn')) openCaptureModal();
  if (e.target.closest('#open-new-exec-btn')) openNewExecModal();

  const appBtn = e.target.closest('.approve-idea-btn');
  if (appBtn) {
    await supabase.from('content_pipeline').update({ stage: 'Approved' }).eq('id', appBtn.dataset.id);
    await syncWorkspace();
  }
  const skipBtn = e.target.closest('.skip-idea-btn');
  if (skipBtn) {
    await supabase.from('content_pipeline').update({ stage: 'Skipped' }).eq('id', skipBtn.dataset.id);
    await syncWorkspace();
  }
  const liveBtn = e.target.closest('.go-live-btn');
  if (liveBtn) {
    if (!confirm('Mark this content as Live & increment channel target?')) return;
    const id = liveBtn.dataset.id;
    const vid = liveBtn.dataset.vid;
    await supabase.from('content_pipeline').update({ stage: 'Live' }).eq('id', id);
    if (vid) {
      const v = AppState.ventures.find((x) => x.id === vid);
      if (v) await supabase.from('hq_ventures').update({ completed_count: (v.completed_count || 0) + 1 }).eq('id', vid);
    }
    await syncWorkspace();
  }
  const resBtn = e.target.closest('.log-result-btn');
  if (resBtn) openLogResultModal(resBtn.dataset.id);

  const delBtn = e.target.closest('.del-pipe-btn');
  if (delBtn) {
    if (!confirm('Delete this item?')) return;
    await supabase.from('content_pipeline').delete().eq('id', delBtn.dataset.id);
    await syncWorkspace();
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.classList.contains('cp-box')) {
    const item = AppState.pipeline.find((p) => p.id === e.target.dataset.id);
    const updated = { ...(item?.cross_post || {}), [e.target.dataset.plat]: e.target.checked };
    await supabase.from('content_pipeline').update({ cross_post: updated }).eq('id', e.target.dataset.id);
    await syncWorkspace();
  }
});

document.getElementById('insp-venture-filter')?.addEventListener('change', renderPipeline);
document.getElementById('exec-stage-filter')?.addEventListener('change', renderPipeline);
window.addEventListener('mytrixo:synced', renderPipeline);
