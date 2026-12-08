const tagihanQuery = require("./tagihan.query");
const withTransaction = require("../../utils/with-transaction");
const auditService = require("../../services/audit.service");

const AppError = require("../../utils/app-error");

const snapshotTagihan = (tagihan) => ({
    id: tagihan.id,
    siswaId:
        tagihan.siswa_id ?? tagihan.siswaId,
    tahunAjaranId:
        tagihan.tahun_ajaran_id ??
        tagihan.tahunAjaranId,
    bulan: tagihan.bulan,
    tahun: tagihan.tahun,
    nominal: tagihan.nominal,
    jatuhTempo:
        tagihan.jatuh_tempo ??
        tagihan.jatuhTempo,
    status: tagihan.status,
    keterangan:
        tagihan.keterangan ?? null,
});

const assertMutable = async (conn, tagihan) => {

    if (tagihan.status === "LUNAS") {
        throw new AppError(
            "Tagihan yang sudah lunas tidak dapat diubah atau dihapus",
            409
        );
    }

    if (
        await tagihanQuery.hasPaymentAttempt(
            conn,
            tagihan.id
        )
    ) {
        throw new AppError(
            "Tagihan yang sudah memiliki percobaan pembayaran tidak dapat diubah atau dihapus",
            409
        );
    }

};

const getAll = async (user) => {

    if (user.role === "ADMIN") {
        return await tagihanQuery.getAll();
    }

    return await tagihanQuery.getByUserId(user.id);

};

const getById = async (
    id,
    user
) => {

    let tagihan;

    if (user.role === "ADMIN") {

        tagihan =
            await tagihanQuery.getById(id);

    } else {

        tagihan =
            await tagihanQuery.getByIdAndUserId(
                id,
                user.id
            );
    }

    if (!tagihan) {
        throw new AppError(
            "Tagihan tidak ditemukan",
            404
        );
    }

    return tagihan;

};

const create = async (
    data,
    actorUserId = null
) => {

    if (!(await tagihanQuery.siswaExists(data.siswaId))) {
        throw new AppError("Siswa tidak ditemukan", 404);
    }

    if (!(await tagihanQuery.tahunAjaranExists(data.tahunAjaranId))) {
        throw new AppError("Tahun ajaran tidak ditemukan", 404);
    }

    const duplicate = await tagihanQuery.findDuplicate(
        data.siswaId,
        data.tahunAjaranId,
        data.bulan,
        data.tahun
    );

    if (duplicate) {
        throw new AppError(
            "Tagihan bulan tersebut sudah ada",
            409
        );
    }

    const id = await withTransaction(async (conn) => {

        const newId =
            await tagihanQuery.create(conn, data);

        await auditService.record(conn, {
            entityType: "tagihan",
            entityId: newId,
            action: "TAGIHAN_CREATED",
            actorUserId,
            beforeState: null,
            afterState: snapshotTagihan({
                id: newId,
                ...data,
                status: "BELUM_LUNAS",
            }),
        });

        return newId;

    });

    return await tagihanQuery.getById(id);

};

const update = async (
    id,
    data,
    actorUserId = null
) => {

    if (!(await tagihanQuery.siswaExists(data.siswaId))) {
        throw new AppError(
            "Siswa tidak ditemukan",
            404
        );
    }

    if (!(await tagihanQuery.tahunAjaranExists(data.tahunAjaranId))) {
        throw new AppError(
            "Tahun ajaran tidak ditemukan",
            404
        );
    }

    const duplicate =
        await tagihanQuery.findDuplicate(
            data.siswaId,
            data.tahunAjaranId,
            data.bulan,
            data.tahun
        );

    if (duplicate && duplicate.id !== Number(id)) {
        throw new AppError(
            "Tagihan bulan tersebut sudah ada",
            409
        );
    }

    await withTransaction(async (conn) => {

        const current =
            await tagihanQuery.lockById(conn, id);

        if (!current) {
            throw new AppError(
                "Tagihan tidak ditemukan",
                404
            );
        }

        await assertMutable(conn, current);

        await tagihanQuery.update(conn, id, data);

        const after =
            await tagihanQuery.lockById(conn, id);

        await auditService.record(conn, {
            entityType: "tagihan",
            entityId: Number(id),
            action: "TAGIHAN_UPDATED",
            actorUserId,
            beforeState: snapshotTagihan(current),
            afterState: snapshotTagihan(after),
        });

    });

    return await tagihanQuery.getById(id);

};

const remove = async (
    id,
    actorUserId = null
) => {

    await withTransaction(async (conn) => {

        const current =
            await tagihanQuery.lockById(conn, id);

        if (!current) {
            throw new AppError(
                "Tagihan tidak ditemukan",
                404
            );
        }

        await assertMutable(conn, current);

        await auditService.record(conn, {
            entityType: "tagihan",
            entityId: Number(id),
            action: "TAGIHAN_DELETED",
            actorUserId,
            beforeState: snapshotTagihan(current),
            afterState: null,
        });

        await tagihanQuery.remove(conn, id);

    });

};

const toRupiah = (nominal, count) => {
    const cents = Math.round(Number(nominal) * 100);
    return (cents * count) / 100;
};

const bulkPreview = async (data) => {

    const {
        tahunAjaranId,
        bulan,
        tahun,
        nominal,
        kelasId,
    } = data;

    const tahunAjaran =
        await tagihanQuery.getTahunAjaranById(
            tahunAjaranId
        );

    if (!tahunAjaran) {
        throw new AppError(
            "Tahun ajaran tidak ditemukan",
            404
        );
    }

    if (
        kelasId &&
        !(await tagihanQuery.kelasExists(kelasId))
    ) {
        throw new AppError(
            "Kelas tidak ditemukan",
            404
        );
    }

    const targets =
        await tagihanQuery.getTargetSiswa(
            kelasId ?? null
        );

    const existingIds = new Set(
        (
            await tagihanQuery.getSiswaIdsByPeriod(
                tahunAjaranId,
                bulan,
                tahun
            )
        ).map(Number)
    );

    const willCreate = targets.filter(
        (target) => !existingIds.has(Number(target.id))
    ).length;

    const skipped = targets.length - willCreate;

    return {
        periode: { bulan, tahun },
        tahunAjaran: {
            id: tahunAjaran.id,
            nama: tahunAjaran.nama,
            semester: tahunAjaran.semester,
        },
        target: {
            scope: kelasId ? "KELAS" : "ALL",
            kelasId: kelasId ?? null,
        },
        nominal: Number(nominal),
        totalTarget: targets.length,
        willCreate,
        skipped,
        totalNominal: toRupiah(nominal, willCreate),
    };

};

const bulkGenerate = async (
    data,
    actorUserId = null
) => {

    const {
        tahunAjaranId,
        bulan,
        tahun,
        nominal,
        jatuhTempo,
        keterangan,
        kelasId,
    } = data;

    const tahunAjaran =
        await tagihanQuery.getTahunAjaranById(
            tahunAjaranId
        );

    if (!tahunAjaran) {
        throw new AppError(
            "Tahun ajaran tidak ditemukan",
            404
        );
    }

    if (
        kelasId &&
        !(await tagihanQuery.kelasExists(kelasId))
    ) {
        throw new AppError(
            "Kelas tidak ditemukan",
            404
        );
    }

    // Hitung ulang target dan duplikasi dari database
    // pada saat generate, bukan mengandalkan preview.
    const targets =
        await tagihanQuery.getTargetSiswa(
            kelasId ?? null
        );

    const existingIds = new Set(
        (
            await tagihanQuery.getSiswaIdsByPeriod(
                tahunAjaranId,
                bulan,
                tahun
            )
        ).map(Number)
    );

    const newTargets = targets.filter(
        (target) => !existingIds.has(Number(target.id))
    );

    const preSkipped =
        targets.length - newTargets.length;

    const { created, raceSkipped } = await withTransaction(
        async (conn) => {
            let createdCount = 0;
            let skippedCount = 0;

            for (const target of newTargets) {

                try {

                    const id =
                        await tagihanQuery.create(
                            conn,
                            {
                                siswaId: target.id,
                                tahunAjaranId,
                                bulan,
                                tahun,
                                nominal,
                                jatuhTempo,
                                keterangan,
                            }
                        );

                    await auditService.record(conn, {
                        entityType: "tagihan",
                        entityId: id,
                        action: "TAGIHAN_CREATED",
                        actorUserId,
                        beforeState: null,
                        afterState: snapshotTagihan({
                            id,
                            siswaId: target.id,
                            tahunAjaranId,
                            bulan,
                            tahun,
                            nominal,
                            jatuhTempo,
                            status: "BELUM_LUNAS",
                            keterangan,
                        }),
                    });

                    createdCount += 1;

                } catch (err) {

                    // Duplikasi dari request bersamaan:
                    // lewati baris ini, jangan gagalkan seluruh batch.
                    if (err && err.code === "ER_DUP_ENTRY") {
                        skippedCount += 1;
                        continue;
                    }

                    throw err;
                }
            }

            return {
                created: createdCount,
                raceSkipped: skippedCount,
            };
        }
    );

    return {
        periode: { bulan, tahun },
        tahunAjaran: {
            id: tahunAjaran.id,
            nama: tahunAjaran.nama,
            semester: tahunAjaran.semester,
        },
        target: {
            scope: kelasId ? "KELAS" : "ALL",
            kelasId: kelasId ?? null,
        },
        nominal: Number(nominal),
        totalTarget: targets.length,
        created,
        skipped: preSkipped + raceSkipped,
        failed: 0,
        totalNominal: toRupiah(nominal, created),
    };

};

module.exports = {
    getAll,
    getById,
    create,
    update,
    remove,
    bulkPreview,
    bulkGenerate,
};
