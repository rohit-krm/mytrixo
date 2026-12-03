import { supabase, AppState, escapeHTML } from './config.js';
import { refreshAllData } from './app.js';

const sopPageSelect = document.getElementById('sop-page-select');
const sopRulesInput = document.getElementById('sop-rules-input');
const sopPromptInput = document.getElementById('sop-prompt-input');
const sopChecklistInput = document.getElementById('sop-checklist-input');

function renderSopAndEarnings() {
  sopPageSelect.innerHTML = AppState.pages.length
    ? AppState.pages.map((p) => `<option value="${p.id}">${escapeHTML(p.page_name)} (${p.platform})</option>`).join('')
    : `<option value="">No Pages Added</option>`;

  loadSelectedPageSop();

  const logList = document.getElementById('earnings-log-list');
  const recentPosts = AppState.production.slice(0, 15);

  logList.innerHTML = recentPosts.length
    ? recentPosts.map((post) => {
      const page = AppState.pages.find((pg) => pg.id === post.page_id);
      return `
        <div class="card">
          <div class="row-between">
            <strong>${escapeHTML(post.content_title)}</strong>
            <span class="earning-pill">₹${Number(post.earning_inr || 0)}</span>
          </div>
          <div class="muted">${escapeHTML(page ? page.page_name : '')} • ${post.work_date} • ${post.views_count || 0} views</div>
          <div class="form-grid mt-10">
            <input type="number" id="views-${post.id}" placeholder="Views" value="${post.views_count || ''}" />
            <input type="number" id="earn-${post.id}" placeholder="Earning ₹" value="${post.earning_inr || ''}" />
            <input type="text" id="fb-${post.id}" placeholder="Audience Feedback / Lesson" value="${escapeHTML(post.feedback_lesson || '')}" />
          </div>
          <button class="btn-small mt-10 save-metric-btn" data-id="${post.id}">Update Metrics & Lesson</button>
        </div>
      `;
    }).join('')
    : `<div class="card muted">Publish content to track views, earnings (₹), and lessons here.</div>`;
}

function loadSelectedPageSop() {
  const pageId = sopPageSelect.value;
  const sop = AppState.sops.find((s) => s.page_id === pageId);
  sopRulesInput.value = sop ? (sop.sop_rules || '') : '';
  sopPromptInput.value = sop ? (sop.ai_prompt_template || '') : '';
  sopChecklistInput.value = sop && Array.isArray(sop.checklist_items)
    ? sop.checklist_items.join(', ')
    : '';
}

sopPageSelect.addEventListener('change', loadSelectedPageSop);

// Save or Update SOP for a Page
document.getElementById('save-sop-btn').addEventListener('click', async () => {
  const page_id = sopPageSelect.value;
  if (!page_id) return;

  const sop_rules = sopRulesInput.value.trim();
  const ai_prompt_template = sopPromptInput.value.trim();
  const checklist_items = sopChecklistInput.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const existing = AppState.sops.find((s) => s.page_id === page_id);
  if (existing) {
    await supabase.from('sop_and_checklists').update({
      sop_rules, ai_prompt_template, checklist_items, updated_at: new Date().toISOString()
    }).eq('id', existing.id);
  } else {
    await supabase.from('sop_and_checklists').insert([{
      page_id, sop_rules, ai_prompt_template, checklist_items
    }]);
  }
  await refreshAllData();
  alert('Page SOP & Mandatory Checklist Saved!');
});

// Update Views, Earning (₹) & Lesson Learned
document.addEventListener('click', async (e) => {
  if (!e.target.classList.contains('save-metric-btn')) return;
  const id = e.target.dataset.id;
  const views_count = parseInt(document.getElementById(`views-${id}`).value, 10) || 0;
  const earning_inr = parseFloat(document.getElementById(`earn-${id}`).value) || 0;
  const feedback_lesson = document.getElementById(`fb-${id}`).value.trim();

  await supabase.from('daily_production_board')
    .update({ views_count, earning_inr, feedback_lesson })
    .eq('id', id);
  await refreshAllData();
});

window.addEventListener('mytrixo:data-updated', renderSopAndEarnings);
