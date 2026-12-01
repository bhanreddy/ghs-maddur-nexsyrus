"""Prepare verified build inputs only. Does not execute downloaded scripts or activate a model on a device."""
import argparse, hashlib, json, pathlib, tarfile, zipfile, tempfile, shutil

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--model', required=True)
parser.add_argument('--runtime-aar', required=True)
args = parser.parse_args()
evidence = json.loads((root/'src/features/fluency/platform/englishModelEvidence.json').read_text())

def verify(path, expected):
    digest = hashlib.sha256()
    with open(path, 'rb') as stream:
        while True:
            chunk = stream.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise SystemExit('Artifact checksum mismatch: ' + str(path))

verify(args.model, evidence['archive']['sha256'])
verify(args.runtime_aar, 'a8d09d1d32f3eb8520482c6d3d43fae674681c5b050385967c70a3c2c9bf0ee7')
destination = root/'modules/maxx-fluency/android/vendor'
destination.parent.mkdir(parents=True, exist_ok=True)
backup = destination.parent/'vendor.previous'
if backup.exists() and not destination.exists():
    backup.rename(destination)
vendor = pathlib.Path(tempfile.mkdtemp(prefix='.fluency-vendor-', dir=destination.parent))
with zipfile.ZipFile(args.runtime_aar) as archive:
    for name in archive.namelist():
        parts = pathlib.PurePosixPath(name).parts
        allowed = name in ('classes.jar','proguard.txt') or (len(parts)==3 and parts[0]=='jni' and parts[1] in ('arm64-v8a','armeabi-v7a','x86','x86_64') and parts[2] in ('libsherpa-onnx-jni.so','libonnxruntime.so'))
        if not allowed:
            continue
        target = vendor.joinpath(*parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(archive.read(name))
with tarfile.open(args.model) as archive:
    assets = vendor/'assets/fluency-en-20m'
    assets.mkdir(parents=True, exist_ok=True)
    for component in evidence['components']:
        member = archive.getmember(evidence['id']+'/'+component['path'])
        if not member.isfile():
            raise SystemExit('Expected a regular model file')
        data = archive.extractfile(member).read()
        if len(data) != component['bytes'] or hashlib.sha256(data).hexdigest() != component['sha256']:
            raise SystemExit('Model component mismatch')
        (assets/component['path']).write_bytes(data)
shutil.copytree(root/'modules/maxx-fluency/licenses', vendor/'assets/fluency-licenses')
if backup.exists():
    shutil.rmtree(backup)
if destination.exists():
    destination.rename(backup)
try:
    vendor.rename(destination)
except BaseException:
    if backup.exists() and not destination.exists():
        backup.rename(destination)
    raise
if backup.exists():
    shutil.rmtree(backup)
print('Verified Android build inputs prepared. No audio captured; native runtime still requires build/device checks.')
