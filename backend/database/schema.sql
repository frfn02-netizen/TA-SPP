DROP TABLE IF EXISTS payment_event;
DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS payment_attempt;
DROP TABLE IF EXISTS tagihan;
DROP TABLE IF EXISTS siswa;
DROP TABLE IF EXISTS tahun_ajaran;
DROP TABLE IF EXISTS kelas;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,

    username VARCHAR(50) NOT NULL UNIQUE,

    password VARCHAR(255) NOT NULL,

    role ENUM(
        'ADMIN',
        'SISWA'
    ) NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    last_login DATETIME NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE kelas (
    id INT AUTO_INCREMENT PRIMARY KEY,

    tingkat ENUM(
        'X',
        'XI',
        'XII'
    ) NOT NULL,

    jurusan VARCHAR(50) NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_kelas (
        tingkat,
        jurusan
    )
);

CREATE TABLE siswa (
    id INT AUTO_INCREMENT PRIMARY KEY,

    user_id INT NOT NULL,

    kelas_id INT NOT NULL,

    nisn VARCHAR(20) NOT NULL UNIQUE,

    nama VARCHAR(150) NOT NULL,

    jenis_kelamin ENUM(
        'L',
        'P'
    ) NOT NULL,

    alamat TEXT NULL,

    no_hp VARCHAR(20) NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_siswa_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_siswa_kelas
        FOREIGN KEY (kelas_id)
        REFERENCES kelas(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE TABLE tahun_ajaran (
    id INT AUTO_INCREMENT PRIMARY KEY,

    nama VARCHAR(20) NOT NULL UNIQUE,

    semester ENUM(
        'GANJIL',
        'GENAP'
    ) NOT NULL,

    aktif BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE tagihan (
    id INT AUTO_INCREMENT PRIMARY KEY,

    siswa_id INT NOT NULL,

    tahun_ajaran_id INT NOT NULL,

    bulan TINYINT NOT NULL,

    tahun SMALLINT NOT NULL,

    nominal DECIMAL(15,2) NOT NULL,

    jatuh_tempo DATE NOT NULL,

    status ENUM(
        'BELUM_LUNAS',
        'LUNAS'
    ) NOT NULL DEFAULT 'BELUM_LUNAS',

    keterangan TEXT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_tagihan_siswa
        FOREIGN KEY (siswa_id)
        REFERENCES siswa(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_tagihan_tahun_ajaran
        FOREIGN KEY (tahun_ajaran_id)
        REFERENCES tahun_ajaran(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT chk_nominal
        CHECK (nominal > 0),

    CONSTRAINT chk_bulan
        CHECK (bulan BETWEEN 1 AND 12),

    UNIQUE KEY uk_tagihan_periode (
        siswa_id,
        tahun_ajaran_id,
        bulan,
        tahun
    ),

    INDEX idx_tagihan_status (status),

    INDEX idx_tagihan_siswa (siswa_id)
);

/*
|--------------------------------------------------------------------------
| PAYMENT ATTEMPTS
|--------------------------------------------------------------------------
| Append-only. Satu tagihan boleh punya banyak attempt. order_id dan
| midtrans_response tidak pernah diubah setelah dibuat.
*/

CREATE TABLE payment_attempt (
    id INT AUTO_INCREMENT PRIMARY KEY,

    tagihan_id INT NOT NULL,

    order_id VARCHAR(100) NOT NULL,

    provider VARCHAR(30) NOT NULL DEFAULT 'MIDTRANS',

    provider_transaction_id VARCHAR(100) NULL,

    gross_amount DECIMAL(15,2) NOT NULL,

    transaction_status ENUM(
        'PENDING',
        'SETTLEMENT',
        'EXPIRE',
        'CANCEL',
        'DENY',
        'SUPERSEDED',
        'FAILED'
    ) NOT NULL DEFAULT 'PENDING',

    payment_type VARCHAR(50) NULL,

    snap_token TEXT NULL,

    payment_url TEXT NULL,

    expires_at DATETIME NULL,

    superseded_at DATETIME NULL,

    failure_reason VARCHAR(255) NULL,

    transaction_time DATETIME NULL,

    settlement_time DATETIME NULL,

    paid_at DATETIME NULL,

    -- Dipertahankan untuk data legacy. Kode baru tidak menulis kolom ini.
    midtrans_response JSON NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_payment_attempt_tagihan
        FOREIGN KEY (tagihan_id)
        REFERENCES tagihan(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT chk_attempt_gross_amount
        CHECK (gross_amount > 0),

    UNIQUE KEY uk_payment_attempt_order_id (order_id),

    INDEX idx_payment_attempt_tagihan_status (
        tagihan_id,
        transaction_status
    ),

    INDEX idx_payment_attempt_status (transaction_status),

    INDEX idx_payment_attempt_created (created_at),

    INDEX idx_payment_attempt_settlement (settlement_time)
);

/*
|--------------------------------------------------------------------------
| PAYMENT EVENTS
|--------------------------------------------------------------------------
| Raw webhook log sekaligus deduplication key. event_key = SHA256 dari
| identitas event Midtrans.
*/

CREATE TABLE payment_event (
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

    INDEX idx_payment_event_order (order_id),

    INDEX idx_payment_event_attempt (attempt_id),

    INDEX idx_payment_event_received (received_at),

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

/*
|--------------------------------------------------------------------------
| AUDIT LOG
|--------------------------------------------------------------------------
| Append-only. Trigger menolak UPDATE dan DELETE.
*/

CREATE TABLE audit_log (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    entity_type VARCHAR(50) NOT NULL,
    entity_id BIGINT NOT NULL,

    action VARCHAR(64) NOT NULL,

    actor_user_id INT NULL,

    before_state JSON NULL,
    after_state JSON NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_audit_entity (entity_type, entity_id),

    INDEX idx_audit_created (created_at),

    CONSTRAINT fk_audit_actor
        FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- Trigger append-only hanya bisa dibuat bila server mengizinkannya. Pada
-- MySQL dengan binary logging aktif, pembuatan trigger membutuhkan SUPER
-- atau log_bin_trust_function_creators = 1.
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
