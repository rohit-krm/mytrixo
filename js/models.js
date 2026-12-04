import { supabase, AppState, syncWorkspace, escapeHTML } from './config.js';

export function renderModels() {
  const vSel = document.getElementById('model-venture-filter');
  const list = document.getElementById('models-list');
  if (!vSel || !list) return;

  const currentVal = vSel.value || 'ALL';
  vSel.innerHTML = `<option value="ALL">All Channels</option>` +
    AppState.ventures.map((v) => `<option value="${v.id}">${escapeHTML(v.title)}</option>`).join('');
  vSel.value = currentVal;

  const filtered = AppState.models.filter((m) =>
    currentVal === 'ALL' ? true : m.venture_id === currentVal
  );

  list.innerHTML = filtered.length
    ? filtered.map((m) => {
      const venture = AppState.ventures.find((v) => v.id === m.venture_id);
      const checks = Array.isArray(m.checklist_items) ? m.checklist_items.join(' • ') : '';
      return `
        <div class="card stack" style="gap:10px;">
          <div class="row" style="flex-wrap:wrap;">
            <span class="tag">${escapeHTML(venture ? venture.title : 'General')} • ${escapeHTML(m.format)}</span>
            <div style="display:flex;gap:6px;">
              <button class="btn-primary copy-prompt-btn" data-id="${m.id}">📋 Copy Prompt</button>
              <button class="btn-secondary edit-model-btn" data-id="${m.id}">Edit</button>
              <button class="btn-danger del-model-btn" data-id="${m.id}">✕</button>
            </div>
          </div>
          <div style="font-weight:700;font-size:1rem;color:#0f172a;">${escapeHTML(m.model_name)}</div>
          ${m.prompt_template ? `<pre style="background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:12px;font-size:0.82rem;white-space:pre-wrap;color:#1e293b;line-height:1.5;">${escapeHTML(m.prompt_template)}</pre>` : ''}
          ${m.step_by_step_sop ? `<div class="muted"><strong>SOP:</strong> ${escapeHTML(m.step_by_step_sop)}</div>` : ''}
          ${checks ? `<div style="font-size:0.8rem;color:#0f766e;font-weight:600;">✅ Checklist: ${escapeHTML(checks)}</div>` : ''}
        </div>
      `;
    }).join('')
    : `<div class="empty-box">No creation models yet. Click "+ New Model" to save your 1-tap prompts & story formats.</div>`;
}

function openModelModal(existing = null) {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = existing ? 'Edit Creation Model' : 'New Creation Model';
  const vOpts = AppState.ventures.map((v) =>
    `<option value="${v.id}" ${existing?.venture_id === v.id ? 'selected' : ''}>${escapeHTML(v.title)}</option>`
  ).join('');

  const checksStr = Array.isArray(existing?.checklist_items) ? existing.checklist_items.join(', ') : '';

  document.getElementById('modal-body').innerHTML = `
    <select id="md-venture">${vOpts}</select>
    <input type="text" id="md-name" placeholder="Model Name (e.g. Viral Fact Reel v1)" value="${escapeHTML(existing?.model_name || '')}" />
    <select id="md-format">
      <option value="Reel" ${existing?.format === 'Reel' ? 'selected' : ''}>Reel</option>
      <option value="Short" ${existing?.format === 'Short' ? 'selected' : ''}>YT Short</option>
      <option value="Long_Video" ${existing?.format === 'Long_Video' ? 'selected' : ''}>Long Video</option>
      <option value="Post" ${existing?.format === 'Post' ? 'selected' : ''}>Post</option>
      <option value="Story" ${existing?.format === 'Story' ? 'selected' : ''}>Story Bulk Format</option>
    </select>
    <textarea id="md-prompt" rows="3" placeholder="1-Tap Copy AI Prompt Template...">${escapeHTML(existing?.prompt_template || '')}</textarea>
    <textarea id="md-sop" rows="2" placeholder="Step-by-step fast production SOP...">${escapeHTML(existing?.step_by_step_sop || '')}</textarea>
    <input type="text" id="md-checks" placeholder="Checklist (comma separated: No watermark, Hook 3s, CTA)" value="${escapeHTML(checksStr)}" />
    <button id="md-save-btn" class="btn-primary">Save Model</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('md-save-btn').onclick = async () => {
    const model_name = document.getElementById('md-name').value.trim();
    if (!model_name) return alert('Model name required.');
    if (existing && !confirm('Confirm updating this model?')) return;

    const payload = {
      venture_id: document.getElementById('md-venture').value || null,
      model_name,
      format: document.getElementById('md-format').value,
      prompt_template: document.getElementById('md-prompt').value.trim(),
      step_by_step_sop: document.getElementById('md-sop').value.trim(),
      checklist_items: document.getElementById('md-checks').value.split(',').map((s) => s.trim()).filter(Boolean),
      updated_at: new Date().toISOString()
    };

    if (existing) {
      await supabase.from('creation_models').update(payload).eq('id', existing.id);
    } else {
      await supabase.from('creation_models').insert([payload]);
    }
    modal.classList.add('hidden');
    await syncWorkspace();
  };
}

document.addEventListener('click', async (e) => {
  if (e.target.id === 'open-new-model-btn') openModelModal();

  if (e.target.classList.contains('edit-model-btn')) {
    const m = AppState.models.find((x) => x.id === e.target.dataset.id);
    if (m) openModelModal(m);
  }

  if (e.target.classList.contains('copy-prompt-btn')) {
    const m = AppState.models.find((x) => x.id === e.target.dataset.id);
    if (!m?.prompt_template) return alert('No prompt saved in this model.');
    await navigator.clipboard.writeText(m.prompt_template);
    const orig = e.target.textContent;
    e.target.textContent = '✓ Copied!';
    setTimeout(() => { e.target.textContent = orig; }, 1400);
  }

  if (e.target.classList.contains('del-model-btn')) {
    if (!confirm('Delete this creation model?')) return;
    await supabase.from('creation_models').delete().eq('id', e.target.dataset.id);
    await syncWorkspace();
  }
});

document.getElementById('model-venture-filter')?.addEventListener('change', renderModels);
window.addEventListener('mytrixo:synced', renderModels);
