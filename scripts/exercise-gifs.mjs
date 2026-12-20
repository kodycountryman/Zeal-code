import fs from 'node:fs'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { createClient } from '@supabase/supabase-js'

const project = 'vpkbabjvjkiyvowdboul'
const url = 'https://' + project + '.supabase.co'
const root = fileURLToPath(new URL('../animation-production/', import.meta.url))
const [action, name, approval] = process.argv.slice(2)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
class SafeError extends Error {}
const check = (ok, message) => { if (!ok) throw new SafeError(message) }
let stage = 'configuration'
async function sdk(label, request) {
  stage = label
  const { data, error } = await request
  if (error) throw new SafeError('SDK error ' + (Number(error.statusCode || error.status) || 'or network unavailable'))
  return data
}

async function main() {
  for (const dir of ['approved','originals','optimized']) fs.mkdirSync(root + dir, {recursive:true})
  const env = parseEnv(fs.readFileSync(root + '../.env','utf8'))
  check(env.EXPO_PUBLIC_SUPABASE_URL === url, 'Project mismatch')
  const path = homedir() + '/.config/zeal/' + project + '.key'
  const audit = action === 'audit'
  let key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  if (action === 'test' || action === 'replace') {
    check(fs.existsSync(path), 'Run zsh scripts/configure-gif-storage.zsh first')
    const stat = fs.lstatSync(path)
    check(stat.isFile() && stat.uid === process.getuid() && !(stat.mode & 0o077), 'Expected private owner-only key file')
    key = fs.readFileSync(path,'utf8').trim()
    check(/^sb_secret_[\w-]+$/.test(key), 'Invalid key format')
  }
  const bucket = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).storage.from('exercise-gifs')
  key = null
  const list = search => sdk('list',bucket.list('',{limit:1000,search,sortBy:{column:'name',order:'asc'}}))
  const exact = async file => (await list(file)).find(row => row.name === file && row.id)
  const download = async file => Buffer.from(await (await sdk('download', bucket.download(file))).arrayBuffer())
  const options = {contentType:'image/gif',cacheControl:'60',upsert:false}
  const candidates = ['barbell_back_squat.gif','barbell_bench_press.gif','dumbbell_curl.gif']
  const deployed = new Map()
  if (fs.existsSync(root+'history.jsonl')) {
    for (const line of fs.readFileSync(root+'history.jsonl','utf8').split('\n').filter(Boolean)) {
      const entry = JSON.parse(line)
      deployed.set(entry.name, entry.after)
    }
  }
  const publicCheck = async (file, bytes) => {
    stage = 'public cache check'
    if (action !== 'replace' && deployed.has(file)) {
      check(hash(bytes) === deployed.get(file), 'Download differs from the last deployment. Check CDN propagation.')
    }
    const response = await fetch(bucket.getPublicUrl(file).data.publicUrl)
    console.log(file, response.status, response.headers.get('cache-control'), response.headers.get('age'))
    check(response.ok && Buffer.from(await response.arrayBuffer()).equals(bytes),'Public URL differs from SDK download. Check CDN cache.')
  }
  if (audit) {
    const rows = await list('')
    check(rows.length && rows.length < 1000 && rows.every(r=>r.id && /^[\w.-]+\.gif$/.test(r.name)), 'Unexpected inventory')
    const files = rows.map(r=>r.name)
    console.log(files.length,'objects')
    const tracker = root+'tracker.csv'
    const existing = fs.existsSync(tracker) ? fs.readFileSync(tracker,'utf8') : 'filename,status,notes\n'
    const tracked = new Set(existing.split('\n').map(line=>line.split(',')[0]))
    if (!fs.existsSync(tracker)) fs.writeFileSync(tracker,existing,{flag:'wx'})
    fs.appendFileSync(tracker, (existing.endsWith('\n')?'':'\n')+files.filter(f=>!tracked.has(f)).map(f=>f+','+(candidates.includes(f)?'candidate':'inventory')+',\n').join(''))
    for (const file of new Set([...candidates, ...deployed.keys()])) {
      check(files.includes(file),'Missing candidate')
      const bytes = await download(file)
      console.log(file,bytes.length,hash(bytes))
      await publicCheck(file,bytes)
    }
    return
  }
  if (action === 'test') {
    const file = 'zeal-probe-'+randomUUID()+'.gif'
    console.log('Temporary object',file)
    const bytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','base64')
    check(!await exact(file),'Collision')
    let created = false
    try {
      await sdk('create',bucket.upload(file,bytes,options))
      created = true
      check((await download(file)).equals(bytes),'Read mismatch')
      bytes[13] = 255
      await sdk('update',bucket.update(file,bytes,options))
      check((await download(file)).equals(bytes),'Update mismatch')
      console.log('Create, read and update verified')
    } finally {
      if (created || await exact(file)) {
        await sdk('delete',bucket.remove([file]))
        check(!await exact(file),'Probe still present')
        console.log('Deletion verified')
      }
    }
    return
  }
  check(['backup','prepare','replace','check'].includes(action) && /^[a-zA-Z0-9_-]+\.gif$/.test(name || ''),'Expected backup, prepare, replace or check and exact filename')
  const row = await exact(name)
  check(row,'No exact match')
  const original = await download(name)
  if (action === 'check') return publicCheck(name,original)
  function saveBackup() {
    stage = 'backup'
    const backup = root+'originals/'+name+'.'+hash(original)+'.gif'
    if (!fs.existsSync(backup)) fs.writeFileSync(backup,original,{flag:'wx'})
    check(fs.readFileSync(backup).equals(original),'Backup mismatch')
    console.log('Verified backup',backup)
  }
  if (action === 'backup') return saveBackup()
  stage = 'GIF validation and optimization'
  const input = root+'approved/'+name
  const source = fs.readFileSync(input)
  check(source.length <= 50*1024*1024 && /^GIF8[79]a/.test(source.toString('ascii',0,6)) && source.at(-1)===59,'Invalid or oversized GIF')
  const run = (tool,args) => execFileSync(tool,args,{stdio:['ignore','pipe','pipe'],timeout:90000,maxBuffer:64*1024*1024,env:{PATH:'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin'}})
  const info = run('gifsicle',['--info',input]).toString()
  check(/\b(?:[2-9]|\d{2,}) images\b/.test(info) && /delay [\d.]+s/.test(info),'Expected timed animation')
  run('ffmpeg',['-v','error','-xerror','-i',input,'-f','null','-'])
  const result = run('gifsicle',['--careful','-O3',input])
  const output = result.length < source.length ? result : source
  const target = root+'optimized/'+name
  fs.writeFileSync(target,output)
  run('gifdiff',['-q',input,target])
  check(fs.readFileSync(input).equals(source),'Source changed')
  saveBackup()
  const token = hash(Buffer.concat([Buffer.from(name),Buffer.from(hash(original)),output]))
  console.log('Bytes',source.length,'to',output.length,'Approval fingerprint',token)
  if (action === 'prepare') return
  check(approval === token,'Missing or stale approval fingerprint')
  const current = await exact(name)
  check(current?.id === row.id && current.updated_at === row.updated_at && (await download(name)).equals(original),'Original changed')
  await sdk('production update',bucket.update(name,output,options))
  check((await download(name)).equals(output),'Uploaded bytes differ')
  fs.appendFileSync(root+'history.jsonl',JSON.stringify({date:new Date(),name,before:hash(original),after:hash(output),ios:'pending'})+'\n')
  console.log('Storage verified. Check warm and cold iOS caches.')
  await publicCheck(name,output)
}
main().catch(error=>{
  console.error(stage, error instanceof SafeError ? error.message : 'Failed. Details suppressed.')
  process.exitCode = 1
})
