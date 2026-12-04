import { supabase, ALLOWED_EMAILS, AppState, syncWorkspace } from './config.js';

const authScreen = document.getElementById('auth-screen');
const pinScreen = document.getElementById('pin-screen');
const appShell = document.getElementById('app-shell');
const authError = document.getElementById('auth-error');
const pinError = document.getElementById('pin-error');
const pinInput = document.getElementById('pin-input');
const pinTitle = document.getElementById('pin-title');

const UNLOCKED_KEY = 'mytrixo_unlocked';
let cloudPin = null;
AppState.cloudPin = cloudPin;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Sidebar / Bottom Navigation Switching
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.getElementById('notion-full-page')?.classList.add('hidden');
    document.body.classList.remove('dedicated-page-mode');
    btn.classList.add('active');
    document.getElementById(btn.dataset.target)?.classList.add('active');
    document.getElementById('topbar-title').textContent = btn.dataset.title;
  });
});

document.getElementById('close-modal-btn')?.addEventListener('click', () => {
  document.getElementById('action-modal').classList.add('hidden');
});

document.getElementById('google-login-btn')?.addEventListener('click', async () => {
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

document.getElementById('pin-submit-btn')?.addEventListener('click', handlePin);
pinInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') handlePin(); });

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
      device_pin: val,
      updated_at: new Date().toISOString()
    });
    cloudPin = val;
    AppState.cloudPin = cloudPin;
    await unlock();
  } else if (cloudPin === val) {
    await unlock();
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
  await syncWorkspace();
}

document.getElementById('lock-app-btn')?.addEventListener('click', () => {
  sessionStorage.removeItem(UNLOCKED_KEY);
  appShell.classList.add('hidden');
  showPin();
});

document.getElementById('logout-reset-btn')?.addEventListener('click', async () => {
  sessionStorage.removeItem(UNLOCKED_KEY);
  await supabase.auth.signOut();
  window.location.reload();
});

function showPin() {
  pinTitle.textContent = cloudPin ? 'Enter 4-Digit PIN' : 'Set New 4-Digit PIN';
  pinScreen.classList.remove('hidden');
  pinInput.focus();
}

function openPinSettingsModal() {
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Security PIN';
  document.getElementById('modal-body').innerHTML = `
    <label class="muted">Active Cloud PIN: <strong>${cloudPin || 'Not Set'}</strong></label>
    <input type="text" id="set-new-pin" maxlength="4" inputmode="numeric" placeholder="New 4-digit PIN" value="${cloudPin || ''}" />
    <button id="save-settings-btn" class="btn-primary">Update PIN</button>
  `;
  modal.classList.remove('hidden');

  document.getElementById('save-settings-btn').onclick = async () => {
    const newPin = document.getElementById('set-new-pin').value.trim();
    if (!/^\d{4}$/.test(newPin)) return alert('PIN must be 4 digits.');
    if (!confirm('Confirm updating your 4-digit PIN?')) return;

    await supabase.from('user_settings').upsert({
      email: AppState.user.email.toLowerCase(),
      device_pin: newPin,
      updated_at: new Date().toISOString()
    });
    cloudPin = newPin;
    AppState.cloudPin = cloudPin;
    modal.classList.add('hidden');
  };
}

document.getElementById('change-pin-btn')?.addEventListener('click', openPinSettingsModal);
document.getElementById('mobile-settings-btn')?.addEventListener('click', openPinSettingsModal);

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
    authScreen.classList.remove('hidden');
    return;
  }

  AppState.user = session.user;
  authScreen.classList.add('hidden');

  const { data: settings } = await supabase
    .from('user_settings')
    .select('device_pin')
    .eq('email', email)
    .maybeSingle();

  cloudPin = settings?.device_pin || null;
  AppState.cloudPin = cloudPin;

  if (sessionStorage.getItem(UNLOCKED_KEY) === 'true') {
    await unlock();
  } else {
    showPin();
  }
}

initAuth();
