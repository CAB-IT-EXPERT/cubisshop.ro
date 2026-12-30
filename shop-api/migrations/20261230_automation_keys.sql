CREATE TABLE IF NOT EXISTS shop_automation_keys (
    id CHAR(36) PRIMARY KEY,
    owner_id CHAR(36) NOT NULL,
    name VARCHAR(90) NOT NULL,
    token_hint VARCHAR(20) NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
    grants_json TEXT NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    expires_at DATETIME NULL,
    revoked_at DATETIME NULL,
    last_used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    minute_bucket BIGINT NULL,
    minute_calls INT UNSIGNED NOT NULL DEFAULT 0,
    INDEX idx_automation_owner (owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shop_automation_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    key_id CHAR(36) NOT NULL,
    operation VARCHAR(80) NOT NULL,
    status SMALLINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_events_key (key_id, id),
    INDEX idx_events_date (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

UPDATE shop_schema_meta SET meta_value='2026123003'
WHERE meta_key='schema_version' AND meta_value='2026123002';
