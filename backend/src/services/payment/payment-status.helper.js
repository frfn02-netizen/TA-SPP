/*
|--------------------------------------------------------------------------
| MIDTRANS STATUS MAPPING
|--------------------------------------------------------------------------
| transaction_status and status_code are validated together before any
| state transition. DENY stays distinct from CANCEL so terminal states are
| not collapsed.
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

const mapStatus = (status, fraudStatus) => {
    switch (status) {

        case "capture":
            if (fraudStatus === "accept") {
                return "SETTLEMENT";
            }

            if (fraudStatus === "deny") {
                return "DENY";
            }

            return "PENDING";

        case "settlement":
            return "SETTLEMENT";

        case "pending":
            return "PENDING";

        case "expire":
            return "EXPIRE";

        case "deny":
            return "DENY";

        case "cancel":
        case "refund":
        case "partial_refund":
        case "chargeback":
            return "CANCEL";

        default:
            return "PENDING";

    }
};

const isStatusCodeValid = (transactionStatus, statusCode) =>
    STATUS_CODES[transactionStatus] === String(statusCode);

module.exports = mapStatus;
module.exports.STATUS_CODES = STATUS_CODES;
module.exports.isStatusCodeValid = isStatusCodeValid;
