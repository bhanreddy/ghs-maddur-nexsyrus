/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports */
// Exercise the patched dependency itself so a reinstall cannot silently regress it.
jest.mock('expo-modules-core', () => ({
  CodedError: Error,
  registerWebModule: (factory: new () => unknown) => new factory(),
}));
jest.mock('fontfaceobserver', () => jest.fn());

const FontObserver = require('fontfaceobserver');
const loader = require('../../node_modules/expo-font/build/ExpoFontLoader.web').default;
const originalFontFace = Object.getOwnPropertyDescriptor(globalThis, 'FontFace');
let load: jest.Mock;
let construct: jest.Mock;

beforeEach(() => {
  document.getElementById('expo-generated-fonts')?.remove();
  jest.clearAllMocks();
  load = jest.fn().mockResolvedValue({});
  construct = jest.fn().mockImplementation(() => ({ load }));
  Object.defineProperty(globalThis, 'FontFace', { configurable: true, value: construct });
  // jsdom exposes the constructor through CSSOM rather than the window.
  Object.defineProperty(globalThis, 'CSSFontFaceRule', {
    configurable: true, value: require('cssom').CSSFontFaceRule,
  });
});
afterAll(() => {
  if (originalFontFace) Object.defineProperty(globalThis, 'FontFace', originalFontFace);
  else Reflect.deleteProperty(globalThis, 'FontFace');
});

it('loads icon bytes directly without a Latin glyph probe or six-second timer', async () => {
  await expect(loader.loadAsync('FontAwesome5Free-Solid', { uri: '/solid.ttf' })).resolves.toBeUndefined();
  expect(construct).toHaveBeenCalledWith('FontAwesome5Free-Solid', 'url("/solid.ttf")');
  expect(load).toHaveBeenCalledTimes(1);
  expect(FontObserver).not.toHaveBeenCalled();
  expect(document.getElementById('expo-generated-fonts')?.textContent).toContain('/solid.ttf');
});

it('keeps real font download failures observable', async () => {
  load.mockRejectedValue(new Error('font download failed'));
  await expect(loader.loadAsync('broken', { uri: '/missing.ttf' })).rejects.toThrow('font download failed');
});

it('does not detach and reappend the shared stylesheet when loading another family', async () => {
  await loader.loadAsync('first', { uri: '/first.ttf' });
  const append = jest.spyOn(document.head, 'appendChild');
  await loader.loadAsync('second', { uri: '/second.ttf' });
  expect(append).not.toHaveBeenCalled();
  append.mockRestore();
  expect(document.querySelectorAll('#expo-generated-fonts')).toHaveLength(1);
});

it('retains the observer fallback when native font loading is unavailable', async () => {
  Object.defineProperty(globalThis, 'FontFace', { configurable: true, value: undefined });
  const observe = jest.fn().mockResolvedValue({});
  FontObserver.mockImplementation(() => ({ load: observe }));
  await loader.loadAsync('legacy', { uri: '/legacy.ttf' });
  expect(observe).toHaveBeenCalledWith(null, 6000);
});
