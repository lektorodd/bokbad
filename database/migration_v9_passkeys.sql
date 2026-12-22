-- Migration v9: Bokbad accepts passkeys
-- Run database/migration_passkeys.sql from the admin repo first. It creates the shared tables.
-- Lets the admin app include Bokbad's link when it makes a one-time code.

UPDATE platform_apps SET supports_passkey = 1 WHERE id = 'bokbad';
