const midtransClient = require("midtrans-client");
const config = require("../../config");

/*
|--------------------------------------------------------------------------
| SNAP CLIENT
|--------------------------------------------------------------------------
| Client dibuat lazy agar test dapat memasang fake client sebelum import
| pertama tanpa menyentuh jaringan.
*/

const buildSnapClient = () =>
  new midtransClient.Snap({
    isProduction: config.midtrans.isProduction,
    serverKey: config.midtrans.serverKey,
    clientKey: config.midtrans.clientKey,
  });

let snapClient = null;

const getSnapClient = () => {
  if (!snapClient) {
    snapClient = buildSnapClient();
  }

  return snapClient;
};

const setSnapClient = (client) => {
  snapClient = client;
};

const resetSnapClient = () => {
  snapClient = null;
};

module.exports = {
  buildSnapClient,
  getSnapClient,
  setSnapClient,
  resetSnapClient,
};
