const crypto = require("node:crypto");

/*
|--------------------------------------------------------------------------
| WEBHOOK EVENT IDENTITY
|--------------------------------------------------------------------------
| One provider event per order, status, status code, time, and amount.
| Replaying the same notification produces the same key and is rejected by
| the unique index on payment_event.event_key.
*/

const buildEventKey = ({
    orderId,
    transactionStatus,
    statusCode,
    eventTime,
    grossAmount,
}) =>
    crypto
        .createHash("sha256")
        .update(
            [
                orderId,
                transactionStatus,
                statusCode,
                eventTime ?? "",
                grossAmount,
            ].join("|")
        )
        .digest("hex");

module.exports = {
    buildEventKey,
};
