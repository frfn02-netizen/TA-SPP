const { hashPassword } = require("../../utils/hash");
const siswaQuery = require("./siswa.query");
const authQuery = require("../auth/auth.query");
const kelasQuery = require("../kelas/kelas.query");
const withTransaction = require("../../utils/with-transaction");

const AppError = require("../../utils/app-error");

const getAll = async () => {
    return await siswaQuery.getAll();
};

const getById = async (id) => {
    const siswa = await siswaQuery.getById(id);

    if (!siswa) {
        throw new AppError("Siswa tidak ditemukan", 404);
    }

    return siswa;
};

const create = async (data) => {

    if (await siswaQuery.findByNisn(data.nisn)) {
        throw new AppError("NISN sudah terdaftar", 409);
    }

    if (await authQuery.findByUsername(data.nisn)) {
        throw new AppError("Username sudah digunakan", 409);
    }

    const kelas = await kelasQuery.getById(data.kelasId);

    if (!kelas) {
        throw new AppError("Kelas tidak ditemukan", 404);
    }

    const passwordHash = await hashPassword(data.nisn);

    const siswaId = await withTransaction(async (conn) => {
        const userId = await authQuery.createUser(
            conn,
            {
                username: data.nisn,
                password: passwordHash,
                role: "SISWA",
            }
        );

        return siswaQuery.create(
            conn,
            {
                ...data,
                userId,
            }
        );
    });

    return await siswaQuery.getById(siswaId);
};

const update = async (id, data) => {

    const siswa = await siswaQuery.getById(id);

    if (!siswa) {
        throw new AppError("Siswa tidak ditemukan", 404);
    }

    const kelas = await kelasQuery.getById(data.kelasId);

    if (!kelas) {
        throw new AppError("Kelas tidak ditemukan", 404);
    }

    const siswaExist = await siswaQuery.findByNisn(data.nisn);

    if (siswaExist && siswaExist.id !== Number(id)) {
        throw new AppError("NISN sudah terdaftar", 409);
    }

    await withTransaction(async (conn) => {
        // Update username jika NISN berubah
        if (siswa.nisn !== data.nisn) {
            await conn.execute(
                `
                UPDATE users
                SET username = ?
                WHERE id = ?
                `,
                [
                    data.nisn,
                    siswa.user_id
                ]
            );
        }

        await siswaQuery.update(
            conn,
            id,
            data
        );
    });

    return await siswaQuery.getById(id);
};

const remove = async (id) => {
    const siswa = await siswaQuery.getById(id);

    if (!siswa) {
        throw new AppError("Siswa tidak ditemukan", 404);
    }

    await withTransaction(async (conn) => {
        await siswaQuery.remove(conn, id);

        await conn.execute(
            `
            DELETE FROM users
            WHERE id = ?
            `,
            [siswa.user_id]
        );
    });
};

module.exports = {
    getAll,
    getById,
    create,
    update,
    remove,
};