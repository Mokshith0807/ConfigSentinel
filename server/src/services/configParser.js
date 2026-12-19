const path = require('path');
const crypto = require('crypto');
const yaml = require('js-yaml');
const {
  isSensitiveKeyName,
  hasEmbeddedUriCredentials,
  computeFingerprint,
  isWeakSecretValue,
  maskSensitiveValue,
} = require('./secretMasker');

const SUPPORTED_EXTENSIONS = new Set(['.json', '.yaml', '.yml', '.env']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_NESTING_DEPTH = 20;

class ConfigParseError extends Error {
  constructor(message, code = 'CONFIG_PARSE_ERROR', statusCode = 400) {
    super(message);
    this.name = 'ConfigParseError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function detectFormat(fileName) {
  if (!fileName || typeof fileName !== 'string') {
    throw new ConfigParseError('A configuration file name is required.', 'MISSING_FILENAME');
  }
  const base = path.basename(fileName);
  const ext = path.extname(base).toLowerCase();
  // Support dotfiles literally named ".env" or "*.env"
  const effectiveExt = !ext && base.toLowerCase().startsWith('.env') ? '.env' : ext;

  if (!SUPPORTED_EXTENSIONS.has(effectiveExt)) {
    throw new ConfigParseError(
      `Unsupported file type "${effectiveExt || base}". Only .json, .yaml, .yml, and .env files are supported.`,
      'UNSUPPORTED_FILE_TYPE'
    );
  }
  return effectiveExt.slice(1); // 'json' | 'yaml' | 'yml' | 'env'
}

function inferEnvScalar(rawVal, wasQuoted) {
  if (wasQuoted) return rawVal;
  const trimmed = rawVal.trim();
  if (trimmed === '') return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;
  // Preserve leading-zero strings like "02139" or version strings like "1.0.0"
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isSafeInteger(num) || (!Number.isNaN(num) && Number.isFinite(num))) {
      return num;
    }
  }
  return trimmed;
}

function stripInlineEnvComment(raw) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const prev = i > 0 ? raw[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(prev))) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function parseEnvContent(text) {
  const result = Object.create(null);
  const lines = text.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const rawLine = lines[idx].trim();
    if (!rawLine || rawLine.startsWith('#')) continue;

    const cleanedLine = rawLine.startsWith('export ') ? rawLine.slice(7).trim() : rawLine;
    const eqIndex = cleanedLine.indexOf('=');
    if (eqIndex <= 0) {
      throw new ConfigParseError(
        `Malformed .env syntax on line ${lineNum}: expected KEY=VALUE format.`,
        'MALFORMED_ENV'
      );
    }

    const key = cleanedLine.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) {
      throw new ConfigParseError(
        `Invalid environment key "${key}" on line ${lineNum}.`,
        'INVALID_ENV_KEY'
      );
    }
    if (FORBIDDEN_KEYS.has(key)) {
      throw new ConfigParseError(`Forbidden key "${key}" on line ${lineNum}.`, 'FORBIDDEN_KEY');
    }

    let rawValue = stripInlineEnvComment(cleanedLine.slice(eqIndex + 1));
    let wasQuoted = false;

    if (
      (rawValue.startsWith('"') && rawValue.endsWith('"') && rawValue.length >= 2) ||
      (rawValue.startsWith("'") && rawValue.endsWith("'") && rawValue.length >= 2)
    ) {
      wasQuoted = true;
      const quoteChar = rawValue[0];
      rawValue = rawValue.slice(1, -1);
      if (quoteChar === '"') {
        rawValue = rawValue
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }
    }

    result[key] = inferEnvScalar(rawValue, wasQuoted);
  }

  return result;
}

function sanitizeParsedObject(node, depth = 0) {
  if (depth > MAX_NESTING_DEPTH) {
    throw new ConfigParseError(
      `Configuration exceeds maximum nesting depth of ${MAX_NESTING_DEPTH}.`,
      'MAX_DEPTH_EXCEEDED'
    );
  }
  if (node === null || node === undefined) return null;
  if (typeof node !== 'object') return node;
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeParsedObject(item, depth + 1));
  }

  const clean = {};
  for (const key of Object.keys(node)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new ConfigParseError(`Forbidden prototype key "${key}" detected.`, 'FORBIDDEN_KEY');
    }
    clean[key] = sanitizeParsedObject(node[key], depth + 1);
  }
  return clean;
}

function parseRawText(text, format) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new ConfigParseError('Uploaded configuration file is empty.', 'EMPTY_FILE');
  }
  if (text.includes('\u0000')) {
    throw new ConfigParseError('Binary or null-byte content is not permitted.', 'INVALID_CONTENT');
  }

  let parsed;
  if (format === 'json') {
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      throw new ConfigParseError(`Invalid JSON syntax: ${err.message}`, 'MALFORMED_JSON');
    }
  } else if (format === 'yaml' || format === 'yml') {
    try {
      parsed = yaml.load(text, { json: true });
    } catch (err) {
      throw new ConfigParseError(`Invalid YAML syntax: ${err.message}`, 'MALFORMED_YAML');
    }
  } else if (format === 'env') {
    parsed = parseEnvContent(text);
  } else {
    throw new ConfigParseError(`Unsupported format "${format}".`, 'UNSUPPORTED_FILE_TYPE');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ConfigParseError(
      'Configuration root must be a key-value object or map (arrays and scalar roots are not supported).',
      'INVALID_ROOT_STRUCTURE'
    );
  }

  const sanitized = sanitizeParsedObject(parsed);
  if (Object.keys(sanitized).length === 0) {
    throw new ConfigParseError('Configuration file contains zero keys.', 'EMPTY_CONFIGURATION');
  }

  return sanitized;
}

function detectValueType(val) {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  return typeof val; // 'string' | 'number' | 'boolean' | 'object'
}

function normalizeKeyIdentifier(keyPath) {
  return String(keyPath)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Recursively walks the parsed configuration object to produce:
 * - maskedConfig: safe hierarchical object with secrets masked
 * - configEntries: flattened normalized entries with SHA-256 fingerprints
 */
function buildMaskedAndFlattened(obj) {
  const entries = [];

  function walk(node, prefix) {
    if (node !== null && typeof node === 'object' && !Array.isArray(node)) {
      const keys = Object.keys(node);
      if (keys.length === 0 && prefix) {
        const fingerprint = computeFingerprint(node);
        entries.push({
          path: prefix,
          normalizedKey: normalizeKeyIdentifier(prefix),
          valueType: 'object',
          isSensitive: false,
          maskedValue: {},
          value: {},
          fingerprint,
          isEmpty: true,
          isWeakSecret: false,
          secretLength: 0,
        });
        return {};
      }

      const maskedBranch = {};
      for (const key of keys) {
        const currentPath = prefix ? `${prefix}.${key}` : key;
        maskedBranch[key] = walk(node[key], currentPath);
      }
      return maskedBranch;
    }

    // Leaf value (scalar, null, or array)
    const valueType = detectValueType(node);
    const sensitiveByKey = isSensitiveKeyName(prefix);
    const sensitiveByValue = hasEmbeddedUriCredentials(node);
    const isSensitive = sensitiveByKey || sensitiveByValue;
    const fingerprint = computeFingerprint(node);
    const isEmpty =
      node === null ||
      node === undefined ||
      (typeof node === 'string' && node.trim() === '') ||
      (Array.isArray(node) && node.length === 0);

    let maskedValue = node;
    let safeValue = node;
    let weakFlag = false;
    let secretLen = 0;

    if (isSensitive) {
      maskedValue = maskSensitiveValue(node, fingerprint);
      // Never retain raw sensitive values in storage.
      safeValue = null;
      weakFlag = isWeakSecretValue(node);
      secretLen = typeof node === 'string' ? node.length : String(node ?? '').length;
    } else if (Array.isArray(node)) {
      // Mask any sensitive elements inside arrays of objects if present
      maskedValue = node.map((el) =>
        hasEmbeddedUriCredentials(el) ? maskSensitiveValue(el, computeFingerprint(el)) : el
      );
      safeValue = maskedValue;
    }

    entries.push({
      path: prefix,
      normalizedKey: normalizeKeyIdentifier(prefix),
      valueType,
      isSensitive,
      maskedValue,
      value: safeValue,
      fingerprint,
      isEmpty,
      isWeakSecret: weakFlag,
      secretLength: secretLen,
    });

    return maskedValue;
  }

  const maskedConfig = walk(obj, '');
  return { maskedConfig, configEntries: entries };
}

function parseConfigurationBuffer(buffer, fileName, maxBytes = 1048576) {
  if (!Buffer.isBuffer(buffer)) {
    throw new ConfigParseError('Invalid file buffer received.', 'INVALID_BUFFER');
  }
  if (buffer.length === 0) {
    throw new ConfigParseError('Uploaded configuration file is empty (0 bytes).', 'EMPTY_FILE');
  }
  if (buffer.length > maxBytes) {
    throw new ConfigParseError(
      `File size (${buffer.length} bytes) exceeds maximum allowed size (${maxBytes} bytes).`,
      'FILE_TOO_LARGE',
      413
    );
  }

  const format = detectFormat(fileName);
  const text = buffer.toString('utf8');
  const parsedObj = parseRawText(text, format);
  const { maskedConfig, configEntries } = buildMaskedAndFlattened(parsedObj);

  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
  const sensitiveKeyCount = configEntries.filter((e) => e.isSensitive).length;

  return {
    format,
    fileName: path.basename(fileName),
    fileSizeBytes: buffer.length,
    keyCount: configEntries.length,
    sensitiveKeyCount,
    checksum,
    maskedConfig,
    configEntries,
  };
}

module.exports = {
  ConfigParseError,
  detectFormat,
  parseEnvContent,
  parseRawText,
  parseConfigurationBuffer,
  normalizeKeyIdentifier,
};
