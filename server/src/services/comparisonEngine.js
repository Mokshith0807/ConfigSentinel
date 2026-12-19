const VERSION_KEY_PATTERN = /(^|_)(version|ver|api_version|app_version|node_version|sdk_version|schema_version|runtime_version|release)(_|$)/i;
const SEMVER_PATTERN = /^v?\d+\.\d+(\.\d+)?(-[a-zA-Z0-9.-]+)?$/;

function isVersionKey(keyPath, sourceVal, targetVal) {
  if (VERSION_KEY_PATTERN.test(keyPath)) return true;
  if (
    typeof sourceVal === 'string' &&
    typeof targetVal === 'string' &&
    SEMVER_PATTERN.test(sourceVal.trim()) &&
    SEMVER_PATTERN.test(targetVal.trim())
  ) {
    return true;
  }
  return false;
}

function isDangerousSettingEntry(entry, envType) {
  if (!entry) return null;
  const key = entry.normalizedKey;
  const val = entry.value;
  const strVal = typeof val === 'string' ? val.trim().toLowerCase() : '';
  const isProdLike = envType === 'Production' || envType === 'Staging';

  if (entry.isSensitive && entry.isWeakSecret) {
    return {
      severity: isProdLike ? 'critical' : 'high',
      reason: `Sensitive key "${entry.path}" uses a weak, empty, or placeholder credential in ${envType}.`,
    };
  }

  if (/^(debug|app_debug|enable_debug|debug_mode)$/.test(key) && val === true) {
    return {
      severity: envType === 'Production' ? 'critical' : isProdLike ? 'high' : 'low',
      reason: `Debug mode ("${entry.path}") is enabled in ${envType}.`,
    };
  }

  if (
    /(auth_required|require_auth|authentication|auth_enabled|jwt_verify|verify_token)/.test(key) &&
    val === false
  ) {
    return {
      severity: isProdLike ? 'critical' : 'high',
      reason: `Authentication enforcement ("${entry.path}") is disabled in ${envType}.`,
    };
  }

  if (/(disable_auth|skip_auth|bypass_auth|allow_anonymous)/.test(key) && val === true) {
    return {
      severity: isProdLike ? 'critical' : 'high',
      reason: `Authentication bypass ("${entry.path}") is enabled in ${envType}.`,
    };
  }

  if (
    /(https|use_https|ssl|ssl_enabled|force_ssl|tls|tls_enabled|cookie_secure|secure_cookies)/.test(
      key
    ) &&
    val === false
  ) {
    return {
      severity: isProdLike ? 'critical' : 'medium',
      reason: `Transport/cookie security ("${entry.path}") is disabled in ${envType}.`,
    };
  }

  if (/node_tls_reject_unauthorized|tls_reject_unauthorized|ssl_verify/.test(key)) {
    if (val === false || val === 0 || strVal === '0' || strVal === 'false') {
      return {
        severity: 'critical',
        reason: `TLS certificate verification ("${entry.path}") is disabled in ${envType}.`,
      };
    }
  }

  if (/(cors|allowed_origins|access_control_allow_origin)/.test(key)) {
    if (strVal === '*' || (Array.isArray(val) && val.includes('*'))) {
      return {
        severity: isProdLike ? 'critical' : 'medium',
        reason: `Wildcard CORS ("*") configured on "${entry.path}" in ${envType}.`,
      };
    }
  }

  if (
    envType === 'Production' &&
    typeof val === 'string' &&
    /(localhost|127\.0\.0\.1|0\.0\.0\.0)/.test(strVal) &&
    !/(listen|bind)/.test(key)
  ) {
    return {
      severity: 'high',
      reason: `Production key "${entry.path}" references a local loopback address (${val}).`,
    };
  }

  return null;
}

/**
 * Matches entries across source and target environments:
 * 1. Exact path matches
 * 2. Canonical normalizedKey matches (allows comparing flat .env vs nested .json/.yaml)
 */
function alignEnvironmentEntries(sourceEntries, targetEntries) {
  const sourceByPath = new Map();
  const targetByPath = new Map();

  for (const entry of sourceEntries) sourceByPath.set(entry.path, entry);
  for (const entry of targetEntries) targetByPath.set(entry.path, entry);

  const matchedPairs = [];
  const usedSource = new Set();
  const usedTarget = new Set();

  // Pass 1: exact path match
  for (const sEntry of sourceEntries) {
    const tEntry = targetByPath.get(sEntry.path);
    if (tEntry) {
      matchedPairs.push({ source: sEntry, target: tEntry, matchMode: 'exact' });
      usedSource.add(sEntry.path);
      usedTarget.add(tEntry.path);
    }
  }

  // Pass 2: unambiguous normalizedKey match for remaining entries
  const remainingTargetByNorm = new Map();
  for (const tEntry of targetEntries) {
    if (usedTarget.has(tEntry.path)) continue;
    const list = remainingTargetByNorm.get(tEntry.normalizedKey) || [];
    list.push(tEntry);
    remainingTargetByNorm.set(tEntry.normalizedKey, list);
  }

  const remainingSourceByNorm = new Map();
  for (const sEntry of sourceEntries) {
    if (usedSource.has(sEntry.path)) continue;
    const list = remainingSourceByNorm.get(sEntry.normalizedKey) || [];
    list.push(sEntry);
    remainingSourceByNorm.set(sEntry.normalizedKey, list);
  }

  for (const sEntry of sourceEntries) {
    if (usedSource.has(sEntry.path)) continue;
    const sList = remainingSourceByNorm.get(sEntry.normalizedKey) || [];
    const tList = remainingTargetByNorm.get(sEntry.normalizedKey) || [];
    if (sList.length === 1 && tList.length === 1) {
      const tEntry = tList[0];
      matchedPairs.push({ source: sEntry, target: tEntry, matchMode: 'normalized' });
      usedSource.add(sEntry.path);
      usedTarget.add(tEntry.path);
    }
  }

  const onlyInSource = sourceEntries.filter((e) => !usedSource.has(e.path));
  const onlyInTarget = targetEntries.filter((e) => !usedTarget.has(e.path));

  return { matchedPairs, onlyInSource, onlyInTarget };
}

function compareEnvironments(sourceEnv, targetEnv) {
  const sourceEntries = sourceEnv.configEntries || [];
  const targetEntries = targetEnv.configEntries || [];

  const { matchedPairs, onlyInSource, onlyInTarget } = alignEnvironmentEntries(
    sourceEntries,
    targetEntries
  );

  const missingInTarget = [];
  const additionalInTarget = [];
  const valueMismatches = [];
  const typeMismatches = [];
  const versionMismatches = [];
  const sensitiveDifferences = [];
  const dangerousSettings = [];
  const matchingKeys = [];

  for (const sEntry of onlyInSource) {
    const isImportantInProd = targetEnv.type === 'Production' || sEntry.isSensitive;
    missingInTarget.push({
      key: sEntry.path,
      normalizedKey: sEntry.normalizedKey,
      category: 'missing_in_target',
      severity: sEntry.isSensitive
        ? 'critical'
        : targetEnv.type === 'Production'
          ? 'high'
          : 'medium',
      sourceValue: sEntry.maskedValue,
      targetValue: null,
      sourceType: sEntry.valueType,
      targetType: null,
      isSensitive: sEntry.isSensitive,
      explanation: `Key "${sEntry.path}" exists in ${sourceEnv.name} (${sourceEnv.type}) but is missing from ${targetEnv.name} (${targetEnv.type}).${isImportantInProd ? ' Missing keys in higher environments can cause startup failures or insecure fallbacks.' : ''}`,
    });

    if (sEntry.isSensitive) {
      sensitiveDifferences.push({
        key: sEntry.path,
        normalizedKey: sEntry.normalizedKey,
        category: 'sensitive_diff',
        severity: 'high',
        sourceValue: sEntry.maskedValue,
        targetValue: null,
        sourceType: sEntry.valueType,
        targetType: null,
        isSensitive: true,
        explanation: `Sensitive configuration "${sEntry.path}" is defined in ${sourceEnv.name} but absent in ${targetEnv.name}.`,
      });
    }
  }

  for (const tEntry of onlyInTarget) {
    additionalInTarget.push({
      key: tEntry.path,
      normalizedKey: tEntry.normalizedKey,
      category: 'additional_in_target',
      severity: tEntry.isSensitive ? 'medium' : 'low',
      sourceValue: null,
      targetValue: tEntry.maskedValue,
      sourceType: null,
      targetType: tEntry.valueType,
      isSensitive: tEntry.isSensitive,
      explanation: `Key "${tEntry.path}" is defined in ${targetEnv.name} (${targetEnv.type}) but not present in ${sourceEnv.name} (${sourceEnv.type}).`,
    });

    const danger = isDangerousSettingEntry(tEntry, targetEnv.type);
    if (danger) {
      dangerousSettings.push({
        key: tEntry.path,
        normalizedKey: tEntry.normalizedKey,
        category: 'dangerous_setting',
        severity: danger.severity,
        sourceValue: null,
        targetValue: tEntry.maskedValue,
        sourceType: null,
        targetType: tEntry.valueType,
        isSensitive: tEntry.isSensitive,
        explanation: danger.reason,
      });
    }
  }

  for (const { source, target, matchMode } of matchedPairs) {
    const displayKey = source.path === target.path ? source.path : `${source.path} ↔ ${target.path}`;
    const isSensitive = source.isSensitive || target.isSensitive;
    const normNote =
      matchMode === 'normalized'
        ? ` (matched via normalized key "${source.normalizedKey}")`
        : '';

    const targetDanger = isDangerousSettingEntry(target, targetEnv.type);
    if (targetDanger) {
      dangerousSettings.push({
        key: displayKey,
        normalizedKey: target.normalizedKey,
        category: 'dangerous_setting',
        severity: targetDanger.severity,
        sourceValue: source.maskedValue,
        targetValue: target.maskedValue,
        sourceType: source.valueType,
        targetType: target.valueType,
        isSensitive,
        explanation: targetDanger.reason,
      });
    }

    if (source.valueType !== target.valueType) {
      typeMismatches.push({
        key: displayKey,
        normalizedKey: source.normalizedKey,
        category: 'type_mismatch',
        severity: 'high',
        sourceValue: source.maskedValue,
        targetValue: target.maskedValue,
        sourceType: source.valueType,
        targetType: target.valueType,
        isSensitive,
        explanation: `Type mismatch on "${displayKey}"${normNote}: ${sourceEnv.name} uses ${source.valueType} while ${targetEnv.name} uses ${target.valueType}.`,
      });
    }

    if (isSensitive) {
      if (source.fingerprint !== target.fingerprint) {
        sensitiveDifferences.push({
          key: displayKey,
          normalizedKey: source.normalizedKey,
          category: 'sensitive_diff',
          severity: 'medium',
          sourceValue: source.maskedValue,
          targetValue: target.maskedValue,
          sourceType: source.valueType,
          targetType: target.valueType,
          isSensitive: true,
          explanation: `Sensitive key "${displayKey}" differs between ${sourceEnv.name} and ${targetEnv.name} (detected via SHA-256 fingerprint; raw values remain masked).`,
        });
      } else {
        // Identical secret across Dev/Prod is also flagged in sensitiveDifferences if one is Prod
        if (sourceEnv.type !== targetEnv.type && (sourceEnv.type === 'Production' || targetEnv.type === 'Production')) {
          sensitiveDifferences.push({
            key: displayKey,
            normalizedKey: source.normalizedKey,
            category: 'sensitive_diff',
            severity: 'critical',
            sourceValue: source.maskedValue,
            targetValue: target.maskedValue,
            sourceType: source.valueType,
            targetType: target.valueType,
            isSensitive: true,
            explanation: `Sensitive key "${displayKey}" has the EXACT same secret fingerprint in ${sourceEnv.type} and ${targetEnv.type}. Production secrets must never be reused from non-production environments.`,
          });
        } else {
          matchingKeys.push({
            key: displayKey,
            normalizedKey: source.normalizedKey,
            category: 'matching',
            severity: 'info',
            sourceValue: source.maskedValue,
            targetValue: target.maskedValue,
            sourceType: source.valueType,
            targetType: target.valueType,
            isSensitive: true,
            explanation: `Sensitive key "${displayKey}" matches in fingerprint between ${sourceEnv.name} and ${targetEnv.name}.`,
          });
        }
      }
      continue;
    }

    // Non-sensitive comparison
    if (source.fingerprint !== target.fingerprint) {
      const versionDiff = isVersionKey(source.normalizedKey, source.value, target.value);
      if (versionDiff) {
        versionMismatches.push({
          key: displayKey,
          normalizedKey: source.normalizedKey,
          category: 'version_mismatch',
          severity: targetEnv.type === 'Production' ? 'high' : 'medium',
          sourceValue: source.maskedValue,
          targetValue: target.maskedValue,
          sourceType: source.valueType,
          targetType: target.valueType,
          isSensitive: false,
          explanation: `Version mismatch on "${displayKey}"${normNote}: ${sourceEnv.name} is "${source.maskedValue}" vs ${targetEnv.name} "${target.maskedValue}".`,
        });
      } else {
        valueMismatches.push({
          key: displayKey,
          normalizedKey: source.normalizedKey,
          category: 'value_mismatch',
          severity: targetDanger ? targetDanger.severity : 'low',
          sourceValue: source.maskedValue,
          targetValue: target.maskedValue,
          sourceType: source.valueType,
          targetType: target.valueType,
          isSensitive: false,
          explanation: `Value mismatch on "${displayKey}"${normNote}: ${sourceEnv.name} has ${JSON.stringify(source.maskedValue)} while ${targetEnv.name} has ${JSON.stringify(target.maskedValue)}.`,
        });
      }
    } else if (source.valueType === target.valueType) {
      matchingKeys.push({
        key: displayKey,
        normalizedKey: source.normalizedKey,
        category: 'matching',
        severity: 'info',
        sourceValue: source.maskedValue,
        targetValue: target.maskedValue,
        sourceType: source.valueType,
        targetType: target.valueType,
        isSensitive: false,
        explanation: `Key "${displayKey}" matches across both environments.`,
      });
    }
  }

  const totalKeysCompared = matchedPairs.length + onlyInSource.length + onlyInTarget.length;
  const driftedCount =
    missingInTarget.length +
    additionalInTarget.length +
    valueMismatches.length +
    typeMismatches.length +
    versionMismatches.length +
    sensitiveDifferences.filter((d) => !matchingKeys.some((m) => m.key === d.key)).length;

  const driftPercentage =
    totalKeysCompared > 0
      ? Math.min(100, Math.round((driftedCount / totalKeysCompared) * 100))
      : 0;

  return {
    matchedPairs,
    diffs: {
      missingInTarget,
      additionalInTarget,
      valueMismatches,
      typeMismatches,
      versionMismatches,
      sensitiveDifferences,
      dangerousSettings,
      matchingKeys,
    },
    metrics: {
      totalKeysCompared,
      matchingCount: matchingKeys.length,
      missingInTargetCount: missingInTarget.length,
      additionalInTargetCount: additionalInTarget.length,
      valueMismatchCount: valueMismatches.length,
      typeMismatchCount: typeMismatches.length,
      versionMismatchCount: versionMismatches.length,
      sensitiveDiffCount: sensitiveDifferences.length,
      dangerousSettingCount: dangerousSettings.length,
      driftPercentage,
    },
  };
}

module.exports = {
  compareEnvironments,
  alignEnvironmentEntries,
  isDangerousSettingEntry,
};
