/*
|--------------------------------------------------------------------------
| TEST ENVIRONMENT
|--------------------------------------------------------------------------
| Wajib di-require sebelum src/app atau src/config. Semua test berjalan
| dengan kunci Midtrans palsu berprefix SB- sehingga tidak mungkin memanggil
| endpoint live, dan guard konfigurasi tetap diuji.
*/

const path = require("node:path");

require("dotenv").config({
    path: path.join(__dirname, "..", "..", ".env"),
    quiet: true,
});

process.env.NODE_ENV = "test";
process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-test";
process.env.MIDTRANS_CLIENT_KEY = "SB-Mid-client-test";
process.env.MIDTRANS_IS_PRODUCTION = "false";

if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = "test-jwt-secret";
}
