import { supabase, AppState, todayISO, escapeHTML } from './config.js';
import { refreshAllData } from './app.js';

const GEMINI_KEY_STORAGE = 'mytrixo_gemini_api_key';
const chatWindow = document.getElementById('ai-chat-messages');
const chatInput = document.getElementById('ai-chat-input');

// Save Gemini API Key locally on device
document.getElementById('set-gemini-key-btn').addEventListener('click', () => {
  const current = localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  const key = prompt('Paste your Gemini API Key (stored safely in your browser):', current);
  if (key !== null) {
    localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
    appendMessage('ai-msg', 'Gemini API Key saved! Ab aap mujhse kuch bhi pooch sakte hain.');
  }
});

// Organized Reminders Render & Actions
function renderReminders() {
  const list = document.getElementById('reminders-list');
  const active = AppState.reminders.filter((r) => !r.is_completed);

  list.innerHTML = active.length
    ? active.map((r) => `
      <div class="row-between" style="background:var(--bg-input);padding:8px 10px;border-radius:8px;">
        <span style="font-size:0.88rem;">${escapeHTML(r.title)}</span>
        <button class="btn-small complete-rem-btn" data-id="${r.id}">✓ Done</button>
      </div>
    `).join('')
    : `<div class="muted">No pending reminders. Add one above or ask AI!</div>`;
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
  if (e.target.classList.contains('complete-rem-btn')) {
    await supabase.from('ai_reminders_and_logs')
      .update({ is_completed: true })
      .eq('id', e.target.dataset.id);
    await refreshAllData();
  }
});

// Build Live Context Snapshot for AI Co-Pilot
function buildSystemContext() {
  const today = todayISO();
  const todaysPosts = AppState.production.filter((p) => p.work_date === today);
  const pageSummary = AppState.pages.map((p) => {
    const done = todaysPosts.filter((x) => x.page_id === p.id && x.stage === 'Published').length;
    return `${p.page_name} (${p.platform}, Priority #${p.priority_rank}): ${done}/${p.daily_target} done`;
  }).join('; ');

  const totalEarning = todaysPosts.reduce((s, p) => s + Number(p.earning_inr || 0), 0);
  const pendingReminders = AppState.reminders.filter((r) => !r.is_completed).map((r) => r.title).join('; ');

  return `You are MyTrixo AI Co-Pilot for Rohit. Be concise, practical, and speak in Hinglish.
Live Workspace Status (${today}):
- Pages & Targets: ${pageSummary || 'None added yet'}
- Today's Total Earning: ₹${totalEarning}
- Ideas in Vault: ${AppState.vault.filter((v) => v.status !== 'Used').length}
- Pending Reminders: ${pendingReminders || 'None'}`;
}

async function askGemini(userPrompt) {
  const apiKey = localStorage.getItem(GEMINI_KEY_STORAGE);
  if (!apiKey) {
    appendMessage('ai-msg', 'Pehle upar "⚙️ API Key" par click karke apni Gemini API key set karein.');
    return;
  }

  appendMessage('user-msg', userPrompt);
  const loadingEl = appendMessage('ai-msg', 'Thinking...');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: `${buildSystemContext()}\n\nUser Question: ${userPrompt}` }]
          }]
        })
      }
    );
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Response nahi mil paya, API key check karein.';
    loadingEl.textContent = reply;
  } catch (err) {
    loadingEl.textContent = `Error: ${err.message}`;
  }
}

function appendMessage(cls, text) {
  const div = document.createElement('div');
  div.className = cls;
  div.textContent = text;
  chatWindow.appendChild(div);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return div;
}

document.getElementById('ai-send-btn').addEventListener('click', () => {
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = '';
  askGemini(text);
});

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('ai-send-btn').click();
});

// One-Click Daily Brief Button
document.getElementById('ai-daily-brief-btn').addEventListener('click', () => {
  askGemini('Mera aaj ka live status analyze karke batao ki abhi kis priority page par focus karna chahiye aur kya pending hai?');
});

window.addEventListener('mytrixo:data-updated', renderReminders);
