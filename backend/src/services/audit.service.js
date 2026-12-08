/*
|--------------------------------------------------------------------------
| AUDIT TRAIL
|--------------------------------------------------------------------------
| Hanya INSERT. Tabel audit_log menolak UPDATE dan DELETE lewat trigger.
*/

const record = async (
    conn,
    {
        entityType,
        entityId,
        action,
        actorUserId = null,
        beforeState = null,
        afterState = null,
    }
) => {
    await conn.execute(
        `
        INSERT INTO audit_log
        (
            entity_type,
            entity_id,
            action,
            actor_user_id,
            before_state,
            after_state
        )
        VALUES (?, ?, ?, ?, ?, ?)
        `,
        [
            entityType,
            entityId,
            action,
            actorUserId,
            beforeState === null ? null : JSON.stringify(beforeState),
            afterState === null ? null : JSON.stringify(afterState),
        ]
    );
};

module.exports = {
    record,
};
