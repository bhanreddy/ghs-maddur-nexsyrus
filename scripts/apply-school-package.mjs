#!/usr/bin/env node
/**
 * Apply a SuperAdmin school configuration ZIP onto a SchoolIMS checkout.
 * Replaces only allowlisted files. Does not install, prebuild, or deploy.
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { pathToFileURL } from 'url';
import { execFileSync } from 'child_process';

export function assertRelative(relativePath) {
  const normalized = String(relativePath || '').replace(/\\/g, '/');
  if (!normalized || path.isAbsolute(normalized) || normalized.split('/').some((part) => part === '..' || part === '')) {
    const error = new Error(`Refusing unsafe path ${relativePath}`);
    error.code = 'UNSAFE_PATH';
    throw error;
  }
  return normalized;
}

export function planApply({ manifest, marker }) {
  if (!manifest || !marker) {
    const error = new Error('Package manifest and checkout template marker are required');
    error.code = 'TEMPLATE_MISMATCH';
    throw error;
  }
  if (manifest.templateVersion !== marker.templateVersion) {
    const error = new Error(`Template ${manifest.templateVersion} does not match checkout ${marker.templateVersion}`);
    error.code = 'TEMPLATE_MISMATCH';
    throw error;
  }
  const allowed = new Set(marker.applyPaths || []);
  const files = [];
  for (const file of manifest.files || []) {
    const relative = assertRelative(String(file.path || '').replace(/^SchoolIMS-Frontend\//, ''));
    if (relative === 'src/constants/school.ts' || (marker.protectedPaths || []).includes(relative)) {
      const error = new Error(`${relative} is shared application code`);
      error.code = 'SHARED_FILE';
      throw error;
    }
    if (!allowed.has(relative)) {
      const error = new Error(`${relative} is not allowlisted for this template`);
      error.code = 'PATH_NOT_ALLOWED';
      throw error;
    }
    files.push(relative);
  }
  return files;
}

function findPackageRoot(extracted) {
  const entries = fs.readdirSync(extracted, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory());
  if (dirs.length !== 1) throw new Error('Package archive must contain one school folder');
  return path.join(extracted, dirs[0].name);
}

export function applyExtractedPackage(extractedRoot, checkoutRoot) {
  const packageRoot = findPackageRoot(extractedRoot);
  const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot, 'manifest.json'), 'utf8'));
  const marker = JSON.parse(fs.readFileSync(path.join(checkoutRoot, 'schoolims.template.json'), 'utf8'));
  const files = planApply({ manifest, marker });
  const revision = manifest.revision;
  const backupRoot = path.join(checkoutRoot, '.school-package-backup', `r${revision}`);
  fs.mkdirSync(backupRoot, { recursive: true });
  for (const relative of files) {
    const source = path.join(packageRoot, 'SchoolIMS-Frontend', relative);
    if (!fs.existsSync(source)) throw new Error(`Package is missing ${relative}`);
    const target = path.join(checkoutRoot, relative);
    const resolved = path.resolve(target);
    if (!resolved.startsWith(path.resolve(checkoutRoot) + path.sep) && resolved !== path.resolve(checkoutRoot)) {
      throw new Error(`Refusing to write outside the checkout: ${relative}`);
    }
    if (fs.existsSync(target)) {
      const backup = path.join(backupRoot, relative);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(target, backup);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
  return { revision, files };
}

function extractZip(zipPath, destination) {
  execFileSync('python3', ['-m', 'zipfile', '-e', zipPath, destination], { stdio: 'pipe' });
}

function main() {
  const zipPath = process.argv[2];
  const checkout = process.argv[3] || process.cwd();
  if (!zipPath) {
    console.error('Usage: node scripts/apply-school-package.mjs <package.zip> [checkout]');
    process.exit(1);
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'school-package-'));
  extractZip(path.resolve(zipPath), temp);
  const result = applyExtractedPackage(temp, path.resolve(checkout));
  console.log(`Applied revision ${result.revision} (${result.files.length} files).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
