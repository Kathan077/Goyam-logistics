/**
 * Shared helpers to escape user-provided search/filter text before constructing
 * MongoDB RegExp queries, preventing SyntaxError (HTTP 500) on special characters like (, [, *, +, \.
 */

export const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const safeRegex = (raw, flags = 'i', { exact = false } = {}) => {
  const escaped = escapeRegex(String(raw || '').trim());
  return new RegExp(exact ? `^${escaped}$` : escaped, flags);
};

