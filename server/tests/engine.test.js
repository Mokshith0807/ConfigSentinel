const test = require('node:test');
const assert = require('node:assert/strict');

const { parseConfigurationBuffer, ConfigParseError } = require('../src/services/configParser');
const { compareEnvironments } = require('../src/services/comparisonEngine');
const { evaluateRules } = require('../src/services/ruleEngine');
const { analyzeDeploymentRisk } = require('../src/services/riskAnalyzer');

test('configParser safely parses JSON, YAML, and ENV while masking sensitive values', () => {
  const jsonBuf = Buffer.from(
    JSON.stringify({
      PORT: 3000,
      DEBUG: true,
      AUTH_REQUIRED: false,
      JWT_SECRET: 'super_secret_dev_token_123456',
      database: {
        host: 'localhost',
        password: 'changeme',
      },
    })
  );

  const parsedJson = parseConfigurationBuffer(jsonBuf, 'dev.json');
  assert.equal(parsedJson.format, 'json');
  assert.equal(parsedJson.keyCount, 6);
  assert.equal(parsedJson.sensitiveKeyCount, 2);

  // Ensure raw secrets are NOT present anywhere in maskedConfig or configEntries
  const serialized = JSON.stringify(parsedJson);
  assert.equal(serialized.includes('super_secret_dev_token_123456'), false);
  assert.equal(serialized.includes('changeme'), false);

  const weakEntry = parsedJson.configEntries.find((e) => e.path === 'database.password');
  assert.equal(weakEntry.isSensitive, true);
  assert.equal(weakEntry.isWeakSecret, true);
  assert.equal(weakEntry.value, null);

  // YAML parsing
  const yamlBuf = Buffer.from(
    `PORT: 8080\nDEBUG: false\napi_version: "2.1.0"\nCORS_ORIGIN: "*"\n`
  );
  const parsedYaml = parseConfigurationBuffer(yamlBuf, 'staging.yaml');
  assert.equal(parsedYaml.format, 'yaml');
  assert.equal(parsedYaml.keyCount, 4);

  // ENV parsing with comments, export, and embedded URI credentials
  const envBuf = Buffer.from(
    `# Production env\nexport PORT=8080\nDEBUG=false\nDATABASE_URL=postgres://admin:ProdSecretPass99!@prod-db:5432/app\n`
  );
  const parsedEnv = parseConfigurationBuffer(envBuf, 'prod.env');
  assert.equal(parsedEnv.format, 'env');
  assert.equal(JSON.stringify(parsedEnv).includes('ProdSecretPass99!'), false);
  const dbEntry = parsedEnv.configEntries.find((e) => e.path === 'DATABASE_URL');
  assert.equal(dbEntry.isSensitive, true);
  assert.match(dbEntry.maskedValue, /^postgres:\/\/\*\*\*:\*\*\*@prod-db:5432\/app$/);
});

test('configParser rejects unsupported file extensions, malformed syntax, and prototype pollution', () => {
  assert.throws(
    () => parseConfigurationBuffer(Buffer.from('console.log(1)'), 'exploit.js'),
    (err) => err instanceof ConfigParseError && err.code === 'UNSUPPORTED_FILE_TYPE'
  );

  assert.throws(
    () => parseConfigurationBuffer(Buffer.from('{ bad json'), 'broken.json'),
    (err) => err instanceof ConfigParseError && err.code === 'MALFORMED_JSON'
  );

  assert.throws(
    () => parseConfigurationBuffer(Buffer.from('{"__proto__": {"admin": true}}'), 'evil.json'),
    (err) => err instanceof ConfigParseError && err.code === 'FORBIDDEN_KEY'
  );
});

test('comparisonEngine, ruleEngine, and riskAnalyzer detect drift, type/version mismatches, and dangerous prod settings', () => {
  const devParsed = parseConfigurationBuffer(
    Buffer.from(
      JSON.stringify({
        NODE_ENV: 'development',
        PORT: 3000,
        DEBUG: true,
        DATABASE_HOST: 'localhost',
        AUTH_REQUIRED: false,
        API_VERSION: '1.0.0',
        JWT_SECRET: 'shared_secret_across_envs_999',
        EXTRA_DEV_FLAG: true,
      })
    ),
    'dev.json'
  );

  const prodParsed = parseConfigurationBuffer(
    Buffer.from(
      JSON.stringify({
        NODE_ENV: 'production',
        PORT: '8080', // Intentional type mismatch vs number 3000
        DEBUG: true, // Dangerous in prod!
        DATABASE_HOST: 'localhost', // Loopback in prod!
        AUTH_REQUIRED: false, // Disabled in prod!
        CORS_ORIGIN: '*', // Wildcard CORS in prod!
        API_VERSION: '2.0.0', // Version mismatch
        JWT_SECRET: 'shared_secret_across_envs_999', // Reused secret!
      })
    ),
    'prod.json'
  );

  const sourceEnv = { name: 'Dev Core', type: 'Development', ...devParsed };
  const targetEnv = { name: 'Prod Core', type: 'Production', ...prodParsed };

  const comparison = compareEnvironments(sourceEnv, targetEnv);
  assert.equal(comparison.metrics.missingInTargetCount, 1); // EXTRA_DEV_FLAG
  assert.equal(comparison.metrics.additionalInTargetCount, 1); // CORS_ORIGIN
  assert.equal(comparison.metrics.typeMismatchCount, 1); // PORT: number vs string
  assert.equal(comparison.metrics.versionMismatchCount, 1); // API_VERSION
  assert.ok(comparison.metrics.dangerousSettingCount >= 4);

  const rules = evaluateRules(sourceEnv, targetEnv, comparison);
  const ruleIds = new Set(rules.map((r) => r.ruleId));
  assert.ok(ruleIds.has('CS-SEC-001')); // DEBUG in Prod
  assert.ok(ruleIds.has('CS-SEC-002')); // AUTH_REQUIRED=false
  assert.ok(ruleIds.has('CS-SEC-004')); // Wildcard CORS
  assert.ok(ruleIds.has('CS-DRF-003')); // localhost in Prod
  assert.ok(ruleIds.has('CS-DRF-005')); // Shared secret across Dev and Prod
  assert.ok(ruleIds.has('CS-DRF-006')); // Type mismatch
  assert.ok(ruleIds.has('CS-DRF-007')); // Version mismatch

  const risk = analyzeDeploymentRisk(sourceEnv, targetEnv, comparison, rules);
  assert.equal(risk.riskLevel, 'Critical');
  assert.ok(risk.riskScore >= 75);
  assert.ok(risk.recommendations.some((r) => r.priority === 'P0'));
});

test('cross-format comparison matches nested JSON keys against flat ENV keys', () => {
  const envParsed = parseConfigurationBuffer(
    Buffer.from('PORT=3000\nDATABASE_HOST=localhost\nAUTH_REQUIRED=true\n'),
    'dev.env'
  );
  const jsonParsed = parseConfigurationBuffer(
    Buffer.from(
      JSON.stringify({
        PORT: 8080,
        database: { host: 'prod-db.internal' },
        AUTH_REQUIRED: true,
      })
    ),
    'prod.json'
  );

  const comparison = compareEnvironments(
    { name: 'Dev', type: 'Development', ...envParsed },
    { name: 'Prod', type: 'Production', ...jsonParsed }
  );

  assert.equal(comparison.metrics.matchingCount, 1); // AUTH_REQUIRED
  assert.equal(comparison.metrics.valueMismatchCount, 2); // PORT & database.host
  assert.equal(comparison.metrics.missingInTargetCount, 0);
});
