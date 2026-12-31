#!/usr/bin/env node
'use strict';
/* global Buffer, __dirname */

// No external dependencies. All commands use argument arrays, never a shell.
const fs = require('node:fs');
const { nammaFiles } = require('./namma-kannada.cjs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const readline = require('node:readline/promises');

function assert(ok, message) { if (!ok) throw new Error(message); }
function json(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function save(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(`${file}.tmp`, file);
}
function inside(root, relative) {
  assert(typeof relative === 'string' && relative.length && !path.isAbsolute(relative), `Expected relative path: ${relative}`);
  const result = path.resolve(root, relative);
  assert(result.startsWith(`${path.resolve(root)}${path.sep}`), `Path escapes root: ${relative}`);
  return result;
}
function skip(file) {
  return file.split(/[\\/]/).some(p => p === '.DS_Store' || p.startsWith('._') ||
    ['.git', 'node_modules', '.expo', 'secrets', '.school-releases'].includes(p)) ||
    /^(android|ios|dist|web-build|scratch|\.cursor|\.school-package-backup)\//.test(file) ||
    /^(query\.js|Screenshot[_ -].*\.(png|jpe?g))$/i.test(file) ||
    /(^|\/)(\.env(?:\..*)?|env|credentials\.json|\.npmrc)$/.test(file) ||
    /\.(?:jks|keystore|p8|p12|key|pem|mobileprovision)$/i.test(file);
}
function listFiles(root, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, prefix), { withFileTypes: true })) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.name.startsWith('._') || entry.name === '.DS_Store') continue;
    assert(!entry.isSymbolicLink(), `Symlink not supported in release input: ${relative}`);
    if (entry.isDirectory()) out.push(...listFiles(root, relative));
    else if (entry.isFile()) out.push(relative);
  }
  return out;
}
function copyFile(from, to) {
  assert(fs.lstatSync(from).isFile(), `Not a regular file: ${from}`);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  fs.chmodSync(to, fs.statSync(from).mode & 0o777);
}
function copyTree(from, to, omit = []) {
  if (fs.statSync(from).isFile()) return copyFile(from, to);
  for (const file of listFiles(from)) {
    if (!omit.includes(file)) copyFile(inside(from, file), inside(to, file));
  }
}
function command(bin, args, { cwd, env = process.env, capture = false, allowFailure = false } = {}) {
  const result = spawnSync(bin, args, { cwd, env, encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', maxBuffer: 64 * 1024 * 1024 });
  if (!allowFailure) assert(!result.error && result.status === 0,
    `${path.basename(bin)} ${args[0] || ''} failed (${result.status ?? result.error?.message}).${capture ? `\n${result.stderr || ''}` : ''}`);
  return result;
}
function git(cwd, args, options = {}) { return command('git', ['-C', cwd, ...args], { capture: true, ...options }); }
function sourceFiles(source) {
  const files = git(source, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).stdout.split('\0');
  return [...new Set(files)].filter(f => f && !skip(f) && fs.existsSync(inside(source, f))).sort();
}
function checkDatabaseUrl(file, contents) {
  // Never print the matched URL, including on a failed dry run.
  assert(!/\bpostgres(?:ql)?:\/\/[^\s/:]+:[^\s/]+@/i.test(contents),
    `Database credentials found in ${file}. Remove them from release inputs.`);
}
function checkReleaseInputs(config, schools) {
  for (const file of sourceFiles(config.sourceDir)) {
    checkDatabaseUrl(file, fs.readFileSync(inside(config.sourceDir, file)));
  }
  for (const school of schools) {
    for (const file of school.mapped) checkDatabaseUrl(`${school.key}/${file.to}`, fs.readFileSync(file.from));
    checkDatabaseUrl(`${school.key}/.env`, JSON.stringify(school.env));
  }
}
function parseEnv(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    assert(match, 'Unsupported .env syntax; use one KEY=value per line.');
    let value = match[2].trim();
    if (value.startsWith('"')) {
      assert(/^".*"\s*(?:#.*)?$/.test(value), 'Multiline .env values are unsupported.');
      value = value.slice(1, value.lastIndexOf('"')).replace(/\\([\\"nr])/g,
        (_, escaped) => ({ n: '\n', r: '\r', '\\': '\\', '"': '"' })[escaped]);
    } else if (value.startsWith("'")) {
      assert(/^'.*'\s*(?:#.*)?$/.test(value), 'Multiline .env values are unsupported.');
      value = value.slice(1, value.lastIndexOf("'"));
    } else value = value.replace(/\s*#.*$/, '').trim();
    out[match[1]] = value;
  }
  return out;
}
function profileFor(eas, name, visited = new Set()) {
  assert(!visited.has(name), `EAS profile inheritance cycle: ${name}`);
  const own = eas.build?.[name];
  assert(own, `Missing EAS profile: ${name}`);
  visited.add(name);
  const parent = own.extends ? profileFor(eas, own.extends, visited) : {};
  const android = { ...parent.android, ...own.android,
    env: { ...parent.android?.env, ...own.android?.env } };
  return { ...parent, ...own, env: { ...parent.env, ...own.env }, android };
}
function validatePngAssets(config, mapped, schoolKey) {
  // Validate the effective files: SSD overlays replace matching source assets.
  const files = new Map(sourceFiles(config.sourceDir).filter(f => /\.png$/i.test(f))
    .map(f => [f, inside(config.sourceDir, f)]));
  for (const { from, to } of mapped) if (/\.png$/i.test(to)) files.set(to, from);
  const signature = Buffer.from('89504e470d0a1a0a', 'hex');
  for (const [to, from] of files) {
    const header = Buffer.alloc(8);
    const fd = fs.openSync(from, 'r');
    let bytes;
    try { bytes = fs.readSync(fd, header, 0, header.length, 0); }
    finally { fs.closeSync(fd); }
    assert(bytes === signature.length && header.equals(signature),
      `${schoolKey}: ${to} is named .png but does not contain PNG data (${from}). Convert it to PNG; renaming a JPEG is insufficient.`);
  }
}
const SCHOOL_ENV_KEYS = ['EXPO_PUBLIC_SCHOOL_ID', 'EXPO_PUBLIC_SCHOOL_CODE', 'EXPO_PUBLIC_SCHOOL_NAME', 'EXPO_PUBLIC_SCHOOL_LOGO'];
const SHARED_FIREBASE_FILE = 'secrets/google-services.json';
const FIREBASE_CONFIG_FILES = ['google-services.json', 'GoogleService-Info.plist'];
const SHARED_FIREBASE_VARIABLE = /^(MANA|NAMMA)_(ANDROID|IOS)_GOOGLE_SERVICES_FILE$/;

function validateSharedApp(school, mapped, app, env) {
  const findOverlay = destination => mapped.find(file => file.to === destination)?.from;
  assert(['mana', 'namma'].includes(school.brandMode), `${school.key}: invalid shared app mode`);
  const brandFile = findOverlay('src/constants/brand.json');
  assert(brandFile && findOverlay('src/constants/brandAssets.ts') && findOverlay('app.config.js'),
    `${school.key}: shared app requires SSD brand.json, brandAssets.ts and app.config.js`);
  const brand = json(brandFile);
  assert(brand.mode === school.brandMode && brand.schoolSource === 'account' && brand.name === app.name,
    `${school.key}: SSD brand identity must match the app and use account-based school selection`);
  assert(typeof app.icon === 'string' && findOverlay(app.icon.replace(/^\.\//, '')), `${school.key}: branded app icon missing on SSD`);
  if (brand.defaultLanguage === 'kn' || school.brandMode === 'namma') {
    assert(brand.defaultLanguage === 'kn' && findOverlay('src/Locale/kn.json') && findOverlay('src/Locale/en-overrides.json'),
      `${school.key}: Kannada locale and English overrides are required on SSD`);
  }
  for (const key of SCHOOL_ENV_KEYS) {
    assert(!Object.hasOwn(env, key), `${school.key}: remove fixed-school variable ${key} from SSD env and EAS profile`);
  }
  assert(!Object.keys(env).some(key => SHARED_FIREBASE_VARIABLE.test(key)),
    `${school.key}: configure Firebase file variables in EAS, not in eas.json`);
  for (const key of ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY']) {
    assert(env[key], `${school.key}: ${key} is required`);
  }
}

function inspectSchool(config, school) {
  assert(/^[a-z0-9][a-z0-9_-]*$/i.test(school.key), `Invalid school key: ${school.key}`);
  assert(config.accounts[school.account], `Unknown account group: ${school.account}`);
  assert(/^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?|git@github\.com:[\w.-]+\/[\w.-]+(?:\.git)?)$/.test(school.repo), `Invalid GitHub repo: ${school.key}`);
  const folder = inside(config.ssdRoot, school.folder);
  const shared = Boolean(school.brandMode);
  const overlays = [...(school.overlays || config.overlays)];
  if (shared) {
    overlays.push({ from: 'app.config.js', to: 'app.config.js' });
    overlays.push({ from: 'Locale', to: 'src/Locale', optional: school.brandMode !== 'namma' });
  }
  const mapped = [];
  for (const overlay of overlays) {
    // The shared apps' dynamic config uses an EAS file variable at build time.
    // Keep the SSD Firebase file available for local prebuild only.
    if (shared && FIREBASE_CONFIG_FILES.includes(overlay.to)) continue;
    const from = inside(folder, overlay.from);
    inside(config.sourceDir, overlay.to);
    if (!fs.existsSync(from)) { assert(overlay.optional, `Missing overlay: ${from}`); continue; }
    assert(!fs.lstatSync(from).isSymbolicLink(), `Symlink overlay: ${from}`);
    const files = fs.statSync(from).isDirectory() ? listFiles(from) : [''];
    for (const file of files) {
      const to = file ? path.posix.join(overlay.to, file) : overlay.to;
      assert(!skip(to), `Excluded or private overlay destination: ${to}`);
      mapped.push({ from: file ? inside(from, file) : from, to });
    }
  }
  assert(mapped.some(f => f.to === 'app.json') && mapped.some(f => f.to === 'eas.json'), `${school.key}: app.json and eas.json overlays required`);
  validatePngAssets(config, mapped, school.key);
  const app = json(mapped.find(f => f.to === 'app.json').from).expo;
  const eas = json(mapped.find(f => f.to === 'eas.json').from);
  // EAS applies Android overrides after resolving the entire profile hierarchy.
  const base = profileFor(eas, school.profile);
  const profile = { ...base, ...base.android, env: { ...base.env, ...base.android.env } };
  assert(app?.android?.package && app?.owner && app?.slug, `${school.key}: missing Android package, owner or slug`);
  const projectId = app.extra?.eas?.projectId;
  if (!shared) assert(projectId, `${school.key}: missing EAS project ID`);
  if (shared && projectId) assert(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(projectId),
    `${school.key}: invalid EAS project ID in SSD app.json`);
  assert(profile.distribution === 'store' && profile.android.buildType === 'app-bundle' &&
    (!profile.android.gradleCommand || /bundle.*Release/.test(profile.android.gradleCommand)), `${school.key}: profile must produce a store AAB`);
  assert(eas.cli?.appVersionSource === 'remote' && profile.autoIncrement === true, `${school.key}: require remote versions and autoIncrement=true`);
  const envPath = ['.env', 'env'].map(f => inside(folder, f)).find(f => fs.existsSync(f));
  assert(envPath, `${school.key}: missing .env or env on SSD`);
  const diskEnv = parseEnv(fs.readFileSync(envPath, 'utf8'));
  assert(Object.keys(diskEnv).every(k => k.startsWith('EXPO_PUBLIC_')), `${school.key}: SSD env contains private variables; configure those in EAS instead`);
  const env = { ...diskEnv, ...profile.env };
  if (shared) validateSharedApp(school, mapped, app, env);
  else assert(/^\d+$/.test(env.EXPO_PUBLIC_SCHOOL_ID || '') && Number(env.EXPO_PUBLIC_SCHOOL_ID) > 0 &&
    env.EXPO_PUBLIC_SCHOOL_CODE && env.EXPO_PUBLIC_SCHOOL_NAME, `${school.key}: invalid school identity in profile/env`);
  // Validate the full Kannada pack in dry runs as well as real releases.
  if (school.brandMode === 'namma') nammaFiles(config.sourceDir, mapped);
  const identity = { owner: app.owner, slug: app.slug, projectId,
    androidPackage: app.android.package, schoolId: shared ? undefined : String(env.EXPO_PUBLIC_SCHOOL_ID) };
  for (const [field, expected] of Object.entries(school.expected || {})) {
    assert(Object.hasOwn(identity, field), `${school.key}: unknown expected identity field ${field}`);
    assert(identity[field] === String(expected), `${school.key}: ${field} differs from the configured identity; check the SSD files and school mapping`);
  }
  const mismatches = Object.keys(profile.env).filter(k => k in diskEnv && String(profile.env[k]) !== diskEnv[k]);
  // EAS profile values win for both local prebuild and cloud build.
  const gsPath = shared ? inside(folder, 'google-services.json') :
    mapped.find(f => f.to === (app.android.googleServicesFile || './google-services.json').replace(/^\.\//, ''))?.from ||
      path.resolve(config.sourceDir, app.android.googleServicesFile || 'google-services.json');
  assert(fs.existsSync(gsPath), `${school.key}: Firebase google-services.json missing`);
  const firebase = json(gsPath);
  assert(firebase.client?.some(c => c.client_info?.android_client_info?.package_name === app.android.package),
    `${school.key}: no matching Android package in Firebase configuration`);
  if (shared) assert(school.firebaseProject && firebase.project_info?.project_id === school.firebaseProject,
    `${school.key}: Firebase project differs from the configured shared app project`);
  const buildBlocker = shared && !(projectId && school.expected?.projectId)
    ? `Link @${app.owner}/${app.slug} in the SSD app.json and pin its EAS project ID in the release config`
    : null;
  return { ...school, folderPath: folder, app, env, mapped, mismatches, buildBlocker,
    firebaseFile: shared ? gsPath : undefined, buildEnvironment: profile.environment || 'production' };
}
function loadConfig(file, visited = new Set()) {
  file = path.resolve(file);
  assert(!visited.has(file), 'Release configuration inheritance cycle');
  visited.add(file);
  const config = json(file);
  const base = path.dirname(file);
  if (config.extends) {
    assert(typeof config.extends === 'string', 'Config extends must be a filename');
    assert(Object.keys(config).every(key => ['extends', 'account', 'requiredLanguages'].includes(key)), 'Account configs may only contain extends and account plus requiredLanguages; edit school settings in the shared config');
    const parent = loadConfig(path.resolve(base, config.extends), visited);
    assert(!parent.account || !config.account || parent.account === config.account, 'Cannot override the account scope of a parent config');
    const account = config.account || parent.account;
    assert(account && Object.hasOwn(parent.accounts, account), `Unknown account group in config: ${account}`);
    for (const [key, language] of Object.entries(config.requiredLanguages || {})) {
      const school = parent.schools.find(s => s.key === key && s.account === account);
      assert(school && school.enabled !== false && school.brandMode === key && key === 'namma' && language === 'kn',
        key + ': Kannada must be pinned to the Namma release for this account');
    }
    return { ...parent, account };
  }
  for (const name of ['sourceDir', 'ssdRoot', 'outputRoot']) config[name] = path.resolve(base, config[name]);
  assert(config.outputRoot !== config.sourceDir && !config.outputRoot.startsWith(`${config.sourceDir}${path.sep}`), 'outputRoot must be outside the frontend source');
  assert(new Set(config.schools.map(s => s.key)).size === config.schools.length, 'Duplicate school keys');
  if (config.account) assert(Object.hasOwn(config.accounts, config.account), `Unknown account group in config: ${config.account}`);
  return config;
}
function snapshot(config, root, schools) {
  const dest = path.join(root, 'source');
  fs.mkdirSync(dest);
  for (const file of sourceFiles(config.sourceDir)) copyFile(inside(config.sourceDir, file), inside(dest, file));
  for (const school of schools) {
    const dir = path.join(root, 'overlays', school.key);
    for (const file of school.mapped) copyFile(file.from, inside(dir, file.to));
    if (school.brandMode === 'namma') {
      // Compile from the frozen copies so Git-only and EAS get identical files.
      const frozen = school.mapped.map(({ to }) => ({ to, from: inside(dir, to) }));
      const generated = nammaFiles(dest, frozen);
      for (const [to, data] of Object.entries(generated)) save(inside(dir, to), data);
    }
    if (school.firebaseFile) {
      const privateFile = inside(dir, SHARED_FIREBASE_FILE);
      copyFile(school.firebaseFile, privateFile);
      fs.chmodSync(privateFile, 0o600);
    }
    fs.writeFileSync(path.join(dir, '.env'), Object.entries(school.env).map(([k, v]) => `${k}=${JSON.stringify(String(v))}`).join('\n') + '\n', { mode: 0o600 });
  }
  return dest;
}
function snapshotDigest(root) {
  const h = crypto.createHash('sha256');
  for (const dir of ['source', 'overlays']) {
    for (const file of listFiles(path.join(root, dir)).sort()) {
      // Older snapshots may contain diagnostics that are now excluded.
      assert(dir !== 'source' || !skip(file), `Unsafe file in release snapshot: ${file}. Review previous submissions before starting a new run.`);
      const contents = fs.readFileSync(path.join(root, dir, file));
      checkDatabaseUrl(`${dir}/${file}`, contents);
      h.update(`${dir}/${file}\0`); h.update(contents);
    }
  }
  return h.digest('hex');
}
function childEnv(extra = {}, token) {
  const env = { ...process.env };
  // A shell's previous school variables or EXPO_TOKEN must not leak into another school.
  for (const key of Object.keys(env)) {
    if (key.startsWith('EXPO_PUBLIC_') || key.startsWith('EXPO_TOKEN') || key.startsWith('EAS_') ||
      SHARED_FIREBASE_VARIABLE.test(key)) delete env[key];
  }
  if (token) env.EXPO_TOKEN = token;
  return { ...env, EXPO_NO_TELEMETRY: '1', NO_COLOR: '1', ...extra };
}
async function ask(question) {
  assert(process.stdin.isTTY, 'Account switch requires an interactive terminal, or configure tokenEnv for this account.');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(question)).trim().toLowerCase(); } finally { rl.close(); }
}
function username(output) { return output.replace(/\x1b\[[0-9;]*m/g, '').trim().split(/\r?\n/)[0]?.split(/\s+/)[0]; }
async function authenticate(config, school, easBin) {
  const account = config.accounts[school.account];
  assert(account.username, `Set accounts.${school.account}.username to the Expo login username (which may differ from project owner)`);
  const token = account.tokenEnv ? process.env[account.tokenEnv] : undefined;
  assert(!account.tokenEnv || token, `Set the environment variable ${account.tokenEnv}`);
  const env = childEnv({}, token);
  for (;;) {
    const result = command(easBin, ['whoami'], { cwd: config.sourceDir, env, capture: true, allowFailure: true });
    if (result.status === 0 && username(result.stdout) === account.username) return env;
    assert(!token, `Token for ${school.account} must authenticate as ${account.username}; check ${account.tokenEnv}`);
    console.log(`\nAccount group: ${school.account}; required login: ${account.username}; project owner: ${school.app.owner}`);
    console.log(`Current login: ${result.status === 0 ? username(result.stdout) : 'not logged in / unavailable'}`);
    const answer = await ask('[l] run EAS logout/login, [r] recheck after logging in elsewhere, [q] stop: ');
    if (answer === 'q') throw new Error('Stopped at account checkpoint; resume this run later.');
    if (answer === 'l') {
      command(easBin, ['logout'], { cwd: config.sourceDir, env, allowFailure: true });
      command(easBin, ['login'], { cwd: config.sourceDir, env });
    }
  }
}
function prepare(config, root, school) {
  const work = path.join(root, 'work', school.key);
  assert(!fs.existsSync(work), `Workspace already exists: ${work}. Use --resume.`);
  fs.mkdirSync(path.dirname(work), { recursive: true });
  command('git', ['clone', '--single-branch', ...(school.branch ? ['--branch', school.branch] : []), school.repo, work]);
  const branch = git(work, ['branch', '--show-current']).stdout.trim();
  assert(branch, `${school.key}: remote has no default branch; create it or configure branch`);
  for (const entry of fs.readdirSync(work)) if (entry !== '.git') fs.rmSync(path.join(work, entry), { recursive: true, force: true });
  const omitted = school.brandMode ? [...FIREBASE_CONFIG_FILES] : [];
  if (school.brandMode === 'namma') {
    omitted.push('src/Locale/te.json', 'assets/fonts/entrance/CampusTelugu.ttf', 'assets/fonts/entrance/noto-sans-telugu-license.txt');
  }
  copyTree(path.join(root, 'source'), work, omitted);
  copyTree(path.join(root, 'overlays', school.key), work);
  // .env is private to the workspace. Persist its public values in the selected
  // EAS profile too, so remote compilation sees the same values as prebuild.
  const easFile = path.join(work, 'eas.json');
  const eas = json(easFile);
  eas.build[school.profile].env = { ...eas.build[school.profile].env,
    ...parseEnv(fs.readFileSync(path.join(work, '.env'), 'utf8')) };
  fs.writeFileSync(easFile, `${JSON.stringify(eas, null, 2)}\n`);
  if (config.preserveSourceVersion) {
    const app = json(path.join(work, 'app.json'));
    app.expo.version = json(path.join(root, 'source', 'app.json')).expo.version;
    fs.writeFileSync(path.join(work, 'app.json'), `${JSON.stringify(app, null, 2)}\n`);
  }
  // Ensure no environment files enter Git or the EAS upload, even with a custom .easignore.
  for (const name of ['.gitignore', '.easignore']) {
    const p = path.join(work, name);
    if (name === '.easignore' && !fs.existsSync(p)) continue;
    fs.appendFileSync(p, '\n# Batch release private/generated files\n.env\n.env.*\n/secrets/\n/credentials.json\n/node_modules/\n/android/\n/ios/\n');
  }
  git(work, ['add', '-A']);
  // Ignore rules do not untrack files already committed in the destination.
  const tracked = git(work, ['ls-files', '-z']).stdout.split('\0').filter(Boolean);
  assert(!tracked.some(skip), 'Private or generated files tracked; inspect the release workspace.');
  if (git(work, ['diff', '--cached', '--quiet'], { allowFailure: true }).status !== 0) {
    git(work, ['commit', '-m', `Release ${school.key} from SchoolIMS (${path.basename(root)})`], { capture: false });
  }
  return { work, branch, commit: git(work, ['rev-parse', 'HEAD']).stdout.trim() };
}
function parseBuilds(stdout, school) {
  const builds = JSON.parse(stdout);
  assert(Array.isArray(builds) && builds.length > 0, 'EAS did not return a build array');
  for (const build of builds) {
    assert(build.id && build.platform === 'ANDROID', 'EAS returned an invalid Android build');
    if (build.project?.id) assert(build.project.id === school.app.extra.eas.projectId, 'EAS returned a different project');
  }
  return builds.map(b => ({ id: b.id, status: b.status,
    url: `https://expo.dev/accounts/${school.app.owner}/projects/${school.app.slug}/builds/${b.id}` }));
}
function checkProjectAccess(easBin, work, env, school) {
  if (!school.brandMode) {
    command(easBin, ['project:info'], { cwd: work, env });
    return;
  }
  const project = command(easBin, ['project:info'], { cwd: work, env, capture: true });
  const info = project.stdout.replace(/\x1b\[[0-9;]*m/g, '');
  const actual = info.match(/^fullName\s+(\S+)\s*$/m)?.[1];
  const id = info.match(/^ID\s+(\S+)\s*$/m)?.[1];
  const fullName = `@${school.app.owner}/${school.app.slug}`;
  assert(actual === fullName && id === school.expected.projectId,
    `${school.key}: EAS project must match ${fullName}; confirm the configured project ID`);
  const variable = `${school.brandMode.toUpperCase()}_ANDROID_GOOGLE_SERVICES_FILE`;
  const listed = command(easBin, ['env:list', '--scope', 'project', '--environment', school.buildEnvironment, '--format', 'long'],
    { cwd: work, env, capture: true, allowFailure: true });
  assert(listed.status === 0, `${school.key}: could not verify EAS variables for ${fullName}`);
  // Short output masks both file and text values. Inspect metadata within the
  // same record, without printing any variable values to the release log.
  const records = listed.stdout.replace(/\x1b\[[0-9;]*m/g, '').split(/^ID[ \t]+/m);
  assert(records.some(record => record.match(/^Name[ \t]+(\S+)\s*$/m)?.[1] === variable &&
    /^type[ \t]+file\s*$/im.test(record)),
    `${school.key}: add the ${variable} file variable to the ${school.buildEnvironment} EAS environment for ${fullName}`);
}
function options(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (['--config', '--account', '--schools', '--resume', '--retry-school'].includes(arg)) {
      assert(argv[i + 1] && !argv[i + 1].startsWith('--'), `Missing value for ${arg}`);
      out[arg.slice(2)] = argv[++i];
    } else {
      assert(['--execute', '--dry-run', '--git-only', '--help'].includes(arg), `Unknown argument: ${arg}`);
      out[arg.slice(2)] = true;
    }
  }
  assert(!(out.execute && out['dry-run']), 'Use either --execute or --dry-run');
  assert(!out['retry-school'] || (out.resume && out.execute), '--retry-school requires --resume and --execute');
  assert(!(out['git-only'] && out['retry-school']), '--retry-school is unavailable in Git-only mode');
  return out;
}
async function main(argv = process.argv.slice(2), { requiredMode, entrypoint = 'release-schools.cjs' } = {}) {
  const opt = options(argv);
  assert(!requiredMode || ['git-only', 'build'].includes(requiredMode), 'Invalid required release mode');
  assert(requiredMode !== 'build' || !opt['git-only'], 'The GitHub + EAS script always runs the full workflow; use github-push.cjs for GitHub only');
  if (requiredMode === 'git-only') opt['git-only'] = true;
  if (opt.help) {
    console.log(`Usage: node scripts/${entrypoint} [--config FILE] [--account GROUP] [--schools ghs,slate] ${requiredMode ? '' : '[--git-only] '}[--execute]\n` +
      'Default: validate and print plan only.\n' +
      (requiredMode === 'build'
        ? 'Full workflow: school overlays, install, typecheck, GitHub push, clean Android prebuild and production EAS upload.\n'
        : 'Git-only: prepare, commit and push school files; skip npm install, Expo authentication, prebuild and EAS builds.\n') +
      'Resume: --resume /absolute/run-directory --execute\n' +
      (requiredMode === 'git-only' ? '' : 'After verifying an uncertain EAS submission was NOT accepted: --resume DIR --retry-school KEY --execute'));
    return;
  }
  let config; let schools; let state; let root;
  let mode = requiredMode || (opt['git-only'] ? 'git-only' : 'build');
  if (opt.resume) {
    assert(!opt.config && !opt.schools && !opt.account, 'Resume uses the original frozen configuration and selection; omit --config, --schools and --account');
    root = path.resolve(opt.resume);
    state = json(path.join(root, 'state.json'));
    assert(!requiredMode || (state.mode || 'build') === requiredMode,
      `This script requires a ${requiredMode} run; the saved run uses ${state.mode || 'build'}. Use the matching script to resume it.`);
    assert(!opt['git-only'] || state.mode === 'git-only', 'Cannot change an existing build run to Git-only mode; start a new Git-only run');
    mode = state.mode || 'build';
    config = state.config; schools = state.schools;
    assert(state.digest === snapshotDigest(root), 'Release snapshot changed; refuse to resume');
  } else {
    config = loadConfig(path.resolve(opt.config || path.join(__dirname, 'school-release.config.json')));
    assert(!config.account || !opt.account || config.account === opt.account,
      `This config is scoped to ${config.account}; cannot select account ${opt.account}`);
    opt.account ||= config.account;
    if (opt.account) assert(Object.hasOwn(config.accounts, opt.account), `Unknown account group: ${opt.account}`);
    const selected = opt.schools?.split(',');
    if (selected) for (const key of selected) {
      const school = config.schools.find(s => s.key === key);
      assert(school, `Unknown school: ${key}`);
      assert(!opt.account || school.account === opt.account, `${key} is assigned to ${school.account}, outside selected account ${opt.account}`);
    }
    schools = config.schools.filter(s => s.enabled !== false && (!opt.account || s.account === opt.account) &&
      (!selected || selected.includes(s.key))).map(s => inspectSchool(config, s));
    assert(schools.length, `No enabled schools selected${opt.account ? ` for account ${opt.account}` : ''}`);
    if (config.groupByAccount) schools.sort((a, b) => a.account.localeCompare(b.account));
    checkReleaseInputs(config, schools);
    if (mode === 'build') assert(fs.existsSync(path.join(config.sourceDir, 'package-lock.json')), 'package-lock.json required for npm ci');
  }
  const gitOnly = mode === 'git-only';
  assert(!(gitOnly && opt['retry-school']), '--retry-school is unavailable in Git-only mode');
  if (gitOnly) console.log('Git-only mode: no Expo authentication, dependency install, prebuild or EAS build.\n');
  if (opt.account) console.log(`Account scope: ${opt.account} (${schools.length} school${schools.length === 1 ? '' : 's'})\n`);
  for (const s of schools) {
    console.log(`${s.key}: ${s.repo}\n  owner=${s.app.owner}; login=${config.accounts[s.account]?.username}; profile=${s.profile}; package=${s.app.android.package}`);
    if (s.brandMode === 'namma') console.log('  Kannada (kn) default, English optional. Kannada content, tours, font and alerts verified.');
    if (s.mismatches.length) console.log(`  SSD .env differs from EAS profile: ${s.mismatches.join(', ')}. Profile values win.`);
    if (s.buildBlocker) console.log(`  GitHub ready. EAS pending: ${s.buildBlocker}.`);
  }
  if (!opt.execute) { console.log('\nDry run complete. No login changes, GitHub pushes, prebuilds or EAS builds performed.'); return; }
  if (!gitOnly) {
    const blocked = schools.filter(s => s.buildBlocker);
    if (blocked.length) {
      const keys = blocked.map(s => s.key).join(', ');
      assert(!opt.schools, `EAS setup is pending for ${keys}. See the project requirements above or use github-push.cjs.`);
      console.log(`\nSkipping unlinked EAS projects: ${keys}. Use github-push.cjs for those repositories.`);
      schools = schools.filter(s => !s.buildBlocker);
      assert(schools.length, 'No linked EAS projects selected.');
    }
  }
  const easBin = path.join(config.sourceDir, 'node_modules', '.bin', 'eas');
  if (!gitOnly) {
    assert(fs.existsSync(easBin), 'Run npm ci in SchoolIMS-Frontend first (local EAS CLI required).');
    command('npm', ['--version'], { capture: true });
  }
  if (!root) {
    fs.mkdirSync(config.outputRoot, { recursive: true, mode: 0o700 });
    root = fs.mkdtempSync(path.join(config.outputRoot, `${new Date().toISOString().replace(/[:.]/g, '-')}-`));
    fs.chmodSync(root, 0o700);
    snapshot(config, root, schools);
    // Do not persist public env or source SSD paths in state; those are in the frozen overlay files.
    schools = schools.map(({ env, mapped, firebaseFile, ...s }) => s);
    state = { version: 1, mode, config, schools, digest: snapshotDigest(root), progress: {} };
    save(path.join(root, 'state.json'), state);
  }
  console.log(`\nRelease run: ${root}`);
  const lock = path.join(root, 'running.lock');
  assert(!fs.existsSync(lock), `Run is locked: ${lock}. If its process is no longer running, remove this lock before resuming.`);
  fs.writeFileSync(lock, `${process.pid}\n${os.hostname()}\n`, { flag: 'wx', mode: 0o600 });
  const persist = () => save(path.join(root, 'state.json'), state);
  try {
    for (const school of schools) {
      let progress = state.progress[school.key] ||= {};
      if (gitOnly && progress.phase === 'pushed') { console.log(`Skip ${school.key}: already pushed ${progress.commit}`); continue; }
      if (progress.phase === 'submitted') { console.log(`Skip ${school.key}: already submitted ${progress.builds.map(b => b.url).join(', ')}`); continue; }
      if (progress.phase === 'submitting') {
        const output = path.join(root, `${school.key}.build.json`);
        if (fs.existsSync(output)) {
          try {
            progress.builds = parseBuilds(fs.readFileSync(output, 'utf8'), school);
            progress.phase = 'submitted'; persist(); console.log(`Recovered submitted build: ${school.key}`); continue;
          } catch { /* Uncertain submission: never blindly retry. */ }
        }
        assert(opt['retry-school'] === school.key, `${school.key}: previous EAS submission may have succeeded. Check Expo dashboard and ${output}. If NOT accepted, resume with --retry-school ${school.key}; otherwise record its build in the state file as documented.`);
        progress.phase = 'prebuilt'; persist();
      }
      console.log(`\n=== ${school.key} ===`);
      const authEnv = gitOnly ? childEnv() : await authenticate(config, school, easBin);
      if (!progress.work) {
        progress.phase = 'preparing'; persist();
        const unfinishedWork = path.join(root, 'work', school.key);
        // Nothing has been pushed in this phase. A failed clone/commit can be
        // rebuilt solely from the frozen inputs without touching the source.
        if (fs.existsSync(unfinishedWork)) fs.rmSync(unfinishedWork, { recursive: true, force: true });
        Object.assign(progress, prepare(config, root, school), { phase: 'prepared' }); persist();
      }
      const work = progress.work;
      assert(git(work, ['rev-parse', 'HEAD']).stdout.trim() === progress.commit, 'Release commit changed; refusing to continue');
      const firebaseEnv = school.brandMode ? {
        [`${school.brandMode.toUpperCase()}_ANDROID_GOOGLE_SERVICES_FILE`]: inside(work, SHARED_FIREBASE_FILE),
      } : {};
      if (progress.phase === 'prepared') {
        if (!gitOnly) {
          command('npm', ['ci', '--no-audit', '--no-fund'], { cwd: work, env: authEnv });
          // Validate the final school overlay, not just the shared source.
          // Metro can bundle missing named exports that crash only at startup.
          command(process.execPath, [path.join(work, 'scripts/check-release-types.cjs')], { cwd: work, env: authEnv });
          // Check access to the existing project before pushing or consuming build credits.
          checkProjectAccess(easBin, work, { ...authEnv, ...firebaseEnv }, school);
        }
        assert(git(work, ['status', '--porcelain', '--untracked-files=all']).stdout.trim() === '',
          'Prepared release workspace has uncommitted changes; review and commit them before pushing');
        command('git', ['-C', work, 'push', 'origin', `HEAD:refs/heads/${progress.branch}`]);
        progress.phase = 'pushed'; persist();
      }
      if (gitOnly) {
        console.log(`Pushed ${school.key}: ${school.repo} (${progress.branch}, ${progress.commit})`);
        continue;
      }
      const buildEnv = { ...authEnv, ...parseEnv(fs.readFileSync(path.join(work, '.env'), 'utf8')), ...firebaseEnv, CI: '1' };
      if (progress.phase === 'pushed') {
        command(path.join(work, 'node_modules', '.bin', 'expo'), ['prebuild', '--platform', 'android', '--clean', '--no-install'], { cwd: work, env: buildEnv });
        progress.phase = 'prebuilt'; persist();
      }
      if (progress.phase === 'prebuilt') {
        assert(git(work, ['status', '--porcelain', '--untracked-files=all']).stdout.trim() === '',
          `Prebuild changed tracked/untracked source in ${work}. Review changes, commit/push them, and update state.commit before resuming.`);
        progress.phase = 'submitting'; persist();
        const output = path.join(root, `${school.key}.build.json`);
        const fd = fs.openSync(output, 'w', 0o600);
        console.log(`Uploading ${school.key}; build response: ${output}`);
        let result;
        try {
          result = spawnSync(easBin, ['build', '--platform', 'android', '--profile', school.profile,
            '--non-interactive', '--no-wait', '--json'], { cwd: work, env: buildEnv, stdio: ['ignore', fd, 'inherit'] });
        } finally { fs.closeSync(fd); }
        assert(!result.error && result.status === 0, `${school.key}: EAS failed or was interrupted. Resume will require checking whether Expo accepted the build.`);
        progress.builds = parseBuilds(fs.readFileSync(output, 'utf8'), school);
        progress.phase = 'submitted'; persist();
        for (const build of progress.builds) console.log(`Submitted: ${build.url}`);
      }
    }
    console.log(gitOnly
      ? `\nAll selected schools pushed. No Expo commands or EAS builds ran. Progress: ${path.join(root, 'state.json')}`
      : `\nAll selected schools submitted. Build links and progress: ${path.join(root, 'state.json')}`);
  } finally { fs.rmSync(lock, { force: true }); }
}
module.exports = { parseEnv, profileFor, inspectSchool, loadConfig, options, childEnv, parseBuilds, sourceFiles, prepare, snapshot, snapshotDigest, main };
if (require.main === module) main().catch(error => { console.error(`\nStopped: ${error.message}`); process.exitCode = 1; });
