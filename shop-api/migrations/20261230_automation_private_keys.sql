ALTER TABLE shop_automation_keys ADD COLUMN IF NOT EXISTS token_encrypted VARBINARY(128) NULL AFTER token_hash;

UPDATE shop_schema_meta SET meta_value='2026123004'
WHERE meta_key='schema_version' AND meta_value='2026123003';
