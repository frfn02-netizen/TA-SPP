const tahunAjaranQuery = require("./tahunAjaran.query");
const withTransaction = require("../../utils/with-transaction");
const AppError = require("../../utils/app-error");

const getAll = async () => {
    return await tahunAjaranQuery.getAll();
};

const create = async (data) => {

    const id = await withTransaction(async (conn) => {
        if (data.aktif) {
            await tahunAjaranQuery.deactivateAll(conn);
        }

        return tahunAjaranQuery.create(data, conn);
    });

    return {
        id,
        ...data
    };

};

const activate = async (id) => {

    await withTransaction(async (conn) => {
        if (!(await tahunAjaranQuery.findById(id, conn))) {
            throw new AppError("Tahun ajaran tidak ditemukan", 404);
        }

        await tahunAjaranQuery.deactivateAll(conn);

        await tahunAjaranQuery.activate(id, conn);
    });

};

module.exports = {
    getAll,
    create,
    activate
};
