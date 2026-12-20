// Run after publishing approved exports. Never upload or modify Storage here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const handoff = resolve(root, 'Zeal+ Animation Studio/06 - Final Exports/VideoHandoff');
const read = name => JSON.parse(readFileSync(resolve(handoff, name), 'utf8'));
execFileSync(process.execPath, ['upload.mjs', 'check'], { cwd: handoff, stdio: 'inherit' });

const videos = {};
for (const row of read('manifest.json')) {
  if (row.status !== 'approved') continue;
  const receipt = read(row.id + '.verified.json');
  assert.equal(receipt.id, row.id);
  assert.equal(receipt.sha256, row.sha256);
  assert.equal(receipt.url, 'https://vpkbabjvjkiyvowdboul.supabase.co/storage/v1/object/public/exercise-videos/' + row.object);
  const response = await fetch(receipt.url);
  assert(response.ok && response.headers.get('content-type')?.startsWith('video/mp4'));
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.length, row.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256);
  videos[row.id + '.gif'] = receipt.url;
}
writeFileSync(resolve(root, 'constants/exerciseVideos.json'), JSON.stringify(videos, null, 2) + '\n');
console.log('Enabled verified videos', Object.keys(videos));
