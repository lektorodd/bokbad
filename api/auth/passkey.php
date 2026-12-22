<?php
// Signing in with a passkey, and creating one. The rules live in api/passkey/.
require_once __DIR__ . '/../utils/auth_middleware.php';
require_once __DIR__ . '/../utils/response.php';
require_once __DIR__ . '/../passkey/handler.php';

ensureSession();

handlePasskeyRequest(
    getPasskeys(),
    isAuthenticated() ? getCurrentUserId() : null,
    'requireCsrf',
    function ($userId, $passkeyId) {
        $db = Database::getInstance()->getConnection();
        $stmt = $db->prepare("SELECT id, username, role, must_change_password FROM users WHERE id = ?");
        $stmt->execute([$userId]);
        $user = $stmt->fetch();
        $user['must_change_password'] = (bool)$user['must_change_password'];

        loginUser($user['id'], $user['username'], $user['role'], $user['must_change_password'], $passkeyId);
        $db->prepare("UPDATE users SET last_login_at = NOW() WHERE id = ?")->execute([$user['id']]);

        return ['user' => $user, 'csrf_token' => generateCsrfToken()];
    }
);
