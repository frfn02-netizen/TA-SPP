require("./helpers/env");

const { test } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { verifySignature } = require("../src/services/payment/signature.service");
const {
    canTransition,
} = require("../src/services/payment/attempt-state");
const {
    isStatusCodeValid,
} = require("../src/services/payment/payment-status.helper");
const { amountsEqual } = require("../src/utils/money");
const { buildEventKey } = require("../src/services/payment/event-key");
const {
    STATUS_CODES,
    buildSignedWebhook,
    signPayload,
} = require("./helpers/webhook");

test("setiap status webhook menghasilkan signature yang valid", () => {
    const cases = [
        ["settlement", "200"],
        ["capture", "200"],
        ["pending", "201"],
        ["deny", "202"],
        ["expire", "407"],
        ["cancel", "200"],
        ["refund", "200"],
        ["chargeback", "200"],
    ];

    for (const [transactionStatus, statusCode] of cases) {
        const payload = buildSignedWebhook({
            orderId: `SPP-FIXTURE-${transactionStatus}`,
            grossAmount: "150000.00",
            transactionStatus,
        });

        assert.equal(payload.status_code, statusCode);
        assert.equal(
            verifySignature({
                orderId: payload.order_id,
                statusCode: payload.status_code,
                grossAmount: payload.gross_amount,
                signatureKey: payload.signature_key,
            }),
            true,
            `signature ${transactionStatus} seharusnya valid`
        );
    }
});

test("payload identik menghasilkan signature identik (siap uji duplikat)", () => {
    const options = {
        orderId: "SPP-FIXTURE-DUPLICATE",
        grossAmount: "150000.00",
        transactionStatus: "settlement",
    };

    const first = buildSignedWebhook(options);
    const second = buildSignedWebhook(options);

    assert.deepEqual(first, second);
    assert.equal(first.signature_key, second.signature_key);
});

test("mengubah gross_amount membatalkan signature", () => {
    const payload = buildSignedWebhook({
        orderId: "SPP-FIXTURE-AMOUNT",
        grossAmount: "150000.00",
    });

    assert.equal(
        verifySignature({
            orderId: payload.order_id,
            statusCode: payload.status_code,
            grossAmount: "1000.00",
            signatureKey: payload.signature_key,
        }),
        false
    );
});

test("signature tidak mencakup transaction_status (celah replay tercatat)", () => {
    // Midtrans menandatangani order_id, status_code, gross_amount, server key.
    // transaction_status dapat diubah tanpa membatalkan signature. Test ini
    // mengunci perilaku tersebut agar perbaikannya terlihat di diff berikutnya.
    const payload = buildSignedWebhook({
        orderId: "SPP-FIXTURE-REPLAY",
        grossAmount: "150000.00",
        transactionStatus: "settlement",
    });

    const tampered = {
        ...payload,
        transaction_status: "chargeback",
    };

    assert.equal(
        verifySignature({
            orderId: tampered.order_id,
            statusCode: tampered.status_code,
            grossAmount: tampered.gross_amount,
            signatureKey: tampered.signature_key,
        }),
        true
    );
});

test("guard konfigurasi menolak kunci live di luar production", () => {
    const backendDir = path.join(__dirname, "..");

    const result = spawnSync(
        process.execPath,
        ["-e", "require('./src/config')"],
        {
            cwd: backendDir,
            env: {
                ...process.env,
                NODE_ENV: "development",
                // MIDTRANS_SERVER_KEY: "Mid-server-live-key",
                // MIDTRANS_CLIENT_KEY: "Mid-client-live-key",
            },
            encoding: "utf8",
        }
    );

    assert.notEqual(result.status, 0);
    assert.match(
        `${result.stdout}${result.stderr}`,
        /tidak aman/i
    );
});

test("guard konfigurasi menerima kunci sandbox di test", () => {
    const backendDir = path.join(__dirname, "..");

    const result = spawnSync(
        process.execPath,
        ["-e", "require('./src/config')"],
        {
            cwd: backendDir,
            env: {
                ...process.env,
                NODE_ENV: "test",
                // MIDTRANS_SERVER_KEY: "SB-Mid-server-test",
                // MIDTRANS_CLIENT_KEY: "SB-Mid-client-test",
            },
            encoding: "utf8",
        }
    );

    assert.equal(result.status, 0, result.stderr);
});

test("helper memakai status code yang sama dengan kontrak Midtrans", () => {
    assert.equal(STATUS_CODES.settlement, "200");
    assert.equal(STATUS_CODES.pending, "201");
    assert.equal(STATUS_CODES.deny, "202");
    assert.equal(STATUS_CODES.expire, "407");
    assert.equal(STATUS_CODES.cancel, "200");
});

test("status_code harus cocok dengan transaction_status", () => {
    assert.equal(isStatusCodeValid("settlement", "200"), true);
    assert.equal(isStatusCodeValid("pending", "201"), true);
    assert.equal(isStatusCodeValid("deny", "202"), true);
    assert.equal(isStatusCodeValid("expire", "407"), true);
    assert.equal(isStatusCodeValid("settlement", "201"), false);
    assert.equal(isStatusCodeValid("expire", "200"), false);
    assert.equal(isStatusCodeValid("unknown", "200"), false);
});

test("signPayload dapat dipanggil dengan server key eksplisit", () => {
    const signature = signPayload({
        orderId: "SPP-FIXTURE-KEY",
        statusCode: "200",
        grossAmount: "150000.00",
        serverKey: "SB-Mid-server-test",
    });

    assert.match(signature, /^[a-f0-9]{128}$/);
});

test("out-of-order: expire setelah settlement tidak boleh menurunkan status", () => {
    assert.equal(canTransition("SETTLEMENT", "EXPIRE"), false);
    assert.equal(canTransition("SETTLEMENT", "CANCEL"), false);
    assert.equal(canTransition("SETTLEMENT", "DENY"), false);
    assert.equal(canTransition("SETTLEMENT", "SETTLEMENT"), false);

    assert.equal(canTransition("PENDING", "SETTLEMENT"), true);
    assert.equal(canTransition("EXPIRE", "SETTLEMENT"), true);
    assert.equal(canTransition("PENDING", "EXPIRE"), true);
    assert.equal(canTransition("PENDING", "CANCEL"), true);
    assert.equal(canTransition("PENDING", "DENY"), true);

    assert.equal(canTransition("CANCEL", "SETTLEMENT"), false);
    assert.equal(canTransition("DENY", "SETTLEMENT"), false);
    assert.equal(canTransition("SUPERSEDED", "SETTLEMENT"), true);
    assert.equal(canTransition("FAILED", "SETTLEMENT"), false);
});

test("mismatched amount: settlement dengan gross_amount berbeda harus ditolak", () => {
    assert.equal(
        amountsEqual("150000.00", "150000.00", "150000.00"),
        true
    );
    assert.equal(
        amountsEqual("150000.00", "1000.00", "150000.00"),
        false
    );
    assert.equal(
        amountsEqual("150000.00", "150000.0", "150000.00"),
        true
    );
    assert.equal(
        amountsEqual("150000.00", "150000.000", "150000.00"),
        false
    );
    assert.equal(
        amountsEqual("150000.00", null, "150000.00"),
        false
    );
});

test("event key stabil untuk payload yang sama", () => {
    const input = {
        orderId: "SPP-FIXTURE-EVENT",
        transactionStatus: "settlement",
        statusCode: "200",
        eventTime: "2026-01-01 10:00:00",
        grossAmount: "150000.00",
    };

    assert.equal(buildEventKey(input), buildEventKey(input));
    assert.match(buildEventKey(input), /^[a-f0-9]{64}$/);
    assert.notEqual(
        buildEventKey(input),
        buildEventKey({
            ...input,
            transactionStatus: "expire",
        })
    );
});

