const {
    setSnapClient,
    resetSnapClient,
} = require("../../src/services/payment/midtrans.service");

/*
|--------------------------------------------------------------------------
| FAKE SNAP CLIENT
|--------------------------------------------------------------------------
| Mengganti client Midtrans di memori. Tidak ada request jaringan, dan
| parameter yang dikirim payment.service dapat diperiksa lewat calls.
*/

const installFakeSnap = (options = {}) => {
    const calls = [];

    const fake = {
        createTransaction: async (parameter) => {
            calls.push(parameter);

            if (options.fail) {
                throw new Error("fake snap failure");
            }

            const orderId = parameter.transaction_details.order_id;

            return {
                token:
                    options.token ??
                    `fake-snap-token-${orderId}`,
                redirect_url:
                    options.redirectUrl ??
                    `https://app.sandbox.midtrans.com/snap/v3/redirection/${orderId}`,
            };
        },
    };

    setSnapClient(fake);

    return {
        calls,
        restore: resetSnapClient,
    };
};

module.exports = {
    installFakeSnap,
};
