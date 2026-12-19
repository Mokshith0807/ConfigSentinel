const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_for_integration_suite_123456';
process.env.NODE_ENV = 'test';

const app = require('../src/app');

let mongod;
let server;
let baseUrl;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test('Full API flow: auth, isolated environments, config upload with secret masking, scan, and dashboard', async () => {
  // 1. Reject unauthenticated requests
  const unauthRes = await fetch(`${baseUrl}/api/environments`);
  assert.equal(unauthRes.status, 401);

  // 2. Register User A
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alice Engineer',
      email: 'alice@configsentinel.test',
      password: 'StrongPassword123!',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token);
  const tokenA = regData.token;

  // 3. Create Dev & Prod environments for User A
  const devEnvRes = await fetch(`${baseUrl}/api/environments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      name: 'API Dev',
      type: 'Development',
      description: 'Local dev environment',
      labels: ['api', 'local'],
    }),
  });
  assert.equal(devEnvRes.status, 201);
  const devEnv = (await devEnvRes.json()).environment;

  const prodEnvRes = await fetch(`${baseUrl}/api/environments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      name: 'API Prod',
      type: 'Production',
      description: 'Production cluster',
      labels: ['api', 'prod'],
    }),
  });
  assert.equal(prodEnvRes.status, 201);
  const prodEnv = (await prodEnvRes.json()).environment;

  // 4. Upload JSON config to Dev & ENV config to Prod
  const devForm = new FormData();
  devForm.append(
    'configFile',
    new Blob(
      [
        JSON.stringify({
          NODE_ENV: 'development',
          PORT: 3000,
          DEBUG: true,
          AUTH_REQUIRED: false,
          DATABASE_HOST: 'localhost',
          JWT_SECRET: 'super_raw_dev_secret_value_9999',
        }),
      ],
      { type: 'application/json' }
    ),
    'dev.json'
  );
  const devUploadRes = await fetch(`${baseUrl}/api/environments/${devEnv.id}/config`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: devForm,
  });
  assert.equal(devUploadRes.status, 200);
  const devUploadText = await devUploadRes.text();
  assert.equal(devUploadText.includes('super_raw_dev_secret_value_9999'), false);

  const prodForm = new FormData();
  prodForm.append(
    'configFile',
    new Blob(
      [
        'NODE_ENV=production\nPORT=8080\nDEBUG=true\nAUTH_REQUIRED=false\nCORS_ORIGIN=*\nDATABASE_HOST=localhost\nJWT_SECRET=super_raw_dev_secret_value_9999\n',
      ],
      { type: 'text/plain' }
    ),
    'prod.env'
  );
  const prodUploadRes = await fetch(`${baseUrl}/api/environments/${prodEnv.id}/config`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: prodForm,
  });
  assert.equal(prodUploadRes.status, 200);

  // 5. Reject unsupported file upload
  const badForm = new FormData();
  badForm.append('configFile', new Blob(['alert(1)'], { type: 'text/javascript' }), 'evil.js');
  const badUploadRes = await fetch(`${baseUrl}/api/environments/${prodEnv.id}/config`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: badForm,
  });
  assert.equal(badUploadRes.status, 400);

  // 6. Run comparison scan
  const scanRes = await fetch(`${baseUrl}/api/scans/compare`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      sourceEnvironmentId: devEnv.id,
      targetEnvironmentId: prodEnv.id,
    }),
  });
  assert.equal(scanRes.status, 201);
  const scanData = (await scanRes.json()).scan;
  assert.equal(scanData.riskLevel, 'Critical');
  assert.ok(scanData.riskScore >= 75);
  assert.ok(scanData.rulesTriggered.length >= 4);

  // 7. Verify dashboard returns real DB counts
  const dashRes = await fetch(`${baseUrl}/api/dashboard`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(dashRes.status, 200);
  const dashData = await dashRes.json();
  assert.equal(dashData.stats.totalEnvironments, 2);
  assert.equal(dashData.stats.totalScans, 1);
  assert.ok(dashData.stats.criticalDriftIssues >= 1);
  assert.equal(dashData.stats.highRiskConfigurations, 1);

  // 8. Verify User B isolation (User B cannot access User A's environment or scan)
  const regBRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Bob Engineer',
      email: 'bob@configsentinel.test',
      password: 'StrongPassword123!',
    }),
  });
  const tokenB = (await regBRes.json()).token;
  const isoRes = await fetch(`${baseUrl}/api/environments/${devEnv.id}`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(isoRes.status, 404);
});
