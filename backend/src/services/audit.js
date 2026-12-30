const { pool } = require('../config/db');

async function recordAudit(entry, connection = pool) {
  try {
    await connection.query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, details, ip)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        entry.actorId || null,
        entry.action,
        entry.entity,
        entry.entityId !== undefined && entry.entityId !== null ? String(entry.entityId) : null,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ip || null,
      ]
    );
  } catch (error) {
    // Auditing must never break the main request flow.
    // eslint-disable-next-line no-console
    console.error('[audit] Failed to record audit log:', error.message);
  }
}

module.exports = { recordAudit };
