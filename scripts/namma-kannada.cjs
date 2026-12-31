'use strict';

const fs = require('node:fs');
const path = require('node:path');

const content = 'src/features/app-tour/content';
const font = 'assets/fonts/entrance/CampusKannada.ttf';
const packs = ['kn', 'en-overrides', 'extras', 'notifications', 'tours/kn'];
const tourFiles = ['catalog', 'extended-catalog', 'features', 'categories'];
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const english = text => text.replaceAll('Telugu', 'Kannada');
const tokens = text => (text.match(/{{[^}]+}}/g) || []).sort().join('|');

function check(ok, message) {
  if (!ok) throw new Error('Namma Kannada: ' + message);
}

function verifyText(value, location) {
  if (typeof value === 'string') {
    check(!/[\u0c00-\u0c7f]|ತೆಲುಗು|\bTelugu\b/i.test(value), 'Telugu text in ' + location);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) verifyText(child, location + '.' + key);
  }
}

function merge(base, overrides) {
  const result = { ...base };
  for (const [key, value] of Object.entries(overrides)) {
    check(!['__proto__', 'constructor', 'prototype'].includes(key), 'invalid override key');
    result[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? merge(base?.[key], value) : value;
  }
  return result;
}

function checkTranslations(base, translations, location) {
  for (const [key, value] of Object.entries(base)) {
    const name = location + '.' + key;
    const translated = translations?.[key];
    if (typeof value === 'string') {
      check(typeof translated === 'string' && (!value.trim() || translated.trim()), 'missing ' + name);
      check(tokens(value) === tokens(translated), 'placeholder mismatch in ' + name);
    } else if (value && typeof value === 'object') checkTranslations(value, translated, name);
  }
}

// Rebuild only bilingual leaves. IDs, routes, permissions and ordering stay
// with the current frontend, even when a school uses an older SSD pack.
function localizeTours(data, dictionary) {
  const translate = text => {
    const result = dictionary[text];
    check(typeof result === 'string' && result.trim(), 'missing tour text: ' + text);
    check(tokens(text) === tokens(result), 'tour placeholder mismatch: ' + text);
    return result;
  };
  const visit = node => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== 'object') return node;
    if (Object.hasOwn(node, 'te') && Object.hasOwn(node, 'en')) {
      const { en, te, ...metadata } = node;
      return { ...metadata, en: Array.isArray(en) ? en.map(english) : english(en),
        kn: Array.isArray(en) ? en.map(translate) : translate(en) };
    }
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, visit(value)]));
  };
  return visit(data);
}

function nammaFiles(source, mapped) {
  const files = new Map(mapped.map(({ from, to }) => [to, from]));
  const requireFile = name => {
    const file = files.get(name);
    check(file && fs.statSync(file).size, 'missing SSD file ' + name);
    return file;
  };
  const sourceJson = file => read(path.join(source, file));
  const [kn, overrides, extras, notifications, tours] = packs.map(name => read(requireFile('src/Locale/' + name + '.json')));
  const region = fs.readFileSync(requireFile('src/Locale/region.ts'), 'utf8');
  check(region.includes("'./kn.json'") && region.includes(font), 'invalid dictionary or entrance font import');
  check(fs.readFileSync(requireFile(font)).readUInt32BE(0) === 0x00010000, 'invalid Kannada font');
  requireFile('assets/fonts/entrance/noto-sans-kannada-LICENSE.txt');
  const app = read(requireFile('app.json')).expo;
  const sounds = app.plugins?.find(plugin => plugin[0] === 'expo-notifications')?.[1]?.sounds;
  check(Array.isArray(sounds) && new Set(sounds).size >= 8, 'expected eight notification sounds');
  for (const sound of sounds) {
    const audio = fs.readFileSync(requireFile(sound.replace(/^\.\//, '')));
    check(audio.length > 44 && audio.toString('ascii', 0, 4) === 'RIFF' && audio.toString('ascii', 8, 12) === 'WAVE', 'invalid sound ' + sound);
  }
  for (const name of [app.icon, app.android?.adaptiveIcon?.foregroundImage, app.notification?.icon]) {
    check(typeof name === 'string', 'missing launcher or notification icon');
    requireFile(name.replace(/^\.\//, ''));
  }
  const en = merge(sourceJson('src/Locale/en.json'), overrides);
  checkTranslations(en, kn, 'kn');
  checkTranslations(sourceJson('src/Locale/notifications.json'), notifications, 'notifications');
  const labels = sourceJson('src/Locale/extras.json').labels;
  for (const key of Object.keys(labels)) check(extras.labels?.[english(key)]?.trim(), 'missing label ' + english(key));
  check(extras.diary?.includes('ಕನ್ನಡ') && kn.header?.telugu === 'ಕನ್ನಡ', 'incorrect diary or header language');
  check(en.header?.telugu === 'Kannada', 'incorrect English language label');
  const generated = { 'src/Locale/en.json': en };
  for (const file of tourFiles) {
    const target = content + '/' + file + '.json';
    generated[target] = localizeTours(sourceJson(target), tours);
  }
  for (const [key, data] of Object.entries({ kn, extras, notifications, ...generated })) {
    verifyText(data, key);
  }
  return generated;
}

module.exports = { nammaFiles, localizeTours, checkTranslations, merge };
