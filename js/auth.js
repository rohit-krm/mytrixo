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

const ROUTES = {
  '/hq': { view: 'view-hq', title: 'HQ Decision Board', sub: 'Channels, 80/20 Strategy & Targets' },
  '/inspiration': { view: 'view-inspiration', title: 'Inspiration Vault', sub: 'Fast 3-Second Idea Capture' },
  '/execution': { view: 'view-execution', title: 'Execution Board', sub: 'Active Reels, Cross-Post & Production' },
  '/models': { view: 'view-models', title: 'Creation Models', sub: '1-Tap Prompts, Story Formats & SOPs' },
  '/ai': { view: 'view-ai', title: 'AI Co-Pilot', sub: 'Saarthi Assistant Chat & Audits' }
};

export function navigateToRoute(path = window.location.pathname, pushUrl = true) {
  const hqSlugMatch = path.match(/^\/hq\/([a-zA-Z0-9_-]{1,15})\/?$/);
  if (hqSlugMatch) {
    window.dispatchEvent(new CustomEvent('mytrixo:open-slug', { detail: { slug: hqSlugMatch[1], pushUrl } }));
    return;
  }

  const cleanPath = ROUTES[path] ? path : '/hq';
  const route = ROUTES[cleanPath];

  if (pushUrl && window.location.pathname !== cleanPath) {
    window.history.pushState({ path: cleanPath }, '', cleanPath);
  }

  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.route === cleanPath);
  });
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById('notion-full-page')?.classList.add('hidden');
  document.body.classList.remove('dedicated-page-mode');

  document.getElementById(route.view)?.classList.add('active');
  document.getElementById('topbar-title').textContent = route.title;
  const subEl = document.getElementById('topbar-sub');
  if (subEl) subEl.textContent = route.sub;

  document.getElementById('sidebar')?.classList.remove('mobile-open');
  document.getElementById('mobileDrawerOverlay')?.classList.add('hidden');
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => navigateToRoute(btn.dataset.route, true));
});

// Mobile Slide-Over Sidebar Drawer
document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
  document.getElementById('sidebar')?.classList.toggle('mobile-open');
  document.getElementById('mobileDrawerOverlay')?.classList.toggle('hidden');
});
document.getElementById('mobileDrawerOverlay')?.addEventListener('click', () => {
  document.getElementById('sidebar')?.classList.remove('mobile-open');
  document.getElementById('mobileDrawerOverlay')?.classList.add('hidden');
});

// Header Bell (Reminders) & Three-Dot (⋮) Menu Toggles
const bellBtn = document.getElementById('bellBtn');
const remPop = document.getElementById('remindersPopover');
const threeDotBtn = document.getElementById('threeDotBtn');
const threeDotMenu = document.getElementById('threeDotMenu');

bellBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  threeDotMenu?.classList.add('hidden');
  remPop?.classList.toggle('hidden');
});
document.getElementById('closeBellBtn')?.addEventListener('click', () => remPop?.classList.add('hidden'));

threeDotBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  remPop?.classList.add('hidden');
  threeDotMenu?.classList.toggle('hidden');
});

document.addEventListener('click', (e) => {
  if (remPop && !remPop.contains(e.target) && !bellBtn?.contains(e.target)) remPop.classList.add('hidden');
  if (threeDotMenu && !threeDotMenu.contains(e.target) && !threeDotBtn?.contains(e.target)) threeDotMenu.classList.add('hidden');
});

document.getElementById('menuSyncBtn')?.addEventListener('click', async () => {
  threeDotMenu?.classList.add('hidden');
  await syncWorkspace();
});
document.getElementById('sidebarRefreshBtn')?.addEventListener('click', () => syncWorkspace());

window.addEventListener('popstate', () => {
  navigateToRoute(window.location.pathname, false);
});

document.getElementById('close-modal-btn')?.addEventListener('click', () => {
  document.getElementById('action-modal').classList.add('hidden');
});

// Google OAuth Sign-In
document.getElementById('google-login-btn')?.addEventListener('click', async () => {
  authError.classList.add('hidden');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + '/hq' }
  });
  if (error) {
    authError.textContent = error.message;
    authError.classList.remove('hidden');
  }
});

// PIN Submit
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
  navigateToRoute(window.location.pathname, true);
}

// Lock Workspace (from Three-Dot Menu)
document.getElementById('lock-app-btn')?.addEventListener('click', () => {
  threeDotMenu?.classList.add('hidden');
  sessionStorage.removeItem(UNLOCKED_KEY);
  appShell.classList.add('hidden');
  showPin();
});

// Switch Account
document.getElementById('logout-reset-btn')?.addEventListener('click', async () => {
  sessionStorage.removeItem(UNLOCKED_KEY);
  await supabase.auth.signOut();
  window.location.href = '/hq';
});

function showPin() {
  pinTitle.textContent = cloudPin ? 'Enter 4-Digit PIN' : 'Set New 4-Digit PIN';
  pinScreen.classList.remove('hidden');
  pinInput.focus();
}

// Security PIN Modal (from Three-Dot Menu)
function openPinSettingsModal() {
  threeDotMenu?.classList.add('hidden');
  const modal = document.getElementById('action-modal');
  document.getElementById('modal-title').textContent = 'Security PIN';
  document.getElementById('modal-body').innerHTML = `
    <label class="field-label">Active Cloud PIN: <strong>${cloudPin || 'Not Set'}</strong></label>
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
