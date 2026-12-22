<?php
// The HTTP side of Passkeys, shared by all apps. Needs the app's own response.php.
require_once __DIR__ . '/Passkeys.php';

/**
 * Answers POST {action, ...}:
 *   login-options                          → {options}
 *   login            {credential}          → whatever $signIn returns
 *   register-options {code?}               → {options}
 *   register         {credential, label?}  → same, or {registered} when already signed in
 *
 * @param int|null $sessionUserId the signed-in user, never the one a parent acts as
 * @param callable $checkCsrf     called before a signed-in user adds a key
 * @param callable $signIn        fn(int $userId, int $passkeyId): array — starts the app's session
 */
function handlePasskeyRequest(Passkeys $passkeys, $sessionUserId, callable $checkCsrf, callable $signIn) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        sendError('Method not allowed', 405);
    }
    $data = getJsonInput();
    try {
        switch ($data['action'] ?? '') {
            case 'login-options':
                sendSuccess(['options' => $passkeys->loginOptions()]);
            case 'login':
                $result = $passkeys->login($data['credential'] ?? null);
                sendSuccess($signIn($result['user_id'], $result['passkey_id']));
            case 'register-options':
                if (isset($data['code'])) {
                    sendSuccess(['options' => $passkeys->registerOptionsWithCode($data['code'])]);
                }
                if (!$sessionUserId) {
                    sendError('Authentication required', 401);
                }
                $checkCsrf();
                sendSuccess(['options' => $passkeys->registerOptions($sessionUserId)]);
            case 'register':
                if ($sessionUserId) {
                    $checkCsrf();
                }
                $result = $passkeys->register($data['credential'] ?? null, $data['label'] ?? '', $sessionUserId);
                if ($result['used_code']) {
                    sendSuccess($signIn($result['user_id'], $result['passkey_id']));
                }
                sendSuccess(['registered' => true]);
            default:
                sendError('Unknown action', 400);
        }
    } catch (PasskeyException $e) {
        sendError($e->getMessage(), $e->getCode());
    }
}
