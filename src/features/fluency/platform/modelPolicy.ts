export interface ModelManifest {
  id: string; version: string; runtimeVersion: string; locale: string;
  license: string; redistributionReviewed: boolean;
  files: { path: string; bytes: number; sha256: string; url: string }[];
}
/** Metadata validation is necessary but not sufficient: the installer must hash the downloaded bytes. */
export function validateManifest(manifest: ModelManifest, trustedOrigins: string[], freeBytes: number): string[] {
  const blockers: string[] = [];
  if (!manifest.id || !manifest.version || !manifest.runtimeVersion || !manifest.locale) blockers.push('MISSING_MODEL_IDENTITY');
  if (!manifest.license || !manifest.redistributionReviewed) blockers.push('MODEL_LICENSE_NOT_REVIEWED');
  if (!manifest.files.length) blockers.push('MODEL_FILES_MISSING');
  let required = 0;
  const paths = new Set<string>();
  for (const file of manifest.files) {
    if (!/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(file.path) || paths.has(file.path)) blockers.push('UNSAFE_MODEL_PATH');
    paths.add(file.path);
    if (!Number.isSafeInteger(file.bytes) || file.bytes <= 0 || !/^[a-f0-9]{64}$/.test(file.sha256)) blockers.push('UNPINNED_MODEL_FILE');
    required += file.bytes;
    try { const url = new URL(file.url); if (url.protocol !== 'https:' || url.username || url.password || !trustedOrigins.includes(url.origin)) blockers.push('UNTRUSTED_MODEL_ORIGIN'); }
    catch { blockers.push('UNTRUSTED_MODEL_ORIGIN'); }
  }
  // Reserve staging + active copies; expanded native runtime memory is a separate measured gate.
  if (!Number.isSafeInteger(freeBytes) || freeBytes < required * 2) blockers.push('INSUFFICIENT_MODEL_DISK');
  return [...new Set(blockers)];
}
export const SHERPA_CANDIDATE = {
  id: 'sherpa-onnx-streaming-zipformer-en-20M-2023-02-17',
  locale: 'en', enInValidated: false, activatable: false,
  upstreamLicense: 'Apache-2.0',
  upstreamLicenseSource: 'https://huggingface.co/desh2608/icefall-asr-librispeech-pruned-transducer-stateless7-streaming-small',
  blockers: ['IOS_RUNTIME_NOT_VERIFIED', 'REAL_DEVICE_OFFLINE_INFERENCE_NOT_RUN', 'CHILD_SPEECH_NOT_VALIDATED'],
} as const;
