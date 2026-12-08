const RESERVED_CODES = new Set([
  'api',
  'shorten',
  'health',
  'assets',
  'favicon.ico',
  'robots.txt',
]);

const CUSTOM_CODE_REGEX = /^[a-zA-Z0-9_-]{3,32}$/;

/**
 * Validates and normalizes an incoming HTTP(S) URL.
 * Rejects non-HTTP(S) schemes (e.g., javascript:, data:, file:) and malformed URLs.
 */
export function normalizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'URL must be a string.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please provide a URL to shorten.' };
  }

  // Allow users to omit protocol for convenience (e.g. "example.com/path")
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, error: 'Please enter a valid URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// URLs are supported.' };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    // Allow localhost explicitly for local testing
    if (parsed.hostname !== 'localhost') {
      return { valid: false, error: 'URL must contain a valid domain name.' };
    }
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validates an optional custom short slug.
 */
export function validateCustomCode(rawCode) {
  if (rawCode === undefined || rawCode === null || rawCode === '') {
    return { valid: true, code: null };
  }

  if (typeof rawCode !== 'string') {
    return { valid: false, error: 'Custom slug must be a string.' };
  }

  const trimmed = rawCode.trim();
  if (!CUSTOM_CODE_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Custom slug must be 3-32 characters (letters, numbers, "-" or "_").',
    };
  }

  if (RESERVED_CODES.has(trimmed.toLowerCase())) {
    return { valid: false, error: `"${trimmed}" is a reserved path and cannot be used.` };
  }

  return { valid: true, code: trimmed };
}

export function isReservedCode(code) {
  return RESERVED_CODES.has(String(code).toLowerCase());
}
