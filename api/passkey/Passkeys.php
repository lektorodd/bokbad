<?php
// Shared passkeys for the apps on lektorodd.no.
//
// The admin repo is the source. Copy the whole api/passkey/ folder unchanged into each app,
// and see README.md in this folder for how an app uses it.

require_once __DIR__ . '/webauthn/WebAuthn.php';

use lbuchs\WebAuthn\WebAuthn;
use lbuchs\WebAuthn\Binary\ByteBuffer;

// Message is safe to show in an API response; code is the HTTP status.
class PasskeyException extends Exception {}

class Passkeys {
    const RP_ID = 'lektorodd.no';
    const RP_NAME = 'lektorodd.no';
    const CHALLENGE_SECONDS = 300;
    const CODE_DAYS = 7;
    const MAX_FAILURES_PER_IP = 20;
    const LOCKOUT_MINUTES = 15;

    // No 0/o or 1/l/i, so a code can be read aloud
    const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
    // Marks passkey failures in the shared login_attempts table
    const ATTEMPT_NAME = '(passkey)';

    private $db;
    private $appId;
    private $origin;

    /**
     * @param PDO    $db     connection to the shared database
     * @param string $appId  id in platform_apps
     * @param string $origin this app's own address, e.g. https://bokbad.lektorodd.no
     */
    public function __construct(PDO $db, $appId, $origin) {
        $this->db = $db;
        $this->appId = $appId;
        $this->origin = $origin;
    }

    // ── Signing in ──

    public function loginOptions() {
        $webauthn = $this->webauthn();
        // No list of keys: the phone shows the ones it has, so no username is needed
        $args = $webauthn->getGetArgs([], self::CHALLENGE_SECONDS, true, true, true, true, true, 'required');
        $this->rememberChallenge('login', $webauthn);
        return $args->publicKey;
    }

    /** @return array{user_id:int, passkey_id:int} */
    public function login($credential) {
        $this->guardAttempts();
        $challenge = $this->takeChallenge('login');
        $id = $this->decode($credential, 'id');
        $clientData = $this->decode($credential, 'clientDataJSON');
        $this->requireOwnOrigin($clientData);

        $stmt = $this->db->prepare("
            SELECT p.id, p.user_id, p.public_key, p.sign_count, u.passkey_handle
            FROM user_passkeys p JOIN users u ON u.id = p.user_id
            WHERE p.credential_id = ?
        ");
        $stmt->execute([$id]);
        $key = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$key || !hash_equals((string)$key['passkey_handle'], $this->decode($credential, 'userHandle'))) {
            $this->recordFailure();
            throw new PasskeyException('Unknown passkey', 401);
        }

        $webauthn = $this->webauthn();
        try {
            $webauthn->processGet(
                $clientData,
                $this->decode($credential, 'authenticatorData'),
                $this->decode($credential, 'signature'),
                $key['public_key'],
                $challenge,
                (int)$key['sign_count'],
                true
            );
        } catch (Throwable $e) { // malformed input makes the library throw more than WebAuthnException
            $this->recordFailure();
            throw new PasskeyException('Passkey not accepted', 401);
        }

        // Checked after the signature, so only the owner learns about the account
        $this->requireAccess($key['user_id']);

        $this->db->prepare("UPDATE user_passkeys SET sign_count = ?, last_used_at = NOW() WHERE id = ?")
            ->execute([$webauthn->getSignatureCounter() ?? 0, $key['id']]);

        return ['user_id' => (int)$key['user_id'], 'passkey_id' => (int)$key['id']];
    }

    /**
     * Whether a passkey still exists. Call it on every request in a session that began with a
     * passkey, so that removing a lost phone's key in admin also signs that phone out.
     */
    public function isValid($passkeyId, $userId) {
        $stmt = $this->db->prepare("SELECT 1 FROM user_passkeys WHERE id = ? AND user_id = ?");
        $stmt->execute([$passkeyId, $userId]);
        return (bool)$stmt->fetchColumn();
    }

    // ── Creating a passkey ──

    /** For a signed-in user. */
    public function registerOptions($userId) {
        $user = $this->requireAccess($userId);
        // Anyone who guessed a start password could otherwise attach their own key
        if ($user['must_change_password']) {
            throw new PasskeyException('Password change required', 403);
        }
        return $this->createOptions($user, null);
    }

    /** For someone with a one-time code from admin. The code is not used up until the key is saved. */
    public function registerOptionsWithCode($code) {
        $this->guardAttempts();
        $hash = self::hashCode($code);
        $stmt = $this->db->prepare(
            "SELECT user_id FROM user_passkey_codes WHERE code_hash = ? AND used_at IS NULL AND expires_at > NOW()"
        );
        $stmt->execute([$hash]);
        $userId = $stmt->fetchColumn();
        if (!$userId) {
            $this->recordFailure();
            throw new PasskeyException('Invalid or expired code', 401);
        }
        return $this->createOptions($this->requireAccess($userId), $hash);
    }

    /**
     * Finishes either kind of registration.
     * @param int|null $sessionUserId the signed-in user, if any
     * @return array{user_id:int, passkey_id:int, used_code:bool}
     */
    public function register($credential, $label, $sessionUserId) {
        $pending = $_SESSION['passkey_register'] ?? null;
        unset($_SESSION['passkey_register']);
        $challenge = $this->takeChallenge('register');
        if (!$pending) {
            throw new PasskeyException('Registration not started', 400);
        }
        $userId = $pending['user_id'];
        $codeHash = $pending['code_hash'];
        if ($codeHash === null && (int)$sessionUserId !== $userId) {
            throw new PasskeyException('Authentication required', 401);
        }

        $clientData = $this->decode($credential, 'clientDataJSON');
        $this->requireOwnOrigin($clientData);
        try {
            $key = $this->webauthn()->processCreate(
                $clientData, $this->decode($credential, 'attestationObject'), $challenge, true
            );
        } catch (Throwable $e) {
            throw new PasskeyException('Passkey not accepted', 400);
        }

        $this->db->beginTransaction();
        try {
            $user = $this->requireAccess($userId);
            if ($codeHash !== null) {
                $this->useCode($codeHash, $user);
            }
            $this->db->prepare("
                INSERT INTO user_passkeys (user_id, credential_id, public_key, sign_count, label, created_app, last_used_at)
                VALUES (?, ?, ?, ?, ?, ?, NOW())
            ")->execute([
                $userId, $key->credentialId, $key->credentialPublicKey, $key->signatureCounter ?? 0,
                self::cleanLabel($label), $this->appId,
            ]);
            $passkeyId = (int)$this->db->lastInsertId();
            $this->db->commit();
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
        return ['user_id' => $userId, 'passkey_id' => $passkeyId, 'used_code' => $codeHash !== null];
    }

    // ── Used by admin ──

    /** Makes a new code and cancels earlier unused ones. The code can't be read back later. */
    public static function createCode(PDO $db, $userId) {
        $code = '';
        for ($i = 0; $i < 12; $i++) {
            $code .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
        }
        $db->prepare("DELETE FROM user_passkey_codes WHERE user_id = ? AND used_at IS NULL")->execute([$userId]);
        $db->prepare("
            INSERT INTO user_passkey_codes (user_id, code_hash, expires_at)
            VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))
        ")->execute([$userId, self::hashCode($code), self::CODE_DAYS]);
        return implode('-', str_split($code, 4));
    }

    public static function listFor(PDO $db, $userId) {
        $stmt = $db->prepare("
            SELECT id, label, created_app, created_at, last_used_at
            FROM user_passkeys WHERE user_id = ? ORDER BY created_at
        ");
        $stmt->execute([$userId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // ── Internals ──

    private static function hashCode($code) {
        $plain = is_string($code) ? preg_replace('/[^a-z0-9]/', '', strtolower($code)) : '';
        return hash('sha256', $plain);
    }

    private static function cleanLabel($label) {
        $label = is_string($label) ? trim($label) : '';
        return $label === '' ? 'Passkey' : mb_substr($label, 0, 100);
    }

    private function webauthn() {
        return new WebAuthn(self::RP_NAME, self::RP_ID, ['none'], true);
    }

    private function createOptions($user, $codeHash) {
        if ($user['passkey_handle'] === null) {
            // The condition keeps the first handle if two requests race
            $this->db->prepare("UPDATE users SET passkey_handle = ? WHERE id = ? AND passkey_handle IS NULL")
                ->execute([bin2hex(random_bytes(32)), $user['id']]);
            $user = $this->requireAccess($user['id']);
        }
        $stmt = $this->db->prepare("SELECT credential_id FROM user_passkeys WHERE user_id = ?");
        $stmt->execute([$user['id']]);
        $existing = $stmt->fetchAll(PDO::FETCH_COLUMN);

        $webauthn = $this->webauthn();
        $args = $webauthn->getCreateArgs(
            $user['passkey_handle'], $user['username'], $user['display_name'] ?: $user['username'],
            self::CHALLENGE_SECONDS, 'required', 'required', null, $existing
        );
        $this->rememberChallenge('register', $webauthn);
        $_SESSION['passkey_register'] = ['user_id' => (int)$user['id'], 'code_hash' => $codeHash];
        return $args->publicKey;
    }

    private function useCode($codeHash, $user) {
        $stmt = $this->db->prepare("
            UPDATE user_passkey_codes SET used_at = NOW()
            WHERE code_hash = ? AND user_id = ? AND used_at IS NULL AND expires_at > NOW()
        ");
        $stmt->execute([$codeHash, $user['id']]);
        if ($stmt->rowCount() !== 1) {
            throw new PasskeyException('Invalid or expired code', 401);
        }
        // A start password that was never changed is known to others. Replace it with one nobody knows.
        if ($user['must_change_password']) {
            $this->db->prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?")
                ->execute([password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT), $user['id']]);
        }
    }

    private function requireAccess($userId) {
        $stmt = $this->db->prepare("
            SELECT u.id, u.username, u.display_name, u.must_change_password, u.passkey_handle
            FROM users u JOIN user_app_access a ON a.user_id = u.id AND a.app_id = ?
            WHERE u.id = ? AND u.is_active = 1
        ");
        $stmt->execute([$this->appId, $userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$user) {
            throw new PasskeyException('No access to this app', 403);
        }
        return $user;
    }

    private function rememberChallenge($type, WebAuthn $webauthn) {
        $_SESSION['passkey_challenge'] = [
            'type' => $type,
            'value' => $webauthn->getChallenge()->getBinaryString(),
            'expires' => time() + self::CHALLENGE_SECONDS,
        ];
    }

    // Each challenge works once
    private function takeChallenge($type) {
        $challenge = $_SESSION['passkey_challenge'] ?? null;
        unset($_SESSION['passkey_challenge']);
        if (!$challenge || $challenge['type'] !== $type || $challenge['expires'] < time()) {
            throw new PasskeyException('The request has expired, try again', 400);
        }
        return $challenge['value'];
    }

    // The library accepts every subdomain of lektorodd.no. Only this app's own address is right here.
    private function requireOwnOrigin($clientDataJson) {
        $data = json_decode($clientDataJson, true);
        if (!is_array($data) || ($data['origin'] ?? null) !== $this->origin || !empty($data['crossOrigin'])) {
            throw new PasskeyException('Wrong origin', 403);
        }
    }

    private function decode($credential, $field) {
        $value = is_array($credential) ? ($credential[$field] ?? null) : null;
        if (!is_string($value) || $value === '') {
            throw new PasskeyException('Incomplete passkey response', 400);
        }
        return ByteBuffer::fromBase64Url($value)->getBinaryString();
    }

    private function guardAttempts() {
        $stmt = $this->db->prepare("
            SELECT COUNT(*) FROM login_attempts
            WHERE ip_address = ? AND username = ? AND attempt_time > DATE_SUB(NOW(), INTERVAL ? MINUTE)
        ");
        $stmt->execute([$this->ip(), self::ATTEMPT_NAME, self::LOCKOUT_MINUTES]);
        if ($stmt->fetchColumn() >= self::MAX_FAILURES_PER_IP) {
            throw new PasskeyException('Too many attempts, try again later', 429);
        }
    }

    private function recordFailure() {
        $this->db->prepare("INSERT INTO login_attempts (ip_address, username) VALUES (?, ?)")
            ->execute([$this->ip(), self::ATTEMPT_NAME]);
    }

    private function ip() {
        return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    }
}
