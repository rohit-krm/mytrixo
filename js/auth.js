import { supabase, ALLOWED_EMAILS, AppState } from './config.js';

const authScreen = document.getElementById('auth-screen');
const pinScreen = document.getElementById('pin-screen');
const appShell = document.getElementById('app-shell');
const authError = document.getElementById('auth-error');
const pinError = document.getElementById('pin-error');
const pinInput = document.getElementById('pin-input');
const pinTitle = document.getElementById('pin-title');
const pinSubtitle = document.getElementById('pin-subtitle');

const PIN_STORAGE_KEY = 'mytrixo_device_pin';
const UNLOCKED_SESSION_KEY = 'mytrixo_unlocked';

// Register Service Worker for Installable PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Google OAuth Login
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

// Handle PIN Setup or Verification
document.getElementById('pin-submit-btn').addEventListener('click', verifyOrSetPin);
pinInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') verifyOrSetPin();
});

function verifyOrSetPin() {
  const val = pinInput.value.trim();
  if (!/^\d{4}$/.test(val)) {
    pinError.textContent = 'Please enter a valid 4-digit numeric PIN.';
    pinError.classList.remove('hidden');
    return;
  }
  const savedPin = localStorage.getItem(PIN_STORAGE_KEY);
  if (!savedPin) {
    localStorage.setItem(PIN_STORAGE_KEY, val);
    unlockWorkspace();
  } else if (savedPin === val) {
    unlockWorkspace();
  } else {
    pinError.textContent = 'Incorrect PIN. Try again.';
    pinError.classList.remove('hidden');
    pinInput.value = '';
  }
}

function unlockWorkspace() {
  sessionStorage.setItem(UNLOCKED_SESSION_KEY, 'true');
  pinError.classList.add('hidden');
  pinInput.value = '';
  authScreen.classList.add('hidden');
  pinScreen.classList.add('hidden');
  appShell.classList.remove('hidden');
  window.dispatchEvent(new Event('mytrixo:ready'));
}

// Manual Lock Button in Top Bar
document.getElementById('lock-app-btn').addEventListener('click', () => {
  sessionStorage.removeItem(UNLOCKED_SESSION_KEY);
  appShell.classList.add('hidden');
  showPinPrompt();
});

// Switch Account / Reset
document.getElementById('logout-reset-btn').addEventListener('click', async () => {
  sessionStorage.removeItem(UNLOCKED_SESSION_KEY);
  await supabase.auth.signOut();
  window.location.reload();
});

function showPinPrompt() {
  const hasPin = Boolean(localStorage.getItem(PIN_STORAGE_KEY));
  pinTitle.textContent = hasPin ? 'Enter 4-Digit PIN' : 'Create 4-Digit PIN';
  pinSubtitle.textContent = hasPin
    ? 'Quick device lock for your workspace'
    : 'Set a 4-digit PIN to lock this device';
  pinScreen.classList.remove('hidden');
  pinInput.focus();
}

async function initAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || !session.user) {
    authScreen.classList.remove('hidden');
    return;
  }

  const email = (session.user.email || '').toLowerCase();
  if (!ALLOWED_EMAILS.includes(email)) {
    await supabase.auth.signOut();
    authError.textContent = `Access Denied: ${email} is not authorized.`;
    authError.classList.remove('hidden');
    authScreen.classList.remove('hidden');
    return;
  }

  AppState.user = session.user;
  authScreen.classList.add('hidden');

  if (sessionStorage.getItem(UNLOCKED_SESSION_KEY) === 'true') {
    unlockWorkspace();
  } else {
    showPinPrompt();
  }
}

initAuth();
