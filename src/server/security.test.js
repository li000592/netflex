import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

process.env.NETFLEX_SESSION_SECRET = 'unit-test-session-secret-0123456789abcdef';

const { hashPassword, needsRehash, signSession, verifyPassword, verifySession } = await import('./session.js');
const { invalidCredentialsBody } = await import('./session.js');
const { isTombstone, mergeRecords } = await import('./syncMerge.js');
const { assertProxyUrl, hostAllowed } = await import('./imageProxy.js');
const { isSafeVodId, resolveVideoSource } = await import('./detailSource.js');

test('password hashing verifies and legacy plaintext still matches once', async () => {
  const hashed = await hashPassword('correct-horse');
  assert.equal(await verifyPassword('correct-horse', hashed), true);
  assert.equal(await verifyPassword('wrong-horse', hashed), false);
  assert.equal(needsRehash(hashed), false);
  assert.equal(await verifyPassword('secret', 'secret'), true);
  assert.equal(await verifyPassword('nope', 'secret'), false);
  assert.equal(needsRehash('secret'), true);
});

test('session tokens reject tampering and expiry', () => {
  const token = signSession({ id: 'user_1', email: 'a@example.com' });
  const session = verifySession(token);
  assert.equal(session.sub, 'user_1');
  assert.equal(session.email, 'a@example.com');
  const [body, sig] = token.split('.');
  const bad = 'a'.repeat(sig.length);
  assert.notEqual(bad, sig);
  assert.equal(verifySession(`${body}.${bad}`), null);
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  payload.exp = Math.floor(Date.now() / 1000) - 10;
  const expiredBody = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const expiredSig = createHmac('sha256', process.env.NETFLEX_SESSION_SECRET).update(expiredBody).digest('base64url');
  assert.equal(verifySession(`${expiredBody}.${expiredSig}`), null);
});

test('login failure body does not distinguish unknown users from bad passwords', () => {
  const body = invalidCredentialsBody();
  assert.equal(body.code, 'invalid_credentials');
  assert.equal(body.error, 'Invalid email or password');
});

test('sync merge lets the newest stamp win, including deletions', () => {
  const cloud = [{ id: 'a', title: 'A', updatedAt: 100 }];
  const localDelete = [{ id: 'a', title: 'A', updatedAt: 200, deletedAt: 200 }];
  const deleted = mergeRecords(cloud, localDelete);
  assert.equal(isTombstone(deleted[0]), true);

  const newerLocal = [{ id: 'a', title: 'A2', updatedAt: 300 }];
  const restored = mergeRecords(localDelete, newerLocal);
  assert.equal(isTombstone(restored[0]), false);
  assert.equal(restored[0].title, 'A2');

  const resurrect = mergeRecords(
    [{ id: 'b', deletedAt: 50, updatedAt: 50 }],
    [{ id: 'b', title: 'old', updatedAt: 10 }]
  );
  assert.equal(isTombstone(resurrect[0]), true);
});

test('image proxy allowlist is https and pinned hosts only', () => {
  assert.equal(assertProxyUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(assertProxyUrl('https://evil.example/pic.jpg').ok, false);
  assert.equal(assertProxyUrl('https://doubanio.com.evil.com/a.jpg').ok, false);
  assert.equal(assertProxyUrl('file:///etc/passwd').ok, false);
  const douban = assertProxyUrl('https://img3.doubanio.com/view/photo/s/public/p1.jpg');
  assert.equal(douban.ok, true);
  const upgraded = assertProxyUrl('http://img1.doubanio.com/view/photo/s/public/p1.jpg');
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.url.protocol, 'https:');
  assert.equal(hostAllowed('m3u8.girigirilove.com'), true);
  assert.equal(assertProxyUrl('https://user:pass@img3.doubanio.com/a.jpg').ok, false);
});

test('login failures match and sync ignores a forged user id', async () => {
  const { handleLogin, handleRegister, handleSync } = await import('./accounts.js');
  const stamp = Date.now();
  const email = `unit_${stamp}@example.com`;
  const created = await handleRegister({ email, username: `u${stamp}`, password: 'correct-horse' });
  assert.equal(created.status, 200);
  assert.equal(created.body.user.passwordHash, undefined);
  assert.equal(typeof created.body.token, 'string');

  const missing = await handleLogin({ account: `missing_${stamp}@example.com`, password: 'correct-horse' });
  const wrong = await handleLogin({ account: email, password: 'not-the-password' });
  assert.equal(missing.status, 401);
  assert.equal(wrong.status, 401);
  assert.deepEqual(missing.body, wrong.body);

  const denied = await handleSync({ token: 'not-a-token', method: 'GET', profileId: 'profile_main' });
  assert.equal(denied.status, 401);

  const token = created.body.token;
  const now = Date.now();
  await handleSync({
    token,
    method: 'POST',
    profileId: 'profile_main',
    watchlist: [{ id: 'm1', title: 'Kept', updatedAt: now - 5000 }],
    history: [],
  });
  await handleSync({
    token,
    method: 'POST',
    profileId: 'profile_main',
    watchlist: [{ id: 'm1', title: 'Kept', updatedAt: now, deletedAt: now }],
    history: [],
  });
  const resurrect = await handleSync({
    token,
    method: 'POST',
    profileId: 'profile_main',
    watchlist: [{ id: 'm1', title: 'Old copy', updatedAt: now - 8000 }],
    history: [],
  });
  assert.equal(resurrect.status, 200);
  const row = resurrect.body.watchlist.find((item) => item.id === 'm1');
  assert.equal(row.deletedAt, now);
});

test('detail accepts configured source ids and numeric vod ids only', () => {
  assert.ok(resolveVideoSource('liangzi'));
  assert.equal(resolveVideoSource('https://evil.example/api.php'), null);
  assert.equal(resolveVideoSource('../etc'), null);
  assert.equal(isSafeVodId('12345'), true);
  assert.equal(isSafeVodId('1;drop'), false);
  assert.equal(isSafeVodId(''), false);
});

test('session secret fallback works when hosted and env var is empty', async () => {
  const { getSessionSecret } = await import('./session.js');
  const prevEnv = process.env.NETFLEX_SESSION_SECRET;
  const prevNetlify = process.env.NETLIFY;
  try {
    delete process.env.NETFLEX_SESSION_SECRET;
    delete process.env.SESSION_SECRET;
    process.env.NETLIFY = 'true';
    const secret = getSessionSecret();
    assert.ok(secret && typeof secret === 'string' && secret.length >= 16);
  } finally {
    process.env.NETFLEX_SESSION_SECRET = prevEnv;
    if (prevNetlify !== undefined) process.env.NETLIFY = prevNetlify;
    else delete process.env.NETLIFY;
  }
});
