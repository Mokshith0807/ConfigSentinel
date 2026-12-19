/**
 * Transparent, explainable rule engine for configuration drift and security posture.
 */

const CORE_REQUIRED_GROUPS = [
  {
    name: 'Runtime Environment Identifier',
    keys: ['node_env', 'app_env', 'environment', 'env'],
  },
  {
    name: 'Service Port',
    keys: ['port', 'app_port', 'server_port', 'http_port'],
  },
];

const DATABASE_KEY_PATTERN = /(database_url|db_url|db_host|database_host|mongo_uri|mongodb_uri|postgres_url|postgres_host|mysql_host|redis_url|redis_host|dsn)/;

function findEntriesMatching(entries, predicate) {
  return (entries || []).filter(predicate);
}

function evaluateRules(sourceEnv, targetEnv, comparisonResult) {
  const findings = [];
  const targetEntries = targetEnv.configEntries || [];
  const sourceEntries = sourceEnv.configEntries || [];
  const targetIsProd = targetEnv.type === 'Production';
  const targetIsProdOrStaging = targetEnv.type === 'Production' || targetEnv.type === 'Staging';

  // Rule 1: CS-SEC-001 — DEBUG enabled in Production or Staging
  const debugEnabledEntries = findEntriesMatching(
    targetEntries,
    (e) => /^(debug|app_debug|enable_debug|debug_mode)$/.test(e.normalizedKey) && e.value === true
  );
  if (debugEnabledEntries.length > 0) {
    findings.push({
      ruleId: 'CS-SEC-001',
      title: `Debug Mode Enabled in ${targetEnv.type}`,
      category: 'Security Posture',
      severity: targetIsProd ? 'critical' : targetIsProdOrStaging ? 'high' : 'low',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: debugEnabledEntries.map((e) => e.path),
      explanation: `Debug flags (${debugEnabledEntries.map((e) => e.path).join(', ')}) are set to true in ${targetEnv.name}. Verbose stack traces and diagnostic endpoints can leak internal architecture and secrets.`,
      remediation: `Set ${debugEnabledEntries.map((e) => e.path).join(', ')} to false in ${targetEnv.name} before deploying.`,
      scoreImpact: targetIsProd ? 28 : targetIsProdOrStaging ? 15 : 3,
    });
  }

  // Rule 2: CS-SEC-002 — Authentication disabled or bypassed
  const authDisabledEntries = findEntriesMatching(targetEntries, (e) => {
    const k = e.normalizedKey;
    return (
      (/(auth_required|require_auth|authentication|auth_enabled|jwt_verify|verify_token)/.test(k) &&
        e.value === false) ||
      (/(disable_auth|skip_auth|bypass_auth|allow_anonymous)/.test(k) && e.value === true)
    );
  });
  if (authDisabledEntries.length > 0) {
    findings.push({
      ruleId: 'CS-SEC-002',
      title: 'Authentication Enforcement Disabled',
      category: 'Access Control',
      severity: targetIsProdOrStaging ? 'critical' : 'high',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: authDisabledEntries.map((e) => e.path),
      explanation: `Authentication controls (${authDisabledEntries.map((e) => e.path).join(', ')}) are disabled in ${targetEnv.name}, exposing protected APIs or data without identity verification.`,
      remediation: `Enable authentication (${authDisabledEntries.map((e) => e.path).join(', ')}) in ${targetEnv.name} and verify protected routes reject unauthenticated requests.`,
      scoreImpact: targetIsProd ? 32 : 20,
    });
  }

  // Rule 3: CS-SEC-003 — HTTPS / TLS disabled or insecure protocol
  const insecureTlsEntries = findEntriesMatching(targetEntries, (e) => {
    const k = e.normalizedKey;
    const str = typeof e.value === 'string' ? e.value.trim().toLowerCase() : '';
    if (
      /(https|use_https|ssl|ssl_enabled|force_ssl|tls|tls_enabled|cookie_secure|secure_cookies)/.test(
        k
      ) &&
      e.value === false
    ) {
      return true;
    }
    if (
      /node_tls_reject_unauthorized|tls_reject_unauthorized|ssl_verify/.test(k) &&
      (e.value === false || e.value === 0 || str === '0' || str === 'false')
    ) {
      return true;
    }
    if (
      targetIsProdOrStaging &&
      typeof e.value === 'string' &&
      /^http:\/\/(?!localhost|127\.0\.0\.1)/.test(str)
    ) {
      return true;
    }
    return false;
  });
  if (insecureTlsEntries.length > 0) {
    findings.push({
      ruleId: 'CS-SEC-003',
      title: 'HTTPS / TLS Transport Security Disabled',
      category: 'Transport Security',
      severity: targetIsProdOrStaging ? 'critical' : 'medium',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: insecureTlsEntries.map((e) => e.path),
      explanation: `Unencrypted HTTP or disabled TLS verification detected on ${insecureTlsEntries.map((e) => e.path).join(', ')} in ${targetEnv.name}.`,
      remediation: 'Enforce HTTPS/TLS everywhere in Staging and Production and never disable TLS certificate validation.',
      scoreImpact: targetIsProd ? 25 : 14,
    });
  }

  // Rule 4: CS-SEC-004 — Dangerous Wildcard CORS configuration
  const wildcardCorsEntries = findEntriesMatching(targetEntries, (e) => {
    const k = e.normalizedKey;
    if (!/(cors|allowed_origins|access_control_allow_origin)/.test(k)) return false;
    if (typeof e.value === 'string' && e.value.trim() === '*') return true;
    if (Array.isArray(e.value) && e.value.includes('*')) return true;
    return false;
  });
  if (wildcardCorsEntries.length > 0) {
    findings.push({
      ruleId: 'CS-SEC-004',
      title: 'Dangerous Wildcard CORS Policy ("*")',
      category: 'Network Security',
      severity: targetIsProd ? 'critical' : targetIsProdOrStaging ? 'high' : 'medium',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: wildcardCorsEntries.map((e) => e.path),
      explanation: `CORS origin is set to "*" on ${wildcardCorsEntries.map((e) => e.path).join(', ')}, permitting any untrusted origin to issue cross-origin requests.`,
      remediation: 'Restrict CORS allowed origins to an explicit allowlist of trusted application domains.',
      scoreImpact: targetIsProd ? 22 : 12,
    });
  }

  // Rule 5: CS-SEC-005 — Weak, empty, or placeholder sensitive credentials
  const weakSecretEntries = findEntriesMatching(
    targetEntries,
    (e) => e.isSensitive && (e.isWeakSecret || e.isEmpty)
  );
  if (weakSecretEntries.length > 0) {
    findings.push({
      ruleId: 'CS-SEC-005',
      title: 'Weak or Placeholder Secrets Detected',
      category: 'Secrets Hygiene',
      severity: targetIsProdOrStaging ? 'critical' : 'high',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: weakSecretEntries.map((e) => e.path),
      explanation: `Sensitive keys (${weakSecretEntries.map((e) => e.path).join(', ')}) contain empty, short (<12 chars), or common placeholder values in ${targetEnv.name}.`,
      remediation: 'Rotate affected credentials using cryptographically random values stored in a dedicated secrets manager.',
      scoreImpact: targetIsProd ? 30 : 18,
    });
  }

  // Rule 6: CS-SEC-006 — Weak or disabled security hardening flags
  const disabledHardening = findEntriesMatching(targetEntries, (e) => {
    const k = e.normalizedKey;
    return (
      /(rate_limit|helmet|csrf|xss_protection|hsts|security_headers|audit_log)/.test(k) &&
      e.value === false
    );
  });
  if (disabledHardening.length > 0) {
    findings.push({
      ruleId: 'CS-SEC-006',
      title: 'Security Hardening Controls Disabled',
      category: 'Application Hardening',
      severity: targetIsProdOrStaging ? 'high' : 'medium',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: disabledHardening.map((e) => e.path),
      explanation: `Security middleware or hardening toggles (${disabledHardening.map((e) => e.path).join(', ')}) are disabled in ${targetEnv.name}.`,
      remediation: 'Enable rate limiting, security headers, CSRF protection, and audit logging in Staging and Production.',
      scoreImpact: targetIsProd ? 16 : 10,
    });
  }

  // Rule 7: CS-DRF-001 — Missing core required configuration keys
  const targetNormKeys = new Set(targetEntries.map((e) => e.normalizedKey));
  const missingCoreGroups = CORE_REQUIRED_GROUPS.filter(
    (group) => !group.keys.some((k) => targetNormKeys.has(k))
  );
  if (missingCoreGroups.length > 0) {
    findings.push({
      ruleId: 'CS-DRF-001',
      title: 'Missing Core Runtime Configuration Keys',
      category: 'Completeness',
      severity: targetIsProd ? 'high' : 'medium',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys: missingCoreGroups.map((g) => `${g.name} (${g.keys.join(' / ')})`),
      explanation: `${targetEnv.name} is missing essential runtime baseline keys: ${missingCoreGroups.map((g) => g.name).join(', ')}.`,
      remediation: 'Explicitly define runtime environment mode and server port in every environment configuration.',
      scoreImpact: targetIsProd ? 14 : 8,
    });
  }

  // Rule 8: CS-DRF-002 — Missing database configuration
  const sourceHasDb = sourceEntries.some((e) => DATABASE_KEY_PATTERN.test(e.normalizedKey));
  const targetDbEntries = targetEntries.filter((e) => DATABASE_KEY_PATTERN.test(e.normalizedKey));
  const emptyTargetDb = targetDbEntries.filter((e) => e.isEmpty);
  if (targetDbEntries.length === 0 || emptyTargetDb.length > 0) {
    const missingDbKeys = sourceEntries
      .filter((e) => DATABASE_KEY_PATTERN.test(e.normalizedKey))
      .map((e) => e.path);
    findings.push({
      ruleId: 'CS-DRF-002',
      title: 'Missing or Incomplete Database Configuration',
      category: 'Infrastructure',
      severity: targetIsProdOrStaging || sourceHasDb ? 'critical' : 'high',
      environmentScope: `${targetEnv.name} (${targetEnv.type})`,
      affectedKeys:
        emptyTargetDb.length > 0
          ? emptyTargetDb.map((e) => e.path)
          : missingDbKeys.length > 0
            ? missingDbKeys
            : ['DATABASE_URL / DB_HOST'],
      explanation:
        emptyTargetDb.length > 0
          ? `Database configuration keys (${emptyTargetDb.map((e) => e.path).join(', ')}) are empty in ${targetEnv.name}.`
          : `No database connection configuration keys were found in ${targetEnv.name}.`,
      remediation: 'Provision and configure target environment database connection parameters before deployment.',
      scoreImpact: targetIsProd ? 25 : 15,
    });
  }

  // Rule 9: CS-DRF-003 — Unexpected environment-specific values in Production/Staging
  if (targetIsProdOrStaging) {
    const unexpectedEnvValues = findEntriesMatching(targetEntries, (e) => {
      const k = e.normalizedKey;
      const val = typeof e.value === 'string' ? e.value.trim().toLowerCase() : '';
      if (!val) return false;
      if (/^(node_env|app_env|environment|env)$/.test(k)) {
        if (targetIsProd && val !== 'production' && val !== 'prod') return true;
        if (targetEnv.type === 'Staging' && (val === 'development' || val === 'dev' || val === 'test')) {
          return true;
        }
      }
      if (/(localhost|127\.0\.0\.1|0\.0\.0\.0)/.test(val) && !/(listen|bind)/.test(k)) {
        return true;
      }
      if (targetIsProd && /(dev-|staging-|\.local$|\.test$)/.test(val)) {
        return true;
      }
      return false;
    });

    if (unexpectedEnvValues.length > 0) {
      findings.push({
        ruleId: 'CS-DRF-003',
        title: `Non-${targetEnv.type} Values Detected in ${targetEnv.type}`,
        category: 'Environment Hygiene',
        severity: targetIsProd ? 'critical' : 'high',
        environmentScope: `${targetEnv.name} (${targetEnv.type})`,
        affectedKeys: unexpectedEnvValues.map((e) => e.path),
        explanation: `Configuration keys (${unexpectedEnvValues.map((e) => `${e.path}=${e.maskedValue}`).join(', ')}) point to localhost, dev, or mismatched environment identifiers inside ${targetEnv.name}.`,
        remediation: `Update ${unexpectedEnvValues.map((e) => e.path).join(', ')} to valid ${targetEnv.type} endpoints and environment identifiers.`,
        scoreImpact: targetIsProd ? 24 : 14,
      });
    }
  }

  // Rule 10: CS-DRF-004 — Important configuration keys missing from target
  const { missingInTarget, typeMismatches, versionMismatches, sensitiveDifferences } =
    comparisonResult.diffs;

  if (missingInTarget.length > 0) {
    const criticalMissing = missingInTarget.filter(
      (d) => d.severity === 'critical' || d.severity === 'high'
    );
    findings.push({
      ruleId: 'CS-DRF-004',
      title: `Configuration Keys Missing in ${targetEnv.name}`,
      category: 'Configuration Drift',
      severity: criticalMissing.length > 0 ? 'high' : 'medium',
      environmentScope: `${sourceEnv.name} -> ${targetEnv.name}`,
      affectedKeys: missingInTarget.map((d) => d.key),
      explanation: `${missingInTarget.length} key(s) present in ${sourceEnv.name} are missing from ${targetEnv.name}, creating potential runtime errors or unintended default behaviors.`,
      remediation: `Review and backfill missing keys (${missingInTarget.slice(0, 5).map((d) => d.key).join(', ')}) in ${targetEnv.name}.`,
      scoreImpact: Math.min(22, missingInTarget.length * (targetIsProd ? 5 : 3)),
    });
  }

  // Rule 11: CS-DRF-005 — Sensitive configuration drift or shared secrets across environments
  const sharedProdSecrets = sensitiveDifferences.filter((d) => d.severity === 'critical');
  if (sharedProdSecrets.length > 0) {
    findings.push({
      ruleId: 'CS-DRF-005',
      title: 'Shared Secrets Detected Between Non-Production and Production',
      category: 'Secrets Isolation',
      severity: 'critical',
      environmentScope: `${sourceEnv.name} -> ${targetEnv.name}`,
      affectedKeys: sharedProdSecrets.map((d) => d.key),
      explanation: `${sharedProdSecrets.length} sensitive key(s) share identical cryptographic fingerprints across ${sourceEnv.type} and ${targetEnv.type}. Compromising lower environments would compromise Production.`,
      remediation: 'Immediately rotate Production credentials so every environment maintains isolated secrets.',
      scoreImpact: 26,
    });
  } else if (sensitiveDifferences.length > 0) {
    findings.push({
      ruleId: 'CS-DRF-005-INFO',
      title: 'Sensitive Key Differences Detected Across Environments',
      category: 'Secrets Audit',
      severity: 'low',
      environmentScope: `${sourceEnv.name} -> ${targetEnv.name}`,
      affectedKeys: sensitiveDifferences.map((d) => d.key),
      explanation: `${sensitiveDifferences.length} sensitive key(s) differ by fingerprint between ${sourceEnv.name} and ${targetEnv.name}. Distinct secrets across environments are expected, but verify all required keys are provisioned.`,
      remediation: 'Confirm each differing sensitive key is intentionally rotated and valid for the target environment.',
      scoreImpact: 4,
    });
  }

  // Rule 12: CS-DRF-006 — Type mismatches
  if (typeMismatches.length > 0) {
    findings.push({
      ruleId: 'CS-DRF-006',
      title: 'Data Type Mismatches Across Environments',
      category: 'Schema Consistency',
      severity: 'high',
      environmentScope: `${sourceEnv.name} -> ${targetEnv.name}`,
      affectedKeys: typeMismatches.map((d) => d.key),
      explanation: `${typeMismatches.length} configuration key(s) have incompatible data types (e.g. string vs boolean/number), which can break strict parsers and feature flags.`,
      remediation: `Align value types for ${typeMismatches.map((d) => d.key).join(', ')} across environments.`,
      scoreImpact: Math.min(18, typeMismatches.length * 6),
    });
  }

  // Rule 13: CS-DRF-007 — Version mismatches
  if (versionMismatches.length > 0) {
    findings.push({
      ruleId: 'CS-DRF-007',
      title: 'Version Configuration Mismatch',
      category: 'Release Alignment',
      severity: targetIsProd ? 'high' : 'medium',
      environmentScope: `${sourceEnv.name} -> ${targetEnv.name}`,
      affectedKeys: versionMismatches.map((d) => d.key),
      explanation: `Version settings (${versionMismatches.map((d) => d.key).join(', ')}) diverge between ${sourceEnv.name} and ${targetEnv.name}.`,
      remediation: 'Verify version pins and API compatibility before promoting changes.',
      scoreImpact: Math.min(14, versionMismatches.length * 5),
    });
  }

  // Sort findings by severity weight descending
  const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
  findings.sort((a, b) => severityOrder[b.severity] - severityOrder[a.severity]);

  return findings;
}

module.exports = {
  evaluateRules,
};
