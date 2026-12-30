-- MariaDB. Apply in the Cubis database before deploying API 2026123002.
-- Includes the menu update from 2026123001 for sites upgrading from 2026122602.
USE `cabitro_cubisshop.ro`;

SET SESSION lock_wait_timeout = 10;
ALTER TABLE shop_categories
    ADD COLUMN IF NOT EXISTS icon_motion_trigger VARCHAR(8) NOT NULL DEFAULT 'both',
    ADD COLUMN IF NOT EXISTS icon_motion_target VARCHAR(8) NOT NULL DEFAULT 'both';

CREATE TABLE IF NOT EXISTS shop_mega_menu_settings (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    desktop_px TINYINT UNSIGNED NOT NULL DEFAULT 14,
    compact_px TINYINT UNSIGNED NOT NULL DEFAULT 12,
    revision INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO shop_mega_menu_settings (id) VALUES (1);

ALTER TABLE shop_shipping_methods ADD COLUMN IF NOT EXISTS payment_rules TEXT NULL;
ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS payment_method_label VARCHAR(120) NULL;

UPDATE shop_schema_meta SET meta_value='2026123002'
WHERE meta_key='schema_version'
  AND meta_value IN ('2026122602','2026123001')
  AND EXISTS (SELECT 1 FROM shop_mega_menu_settings WHERE id=1)
  AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND (
       (table_name='shop_categories' AND column_name IN ('icon_motion_trigger','icon_motion_target'))
    OR (table_name='shop_shipping_methods' AND column_name='payment_rules')
    OR (table_name='shop_orders' AND column_name='payment_method_label'))) = 4;
