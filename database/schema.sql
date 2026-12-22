-- Book Tracking App Database Schema
-- MySQL Database Setup
-- This is the complete, current schema (includes all migrations through v8)
-- It also includes the shared user tables from the admin app (is_active,
-- last_login_at, must_change_password, platform_apps, user_app_access, passkey_handle and user_passkey*),
-- because Bokbad needs them to log users in

-- Create database (run this first)
-- CREATE DATABASE bokbad CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE bokbad;

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin','user') NOT NULL DEFAULT 'user',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    must_change_password TINYINT(1) NOT NULL DEFAULT 0,
    last_login_at TIMESTAMP NULL DEFAULT NULL,
    display_name VARCHAR(200) DEFAULT NULL,
    passkey_handle CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE COMMENT 'Opaque id stored in the passkey',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Failed logins (brute-force protection)
CREATE TABLE IF NOT EXISTS login_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ip_address VARCHAR(45) NOT NULL COMMENT 'IPv4 or IPv6 address',
    username VARCHAR(100) NOT NULL,
    attempt_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ip_username (ip_address, username),
    INDEX idx_attempt_time (attempt_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Apps on the platform, and which users may open them
CREATE TABLE IF NOT EXISTS platform_apps (
    id VARCHAR(50) PRIMARY KEY,
    display_name VARCHAR(200) NOT NULL,
    url VARCHAR(500),
    icon VARCHAR(10) DEFAULT '📱',
    supports_passkey TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO platform_apps (id, display_name, icon, supports_passkey) VALUES ('bokbad', 'Bokbad', '📚', 1);

CREATE TABLE IF NOT EXISTS user_app_access (
    user_id INT NOT NULL,
    app_id VARCHAR(50) NOT NULL,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, app_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (app_id) REFERENCES platform_apps(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Passkeys, shared by all apps (same as migration_passkeys.sql in the admin repo)
CREATE TABLE IF NOT EXISTS user_passkeys (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    credential_id VARBINARY(1023) NOT NULL,
    public_key TEXT NOT NULL,
    sign_count INT UNSIGNED NOT NULL DEFAULT 0,
    label VARCHAR(100) NOT NULL,
    created_app VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_used_at DATETIME NULL,
    UNIQUE KEY uq_credential (credential_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One-time codes for creating a passkey without a password. Only the hash is stored.
CREATE TABLE IF NOT EXISTS user_passkey_codes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    code_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Books table
CREATE TABLE IF NOT EXISTS bokbad_books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(500) NOT NULL,
    authors JSON COMMENT 'Array of author names',
    cover_image VARCHAR(500) COMMENT 'URL to uploaded image',
    tags JSON COMMENT 'Legacy - migrated to genres/topics',
    genres JSON COMMENT 'Array of genre labels',
    topics JSON COMMENT 'Array of topic labels',
    status ENUM('want-to-read', 'reading', 'read', 'up-next') NOT NULL DEFAULT 'want-to-read',
    thoughts TEXT COMMENT 'Personal notes and key takeaways',
    start_date DATE,
    finish_date DATE,
    finish_date_precision ENUM('day','month','year') NOT NULL DEFAULT 'day',
    isbn VARCHAR(20) COMMENT 'For metadata lookup',
    is_audiobook TINYINT(1) NOT NULL DEFAULT 0,
    format ENUM('paper','ebook','audiobook') NOT NULL DEFAULT 'paper',
    total_pages INT COMMENT 'Total number of pages in book',
    current_page INT DEFAULT 0 COMMENT 'Current reading position',
    total_duration_min INT COMMENT 'Total audiobook duration in minutes',
    current_duration_min INT DEFAULT 0 COMMENT 'Current listening position in minutes',
    current_percentage DECIMAL(5,2) DEFAULT 0 COMMENT 'Current e-book progress percentage',
    series_id INT DEFAULT NULL,
    series_order INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_status (user_id, status),
    INDEX idx_user_created (user_id, created_at),
    INDEX idx_status (status),
    INDEX idx_finish_date (finish_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reading sessions table
CREATE TABLE IF NOT EXISTS bokbad_reading_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    book_id INT NOT NULL,
    session_date DATE NOT NULL,
    duration_minutes INT COMMENT 'Reading duration in minutes',
    pages_read INT COMMENT 'Number of pages read',
    notes TEXT COMMENT 'Session notes',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES bokbad_books(id) ON DELETE CASCADE,
    INDEX idx_user_date (user_id, session_date),
    INDEX idx_book_date (book_id, session_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reading goals table
CREATE TABLE IF NOT EXISTS bokbad_reading_goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    year INT NOT NULL,
    target_books INT DEFAULT NULL,
    target_pages INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY idx_user_year (user_id, year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Series tracking table
CREATE TABLE IF NOT EXISTS bokbad_series (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(500) NOT NULL,
    total_books INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add FK for series on books
ALTER TABLE bokbad_books
    ADD FOREIGN KEY (series_id) REFERENCES bokbad_series(id) ON DELETE SET NULL;

-- Feedback submissions
CREATE TABLE IF NOT EXISTS platform_feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    username VARCHAR(100) NOT NULL,
    app_id VARCHAR(50) NOT NULL DEFAULT 'bokbad',
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_app_created (app_id, created_at),
    INDEX idx_user (user_id),
    CONSTRAINT fk_platform_feedback_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Migration tracking (used by api/utils/migrate.php)
CREATE TABLE IF NOT EXISTS bokbad_migrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    filename VARCHAR(255) NOT NULL UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_filename (filename)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- For development: create a test user by running database/seed.sql
