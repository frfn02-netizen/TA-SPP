const db = require("../../config/database");

/*
|--------------------------------------------------------------------------
| CHARGE CREATION
|--------------------------------------------------------------------------
| The tagihan row is locked before any attempt is created. This serializes
| concurrent POST /transaksi requests for the same bill.
*/

const lockTagihan = async (conn, tagihanId) => {
    const [rows] = await conn.execute(
        `
        SELECT
            t.*,
            s.user_id,
            s.nama
        FROM tagihan t
        JOIN siswa s
            ON s.id = t.siswa_id
        WHERE t.id = ?
        LIMIT 1
        FOR UPDATE
        `,
        [tagihanId]
    );

    return rows[0];
};

const findActivePendingAttempt = async (conn, tagihanId) => {
    const [rows] = await conn.execute(
        `
        SELECT *
        FROM payment_attempt
        WHERE
            tagihan_id = ?
            AND transaction_status = 'PENDING'
            AND expires_at > NOW()
        ORDER BY id DESC
        LIMIT 1
        FOR UPDATE
        `,
        [tagihanId]
    );

    return rows[0];
};

const supersedePendingAttempts = async (conn, tagihanId) => {
    const [result] = await conn.execute(
        `
        UPDATE payment_attempt
        SET
            transaction_status = 'SUPERSEDED',
            superseded_at = NOW()
        WHERE
            tagihan_id = ?
            AND transaction_status = 'PENDING'
        `,
        [tagihanId]
    );

    return result.affectedRows;
};

const createAttempt = async (
    conn,
    {
        tagihanId,
        orderId,
        grossAmount,
    }
) => {
    const [result] = await conn.execute(
        `
        INSERT INTO payment_attempt
        (
            tagihan_id,
            order_id,
            gross_amount,
            transaction_status,
            expires_at
        )
        VALUES (?, ?, ?, 'PENDING', DATE_ADD(NOW(), INTERVAL 24 HOUR))
        `,
        [tagihanId, orderId, grossAmount]
    );

    return result.insertId;
};

const setAttemptPayment = async (
    conn,
    id,
    {
        snapToken,
        paymentUrl,
    }
) => {
    await conn.execute(
        `
        UPDATE payment_attempt
        SET
            snap_token = ?,
            payment_url = ?
        WHERE
            id = ?
            AND transaction_status = 'PENDING'
        `,
        [snapToken, paymentUrl, id]
    );
};

const markAttemptFailed = async (conn, id, reason) => {
    await conn.execute(
        `
        UPDATE payment_attempt
        SET
            transaction_status = 'FAILED',
            failure_reason = ?
        WHERE
            id = ?
            AND transaction_status = 'PENDING'
        `,
        [String(reason ?? "Gateway error").slice(0, 255), id]
    );
};

/*
|--------------------------------------------------------------------------
| WEBHOOK PROCESSING
|--------------------------------------------------------------------------
| payment_event is inserted before the attempt is locked. Its unique
| event_key is the deduplication guard.
*/

const insertPaymentEvent = async (
    conn,
    {
        orderId,
        eventKey,
        transactionStatus,
        statusCode,
        grossAmount,
        transactionTime,
        settlementTime,
        rawPayload,
    }
) => {
    const [result] = await conn.execute(
        `
        INSERT INTO payment_event
        (
            provider,
            order_id,
            event_key,
            transaction_status,
            status_code,
            gross_amount,
            transaction_time,
            settlement_time,
            raw_payload,
            outcome
        )
        VALUES ('MIDTRANS', ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED')
        `,
        [
            orderId,
            eventKey,
            transactionStatus,
            statusCode,
            grossAmount,
            transactionTime,
            settlementTime,
            JSON.stringify(rawPayload),
        ]
    );

    return result.insertId;
};

const finishPaymentEvent = async (
    conn,
    id,
    {
        attemptId = null,
        tagihanId = null,
        outcome,
    }
) => {
    await conn.execute(
        `
        UPDATE payment_event
        SET
            attempt_id = COALESCE(?, attempt_id),
            tagihan_id = COALESCE(?, tagihan_id),
            outcome = ?
        WHERE id = ?
        `,
        [attemptId, tagihanId, outcome, id]
    );
};

const lockAttemptByOrderId = async (conn, orderId) => {
    const [rows] = await conn.execute(
        `
        SELECT *
        FROM payment_attempt
        WHERE order_id = ?
        LIMIT 1
        FOR UPDATE
        `,
        [orderId]
    );

    return rows[0];
};

const findAttemptByOrderId = async (conn, orderId) => {
    const [rows] = await conn.execute(
        `
        SELECT id, tagihan_id
        FROM payment_attempt
        WHERE order_id = ?
        LIMIT 1
        `,
        [orderId]
    );

    return rows[0];
};

const updateAttemptStatus = async (
    conn,
    id,
    {
        transactionStatus,
        paymentType,
        transactionTime,
        settlementTime,
        paidAt,
    }
) => {
    const [result] = await conn.execute(
        `
        UPDATE payment_attempt
        SET
            transaction_status = ?,
            payment_type = ?,
            transaction_time = ?,
            settlement_time = ?,
            paid_at = ?
        WHERE id = ?
        `,
        [
            transactionStatus,
            paymentType,
            transactionTime,
            settlementTime,
            paidAt,
            id,
        ]
    );

    return result.affectedRows;
};

/*
|--------------------------------------------------------------------------
| READ MODELS
|--------------------------------------------------------------------------
*/

const findAll = async () => {
    const [rows] = await db.execute(`
        SELECT
            pa.*,
            s.nama,
            tg.bulan,
            tg.tahun
        FROM payment_attempt pa
        JOIN tagihan tg
            ON tg.id = pa.tagihan_id
        JOIN siswa s
            ON s.id = tg.siswa_id
        WHERE pa.transaction_status NOT IN ('SUPERSEDED', 'FAILED')
        ORDER BY pa.created_at DESC
    `);

    return rows;
};

const findById = async (id) => {
    const [rows] = await db.execute(
        `
        SELECT *
        FROM payment_attempt
        WHERE id = ?
        LIMIT 1
        `,
        [id]
    );

    return rows[0];
};

const findByUserId = async (userId) => {
    const [rows] = await db.execute(
        `
        SELECT
            pa.*,
            tg.bulan,
            tg.tahun,
            tg.nominal,
            tg.status,
            s.nama,
            s.nisn
        FROM payment_attempt pa
        JOIN tagihan tg
            ON tg.id = pa.tagihan_id
        JOIN siswa s
            ON s.id = tg.siswa_id
        WHERE s.user_id = ?
          AND pa.transaction_status NOT IN ('SUPERSEDED', 'FAILED')
        ORDER BY pa.created_at DESC
        `,
        [userId]
    );

    return rows;
};

const findByIdAndUserId = async (id, userId) => {
    const [rows] = await db.execute(
        `
        SELECT
            pa.*,
            tg.bulan,
            tg.tahun,
            tg.nominal,
            tg.status,
            s.nama,
            s.nisn
        FROM payment_attempt pa
        JOIN tagihan tg
            ON tg.id = pa.tagihan_id
        JOIN siswa s
            ON s.id = tg.siswa_id
        WHERE
            pa.id = ?
            AND s.user_id = ?
        LIMIT 1
        `,
        [id, userId]
    );

    return rows[0];
};

module.exports = {
    lockTagihan,
    findActivePendingAttempt,
    supersedePendingAttempts,
    createAttempt,
    setAttemptPayment,
    markAttemptFailed,
    insertPaymentEvent,
    finishPaymentEvent,
    lockAttemptByOrderId,
    findAttemptByOrderId,
    updateAttemptStatus,
    findAll,
    findById,
    findByUserId,
    findByIdAndUserId,
};
