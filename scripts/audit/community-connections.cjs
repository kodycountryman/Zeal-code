// In-memory PostgreSQL only. No Supabase credentials or live project needed.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { ROOT, require: load } = require('./harness');
async function run() {
  const db = new PGlite();
  try {
    await db.exec(`create role authenticated; create role anon;
 create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;`);
    await db.exec(readFileSync('supabase/migrations/202612190001_community_connections.sql', 'utf8'));
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    let actor = a;
    async function login(user) {
      actor = user;
      await db.exec(`reset role; set test.uid='${user}'; set role authenticated;`);
    }
    async function rpc(action, value = null, name = null, expected = actor) {
      return (
        await db.query('select public.community_connections($1,$2,$3,$4) as data', [
          expected,
          action,
          value,
          name,
        ])
      ).rows[0].data;
    }
    async function enroll(user, handle) {
      await db.exec(
        `reset role; insert into auth.users values ('${user}'); insert into community_private.pilot values ('${user}',now());`,
      );
      await login(user);
      await assert.rejects(rpc('list'), /Opt in/);
      await rpc('opt_in', handle, handle.toUpperCase());
    }
    await db.exec('set role anon');
    await assert.rejects(rpc('list'), /permission denied/);
    await login(a);
    await assert.rejects(rpc('opt_in', 'alice', 'Alice'), /Pilot/);
    await db.exec(
      `reset role; insert into auth.users values ('${a}'); insert into community_private.pilot values ('${a}',now());`,
    );
    await login(a);
    await assert.rejects(rpc('status'), /Community paused/);
    await db.exec(
      `reset role; update community_private.settings set enabled=true; delete from auth.users where id='${a}'`,
    );
    await enroll(a, 'alice');
    await enroll(b, 'bob');
    await enroll(c, 'cam');
    await assert.rejects(db.exec('select * from community_private.identity'), /permission denied/);
    assert.equal(await rpc('lookup', 'ali'), null);
    assert.deepEqual(await rpc('lookup', '@ALICE'), { name: 'ALICE', handle: 'alice' });
    await login(a);
    await rpc('request', 'bob');
    const [{ id }] = await rpc('list');
    await assert.rejects(rpc('accept', id), /Unavailable/);
    await login(c);
    assert.deepEqual(await rpc('list'), []);
    await assert.rejects(rpc('accept', id), /Unavailable/);
    await login(b);
    await assert.rejects(rpc('request', 'alice'), /Unavailable/);
    await rpc('decline', id);
    await rpc('request', 'alice');
    await rpc('cancel', (await rpc('list'))[0].id);
    const revoked = await rpc('issue');
    await rpc('revoke', revoked);
    const expired = await rpc('issue');
    await db.exec("reset role; update community_private.invitation set expires_at=now()-interval '1 second'");
    await login(c);
    for (const token of [expired, revoked]) {
      assert.equal(await rpc('preview', token), null);
      await assert.rejects(rpc('redeem', token), /Unavailable/);
    }
    await login(b);
    const token = await rpc('issue');
    await login(c);
    await assert.rejects(rpc('redeem', token, null, a), /Pilot/);
    assert.deepEqual(await rpc('preview', token), { name: 'BOB', handle: 'bob' });
    assert.deepEqual(await rpc('list'), []);
    await rpc('redeem', token);
    assert.equal(await rpc('preview', token), null);
    await login(a);
    await assert.rejects(rpc('redeem', token), /Unavailable/);
    await login(b);
    const [pending] = await rpc('list');
    assert.equal(pending.state, 'incoming');
    await rpc('accept', pending.id);
    await login(a);
    await assert.rejects(rpc('remove', pending.id), /Unavailable/);
    await login(c);
    assert.equal((await rpc('list'))[0].state, 'friends');
    await rpc('remove', pending.id);
    await rpc('request', 'alice');
    await db.exec('reset role; update community_private.settings set enabled=false');
    await login(c);
    await assert.rejects(rpc('list'), /Community paused/);
    await rpc('withdraw');
    await db.exec('reset role; update community_private.settings set enabled=true');
    await login(a);
    assert.deepEqual(await rpc('list'), []);
    assert.equal(await rpc('lookup', 'cam'), null);
    await rpc('request', 'bob');
    await db.exec(`reset role; delete from auth.users where id='${b}'`);
    await login(a);
    assert.deepEqual(await rpc('list'), []);
    assert.equal(await rpc('lookup', 'bob'), null);
    // Bridge the app's session and RPC boundary to this disposable database.
    // No network connection or production credentials are used.
    const stagingRef = 'abcdefghijklmnopqrst';
    const origin = 'https://invites.example.test';
    process.env.EXPO_PUBLIC_COMMUNITY_STAGING_REF = stagingRef;
    process.env.EXPO_PUBLIC_SUPABASE_URL = `https://${stagingRef}.supabase.co`;
    process.env.EXPO_PUBLIC_COMMUNITY_INVITE_ORIGIN = origin;
    global.__DEV__ = true;
    let enabled = true;
    let live = false;
    let loggedIn = true;
    let rpcCalls = 0;
    function stub(file, exports) {
      require.cache[path.join(ROOT, file)] = { exports };
    }
    require.cache[require.resolve('expo-constants')] = {
      exports: { expoConfig: { extra: { communityStaging: true } } },
    };
    stub('services/breakers.ts', { isCommunityEnabled: () => enabled });
    stub('services/runDock.ts', { useRunDock: { getState: () => ({ live }) } });
    stub('services/supabase.ts', {
      supabase: {
        auth: { getSession: async () => ({ data: { session: loggedIn ? { user: { id: actor } } : null } }) },
        rpc: async (name, args) => {
          assert.equal(name, 'community_connections');
          rpcCalls++;
          try {
            return { data: await rpc(args.action, args.value, args.display_name, args.expected_member) };
          } catch (error) {
            return { error };
          }
        },
      },
    });
    const { communityStagingConfigured, stagingCommunity, stagingInviteUrl, inviteTokenFromUrl } = load(
      'services/communityStaging.ts',
    );
    assert.equal(communityStagingConfigured, true);
    await login(c);
    await stagingCommunity(c, 'opt_in', 'cam', 'CAM');
    const rotatedToken = await stagingCommunity(c, 'issue');
    const activeToken = await stagingCommunity(c, 'issue');
    const url = stagingInviteUrl(activeToken);
    assert.equal(inviteTokenFromUrl(url), activeToken);
    assert.equal(inviteTokenFromUrl(url.replace(origin, 'https://other.example.test')), null);
    assert.equal(inviteTokenFromUrl(url + '&other=value'), null);
    assert.equal(await stagingCommunity(c, 'preview', activeToken), null);
    await login(a);
    assert.equal(await stagingCommunity(a, 'preview', rotatedToken), null);
    const beforeDenied = rpcCalls;
    await assert.rejects(stagingCommunity(c, 'redeem', activeToken), /Sign-in/);
    enabled = false;
    await assert.rejects(stagingCommunity(a, 'preview', activeToken), /unavailable/);
    enabled = true;
    live = true;
    await assert.rejects(stagingCommunity(a, 'preview', activeToken), /unavailable/);
    live = false;
    loggedIn = false;
    await assert.rejects(stagingCommunity(a, 'preview', activeToken), /Sign-in/);
    loggedIn = true;
    assert.equal(rpcCalls, beforeDenied);
    assert.deepEqual(await stagingCommunity(a, 'preview', activeToken), { handle: 'cam', name: 'CAM' });
    assert.deepEqual(await stagingCommunity(a, 'list'), []);
    await stagingCommunity(a, 'redeem', activeToken);
    await login(c);
    const [request] = await stagingCommunity(c, 'list');
    assert.equal(request.state, 'incoming');
    await stagingCommunity(c, 'accept', request.id);
    await login(a);
    assert.equal((await stagingCommunity(a, 'list'))[0].state, 'friends');
    assert.equal(await stagingCommunity(a, 'preview', activeToken), null);

    const servicePath = path.join(ROOT, 'services/communityStaging.ts');
    delete require.cache[servicePath];
    global.__DEV__ = false;
    assert.equal(load('services/communityStaging.ts').communityStagingConfigured, false);
    delete require.cache[servicePath];
    global.__DEV__ = true;
    process.env.EXPO_PUBLIC_COMMUNITY_STAGING_REF = 'vpkbabjvjkiyvowdboul';
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://vpkbabjvjkiyvowdboul.supabase.co';
    assert.equal(load('services/communityStaging.ts').communityStagingConfigured, false);
    console.log('Passed three-account database and app RPC boundary checks');
  } finally {
    await db.close();
  }
}
run().catch((e) => {
  console.error(e.message, e.where);
  process.exitCode = 1;
});
