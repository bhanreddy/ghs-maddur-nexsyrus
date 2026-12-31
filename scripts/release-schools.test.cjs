'use strict';
/* global Buffer, __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { parseEnv, profileFor, childEnv, parseBuilds, loadConfig, inspectSchool, snapshotDigest } = require('./release-schools.cjs');
const runner = path.join(__dirname, 'release-schools.cjs');
const githubRunner = path.join(__dirname, 'github-push.cjs');
const fullRunner = path.join(__dirname, 'github-eas-release.cjs');

function write(file, content, executable = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  if (executable) fs.chmodSync(file, 0o755);
}
function run(bin, args, opts = {}) {
  const result = spawnSync(bin, args, { encoding: 'utf8', ...opts });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return result.stdout.trim();
}
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'school-release-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'source');
  const ssd = path.join(root, 'ssd');
  const bin = path.join(root, 'bin');
  const remote = path.join(root, 'remote.git');
  const repo = 'https://github.com/test/school.git';
  const app = { expo: { name: 'School', owner: 'owner', slug: 'school', version: '1.0.0',
    android: { package: 'com.test.school' }, extra: { eas: { projectId: 'project-id' } } } };
  const eas = { cli: { appVersionSource: 'remote' }, build: {
    tenant: { env: { EXPO_PUBLIC_SCHOOL_ID: '7', EXPO_PUBLIC_SCHOOL_CODE: 'S7', EXPO_PUBLIC_SCHOOL_NAME: 'School' } },
    production: { extends: 'tenant', distribution: 'store', autoIncrement: true, android: { buildType: 'app-bundle' } }
  } };
  write(path.join(source, 'app.json'), { expo: { ...app.expo, version: '5.1.9' } });
  write(path.join(source, 'eas.json'), eas);
  write(path.join(source, 'package.json'), { name: 'test', version: '1.0.0' });
  write(path.join(source, 'package-lock.json'), {});
  write(path.join(source, '.gitignore'), 'node_modules/\n.env\n/android/\n.expo/\nexpo-env.d.ts\n');
  write(path.join(source, 'scripts/check-release-types.cjs'), fs.readFileSync(path.join(__dirname, 'check-release-types.cjs'), 'utf8'));
  write(path.join(source, 'google-services.json'), { client: [{ client_info: { android_client_info: { package_name: 'com.test.school' } } }] });
  write(path.join(source, 'GoogleService-Info.plist'), 'dedicated iOS configuration');
  write(path.join(source, 'common.txt'), 'original');
  write(path.join(source, 'obsolete.txt'), 'remove in next release');
  write(path.join(source, 'query.js'), 'local database diagnostic');
  write(path.join(source, 'scratch', 'check-login.js'), 'local login diagnostic');
  write(path.join(source, 'modules', 'custom', 'android', 'NativeModule.kt'), 'native module code');
  run('git', ['init', '-b', 'main', source]);
  run('git', ['-C', source, 'config', 'user.name', 'Fixture']);
  run('git', ['-C', source, 'config', 'user.email', 'fixture@example.invalid']);
  run('git', ['-C', source, 'add', '.']);
  run('git', ['-C', source, 'commit', '-m', 'base']);
  run('git', ['clone', '--bare', source, remote]);
  // Release must include uncommitted and untracked source, without committing it.
  write(path.join(source, 'common.txt'), 'dirty latest code');
  fs.unlinkSync(path.join(source, 'obsolete.txt'));
  write(path.join(source, 'new-module.txt'), 'untracked feature');
  write(path.join(source, '.cursor', 'skills', 'SKILL.md'), 'local editor instructions');
  write(path.join(source, '.school-package-backup', 'r1', 'settings.json'), {});
  write(path.join(source, 'Screenshot_123.png'), 'local screen capture');
  write(path.join(source, '.env'), 'EXPO_PUBLIC_SCHOOL_ID=WRONG\nPRIVATE_SECRET=do-not-copy');
  write(path.join(ssd, 'school', 'app.json'), app);
  write(path.join(ssd, 'school', 'eas.json'), eas);
  write(path.join(ssd, 'school', 'env'), 'EXPO_PUBLIC_SCHOOL_ID=99\nEXPO_PUBLIC_EXTRA="logo value"');
  write(path.join(ssd, 'school', 'constants', 'schoolConfig.ts'), 'export const school = 7;');
  write(path.join(ssd, 'school', 'constants', '._junk'), 'ignore AppleDouble');
  const config = { sourceDir: source, ssdRoot: ssd, outputRoot: path.join(root, 'runs'), groupByAccount: true, preserveSourceVersion: true,
    accounts: { group: { username: 'tester', tokenEnv: 'RELEASE_TEST_TOKEN' } },
    overlays: [{ from: 'app.json', to: 'app.json' }, { from: 'eas.json', to: 'eas.json' }, { from: 'constants', to: 'src/constants' }],
    schools: [{ key: 'test', folder: 'school', repo, account: 'group', profile: 'production', branch: null }] };
  const configFile = path.join(root, 'config.json'); write(configFile, config);
  const realGit = run('which', ['git']);
  write(path.join(bin, 'git'), `#!/usr/bin/env node
const {spawnSync}=require('node:child_process');
const args=process.argv.slice(2).map(a=>a===${JSON.stringify(repo)}?process.env.MOCK_REMOTE:a);
const r=spawnSync(${JSON.stringify(realGit)},args,{stdio:'inherit'});process.exit(r.status??1);
`, true);
  write(path.join(bin, 'npm'), `#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path');
if(process.argv[2]==='--version'){console.log('10.0');process.exit(0);}
const p=path.join(process.cwd(),'node_modules/.bin/expo');fs.mkdirSync(path.dirname(p),{recursive:true});
fs.writeFileSync(p,'#!/usr/bin/env node\\nprocess.exit(0);\\n');fs.chmodSync(p,0o755);
const tsc=path.join(process.cwd(),'node_modules/.bin/tsc');
fs.writeFileSync(tsc,'#!/usr/bin/env node\\nconst fs=require("node:fs");fs.appendFileSync(process.env.MOCK_TYPECHECK_CALLS,process.cwd()+"\\\\n");process.exit(process.env.MOCK_FAIL_TYPECHECK==="1"?1:0);\\n');fs.chmodSync(tsc,0o755);
`, true);
  write(path.join(source, 'node_modules', '.bin', 'eas'), `#!/usr/bin/env node
const fs=require('node:fs');
const cmd=process.argv[2];
if(cmd==='whoami'){console.log(process.env.EXPO_TOKEN==='good-token'?'tester':'wrong-user');}
else if(cmd==='project:info'){
 console.log(process.env.MOCK_SHARED_PROJECT?'fullName     @owner/school\\nID     '+process.env.MOCK_SHARED_PROJECT:'existing project');
}
else if(cmd==='env:list'){
 const args=process.argv.slice(3);
 if(!['--format long','--scope project','--environment production'].every(pair=>args.join(' ').includes(pair)))process.exit(1);
 if(process.env.MOCK_SHARED_FIREBASE){
   console.log('Environment: production\\nID     123\\nName    NAMMA_ANDROID_GOOGLE_SERVICES_FILE\\nValue     *****');
   console.log('type   '+process.env.MOCK_SHARED_FIREBASE);
   console.log('\\n———\\n\\nID    456\\nName    OTHER_FILE\\nValue    *****\\ntype   file');
 }
}
else if(cmd==='build'){
 fs.appendFileSync(process.env.MOCK_BUILD_CALLS,JSON.stringify({args:process.argv.slice(2),envSchool:process.env.EXPO_PUBLIC_SCHOOL_ID,
   firebase:process.env.NAMMA_ANDROID_GOOGLE_SERVICES_FILE,otherFirebase:process.env.MANA_ANDROID_GOOGLE_SERVICES_FILE})+'\\n');
 if(process.env.MOCK_FAIL_BUILD==='1'){console.log('partial response');process.exit(1);}
 console.log(JSON.stringify([{id:'build-id',platform:'ANDROID',project:{id:process.env.MOCK_SHARED_PROJECT||'project-id'},status:'IN_QUEUE'}]));
}else{console.error('Unexpected EAS command');process.exit(1);}
`, true);
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, MOCK_REMOTE: remote,
    RELEASE_TEST_TOKEN: 'good-token', MOCK_BUILD_CALLS: path.join(root, 'build-calls'), MOCK_TYPECHECK_CALLS: path.join(root, 'typecheck-calls'),
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' };
  return { root, source, remote, configFile, env, config };
}
test('profile inheritance and dotenv parsing, including quoted comments', () => {
  assert.deepEqual(parseEnv('export A="value # literal"\nB=unquoted # comment\nC=\'single\'\n'), { A: 'value # literal', B: 'unquoted', C: 'single' });
  assert.deepEqual(profileFor({ build: { a: { env: { ID: '1', X: 'base' }, android: { buildType: 'apk' } }, b: { extends: 'a', env: { X: 'child' }, android: { buildType: 'app-bundle' } } } }, 'b').env, { ID: '1', X: 'child' });
  assert.throws(() => profileFor({ build: { a: { extends: 'a' } } }, 'a'), /cycle/);
});
test('inherited auth and school environment are removed', () => {
  const old = process.env.EXPO_TOKEN;
  process.env.EXPO_TOKEN = 'stale-token';
  try { assert.equal(childEnv().EXPO_TOKEN, undefined); assert.equal(childEnv({}, 'selected').EXPO_TOKEN, 'selected'); }
  finally { if (old === undefined) delete process.env.EXPO_TOKEN; else process.env.EXPO_TOKEN = old; }
});
test('build response must contain the expected Android project', () => {
  assert.throws(() => parseBuilds('[{"id":"x","platform":"IOS"}]', {}), /Android/);
  assert.throws(() => parseBuilds('[{"id":"x","platform":"ANDROID","project":{"id":"wrong"}}]', { app: { extra: { eas: { projectId: 'expected' } } } }), /different project/);
});
test('dry run performs no external commands or creates release workspaces', t => {
  const f = fixture(t);
  const result = spawnSync(process.execPath, [runner, '--config', f.configFile], { env: f.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Dry run complete/);
  assert.equal(fs.existsSync(path.join(f.root, 'runs')), false);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('renamed diagnostics with a Postgres password fail safely before snapshot or push', t => {
  const f = fixture(t);
  const url = 'postgresql://' + 'user:private-test-value@db.invalid/db';
  const diagnostic = path.join(f.source, 'other-diagnostic.js');
  write(diagnostic, `const url = "${url}";`);
  for (const flags of [['--dry-run'], ['--execute']]) {
    const result = spawnSync(process.execPath, [githubRunner, '--config', f.configFile, ...flags], { env: f.env, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Database credentials found in other-diagnostic.js/);
    assert.doesNotMatch(result.stderr + result.stdout, /private-test-value/);
    assert.equal(fs.existsSync(f.config.outputRoot), false);
  }
});
test('previously frozen diagnostic scripts block unsafe resumes', t => {
  const f = fixture(t);
  const runDir = path.join(f.root, 'legacy');
  write(path.join(runDir, 'source', 'query.js'), 'old database utility');
  assert.throws(() => snapshotDigest(runDir), /Unsafe file in release snapshot: query.js/);
});
test('PNG validation follows overlay precedence and blocks mislabeled assets before release', t => {
  const f = fixture(t);
  const relative = 'assets/images/icon.png';
  const sourceIcon = path.join(f.source, relative);
  const overlayIcon = path.join(f.config.ssdRoot, 'school', relative);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
  fs.mkdirSync(path.dirname(sourceIcon), { recursive: true });
  fs.writeFileSync(sourceIcon, jpeg);
  assert.throws(() => inspectSchool(f.config, f.config.schools[0]), /does not contain PNG data/);
  fs.mkdirSync(path.dirname(overlayIcon), { recursive: true });
  fs.writeFileSync(overlayIcon, png);
  f.config.overlays.push({ from: 'assets', to: 'assets' });
  inspectSchool(f.config, f.config.schools[0]); // The valid overlay replaces the invalid source.
  fs.writeFileSync(sourceIcon, png);
  fs.writeFileSync(overlayIcon, jpeg);
  write(f.configFile, f.config);
  for (const args of [[], ['--execute']]) {
    const result = spawnSync(process.execPath, [runner, '--config', f.configFile, ...args], { env: f.env, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /assets\/images\/icon\.png.*does not contain PNG data/);
  }
  assert.equal(fs.existsSync(path.join(f.root, 'runs')), false);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('full release preserves source, pushes overlay, submits once, resumes without duplicates', t => {
  const f = fixture(t);
  const accountConfig = path.join(f.root, 'accounts', 'group.json');
  write(accountConfig, { extends: '../config.json', account: 'group' });
  const before = run('git', ['-C', f.source, 'status', '--porcelain']);
  const result = spawnSync(process.execPath, [fullRunner, '--config', accountConfig, '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const dir = path.join(f.root, 'runs', fs.readdirSync(path.join(f.root, 'runs'))[0]);
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json')));
  const narrowedResume = spawnSync(process.execPath, [runner, '--resume', dir, '--account', 'group', '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(narrowedResume.status, 1);
  assert.match(narrowedResume.stderr, /original frozen configuration and selection/);
  assert.equal(state.progress.test.phase, 'submitted');
  const wrongResume = spawnSync(process.execPath, [githubRunner, '--resume', dir, '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(wrongResume.status, 1);
  assert.match(wrongResume.stderr, /requires a git-only run/);
  assert.equal(run('git', ['--git-dir', f.remote, 'show', 'main:common.txt']), 'dirty latest code');
  assert.equal(run('git', ['--git-dir', f.remote, 'show', 'main:new-module.txt']), 'untracked feature');
  assert.equal(run('git', ['--git-dir', f.remote, 'show', 'main:modules/custom/android/NativeModule.kt']), 'native module code');
  assert.equal(JSON.parse(run('git', ['--git-dir', f.remote, 'show', 'main:app.json'])).expo.version, '5.1.9');
  const eas = JSON.parse(run('git', ['--git-dir', f.remote, 'show', 'main:eas.json']));
  assert.equal(eas.build.production.env.EXPO_PUBLIC_SCHOOL_ID, '7');
  assert.equal(eas.build.production.env.EXPO_PUBLIC_EXTRA, 'logo value');
  const releasedFiles = run('git', ['--git-dir', f.remote, 'ls-tree', '-r', '--name-only', 'main']).split('\n');
  assert.equal(releasedFiles.includes('.env'), false);
  assert.ok(releasedFiles.includes('GoogleService-Info.plist'));
  assert.equal(releasedFiles.includes('obsolete.txt'), false);
  for (const file of ['query.js', 'scratch/check-login.js', '.cursor/skills/SKILL.md', '.school-package-backup/r1/settings.json', 'Screenshot_123.png']) {
    assert.ok(!releasedFiles.includes(file), file);
    assert.ok(!fs.existsSync(path.join(dir, 'source', file)), file);
  }
  assert.equal(run('git', ['-C', f.source, 'status', '--porcelain']), before);
  const calls = fs.readFileSync(f.env.MOCK_BUILD_CALLS, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(calls[0].args.includes('--no-wait'));
  assert.equal(calls[0].envSchool, '7');
  assert.match(fs.readFileSync(f.env.MOCK_TYPECHECK_CALLS, 'utf8'), /work[/\\]test/);
  run(process.execPath, [fullRunner, '--resume', dir, '--execute'], { env: f.env });
  assert.equal(fs.readFileSync(f.env.MOCK_BUILD_CALLS, 'utf8').trim().split('\n').length, 1);
});
test('a school-overlay typecheck failure blocks push and build', t => {
  const f = fixture(t);
  const original = run('git', ['--git-dir', f.remote, 'rev-parse', 'main']);
  const result = spawnSync(process.execPath, [runner, '--config', f.configFile, '--execute'], {
    env: { ...f.env, MOCK_FAIL_TYPECHECK: '1' }, encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /tsc --noEmit failed/);
  assert.equal(run('git', ['--git-dir', f.remote, 'rev-parse', 'main']), original);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('uncertain upload requires explicit retry after reconciliation', t => {
  const f = fixture(t);
  const failed = spawnSync(process.execPath, [runner, '--config', f.configFile, '--execute'], { env: { ...f.env, MOCK_FAIL_BUILD: '1' }, encoding: 'utf8' });
  assert.equal(failed.status, 1);
  const dir = path.join(f.root, 'runs', fs.readdirSync(path.join(f.root, 'runs'))[0]);
  const refused = spawnSync(process.execPath, [runner, '--resume', dir, '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /may have succeeded/);
  assert.equal(fs.readFileSync(f.env.MOCK_BUILD_CALLS, 'utf8').trim().split('\n').length, 1);
  run(process.execPath, [runner, '--resume', dir, '--retry-school', 'test', '--execute'], { env: f.env });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'state.json'))).progress.test.phase, 'submitted');
});
test('wrong-account token blocks push and build', t => {
  const f = fixture(t);
  const original = run('git', ['--git-dir', f.remote, 'rev-parse', 'main']);
  const result = spawnSync(process.execPath, [runner, '--config', f.configFile, '--execute'], { env: { ...f.env, RELEASE_TEST_TOKEN: 'bad-token' }, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /must authenticate as/);
  assert.equal(run('git', ['--git-dir', f.remote, 'rev-parse', 'main']), original);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('resume refuses modified frozen inputs', t => {
  const f = fixture(t);
  const result = spawnSync(process.execPath, [runner, '--config', f.configFile, '--execute'], { env: { ...f.env, RELEASE_TEST_TOKEN: 'bad-token' }, encoding: 'utf8' });
  assert.equal(result.status, 1);
  const dir = path.join(f.root, 'runs', fs.readdirSync(path.join(f.root, 'runs'))[0]);
  write(path.join(dir, 'source', 'common.txt'), 'tampered');
  const resumed = spawnSync(process.execPath, [runner, '--resume', dir, '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(resumed.status, 1);
  assert.match(resumed.stderr, /snapshot changed/);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('account selection skips unrelated SSD inputs and includes newly assigned schools', t => {
  const f = fixture(t);
  f.config.accounts.other = { username: 'someone' };
  f.config.schools.push({ ...f.config.schools[0], key: 'unrelated', account: 'other', folder: 'not-mounted' });
  write(f.configFile, f.config);
  const preview = run(process.execPath, [runner, '--config', f.configFile, '--account', 'group'], { env: f.env });
  assert.match(preview, /Account scope: group \(1 school\)/);
  assert.doesNotMatch(preview, /unrelated:/);
  f.config.schools.push({ ...f.config.schools[0], key: 'newly-assigned' });
  write(f.configFile, f.config);
  const updated = run(process.execPath, [runner, '--config', f.configFile, '--account', 'group'], { env: f.env });
  assert.match(updated, /Account scope: group \(2 schools\)/);
  assert.match(updated, /newly-assigned:/);
  assert.equal(fs.existsSync(path.join(f.root, 'runs')), false);
});
test('unknown account and explicit schools outside account fail before execution', t => {
  const f = fixture(t);
  f.config.accounts.other = { username: 'someone' };
  write(f.configFile, f.config);
  for (const [args, expected] of [
    [['--account', 'missing'], /Unknown account group/],
    [['--account', 'other', '--schools', 'test'], /outside selected account/],
    [['--account', 'other'], /No enabled schools selected for account other/],
  ]) {
    const result = spawnSync(process.execPath, [runner, '--config', f.configFile, ...args, '--execute'], { env: f.env, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, expected);
  }
  assert.equal(fs.existsSync(path.join(f.root, 'runs')), false);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('account config paths resolve against the shared config and scope cannot be overridden', t => {
  const f = fixture(t);
  const child = path.join(f.root, 'accounts', 'group.json');
  f.config.sourceDir = './source'; f.config.ssdRoot = './ssd'; f.config.outputRoot = './runs';
  f.config.accounts.other = { username: 'someone' };
  f.config.schools.push({ ...f.config.schools[0], key: 'unrelated', account: 'other', folder: 'not-mounted' });
  write(f.configFile, f.config);
  write(child, { extends: '../config.json', account: 'group' });
  const resolved = loadConfig(child);
  assert.equal(resolved.sourceDir, f.source);
  assert.equal(resolved.ssdRoot, path.join(f.root, 'ssd'));
  assert.equal(resolved.outputRoot, path.join(f.root, 'runs'));
  const preview = run(process.execPath, [runner, '--config', child], { env: f.env });
  assert.match(preview, /Account scope: group \(1 school\)/);
  assert.doesNotMatch(preview, /unrelated:/);
  const refused = spawnSync(process.execPath, [runner, '--config', child, '--account', 'other', '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /cannot select account other/);
  assert.equal(fs.existsSync(path.join(f.root, 'runs')), false);
});
test('account configs reject invalid groups, inheritance cycles and ambiguous overrides', t => {
  const f = fixture(t);
  const child = path.join(f.root, 'account.json');
  write(child, { extends: './config.json', account: 'typo' });
  assert.throws(() => loadConfig(child), /Unknown account group/);
  write(child, { extends: './account.json', account: 'group' });
  assert.throws(() => loadConfig(child), /inheritance cycle/);
  write(child, { extends: './config.json', account: 'group', schools: [] });
  assert.throws(() => loadConfig(child), /only contain extends and account/);
});
test('pinned identities reject wrong owners, project IDs, Android packages and school IDs', t => {
  const f = fixture(t);
  const valid = { owner: 'owner', projectId: 'project-id', androidPackage: 'com.test.school', schoolId: '7' };
  inspectSchool(f.config, { ...f.config.schools[0], expected: valid });
  for (const field of Object.keys(valid)) {
    assert.throws(() => inspectSchool(f.config, { ...f.config.schools[0], expected: { ...valid, [field]: 'wrong' } }),
      new RegExp(`${field} differs`));
  }
});
test('checked-in account configs cover each school once with unique pinned identities', () => {
  const shared = loadConfig(path.join(__dirname, 'school-release.config.json'));
  const groups = { nexsyrus: ['ghs', 'global', 'samskruthe', 'slate', 'vms'],
    nexsyrus1: ['bhashayam', 'chaitanya', 'nmms', 'chanakya'], bhan_reddy: ['default', 'mana', 'namma'] };
  const all = [];
  for (const [account, keys] of Object.entries(groups)) {
    const config = loadConfig(path.join(__dirname, `school-release.${account}.json`));
    assert.equal(config.account, account);
    assert.equal(config.accounts[account].username, account);
    assert.equal(config.accounts[account].tokenEnv, null);
    assert.equal(config.sourceDir, path.dirname(__dirname));
    const schools = config.schools.filter(s => s.account === account);
    assert.deepEqual(schools.map(s => s.key), keys);
    for (const s of schools) {
      assert.equal(s.expected.owner, account);
      if (s.brandMode) {
        assert.equal(s.brandMode, s.key);
        assert.equal(s.expected.slug, `${s.key}-school`);
        assert.equal(s.profile, 'production');
        assert.equal(s.expected.schoolId, undefined);
      } else {
        assert.match(s.expected.projectId, /^[0-9a-f-]{36}$/);
        assert.equal(s.profile, `school-${s.expected.schoolId}-production`);
      }
      assert.ok(s.expected.androidPackage);
    }
    all.push(...schools);
  }
  assert.equal(all.length, shared.schools.length);
  for (const field of ['key', 'folder', 'repo']) assert.equal(new Set(all.map(s => s[field])).size, all.length);
  for (const field of ['projectId', 'androidPackage', 'schoolId']) {
    const values = all.map(s => s.expected[field]).filter(Boolean);
    assert.equal(new Set(values).size, values.length);
  }
});

function sharedAppFixture(t, projectId) {
  const f = fixture(t);
  const folder = path.join(f.config.ssdRoot, 'school');
  const school = f.config.schools[0];
  Object.assign(school, {
    brandMode: 'namma', firebaseProject: 'shared-firebase',
    expected: { owner: 'owner', slug: 'school', androidPackage: 'com.test.school', ...(projectId && { projectId }) },
  });
  f.config.overlays.push({ from: 'assets', to: 'assets' }, { from: 'google-services.json', to: 'google-services.json' });
  write(f.configFile, f.config);
  const app = JSON.parse(fs.readFileSync(path.join(folder, 'app.json')));
  app.expo.extra = projectId ? { eas: { projectId } } : {};
  app.expo.icon = './assets/icon.svg';
  app.expo.android.adaptiveIcon = { foregroundImage: app.expo.icon };
  app.expo.notification = { icon: app.expo.icon };
  app.expo.plugins = [['expo-notifications', { sounds: Array.from({ length: 8 }, (_, i) => './assets/' + i + '.wav') }]];
  for (const sound of app.expo.plugins[0][1].sounds) write(path.join(folder, sound), 'RIFF0000WAVE' + 'a'.repeat(40));
  write(path.join(folder, 'assets/fonts/entrance/CampusKannada.ttf'), '\x00\x01\x00\x00');
  write(path.join(folder, 'assets/fonts/entrance/noto-sans-kannada-LICENSE.txt'), 'license');
  write(path.join(folder, 'app.json'), app);
  write(path.join(folder, 'assets/icon.svg'), '<svg/>');
  write(path.join(folder, 'constants/brand.json'), { mode: 'namma', schoolSource: 'account', name: 'School', defaultLanguage: 'kn' });
  write(path.join(folder, 'constants/brandAssets.ts'), 'export const translations = {};');
  const source = f.config.sourceDir;
  write(path.join(source, 'src/Locale/en.json'), { header: { english: 'English', telugu: 'Telugu' } });
  write(path.join(source, 'src/Locale/te.json'), { title: 'తెలుగు' });
  write(path.join(source, 'src/Locale/extras.json'), { labels: { Back: 'వెనుకకు' } });
  write(path.join(source, 'src/Locale/notifications.json'), { UPDATE: 'మార్పు' });
  for (const name of ['catalog', 'extended-catalog', 'categories', 'features']) {
    write(path.join(source, 'src/features/app-tour/content', name + '.json'), [{ id: 'intro', title: { en: 'Welcome', te: 'స్వాగతం' } }]);
  }
  write(path.join(folder, 'Locale/region.ts'), "export { default as dictionary } from './kn.json'; // assets/fonts/entrance/CampusKannada.ttf");
  write(path.join(folder, 'Locale/kn.json'), { header: { english: 'ಇಂಗ್ಲಿಷ್', telugu: 'ಕನ್ನಡ' } });
  write(path.join(folder, 'Locale/en-overrides.json'), { header: { telugu: 'Kannada' } });
  write(path.join(folder, 'Locale/tours/kn.json'), { Welcome: 'ಸ್ವಾಗತ' });
  write(path.join(folder, 'Locale/notifications.json'), { UPDATE: 'ಮಾಹಿತಿ' });
  write(path.join(folder, 'Locale/extras.json'), { labels: { Back: 'ಹಿಂದಕ್ಕೆ' }, diary: 'ಕನ್ನಡ' });
  write(path.join(folder, 'app.config.js'), 'module.exports = ({ config }) => config;');
  write(path.join(folder, 'google-services.json'), {
    project_info: { project_id: 'shared-firebase' },
    client: [{ client_info: { android_client_info: { package_name: 'com.test.school' } } }],
  });
  const eas = JSON.parse(fs.readFileSync(path.join(folder, 'eas.json')));
  delete eas.build.tenant.env;
  write(path.join(folder, 'eas.json'), eas);
  const publicEnv = 'EXPO_PUBLIC_API_URL=https://api.invalid\nEXPO_PUBLIC_SUPABASE_URL=https://auth.invalid\nEXPO_PUBLIC_SUPABASE_ANON_KEY=fixture\n';
  write(path.join(folder, 'env'), publicEnv);
  return { ...f, folder, school, publicEnv };
}

test('shared app preview rejects stale fixed-school variables and requires its branded SSD inputs', t => {
  const f = sharedAppFixture(t);
  const school = inspectSchool(f.config, f.school);
  assert.match(school.buildBlocker, /pin its EAS project ID/);
  assert.equal(school.mapped.some(file => file.to === 'google-services.json'), false);
  write(path.join(f.folder, 'env'), f.publicEnv + 'EXPO_PUBLIC_SCHOOL_ID=7\n');
  assert.throws(() => inspectSchool(f.config, f.school), /remove fixed-school variable EXPO_PUBLIC_SCHOOL_ID/);
  write(path.join(f.folder, 'env'), f.publicEnv);
  fs.unlinkSync(path.join(f.folder, 'Locale/kn.json'));
  assert.throws(() => inspectSchool(f.config, f.school), /Kannada locale/);
});

test('Android-specific settings are applied after profile inheritance for school and build validation', t => {
  const f = sharedAppFixture(t);
  const file = path.join(f.folder, 'eas.json');
  const eas = JSON.parse(fs.readFileSync(file));
  eas.build.tenant.android = { env: { EXPO_PUBLIC_SCHOOL_ID: '7' } };
  eas.build.production.android.env = { EXPO_PUBLIC_API_URL: 'https://android.invalid' };
  write(file, eas);
  assert.throws(() => inspectSchool(f.config, f.school), /remove fixed-school variable EXPO_PUBLIC_SCHOOL_ID/);
  delete eas.build.tenant.android.env.EXPO_PUBLIC_SCHOOL_ID;
  eas.build.production.android.autoIncrement = false;
  write(file, eas);
  assert.throws(() => inspectSchool(f.config, f.school), /autoIncrement=true/);
  delete eas.build.production.android.autoIncrement;
  eas.build.production.android.env.NAMMA_ANDROID_GOOGLE_SERVICES_FILE = '/local/file';
  write(file, eas);
  assert.throws(() => inspectSchool(f.config, f.school), /configure Firebase file variables in EAS/);
  delete eas.build.production.android.env.NAMMA_ANDROID_GOOGLE_SERVICES_FILE;
  write(file, eas);
  assert.equal(inspectSchool(f.config, f.school).env.EXPO_PUBLIC_API_URL, 'https://android.invalid');
});

test('unlinked shared app can push branding and locales but a selected EAS release stops before a push', t => {
  const f = sharedAppFixture(t);
  const before = run('git', ['--git-dir', f.remote, 'rev-parse', 'main']);
  const args = ['--config', f.configFile, '--schools', f.school.key, '--execute'];
  const blocked = spawnSync(process.execPath, [fullRunner, ...args], { env: f.env, encoding: 'utf8' });
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /EAS setup is pending/);
  assert.equal(fs.existsSync(f.config.outputRoot), false);
  assert.equal(run('git', ['--git-dir', f.remote, 'rev-parse', 'main']), before);
  run(process.execPath, [githubRunner, ...args], { env: f.env });
  const files = run('git', ['--git-dir', f.remote, 'ls-tree', '-r', '--name-only', 'main']).split('\n');
  assert.ok(!files.includes('src/Locale/te.json'));
  const released = file => JSON.parse(run('git', ['--git-dir', f.remote, 'show', 'main:' + file]));
  assert.deepEqual(released('src/Locale/en.json').header, { english: 'English', telugu: 'Kannada' });
  assert.deepEqual(released('src/features/app-tour/content/catalog.json')[0],
    { id: 'intro', title: { en: 'Welcome', kn: 'ಸ್ವಾಗತ' } });
  for (const file of ['app.config.js', 'src/constants/brandAssets.ts', 'src/Locale/kn.json', 'src/Locale/en-overrides.json']) {
    assert.ok(files.includes(file), file);
  }
  assert.ok(!files.some(file => file.endsWith('google-services.json')));
  assert.ok(!files.includes('GoogleService-Info.plist'));
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});

test('mixed account builds only linked schools and preserves that selection on resume', t => {
  const f = sharedAppFixture(t);
  const linked = { key: 'linked', folder: 'dedicated', repo: f.school.repo, account: 'group', profile: 'production' };
  const folder = path.join(f.config.ssdRoot, linked.folder);
  for (const file of ['app.json', 'eas.json', 'google-services.json']) {
    write(path.join(folder, file), run('git', ['--git-dir', f.remote, 'show', `main:${file}`]));
  }
  write(path.join(folder, 'env'), f.publicEnv);
  write(path.join(folder, 'constants/schoolConfig.ts'), 'export const school = 7;');
  write(path.join(folder, 'assets/logo.svg'), '<svg/>');
  f.config.schools.push(linked);
  write(f.configFile, f.config);
  const args = [fullRunner, '--config', f.configFile, '--account', 'group', '--execute'];
  const explicit = spawnSync(process.execPath, [...args, '--schools', 'linked,test'], { env: f.env, encoding: 'utf8' });
  assert.equal(explicit.status, 1);
  assert.match(explicit.stderr, /EAS setup is pending for test/);
  assert.ok(!fs.existsSync(f.config.outputRoot));
  const output = run(process.execPath, args, { env: f.env });
  assert.match(output, /Skipping unlinked EAS projects: test/);
  const dir = path.join(f.config.outputRoot, fs.readdirSync(f.config.outputRoot)[0]);
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json')));
  assert.deepEqual(state.schools.map(s => s.key), ['linked']);
  assert.equal(state.progress.linked.phase, 'submitted');
  assert.ok(!fs.existsSync(path.join(dir, 'work', 'test')));
  run(process.execPath, [fullRunner, '--resume', dir, '--execute'], { env: f.env });
  assert.equal(fs.readFileSync(f.env.MOCK_BUILD_CALLS, 'utf8').trim().split('\n').length, 1);
});

test('linked shared app requires the remote Firebase file variable and passes a private local file to EAS', t => {
  const projectId = '12345678-1234-1234-1234-123456789abc';
  const f = sharedAppFixture(t, projectId);
  const env = { ...f.env, MOCK_SHARED_PROJECT: projectId, MANA_ANDROID_GOOGLE_SERVICES_FILE: 'stale-school-firebase' };
  const args = ['--config', f.configFile, '--schools', f.school.key, '--execute'];
  const before = run('git', ['--git-dir', f.remote, 'rev-parse', 'main']);
  const blocked = spawnSync(process.execPath, [fullRunner, ...args], { env, encoding: 'utf8' });
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /NAMMA_ANDROID_GOOGLE_SERVICES_FILE file variable/);
  assert.equal(run('git', ['--git-dir', f.remote, 'rev-parse', 'main']), before);
  const resume = path.join(f.config.outputRoot, fs.readdirSync(f.config.outputRoot)[0]);
  const retry = [fullRunner, '--resume', resume, '--execute'];
  const wrongType = spawnSync(process.execPath, retry, { encoding: 'utf8', env: { ...env, MOCK_SHARED_FIREBASE: 'string' } });
  assert.equal(wrongType.status, 1);
  assert.match(wrongType.stderr, /NAMMA_ANDROID_GOOGLE_SERVICES_FILE file variable/);
  const wrongProject = spawnSync(process.execPath, retry, { encoding: 'utf8',
    env: { ...env, MOCK_SHARED_FIREBASE: 'file', MOCK_SHARED_PROJECT: 'different-id' } });
  assert.equal(wrongProject.status, 1);
  assert.match(wrongProject.stderr, /EAS project must match/);
  assert.equal(run('git', ['--git-dir', f.remote, 'rev-parse', 'main']), before);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
  run(process.execPath, retry, { env: { ...env, MOCK_SHARED_FIREBASE: 'file' } });
  const call = JSON.parse(fs.readFileSync(f.env.MOCK_BUILD_CALLS, 'utf8').trim());
  assert.equal(call.envSchool, undefined);
  assert.equal(call.otherFirebase, undefined);
  assert.equal(call.firebase, path.join(resume, 'work', f.school.key, 'secrets', 'google-services.json'));
  assert.ok(fs.existsSync(call.firebase));
});
test('Git-only pushes school files without EAS, npm or prebuild and resume remains Git-only', t => {
  const f = fixture(t);
  const before = run('git', ['-C', f.source, 'status', '--porcelain']);
  fs.rmSync(path.join(f.source, 'node_modules'), { recursive: true, force: true });
  // Any attempted npm invocation fails; Expo/EAS executables do not exist.
  write(path.join(f.root, 'bin', 'npm'), '#!/usr/bin/env node\nprocess.exit(99);\n', true);
  const result = spawnSync(process.execPath, [githubRunner, '--config', f.configFile, '--account', 'group', '--execute'],
    { env: { ...f.env, RELEASE_TEST_TOKEN: '' }, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /All selected schools pushed/);
  const dir = path.join(f.root, 'runs', fs.readdirSync(path.join(f.root, 'runs'))[0]);
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json')));
  assert.equal(state.mode, 'git-only');
  assert.equal(state.progress.test.phase, 'pushed');
  assert.equal(run('git', ['--git-dir', f.remote, 'show', 'main:common.txt']), 'dirty latest code');
  assert.equal(run('git', ['--git-dir', f.remote, 'show', 'main:src/constants/schoolConfig.ts']), 'export const school = 7;');
  assert.equal(run('git', ['-C', f.source, 'status', '--porcelain']), before);
  const work = state.progress.test.work;
  assert.equal(fs.existsSync(path.join(work, 'node_modules')), false);
  assert.equal(fs.existsSync(path.join(work, 'android')), false);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
  assert.equal(fs.existsSync(path.join(dir, 'test.build.json')), false);
  const commit = run('git', ['--git-dir', f.remote, 'rev-parse', 'main']);
  const wrongResume = spawnSync(process.execPath, [fullRunner, '--resume', dir, '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(wrongResume.status, 1);
  assert.match(wrongResume.stderr, /requires a build run/);
  const resumed = run(process.execPath, [githubRunner, '--resume', dir, '--execute'], { env: f.env });
  assert.match(resumed, /already pushed/);
  assert.equal(run('git', ['--git-dir', f.remote, 'rev-parse', 'main']), commit);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('a frozen build run cannot be resumed as Git-only', t => {
  const f = fixture(t);
  const failed = spawnSync(process.execPath, [runner, '--config', f.configFile, '--execute'],
    { env: { ...f.env, RELEASE_TEST_TOKEN: 'bad-token' }, encoding: 'utf8' });
  assert.equal(failed.status, 1);
  const dir = path.join(f.root, 'runs', fs.readdirSync(path.join(f.root, 'runs'))[0]);
  const refused = spawnSync(process.execPath, [runner, '--resume', dir, '--git-only', '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Cannot change an existing build run to Git-only/);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});
test('full release entry point rejects Git-only flag before touching source or remote', t => {
  const f = fixture(t);
  const result = spawnSync(process.execPath, [fullRunner, '--config', f.configFile, '--git-only', '--execute'], { env: f.env, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /always runs the full workflow/);
  assert.equal(fs.existsSync(path.join(f.root, 'runs')), false);
  assert.equal(fs.existsSync(f.env.MOCK_BUILD_CALLS), false);
});

test('Namma rejects incomplete or Telugu translations before either release path can push', t => {
  const f = sharedAppFixture(t);
  const file = name => path.join(f.folder, 'Locale', name);
  write(file('tours/kn.json'), {});
  assert.throws(() => inspectSchool(f.config, f.school), /missing tour text/);
  write(file('tours/kn.json'), { Welcome: 'స్వాగతం' });
  assert.throws(() => inspectSchool(f.config, f.school), /Telugu text/);
  write(file('tours/kn.json'), { Welcome: 'ಸ್ವಾಗತ' });
  write(file('notifications.json'), {});
  assert.throws(() => inspectSchool(f.config, f.school), /missing notifications.UPDATE/);
  write(file('notifications.json'), { UPDATE: 'ಮಾಹಿತಿ' });
  fs.unlinkSync(file('extras.json'));
  assert.throws(() => inspectSchool(f.config, f.school), /missing SSD file.*extras/);
});

test('Kannada keeps placeholders and localizes each narration sentence without changing route metadata', () => {
  const { checkTranslations, localizeTours } = require('./namma-kannada.cjs');
  assert.throws(() => checkTranslations({ stop: 'Skip {{stop}}?' }, { stop: 'ಬಿಡಬೇಕೇ?' }, 'driver'), /placeholder/);
  const result = localizeTours({ route: '/home', narration: { en: ['One', 'Two'], te: ['ಒಂದು'] } }, { One: 'ಒಂದು', Two: 'ಎರಡು' });
  assert.deepEqual(result, { route: '/home', narration: { en: ['One', 'Two'], kn: ['ಒಂದು', 'ಎರಡು'] } });
});
