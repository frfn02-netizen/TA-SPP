const db = require("../config/database");

/*
|--------------------------------------------------------------------------
| WITH TRANSACTION
|--------------------------------------------------------------------------
| Menjalankan work(conn) di dalam satu transaksi database. Commit bila work
| selesai, rollback bila melempar error, dan selalu mengembalikan koneksi.
*/

const withTransaction = async (work) => {
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        const result = await work(conn);

        await conn.commit();

        return result;
    } catch (error) {
        try {
            await conn.rollback();
        } catch (rollbackError) {
            // Jangan menutupi error asli dengan kegagalan rollback.
            error.rollbackError = rollbackError;
        }

        throw error;
    } finally {
        conn.release();
    }
};

module.exports = withTransaction;
