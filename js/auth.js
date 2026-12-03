import { supabase, ALLOWED_EMAILS, AppState } from './config.js';
import { refreshAllData } from './app.js';

const authScreen = document.getElementById('auth-screen');
const pinScreen = document.getElementById('pin-screen');
const appShell = document.getElementById('app-shell');
const authError = document.getElementById('auth-error');
const pinError = document.getElementById('pin-error');
const pinInput = document.getElementById('pin-input');
const pinTitle = document.getElementById('pin-title');

const UNLOCKED_KEY = 'mytrixo_unlocked';
let cloudPin = null;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

document.getElementById('google-login-btn').addEventListener('click', async () => {
  authError.classList.add('hidden');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin }
  });
  if (error) {
    authError.textContent = error.message;
    authError.classList.remove('hidden');
  }
});

document.getElementById('pin-submit-btn').addEventListener('click', handlePin);
pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') handlePin(); });

async function handlePin() {
  const val = pinInput.value.trim();
  if (!/^\d{4}$/.test(val)) {
    pinError.textContent = 'Enter 4 digits.';
    pinError.classList.remove('hidden');
    return;
  }

  if (!cloudPin) {
    await supabase.from('user_settings').upsert({
      email: AppState.user.email.toLowerCase(),
      device_pin: val
    });
    cloudPin = val;
    unlock();
  } else if (cloudPin === val) {
    unlock();
  } else {
    pinError.textContent = 'Wrong PIN.';
    pinError.classList.remove('hidden');
    pinInput.value = '';
  }
}

async function unlock() {
  sessionStorage.setItem(UNLOCKED_KEY, 'true');
  pinError.classList.add('hidden');
  pinInput.value = '';
  authScreen.classList.add('hidden');
  pinScreen.classList.add('hidden');
  appShell.classList.remove('hidden');
  await refreshAllData();
}

document.getElementById('lock-app-btn').addEventListener('click', () => {
  sessionStorage.removeItem(UNLOCKED_KEY);
  appShell.classList.add('hidden');
  showPin();
});

document.getElementById('logout-reset-btn').addEventListener('click', async () => {
  sessionStorage.removeItem(UNLOCKED_KEY);
  await supabase.auth.signOut();
  window.location.reload();
});

function showPin() {
  pinTitle.textContent = cloudPin ? 'Enter 4-Digit PIN' : 'Set New 4-Digit PIN';
  pinScreen.classList.remove('hidden');
  pinInput.focus();
}

// PIN & API Key Settings Modal (So you never forget your PIN!)
function openSettingsModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'PIN & AI Key';
  document.getElementById('modal-body').innerHTML = `
    <label class="muted">Current Cloud PIN: <strong>${cloudPin || 'Not Set'}</strong></label>
    <input type="text" id="set-new-pin" maxlength="4" placeholder="New 4-digit PIN" value="${cloudPin || ''}" />
    <label class="muted">Gemini API Key</label>
    <input type="password" id="set-new-gemini" placeholder="AIza..." value="${AppState.geminiKey || ''}" />
    <button id="save-settings-btn" class="btn-primary">Save Settings</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('save-settings-btn').onclick = async () => {
    const newPin = document.getElementById('set-new-pin').value.trim();
    const newKey = document.getElementById('set-new-gemini').value.trim();
    if (newPin && !/^\d{4}$/.test(newPin)) return alert('PIN must be 4 digits.');
    if (!confirm('Save updated PIN & API Key?')) return;

    await supabase.from('user_settings').upsert({
      email: AppState.user.email.toLowerCase(),
      device_pin: newPin || cloudPin || '1234',
      gemini_api_key: newKey
    });
    cloudPin = newPin || cloudPin;
    AppState.geminiKey = newKey;
    modal.classList.add('hidden');
  };
}

document.getElementById('change-pin-btn')?.addEventListener('click', openSettingsModal);
document.getElementById('mobile-settings-btn')?.addEventListener('click', openSettingsModal);

async function initAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) {
    authScreen.classList.remove('hidden');
    return;
  }

  const email = (session.user.email || '').toLowerCase();
  if (!ALLOWED_EMAILS.includes(email)) {
    await supabase.auth.signOut();
    authError.textContent = 'Unauthorized email.';
    authError.classList.remove('hidden');
    return;
  }

  AppState.user = session.user;
  authScreen.classList.add('hidden');

  // Fetch Cloud PIN & Gemini Key from Supabase
  const { data: settings } = await supabase.from('user_settings').select('*').eq('email', email).single();
  cloudPin = settings?.device_pin || null;
  AppState.geminiKey = settings?.gemini_api_key || '';

  if (sessionStorage.getItem(UNLOCKED_KEY) === 'true') {
    await unlock();
  } else {
    showPin();
  }
}

initAuth();
