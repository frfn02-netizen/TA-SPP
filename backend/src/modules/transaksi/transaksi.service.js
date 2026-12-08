const webhookService = require("../../services/payment/webhook.service");
const transaksiQuery = require("./transaksi.query");
const tagihanQuery = require("../tagihan/tagihan.query");
const { createTransaksiSchema } = require("./transaksi.validator");
const paymentService = require("../../services/payment/payment.service");
const mapStatus = require("../../services/payment/payment-status.helper");
const { isStatusCodeValid } = mapStatus;
const { canTransition } = require("../../services/payment/attempt-state");
const { buildEventKey } = require("../../services/payment/event-key");
const { amountsEqual } = require("../../utils/money");
const { toMysqlDateTime } = require("../../utils/datetime");
const auditService = require("../../services/audit.service");
const generateOrderId = require("../../utils/generate-order-id");
const withTransaction = require("../../utils/with-transaction");
const AppError = require("../../utils/app-error");

/*
|--------------------------------------------------------------------------
| CREATE TRANSAKSI
|--------------------------------------------------------------------------
| The bill row is locked first, then the attempt is inserted, then the
| gateway is called. Concurrent requests for the same bill observe the
| locked PENDING attempt and reuse its Snap token.
*/

const create = async (
    data,
    user
) => {

    const payload =
        createTransaksiSchema.parse(data);

    const { tagihanId } = payload;

    const orderId =
        generateOrderId();

    const result = await withTransaction(async (conn) => {

        const tagihan =
            await transaksiQuery.lockTagihan(
                conn,
                tagihanId
            );

        if (!tagihan) {
            throw new AppError(
                "Tagihan tidak ditemukan",
                404
            );
        }

        // Siswa hanya boleh membayar tagihan miliknya
        if (
            user.role !== "ADMIN" &&
            tagihan.user_id !== user.id
        ) {
            throw new AppError(
                "Anda tidak memiliki akses ke tagihan ini",
                403
            );
        }

        if (tagihan.status === "LUNAS") {
            throw new AppError(
                "Tagihan sudah lunas",
                409
            );
        }

        const active =
            await transaksiQuery.findActivePendingAttempt(
                conn,
                tagihanId
            );

        if (
            active &&
            active.snap_token &&
            active.payment_url
        ) {
            return {
                id: active.id,
                orderId: active.order_id,
                transactionStatus:
                    active.transaction_status,
                snapToken:
                    active.snap_token,
                paymentUrl:
                    active.payment_url,
            };
        }

        // PENDING tanpa token berarti proses sebelumnya terputus.
        if (active) {
            await transaksiQuery.markAttemptFailed(
                conn,
                active.id,
                "Snap token tidak tersedia"
            );
        }

        await transaksiQuery.supersedePendingAttempts(
            conn,
            tagihanId
        );

        const attemptId =
            await transaksiQuery.createAttempt(
                conn,
                {
                    tagihanId,
                    orderId,
                    grossAmount:
                        tagihan.nominal,
                }
            );

        let payment;

        try {

            payment =
                await paymentService.createPayment({
                    orderId,
                    grossAmount: Number(
                        tagihan.nominal
                    ),
                    customer: {
                        nama: tagihan.nama,
                    },
                });

        } catch (error) {

            await transaksiQuery.markAttemptFailed(
                conn,
                attemptId,
                error.message
            );

            return {
                failed: true,
                error,
            };

        }

        await transaksiQuery.setAttemptPayment(
            conn,
            attemptId,
            payment
        );

        return {
            id: attemptId,
            orderId,
            transactionStatus:
                "PENDING",
            snapToken:
                payment.snapToken,
            paymentUrl:
                payment.paymentUrl,
        };

    });

    if (result.failed) {
        throw result.error;
    }

    return result;

};

/*
|--------------------------------------------------------------------------
| GET ALL
|--------------------------------------------------------------------------
*/

const getAll = async (
    user
) => {

    if (
        user.role === "ADMIN"
    ) {
        return await transaksiQuery.findAll();
    }

    return await transaksiQuery.findByUserId(
        user.id
    );

};

/*
|--------------------------------------------------------------------------
| GET BY ID
|--------------------------------------------------------------------------
*/

const getById = async (
    id,
    user
) => {

    let transaksi;

    if (
        user.role === "ADMIN"
    ) {

        transaksi =
            await transaksiQuery.findById(
                id
            );

    } else {

        transaksi =
            await transaksiQuery.findByIdAndUserId(
                id,
                user.id
            );

    }

    if (!transaksi) {
        throw new AppError(
            "Transaksi tidak ditemukan",
            404
        );
    }

    return transaksi;

};

/*
|--------------------------------------------------------------------------
| HANDLE WEBHOOK
|--------------------------------------------------------------------------
| Idempotent by event_key. Amount, status code, and transition allowlist
| are checked before any bill mutation.
*/

const handleWebhook = async (
    notification
) => {

    const status =
        await webhookService.handle(
            notification
        );

    const eventTime =
        status.settlement_time ??
        status.transaction_time ??
        "";

    const eventKey =
        buildEventKey({
            orderId: status.order_id,
            transactionStatus:
                status.transaction_status,
            statusCode: status.status_code,
            eventTime,
            grossAmount:
                status.gross_amount,
        });

    const transactionTime =
        toMysqlDateTime(
            status.transaction_time
        );

    const settlementTime =
        toMysqlDateTime(
            status.settlement_time
        );

    const outcome = await withTransaction(async (conn) => {

        let eventId;

        try {

            eventId =
                await transaksiQuery.insertPaymentEvent(
                    conn,
                    {
                        orderId:
                            status.order_id,
                        eventKey,
                        transactionStatus:
                            status.transaction_status,
                        statusCode:
                            status.status_code,
                        grossAmount:
                            status.gross_amount,
                        transactionTime,
                        settlementTime,
                        rawPayload:
                            status.raw,
                    }
                );

        } catch (error) {

            // Event yang sama sudah pernah diproses.
            if (
                error &&
                error.code === "ER_DUP_ENTRY"
            ) {
                return {
                    idempotent: true,
                    orderId:
                        status.order_id,
                };
            }

            throw error;

        }

        // Baca referensi tanpa lock, lalu lock tagihan lebih dulu agar urutan
        // lock sama dengan alur charge creation (tagihan -> attempt).
        const attemptRef =
            await transaksiQuery.findAttemptByOrderId(
                conn,
                status.order_id
            );

        if (!attemptRef) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    outcome: "REJECTED",
                }
            );

            await auditService.record(conn, {
                entityType: "payment_event",
                entityId: eventId,
                action:
                    "PAYMENT_WEBHOOK_UNKNOWN_ORDER",
                actorUserId: null,
                beforeState: null,
                afterState: {
                    orderId:
                        status.order_id,
                    eventKey,
                },
            });

            return {
                rejected: true,
                statusCode: 404,
                message:
                    "Transaksi tidak ditemukan",
            };

        }

        const tagihan =
            await transaksiQuery.lockTagihan(
                conn,
                attemptRef.tagihan_id
            );

        if (!tagihan) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    attemptId: attemptRef.id,
                    outcome: "REJECTED",
                }
            );

            return {
                rejected: true,
                statusCode: 404,
                message:
                    "Tagihan tidak ditemukan",
            };

        }

        const attempt =
            await transaksiQuery.lockAttemptByOrderId(
                conn,
                status.order_id
            );

        if (!attempt) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    attemptId: attemptRef.id,
                    tagihanId: tagihan.id,
                    outcome: "REJECTED",
                }
            );

            return {
                rejected: true,
                statusCode: 404,
                message:
                    "Transaksi tidak ditemukan",
            };

        }

        await transaksiQuery.finishPaymentEvent(
            conn,
            eventId,
            {
                attemptId: attempt.id,
                tagihanId: tagihan.id,
                outcome: "RECEIVED",
            }
        );

        if (
            !isStatusCodeValid(
                status.transaction_status,
                status.status_code
            )
        ) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    attemptId: attempt.id,
                    tagihanId: tagihan.id,
                    outcome: "REJECTED",
                }
            );

            await auditService.record(conn, {
                entityType: "payment_attempt",
                entityId: attempt.id,
                action:
                    "PAYMENT_STATUS_CODE_MISMATCH",
                actorUserId: null,
                beforeState: {
                    orderId: attempt.order_id,
                },
                afterState: {
                    transactionStatus:
                        status.transaction_status,
                    statusCode:
                        status.status_code,
                },
            });

            return {
                rejected: true,
                statusCode: 400,
                message:
                    "status_code tidak sesuai dengan transaction_status",
            };

        }

        if (
            !amountsEqual(
                status.gross_amount,
                attempt.gross_amount,
                tagihan.nominal
            )
        ) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    attemptId: attempt.id,
                    tagihanId: tagihan.id,
                    outcome: "REJECTED",
                }
            );

            await auditService.record(conn, {
                entityType: "payment_attempt",
                entityId: attempt.id,
                action:
                    "PAYMENT_AMOUNT_MISMATCH",
                actorUserId: null,
                beforeState: {
                    attemptGrossAmount:
                        attempt.gross_amount,
                    tagihanNominal:
                        tagihan.nominal,
                },
                afterState: {
                    webhookGrossAmount:
                        status.gross_amount,
                    orderId:
                        status.order_id,
                },
            });

            return {
                rejected: true,
                statusCode: 409,
                message:
                    "Nominal pembayaran tidak sesuai",
            };

        }

        const targetStatus =
            mapStatus(
                status.transaction_status,
                status.fraud_status
            );

        // Event berbeda dengan status yang sama tidak boleh menimpa
        // timestamp terminal yang sudah tercatat.
        if (
            attempt.transaction_status ===
            targetStatus
        ) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    attemptId: attempt.id,
                    tagihanId: tagihan.id,
                    outcome: "IGNORED",
                }
            );

            return {
                orderId:
                    status.order_id,
                transactionStatus:
                    attempt.transaction_status,
                ignored: true,
            };

        }

        if (
            !canTransition(
                attempt.transaction_status,
                targetStatus
            )
        ) {

            await transaksiQuery.finishPaymentEvent(
                conn,
                eventId,
                {
                    attemptId: attempt.id,
                    tagihanId: tagihan.id,
                    outcome: "IGNORED",
                }
            );

            return {
                orderId:
                    status.order_id,
                transactionStatus:
                    attempt.transaction_status,
                ignored: true,
            };

        }

        const paidAt =
            targetStatus === "SETTLEMENT"
                ? settlementTime ?? transactionTime
                : null;

        await transaksiQuery.updateAttemptStatus(
            conn,
            attempt.id,
            {
                transactionStatus:
                    targetStatus,
                paymentType:
                    status.payment_type,
                transactionTime,
                settlementTime,
                paidAt,
            }
        );

        const beforeState = {
            transactionStatus:
                attempt.transaction_status,
        };

        if (
            targetStatus === "SETTLEMENT"
        ) {

            await tagihanQuery.updateStatus(
                conn,
                tagihan.id,
                "LUNAS"
            );

            await auditService.record(conn, {
                entityType: "payment_attempt",
                entityId: attempt.id,
                action: "PAYMENT_SETTLED",
                actorUserId: null,
                beforeState,
                afterState: {
                    transactionStatus:
                        targetStatus,
                    settlementTime,
                    paidAt,
                },
            });

            await auditService.record(conn, {
                entityType: "tagihan",
                entityId: tagihan.id,
                action:
                    "TAGIHAN_MARKED_LUNAS",
                actorUserId: null,
                beforeState: {
                    status: tagihan.status,
                },
                afterState: {
                    status: "LUNAS",
                },
            });

        } else {

            await auditService.record(conn, {
                entityType: "payment_attempt",
                entityId: attempt.id,
                action:
                    "PAYMENT_STATUS_CHANGED",
                actorUserId: null,
                beforeState,
                afterState: {
                    transactionStatus:
                        targetStatus,
                },
            });

        }

        await transaksiQuery.finishPaymentEvent(
            conn,
            eventId,
            {
                attemptId: attempt.id,
                tagihanId: tagihan.id,
                outcome: "PROCESSED",
            }
        );

        return {
            orderId:
                status.order_id,
            transactionStatus:
                targetStatus,
        };

    });

    if (outcome.rejected) {
        throw new AppError(
            outcome.message,
            outcome.statusCode
        );
    }

    return outcome;

};

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
    create,
    getAll,
    getById,
    handleWebhook,
};
