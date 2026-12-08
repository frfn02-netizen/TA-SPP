require("dotenv").config({ quiet: true });

const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");

const MIGRATIONS_DIR = path.join(__dirname, "..", "database", "migrations");

const run = async () => {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        multipleStatements: true,
    });

    try {
        await conn.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name VARCHAR(255) NOT NULL PRIMARY KEY,
                applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        `);

        const files = fs
            .readdirSync(MIGRATIONS_DIR)
            .filter((file) => file.endsWith(".sql"))
            .sort();

        for (const file of files) {
            const [applied] = await conn.query(
                "SELECT 1 FROM schema_migrations WHERE name = ? LIMIT 1",
                [file]
            );

            if (applied.length > 0) {
                console.log(`skip   ${file}`);
                continue;
            }

            console.log(`apply  ${file}`);

            const sql = fs.readFileSync(
                path.join(MIGRATIONS_DIR, file),
                "utf8"
            );

            await conn.query(sql);

            await conn.query(
                "INSERT INTO schema_migrations (name) VALUES (?)",
                [file]
            );
        }
    } finally {
        await conn.end();
    }
};

run().catch((error) => {
    console.error("Migrasi gagal:", error.message);
    process.exit(1);
});
