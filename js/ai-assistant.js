import { supabase, AppState, syncWorkspace, escapeHTML } from './config.js';

const chatWindow = document.getElementById('ai-chat-messages');
const chatInput = document.getElementById('ai-chat-input');

// Render Reminders inside Header Bell Popover + Update Bell Badge
function renderReminders() {
  const list = document.getElementById('reminders-list');
  const badge = document.getElementById('bellCountBadge');
  const active = AppState.reminders.filter((r) => !r.is_completed);

  if (badge) {
    badge.textContent = active.length;
    badge.classList.toggle('hidden', active.length === 0);
  }

  if (!list) return;
  list.innerHTML = active.length
    ? active.map((r) => `
      <div class="row" style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px 10px;border-radius:10px;">
        <span style="font-size:0.8rem;color:#0f172a;line-height:1.35;">${escapeHTML(r.title)}</span>
        <button class="btn-secondary done-rem-btn" data-id="${r.id}" style="padding:4px 9px;font-size:0.74rem;shrink-0;">Done</button>
      </div>
    `).join('')
    : `<div class="muted text-center py-3">No active reminders.</div>`;
}

document.getElementById('add-reminder-btn')?.addEventListener('click', async () => {
  const input = document.getElementById('reminder-input');
  const title = input.value.trim();
  if (!title) return;
  await supabase.from('ai_reminders_and_logs').insert([{ type: 'Reminder', title }]);
  input.value = '';
  await syncWorkspace();
});

document.getElementById('reminder-input')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('add-reminder-btn')?.click();
});

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('done-rem-btn')) {
    if (!confirm('Mark reminder complete?')) return;
    await supabase.from('ai_reminders_and_logs').update({ is_completed: true }).eq('id', e.target.dataset.id);
    await syncWorkspace();
  }
});

// Build Live Workspace Context for Saarthi Co-Pilot
function buildSystemSnapshot() {
  const ventures = AppState.ventures
    .filter((v) => v.status === 'Active')
    .map((v) => `${v.title} (Priority #${v.priority_rank}, ${v.completed_count}/${v.target_count} ${v.target_freq}, Strategy: ${v.strategy_notes || 'N/A'})`)
    .join('; ');

  const inboxCount = AppState.pipeline.filter((p) => p.stage === 'Inbox').length;
  const activeExec = AppState.pipeline.filter((p) => p.stage === 'Approved' || p.stage === 'In_Progress').length;

  return `You are MyTrixo AI Co-Pilot (Saarthi style) for Rohit. Respond clearly and concisely in Hinglish (max 5 bullet points).
Live Relational Workspace:
- Active Channels: ${ventures || 'None'}
- Inspiration Inbox: ${inboxCount} ideas waiting
- Active Execution Queue: ${activeExec} posts
- Total Creation Models: ${AppState.models.length}`;
}

function formatRichReply(raw = '') {
  return escapeHTML(raw)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/^[*-]\s+(.+)$/gm, '• $1');
}

function appendMessage(type, text, isHtml = false) {
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }).toLowerCase();
  const wrapper = document.createElement('div');
  wrapper.className = type === 'user' ? 'flex justify-end' : 'flex justify-start';

  const bubble = document.createElement('div');
  bubble.className = type === 'user' ? 'msg-user' : 'msg-ai';

  if (type === 'user') {
    bubble.innerHTML = `<div>${escapeHTML(text)}</div><div class="text-[10px] text-slate-500 text-right mt-1">${timeStr} ✓✓</div>`;
  } else {
    bubble.innerHTML = `<div class="ai-body">${isHtml ? text : escapeHTML(text)}</div><div class="text-[10px] text-slate-400 text-right mt-1">${timeStr}</div>`;
  }

  wrapper.appendChild(bubble);
  chatWindow.appendChild(wrapper);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return bubble.querySelector('.ai-body') || bubble;
}

async function askServerAI(userPrompt) {
  appendMessage('user', userPrompt);
  const loaderBody = appendMessage('ai', 'उत्तर तैयार हो रहा है...');

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: `${buildSystemSnapshot()}\n\nUser Request: ${userPrompt}` })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI server error');
    loaderBody.innerHTML = formatRichReply(data.reply || 'कोई उत्तर प्राप्त नहीं हुआ।');
    chatWindow.scrollTop = chatWindow.scrollHeight;
  } catch (err) {
    loaderBody.textContent = `Error: ${err.message} (Check GEMINI_API_KEY in Vercel Settings)`;
  }
}

document.getElementById('ai-send-btn')?.addEventListener('click', () => {
  const val = chatInput.value.trim();
  if (!val) return;
  chatInput.value = '';
  askServerAI(val);
});

chatInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('ai-send-btn')?.click();
});

document.getElementById('ai-daily-brief-btn')?.addEventListener('click', () => {
  askServerAI('Audit my active channels, target gaps, and suggest top 3 immediate actions today.');
});

document.getElementById('ai-clear-chat-btn')?.addEventListener('click', () => {
  chatWindow.innerHTML = `
    <div class="flex justify-center">
      <span class="px-3 py-0.5 rounded-lg bg-white/95 text-slate-600 text-[11px] font-semibold shadow-2xs">आज</span>
    </div>
    <div class="msg-ai">चैट साफ़ कर दी गई है। बताइए—किस चैनल या कंटेंट पर काम करना है?</div>
  `;
});

window.addEventListener('mytrixo:synced', renderReminders);
