import { supabase, AppState, syncWorkspace, escapeHTML } from './config.js';

const chatWindow = document.getElementById('ai-chat-messages');
const chatInput = document.getElementById('ai-chat-input');

function renderReminders() {
  const list = document.getElementById('reminders-list');
  if (!list) return;
  const active = AppState.reminders.filter((r) => !r.is_completed);

  list.innerHTML = active.length
    ? active.map((r) => `
      <div class="row" style="background:var(--elevated);padding:8px 12px;border-radius:8px;">
        <span style="font-size:0.86rem;">${escapeHTML(r.title)}</span>
        <button class="btn-secondary done-rem-btn" data-id="${r.id}">Done</button>
      </div>
    `).join('')
    : `<div class="muted">No active reminders.</div>`;
}

document.getElementById('add-reminder-btn')?.addEventListener('click', async () => {
  const input = document.getElementById('reminder-input');
  const title = input.value.trim();
  if (!title) return;
  await supabase.from('ai_reminders_and_logs').insert([{ type: 'Reminder', title }]);
  input.value = '';
  await syncWorkspace();
});

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('done-rem-btn')) {
    if (!confirm('Mark reminder complete?')) return;
    await supabase.from('ai_reminders_and_logs').update({ is_completed: true }).eq('id', e.target.dataset.id);
    await syncWorkspace();
  }
});

function buildSystemSnapshot() {
  const ventures = AppState.ventures
    .filter((v) => v.status === 'Active')
    .map((v) => `${v.title} (Priority #${v.priority_rank}, ${v.completed_count}/${v.target_count} ${v.target_freq}, Strategy: ${v.strategy_notes || 'N/A'})`)
    .join('; ');

  const inboxCount = AppState.pipeline.filter((p) => p.stage === 'Inbox').length;
  const activeExec = AppState.pipeline.filter((p) => p.stage === 'Approved' || p.stage === 'In_Progress').length;

  return `You are MyTrixo AI Co-Pilot for Rohit. Respond concisely in Hinglish (max 5 bullet points).
Live Relational Workspace:
- Active Channels: ${ventures || 'None'}
- Inspiration Inbox: ${inboxCount} ideas waiting
- Active Execution Queue: ${activeExec} posts
- Total Creation Models: ${AppState.models.length}`;
}

async function askServerAI(userPrompt) {
  addMsg('msg-user', userPrompt);
  const loader = addMsg('msg-ai', 'Thinking...');

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: `${buildSystemSnapshot()}\n\nUser Request: ${userPrompt}` })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI server error');
    loader.textContent = data.reply;
  } catch (err) {
    loader.textContent = `Error: ${err.message} (Check GEMINI_API_KEY in Vercel Settings)`;
  }
}

function addMsg(cls, text) {
  const div = document.createElement('div');
  div.className = cls;
  div.textContent = text;
  chatWindow.appendChild(div);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return div;
}

document.getElementById('ai-send-btn')?.addEventListener('click', () => {
  const val = chatInput.value.trim();
  if (!val) return;
  chatInput.value = '';
  askServerAI(val);
});

chatInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('ai-send-btn').click();
});

document.getElementById('ai-daily-brief-btn')?.addEventListener('click', () => {
  askServerAI('Audit my active channels, target gaps, and suggest top 3 immediate actions today.');
});

window.addEventListener('mytrixo:synced', renderReminders);
