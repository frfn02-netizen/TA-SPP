require("dotenv").config({ quiet: true });

const { z } = require("zod");

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),

    PORT: z.coerce.number().int().positive().default(5000),

    DB_HOST: z.string().min(1, "DB_HOST wajib diisi"),
    DB_PORT: z.coerce.number().int().positive().default(3306),
    DB_USER: z.string().min(1, "DB_USER wajib diisi"),
    // Password kosong tetap valid untuk MySQL lokal tanpa password.
    DB_PASSWORD: z.string().default(""),
    DB_NAME: z.string().min(1, "DB_NAME wajib diisi"),

    JWT_SECRET: z.string().min(1, "JWT_SECRET wajib diisi"),

    // MIDTRANS_SERVER_KEY: z
    //     .string()
    //     .min(1, "MIDTRANS_SERVER_KEY wajib diisi"),
    // MIDTRANS_CLIENT_KEY: z
    //     .string()
    //     .min(1, "MIDTRANS_CLIENT_KEY wajib diisi"),
    // MIDTRANS_IS_PRODUCTION: z
    //     .enum(["true", "false"])
    //     .default("false"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    const details = parsed.error.issues
        .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
        .join("\n");

    throw new Error(`Konfigurasi environment tidak valid:\n${details}`);
}

const env = parsed.data;
const isProduction = env.NODE_ENV === "production";
// const usesSandboxKey = env.MIDTRANS_SERVER_KEY.startsWith("SB-");

/*
|--------------------------------------------------------------------------
| PAYMENT KEY GUARD
|--------------------------------------------------------------------------
| Kunci live Midtrans tidak boleh dipakai di development/test, karena setiap
| request /transaksi akan membuat transaksi nyata.
*/

// if (!isProduction && !usesSandboxKey) {
//     throw new Error(
//         [
//             "Konfigurasi Midtrans tidak aman dan proses dihentikan.",
//             `NODE_ENV=${env.NODE_ENV} tetapi MIDTRANS_SERVER_KEY bukan kunci sandbox.`,
//             'Kunci sandbox Midtrans diawali dengan "SB-".',
//             "Gunakan kunci sandbox untuk development/test, atau set NODE_ENV=production untuk kunci live.",
//         ].join("\n")
//     );
// }

const config = Object.freeze({
    env: env.NODE_ENV,
    isProduction,
    port: env.PORT,

    db: Object.freeze({
        host: env.DB_HOST,
        port: env.DB_PORT,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
    }),

    jwt: Object.freeze({
        secret: env.JWT_SECRET,
        expiresIn: "7d",
    }),

    midtrans: Object.freeze({
        serverKey: env.MIDTRANS_SERVER_KEY,
        clientKey: env.MIDTRANS_CLIENT_KEY,
        isProduction: env.MIDTRANS_IS_PRODUCTION === "true",
    }),
});

module.exports = config;
