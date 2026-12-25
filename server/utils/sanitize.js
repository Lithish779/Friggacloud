/**
 * Escapes special regular-expression characters in user-supplied search input
 * to prevent regex injection or invalid RegExp runtime crashes.
 */
export function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validates chat room identifiers (alphanumeric, underscore, hyphen; 3-80 chars).
 */
export function isValidRoomId(room) {
  return typeof room === "string" && /^[a-zA-Z0-9_-]{3,80}$/.test(room);
}
