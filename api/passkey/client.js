// Browser side of the shared passkeys. Copied with the rest of this folder; import it from the app's frontend.

const toBytes = (text) =>
    Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const toText = (buffer) =>
    btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const passkeysSupported = () => !!window.PublicKeyCredential;

// True when the person closed the dialog or let it time out, which is not an error to show
export const isCancelled = (err) => err.name === 'NotAllowedError' || err.name === 'AbortError';

// The device already holds a passkey for this user
export const alreadyRegistered = (err) => err.name === 'InvalidStateError';

/**
 * Both functions take `post`: async (body) => parsed answer from the app's passkey endpoint.
 * It must throw when the answer is not a success. Call them straight from a click handler.
 */
export async function signInWithPasskey(post) {
    const { options } = await post({ action: 'login-options' });
    const { rawId, response } = await navigator.credentials.get({
        publicKey: { ...options, challenge: toBytes(options.challenge) },
    });
    return post({
        action: 'login',
        credential: {
            id: toText(rawId),
            clientDataJSON: toText(response.clientDataJSON),
            authenticatorData: toText(response.authenticatorData),
            signature: toText(response.signature),
            userHandle: response.userHandle ? toText(response.userHandle) : '',
        },
    });
}

/** With `code` the person is signed in afterwards. Without it they must be signed in already. */
export async function createPasskey(post, { code, label = deviceName() } = {}) {
    const { options } = await post({ action: 'register-options', ...(code && { code }) });
    const { response } = await navigator.credentials.create({
        publicKey: {
            ...options,
            challenge: toBytes(options.challenge),
            user: { ...options.user, id: toBytes(options.user.id) },
            excludeCredentials: options.excludeCredentials.map((c) => ({ ...c, id: toBytes(c.id) })),
        },
    });
    return post({
        action: 'register',
        label,
        credential: {
            clientDataJSON: toText(response.clientDataJSON),
            attestationObject: toText(response.attestationObject),
        },
    });
}

/** The code from a link like https://app/#kode=abcd-efgh-jkmn, removed from the address bar. */
export function takeCodeFromAddress() {
    const code = new URLSearchParams(location.hash.slice(1)).get('kode');
    if (code) history.replaceState(null, '', location.pathname + location.search);
    return code;
}

function deviceName() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    // iPadOS presents itself as a Mac
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Macintosh/.test(ua)) return 'Mac';
    if (/Windows/.test(ua)) return 'Windows';
    return 'Passkey';
}
