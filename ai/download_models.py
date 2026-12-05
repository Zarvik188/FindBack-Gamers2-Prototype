"""Download the pinned CLIP files and verify SHA-256 before installation."""
import argparse, hashlib, json, urllib.request
from pathlib import Path
base = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--base-url', default='https://huggingface.co', help='Optional compatible model mirror')
args = parser.parse_args()
manifest = json.loads((base / 'model-manifest.json').read_text('utf-8'))
for item in manifest['files']:
    target = base / 'models' / manifest['repo'] / item['file']
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest()==item['sha256']:
        print('Verified',item['file']); continue
    url = f"{args.base_url.rstrip('/')}/{manifest['repo']}/resolve/{manifest['revision']}/{item['file']}"
    part=target.with_suffix(target.suffix+'.part')
    with urllib.request.urlopen(url,timeout=120) as response, part.open('wb') as output:
        while chunk:=response.read(1024*1024): output.write(chunk)
    if hashlib.sha256(part.read_bytes()).hexdigest()!=item['sha256']:
        part.unlink(); raise RuntimeError('Model checksum mismatch: '+item['file'])
    part.replace(target); print('Installed',item['file'])
