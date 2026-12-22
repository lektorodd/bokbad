// @ts-check
import API from './api.js';
import Auth from './auth.js';
import { t } from './i18n.js';
import { showToast } from './components/toast.js';
import {
  signInWithPasskey,
  createPasskey,
  takeCodeFromAddress,
  passkeysSupported,
  isCancelled,
  alreadyRegistered
} from '../api/passkey/client.js';

/** @param {string} id */
const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/**
 * Text to show for a failed passkey attempt
 * @param {any} err
 * @param {'login'|'code'|'add'} where
 * @returns {string} empty when the person closed the dialog themselves
 */
export function passkeyErrorText(err, where) {
  if (isCancelled(err)) return '';
  if (alreadyRegistered(err)) return t('passkey.alreadyRegistered');
  if (err.status === 429) return t('passkey.tooManyAttempts');
  if (err.status === 401) return t(where === 'code' ? 'passkey.badCode' : 'passkey.unknown');
  if (err.status === 403) return t(where === 'add' ? 'passkey.changePasswordFirst' : 'passkey.noAccess');
  return t('passkey.failed');
}

/**
 * Run a passkey attempt from a button, showing any error next to it
 * @param {string} buttonId
 * @param {string} errorId
 * @param {'login'|'code'|'add'} where
 * @param {() => Promise<void>} attempt
 */
function onPasskeyClick(buttonId, errorId, where, attempt) {
  const button = /** @type {HTMLButtonElement} */ (el(buttonId));
  button.addEventListener('click', async () => {
    el(errorId).textContent = '';
    button.disabled = true;
    try {
      await attempt();
    } catch (err) {
      console.error('Passkey error:', err);
      el(errorId).textContent = passkeyErrorText(err, where);
    } finally {
      button.disabled = false;
    }
  });
}

/** @type {string|null} */
let code = null;

/** @param {boolean} show - the welcome for a one-time code instead of the password form */
function showCodePanel(show) {
  el('passkey-code-panel').classList.toggle('hidden', !show);
  el('login-form').classList.toggle('hidden', show);
}

/**
 * Attach the passkey buttons. Call once per page load.
 * @param {Object} callbacks
 * @param {() => Promise<void>} callbacks.onSignedIn
 * @param {() => Promise<void>} callbacks.onCodeDismissed
 */
export function setupPasskeys({ onSignedIn, onCodeDismissed }) {
  if (passkeysSupported()) {
    el('passkey-login').classList.remove('hidden');
    el('passkey-settings').classList.remove('hidden');
  }

  onPasskeyClick('passkey-login-btn', 'login-error', 'login', async () => {
    Auth.setSignedIn(await signInWithPasskey(API.passkey));
    await onSignedIn();
  });

  onPasskeyClick('passkey-code-btn', 'passkey-code-error', 'code', async () => {
    Auth.setSignedIn(await createPasskey(API.passkey, { code: /** @type {string} */ (code) }));
    code = null;
    showCodePanel(false);
    await onSignedIn();
    showToast(t('passkey.created'), 'success');
  });

  el('passkey-code-skip').addEventListener('click', () => {
    code = null;
    showCodePanel(false);
    onCodeDismissed();
  });

  onPasskeyClick('passkey-add-btn', 'passkey-add-error', 'add', async () => {
    await createPasskey(API.passkey);
    showToast(t('passkey.created'), 'success');
  });
}

/**
 * Prepare the login view if the page was opened with a one-time code (#kode=...)
 * @returns {boolean} whether there was one
 */
export function openCodeFromAddress() {
  // A browser without passkeys keeps the code in the address, so the link can be copied elsewhere
  const supported = passkeysSupported();
  if (supported) code = takeCodeFromAddress();
  const found = supported ? !!code : location.hash.startsWith('#kode=');
  if (found) {
    el('passkey-code-error').textContent = supported ? '' : t('passkey.unsupported');
    el('passkey-code-btn').classList.toggle('hidden', !supported);
    showCodePanel(true);
  }
  return found;
}
