const crypto = require("node:crypto");
const config = require("../../src/config");

/*
|--------------------------------------------------------------------------
| MIDTRANS WEBHOOK FIXTURES
|--------------------------------------------------------------------------
| Signature mengikuti kontrak Midtrans:
| SHA512(order_id + status_code + gross_amount + server_key)
|
| Catatan: transaction_status dan fraud_status TIDAK ikut ditandatangani
| oleh Midtrans. Helper ini sengaja setia pada kontrak tersebut.
*/

const STATUS_CODES = Object.freeze({
    capture: "200",
    settlement: "200",
    pending: "201",
    deny: "202",
    expire: "407",
    cancel: "200",
    refund: "200",
    partial_refund: "200",
    chargeback: "200",
});

const normalizeAmount = (grossAmount) =>
    typeof grossAmount === "number"
        ? grossAmount.toFixed(2)
        : String(grossAmount);

const signPayload = ({
    orderId,
    statusCode,
    grossAmount,
    serverKey = config.midtrans.serverKey,
}) =>
    crypto
        .createHash("sha512")
        .update(orderId + statusCode + normalizeAmount(grossAmount) + serverKey)
        .digest("hex");

const buildWebhookPayload = ({
    orderId,
    grossAmount,
    transactionStatus = "settlement",
    statusCode,
    fraudStatus = "accept",
    paymentType = "qris",
    transactionTime = "2026-01-01 10:00:00",
    settlementTime = null,
    ...overrides
} = {}) => ({
    order_id: orderId,
    status_code: statusCode ?? STATUS_CODES[transactionStatus] ?? "200",
    gross_amount: normalizeAmount(grossAmount),
    transaction_status: transactionStatus,
    fraud_status: fraudStatus,
    payment_type: paymentType,
    transaction_time: transactionTime,
    settlement_time: settlementTime,
    ...overrides,
});

const buildSignedWebhook = (options = {}) => {
    const payload = buildWebhookPayload(options);

    return {
        ...payload,
        signature_key: signPayload({
            orderId: payload.order_id,
            statusCode: payload.status_code,
            grossAmount: payload.gross_amount,
            serverKey: options.serverKey,
        }),
    };
};

module.exports = {
    STATUS_CODES,
    buildWebhookPayload,
    buildSignedWebhook,
    signPayload,
};
