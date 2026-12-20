// Runs with three disposable fixtures created in an isolated hosted project.
// Input is one JSON object on stdin. Never stores tokens or passwords on disk.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
const { stagingInviteHost } = require('../../config/community-links');

const { url, key, project, fixtures, mode } = JSON.parse(readFileSync(0, 'utf8'));

async function main() {
  assert.ok(stagingInviteHost('https://community-staging.zealplus.app', project, url));
  assert.match(key, /^sb_publishable_/);
  assert.equal(fixtures.length, 3);
  assert.ok(fixtures.every((fixture) => fixture.email.endsWith('@example.test')));
  assert.ok(mode === 'paused' || mode === 'verify');

  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const clients = fixtures.map(() => createClient(url, key, { auth }));
  async function signIn(client, { email, password, id }) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    assert.equal(error?.message, undefined, 'Synthetic staging account sign-in failed');
    assert.equal(data.user?.id, id);
  }
  const loggedIn = [];
  try {
    for (let index = 0; index < clients.length; index++) {
      await signIn(clients[index], fixtures[index]);
      loggedIn.push(clients[index]);
    }
    const anonymous = createClient(url, key, { auth });
    async function rpc(index, action, value = null, display_name = null, expected = fixtures[index].id) {
      return clients[index].rpc('community_connections', {
        expected_member: expected,
        action,
        value,
        display_name,
      });
    }
    async function result(...args) {
      const { data, error } = await rpc(...args);
      assert.equal(error?.message, undefined, 'Staging RPC failed for action ' + args[1]);
      return data;
    }
    async function denied(pattern, ...args) {
      assert.match((await rpc(...args)).error?.message ?? '', pattern);
    }

    const res = await anonymous.rpc('community_connections', {
      expected_member: fixtures[0].id,
      action: 'status',
    });
    assert.ok(res.error);
    if (mode === 'paused') {
      for (let index = 0; index < clients.length; index++) await denied(/paused/i, index, 'status');
      console.log(
        'Hosted password sign-in succeeded for three test accounts. The server pause blocked Community.',
      );
      return;
    }

    for (let index = 0; index < 3; index++) {
      assert.equal(await result(index, 'status'), null);
      await denied(/opt in/i, index, 'list');
      await result(
        index,
        'opt_in',
        fixtures[index].handle,
        ['Stage Host', 'Stage Guest', 'Stage Observer'][index],
      );
    }
    const retired = await result(0, 'issue');
    await result(0, 'revoke', retired);
    assert.equal(await result(1, 'preview', retired), null);
    await denied(/unavailable/i, 1, 'redeem', retired);

    const token = await result(0, 'issue');
    assert.deepEqual(await result(1, 'preview', token), { handle: fixtures[0].handle, name: 'Stage Host' });
    assert.deepEqual(await result(1, 'list'), []);
    assert.equal(await result(0, 'preview', token), null);
    await denied(/pilot/i, 1, 'redeem', token, null, fixtures[2].id);
    await result(1, 'redeem', token);
    await denied(/unavailable/i, 2, 'redeem', token);
    assert.deepEqual(await result(2, 'list'), []);
    const [pending] = await result(0, 'list');
    assert.equal(pending.state, 'incoming');
    await denied(/unavailable/i, 2, 'accept', pending.id);
    await denied(/unavailable/i, 1, 'accept', pending.id);
    await result(0, 'accept', pending.id);
    assert.equal((await result(1, 'list'))[0].state, 'friends');
    await result(1, 'withdraw');
    assert.deepEqual(await result(0, 'list'), []);
    assert.equal(await result(0, 'lookup', fixtures[1].handle), null);
    console.log('Hosted Auth and Community RPC flow passed with three accounts.');
  } finally {
    await Promise.allSettled(loggedIn.map((client) => client.auth.signOut()));
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
