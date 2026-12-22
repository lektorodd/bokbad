<?php
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/response.php';

function isHttpsRequest() {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    if (!empty($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        return strtolower($_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https';
    }
    return false;
}

// Start session if not already started
function ensureSession() {
    if (session_status() === PHP_SESSION_NONE) {
        // Persist session cookie for 30 days so mobile homescreen webapp stays logged in
        $lifetime = defined('SESSION_LIFETIME') ? SESSION_LIFETIME : 60 * 60 * 24 * 30;
        ini_set('session.gc_maxlifetime', $lifetime);
        session_set_cookie_params([
            'lifetime' => $lifetime,
            'path' => '/',
            'secure' => isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
        session_start();
    }
}

// Check if user is authenticated
function isAuthenticated() {
    ensureSession();
    return isset($_SESSION['user_id']) && isset($_SESSION['username'])
        && getAccessError($_SESSION['user_id']) === null
        && sessionPasskeyExists();
}

// The shared passkeys, set up for the address Bokbad is opened at
function getPasskeys() {
    require_once __DIR__ . '/../passkey/Passkeys.php';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if (!in_array($host, ['bok.lektorodd.no', 'bokbad.lektorodd.no'], true)) {
        $host = 'bok.lektorodd.no';
    }
    return new Passkeys(Database::getInstance()->getConnection(), 'bokbad', "https://$host");
}

// False when this session began with a passkey that has since been removed in
// the admin app, for example because the phone is lost.
function sessionPasskeyExists() {
    static $exists = [];
    $id = $_SESSION['passkey_id'] ?? null;
    if ($id === null) {
        return true;
    }
    return $exists[$id] ??= getPasskeys()->isValid($id, $_SESSION['user_id']);
}

// Why this user may not use Bokbad, or null if they may.
// Looked up on every request so that a change in the admin app also ends
// sessions that are already open (they last 30 days).
function getAccessError($userId) {
    static $cache = [];
    if (!array_key_exists($userId, $cache)) {
        $db = Database::getInstance()->getConnection();
        $stmt = $db->prepare("
            SELECT u.is_active,
                   EXISTS(SELECT 1 FROM user_app_access a
                          WHERE a.user_id = u.id AND a.app_id = 'bokbad') AS has_access
            FROM users u WHERE u.id = ?
        ");
        $stmt->execute([$userId]);
        $user = $stmt->fetch();
        if (!$user || !$user['is_active']) {
            $cache[$userId] = 'Account is disabled';
        } elseif (!$user['has_access']) {
            $cache[$userId] = 'No access to Bokbad';
        } else {
            $cache[$userId] = null;
        }
    }
    return $cache[$userId];
}

// Get current user ID
function getCurrentUserId() {
    ensureSession();
    return $_SESSION['user_id'] ?? null;
}

// Get current user role
function getCurrentUserRole() {
    ensureSession();
    return $_SESSION['user_role'] ?? 'user';
}

// Check if current user is admin
function isAdmin() {
    return getCurrentUserRole() === 'admin';
}

// Get current user data
function getCurrentUser() {
    ensureSession();
    if (!isAuthenticated()) {
        return null;
    }
    
    return [
        'id' => $_SESSION['user_id'],
        'username' => $_SESSION['username'],
        'role' => $_SESSION['user_role'] ?? 'user',
        'must_change_password' => $_SESSION['must_change_password'] ?? false
    ];
}

// Require authentication (middleware)
function requireAuth() {
    if (!isAuthenticated()) {
        sendError('Authentication required', 401);
    }
}

// Require admin role (middleware)
function requireAdmin() {
    requireAuth();
    if (!isAdmin()) {
        sendError('Admin access required', 403);
    }
}

// Login user. $passkeyId is the passkey used, or null for a password.
function loginUser($userId, $username, $role = 'user', $mustChangePw = false, $passkeyId = null) {
    ensureSession();
    // Defend against session fixation by rotating session ID on auth.
    session_regenerate_id(true);
    $_SESSION['user_id'] = $userId;
    $_SESSION['username'] = $username;
    $_SESSION['user_role'] = $role;
    $_SESSION['must_change_password'] = (bool)$mustChangePw;
    $_SESSION['login_time'] = time();
    $_SESSION['passkey_id'] = $passkeyId;
}

// Logout user
function logoutUser() {
    ensureSession();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => '/',
            'secure' => isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
    }
    session_destroy();
}

// Verify password
function verifyUserPassword($username, $password) {
    $db = Database::getInstance()->getConnection();
    
    $stmt = $db->prepare("SELECT id, username, password_hash, role, must_change_password FROM users WHERE username = ?");
    $stmt->execute([$username]);
    $user = $stmt->fetch();
    
    if (!$user) {
        return false;
    }
    
    if (password_verify($password, $user['password_hash'])) {
        return [
            'id' => $user['id'],
            'username' => $user['username'],
            'role' => $user['role'] ?? 'user',
            'must_change_password' => (bool)$user['must_change_password']
        ];
    }
    
    return false;
}

// --- CSRF Protection ---

// Generate a CSRF token for the current session (if not already set)
function generateCsrfToken() {
    ensureSession();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

// Get the current CSRF token (without generating a new one)
function getCsrfToken() {
    ensureSession();
    return $_SESSION['csrf_token'] ?? null;
}

// Validate CSRF token from request header
function validateCsrfToken() {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = getCsrfToken();
    
    if (empty($sessionToken) || empty($token)) {
        return false;
    }
    
    return hash_equals($sessionToken, $token);
}

// Middleware: require valid CSRF token on mutation requests
function requireCsrf() {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    // Only enforce on mutation methods
    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'])) {
        if (!validateCsrfToken()) {
            sendError('Invalid or missing CSRF token', 403);
        }
    }
}

