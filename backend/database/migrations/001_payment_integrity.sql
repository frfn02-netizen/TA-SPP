-- 001_payment_integrity.sql
-- Append-only payment attempts, webhook deduplication, and audit trail.
-- Aman dijalankan ulang: setiap langkah DDL dijaga oleh information_schema.

SET @db := DATABASE();

-- --------------------------------------------------------------------------
-- 1. Legacy transaksi -> payment_attempt (satu kali, tidak destruktif)
-- --------------------------------------------------------------------------

SET @sql := COALESCE((
    SELECT IF(
        (SELECT COUNT(*) FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'transaksi') = 1
        AND (SELECT COUNT(*) FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt') = 0,
        'RENAME TABLE transaksi TO payment_attempt',
        'DO 0'
    )
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- --------------------------------------------------------------------------
-- 2. Kolom baru pada payment_attempt
-- --------------------------------------------------------------------------

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD COLUMN provider VARCHAR(30) NOT NULL DEFAULT ''MIDTRANS''',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'provider'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD COLUMN provider_transaction_id VARCHAR(100) NULL',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'provider_transaction_id'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD COLUMN expires_at DATETIME NULL',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'expires_at'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Baris PENDING lama belum punya expiry. Beri batas 24 jam dari created_at
-- agar tidak dianggap aktif selamanya.
UPDATE payment_attempt
SET expires_at = DATE_ADD(created_at, INTERVAL 24 HOUR)
WHERE
    transaction_status = 'PENDING'
    AND expires_at IS NULL;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD COLUMN superseded_at DATETIME NULL',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'superseded_at'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD COLUMN failure_reason VARCHAR(255) NULL',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'failure_reason'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- --------------------------------------------------------------------------
-- 3. Status enum dan presisi uang
-- --------------------------------------------------------------------------

SET @sql := COALESCE((
    SELECT IF(COLUMN_TYPE NOT LIKE '%SUPERSEDED%',
        'ALTER TABLE payment_attempt MODIFY COLUMN transaction_status ENUM(''PENDING'',''SETTLEMENT'',''EXPIRE'',''CANCEL'',''DENY'',''SUPERSEDED'',''FAILED'') NOT NULL DEFAULT ''PENDING''',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'transaction_status'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(NUMERIC_PRECISION < 15,
        'ALTER TABLE payment_attempt MODIFY COLUMN gross_amount DECIMAL(15,2) NOT NULL',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND COLUMN_NAME = 'gross_amount'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(NUMERIC_PRECISION < 15,
        'ALTER TABLE tagihan MODIFY COLUMN nominal DECIMAL(15,2) NOT NULL',
        'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tagihan'
      AND COLUMN_NAME = 'nominal'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- --------------------------------------------------------------------------
-- 4. Hapus anti-pattern satu baris per tagihan, tambah index
-- --------------------------------------------------------------------------

-- Index pengganti harus ada lebih dulu: foreign key memakai index unik lama.
SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD INDEX idx_payment_attempt_tagihan_status (tagihan_id, transaction_status)',
        'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND INDEX_NAME = 'idx_payment_attempt_tagihan_status'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) > 0,
        'ALTER TABLE payment_attempt DROP INDEX uk_transaksi_tagihan',
        'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND INDEX_NAME = 'uk_transaksi_tagihan'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD INDEX idx_payment_attempt_status (transaction_status)',
        'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND INDEX_NAME = 'idx_payment_attempt_status'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD INDEX idx_payment_attempt_created (created_at)',
        'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND INDEX_NAME = 'idx_payment_attempt_created'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := COALESCE((
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE payment_attempt ADD INDEX idx_payment_attempt_settlement (settlement_time)',
        'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_attempt'
      AND INDEX_NAME = 'idx_payment_attempt_settlement'
), 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- --------------------------------------------------------------------------
-- 5. payment_event: dedupe dan raw webhook log
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS payment_event (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    attempt_id INT NULL,
    tagihan_id INT NULL,

    provider VARCHAR(30) NOT NULL DEFAULT 'MIDTRANS',
    order_id VARCHAR(100) NOT NULL,

    event_key CHAR(64) NOT NULL,

    transaction_status VARCHAR(30) NOT NULL,
    status_code VARCHAR(10) NOT NULL,

    gross_amount DECIMAL(15,2) NOT NULL,

    transaction_time DATETIME NULL,
    settlement_time DATETIME NULL,

    raw_payload JSON NOT NULL,

    outcome ENUM(
        'RECEIVED',
        'PROCESSED',
        'DUPLICATE',
        'REJECTED',
        'IGNORED'
    ) NOT NULL DEFAULT 'RECEIVED',

    received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uk_payment_event_key (event_key),
    KEY idx_payment_event_order (order_id),
    KEY idx_payment_event_attempt (attempt_id),
    KEY idx_payment_event_received (received_at),

    CONSTRAINT fk_payment_event_attempt
        FOREIGN KEY (attempt_id)
        REFERENCES payment_attempt(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_payment_event_tagihan
        FOREIGN KEY (tagihan_id)
        REFERENCES tagihan(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT chk_payment_event_amount
        CHECK (gross_amount > 0)
);

-- --------------------------------------------------------------------------
-- 6. audit_log: immutable financial audit trail
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS audit_log (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    entity_type VARCHAR(50) NOT NULL,
    entity_id BIGINT NOT NULL,

    action VARCHAR(64) NOT NULL,

    actor_user_id INT NULL,

    before_state JSON NULL,
    after_state JSON NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    KEY idx_audit_entity (entity_type, entity_id),
    KEY idx_audit_created (created_at),

    CONSTRAINT fk_audit_actor
        FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- Trigger append-only hanya bisa dibuat bila server mengizinkannya. Pada
-- MySQL dengan binary logging aktif, pembuatan trigger membutuhkan SUPER
-- atau log_bin_trust_function_creators = 1. Bila tidak tersedia, tabel tetap
-- append-only karena kode aplikasi tidak pernah mengeluarkan UPDATE/DELETE.
SET @can_trigger := IF(
    @@log_bin = 0 OR @@log_bin_trust_function_creators = 1,
    1,
    0
);

SET @sql := IF(
    @can_trigger = 1,
    'DROP TRIGGER IF EXISTS trg_audit_log_no_update',
    'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
    @can_trigger = 1,
    'CREATE TRIGGER trg_audit_log_no_update BEFORE UPDATE ON audit_log FOR EACH ROW SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ''audit_log is append-only''',
    'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
    @can_trigger = 1,
    'DROP TRIGGER IF EXISTS trg_audit_log_no_delete',
    'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
    @can_trigger = 1,
    'CREATE TRIGGER trg_audit_log_no_delete BEFORE DELETE ON audit_log FOR EACH ROW SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ''audit_log is append-only''',
    'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
