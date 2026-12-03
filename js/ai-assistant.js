import { supabase, AppState, todayISO, escapeHTML } from './config.js';
import { refreshAllData } from './app.js';

const chatWindow = document.getElementById('ai-chat-messages');
const chatInput = document.getElementById('ai-chat-input');

function renderReminders() {
  const list = document.getElementById('reminders-list');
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

document.getElementById('add-reminder-btn').addEventListener('click', async () => {
  const input = document.getElementById('reminder-input');
  const title = input.value.trim();
  if (!title) return;
  await supabase.from('ai_reminders_and_logs').insert([{ type: 'Reminder', title }]);
  input.value = '';
  await refreshAllData();
});

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('done-rem-btn')) {
    if (!confirm('Mark reminder complete?')) return;
    await supabase.from('ai_reminders_and_logs').update({ is_completed: true }).eq('id', e.target.dataset.id);
    await refreshAllData();
  }
});

function buildContext() {
  const today = todayISO();
  const posts = AppState.production.filter((p) => p.work_date === today);
  const pages = AppState.pages.map((p) => {
    const done = posts.filter((x) => x.page_id === p.id && x.stage === 'Published').length;
    return `${p.page_name}: ${done}/${p.daily_target}`;
  }).join(', ');
  return `You are MyTrixo AI Co-Pilot. Be ultra-concise (max 4 lines) in Hinglish. Today: ${pages || 'No channels'}. Vault ideas: ${AppState.vault.length}.`;
}

async function askAI(prompt) {
  const apiKey = AppState.geminiKey;
  if (!apiKey) {
    addMsg('msg-ai', 'Click "⚙ PIN & Keys" in sidebar/header to save your Gemini API Key.');
    return;
  }
  addMsg('msg-user', prompt);
  const loader = addMsg('msg-ai', '...');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: `${buildContext()}\nUser: ${prompt}` }] }] })
      }
    );
    const data = await res.json();
    loader.textContent = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response.';
  } catch (err) {
    loader.textContent = err.message;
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

document.getElementById('ai-send-btn').addEventListener('click', () => {
  const val = chatInput.value.trim();
  if (!val) return;
  chatInput.value = '';
  askAI(val);
});

chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.getElementById('ai-send-btn').click(); });
document.getElementById('ai-daily-brief-btn').addEventListener('click', () => askAI('Give a 3-line priority action plan for today.'));
window.addEventListener('mytrixo:data-updated', renderReminders);
