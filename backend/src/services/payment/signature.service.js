const crypto = require("crypto");
const config = require("../../config");

const verifySignature = ({
  orderId,
  statusCode,
  grossAmount,
  signatureKey,
}) => {
  const serverKey = config.midtrans.serverKey;

  const hash = crypto
    .createHash("sha512")
    .update(
      orderId +
        statusCode +
        grossAmount +
        serverKey
    )
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(hash),
      Buffer.from(signatureKey)
    );
  } catch {
    return false;
  }
};

module.exports = {
  verifySignature,
};
