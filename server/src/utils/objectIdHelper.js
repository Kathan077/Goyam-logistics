/**
 * Shared helpers to coerce blank strings or populated ref objects on optional ObjectId fields
 * into `null` / raw IDs before Mongoose BSON ObjectId casting or service lookups.
 */

export const sanitizeOptionalObjectId = (val) => {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? null : trimmed;
  }
  if (typeof val === 'object' && val._id !== undefined && !val._bsontype) {
    return sanitizeOptionalObjectId(val._id);
  }
  return val;
};

export const normalizeObjectIdFields = (payload = {}, fields = []) => {
  if (!payload || typeof payload !== 'object') return payload;
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(payload, field)) continue;
    payload[field] = sanitizeOptionalObjectId(payload[field]);
  }
  return payload;
};

