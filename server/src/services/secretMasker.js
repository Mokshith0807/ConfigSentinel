const crypto = require('crypto');

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /passwd/i,
  /pwd/i,
  /secret/i,
  /token/i,
  /api[_-]?key/i,
  /apikey/i,
  /private[_-]?key/i,
  /public[_-]?key/i,
  /access[_-]?key/i,
  /secret[_-]?key/i,
  /client[_-]?secret/i,
  /credential/i,
  /auth[_-]?key/i,
  /signing[_-]?key/i,
  /encryption[_-]?key/i,
  /jwt[_-]?secret/i,
  /session[_-]?secret/i,
  /cookie[_-]?secret/i,
  /webhook[_-]?secret/i,
  /bearer/i,
  /passphrase/i,
  /salt/i,
  /pin/i,
  /oauth/i,
  /dsn/i,
  /connection[_-]?string/i,
];

const WEAK_SECRET_VALUES = new Set([
  '',
  'secret',
  'password',
  '123456',
  '12345678',
  'admin',
  'root',
  'test',
  'testing',
  'dev',
  'development',
  'default',
  'changeme',
  'change_me',
  'replace_me',
  'your_secret_here',
  'your_api_key',
  'todo',
  'null',
  'none',
  'qwerty',
  'letmein',
  'dev-secret',
  'test-secret',
  'jwt-secret',
  'mysecret',
]);

const URI_CREDENTIALS_REGEX = /^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^:@\s/]+):([^@\s/]+)@(.+)$/;

function isSensitiveKeyName(keyPath) {
  if (!keyPath || typeof keyPath !== 'string') return false;
  // Check the full path as well as individual segments.
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(keyPath));
}

function hasEmbeddedUriCredentials(value) {
  return typeof value === 'string' && URI_CREDENTIALS_REGEX.test(value.trim());
}

function maskUriCredentials(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  const match = trimmed.match(URI_CREDENTIALS_REGEX);
  if (!match) return value;
  return `${match[1]}***:***@${match[4]}`;
}

function computeFingerprint(value) {
  const serialized =
    value === undefined
      ? 'undefined'
      : value === null
        ? 'null'
        : typeof value === 'object'
          ? JSON.stringify(value)
          : `${typeof value}:${String(value)}`;
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

function isWeakSecretValue(rawValue) {
  if (rawValue === null || rawValue === undefined) return true;
  if (typeof rawValue !== 'string') {
    const str = String(rawValue);
    return str.length < 8;
  }
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) return true;

  // Check embedded URI password if present
  const uriMatch = trimmed.match(URI_CREDENTIALS_REGEX);
  if (uriMatch) {
    const uriPass = uriMatch[3].trim().toLowerCase();
    return uriPass.length < 8 || WEAK_SECRET_VALUES.has(uriPass);
  }

  const lower = trimmed.toLowerCase();
  if (WEAK_SECRET_VALUES.has(lower)) return true;
  if (/^(change|replace|example|sample|dummy|placeholder|fake|dev|test)[_-]?/i.test(lower)) {
    return true;
  }
  if (/^(.)\1+$/.test(trimmed)) return true;
  return trimmed.length < 12;
}

function maskSensitiveValue(rawValue, fingerprint) {
  const shortHash = fingerprint.slice(0, 8);
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return '[MASKED:EMPTY]';
  }
  if (hasEmbeddedUriCredentials(rawValue)) {
    return maskUriCredentials(rawValue);
  }
  return `[MASKED:${shortHash}]`;
}

module.exports = {
  isSensitiveKeyName,
  hasEmbeddedUriCredentials,
  maskUriCredentials,
  computeFingerprint,
  isWeakSecretValue,
  maskSensitiveValue,
};
