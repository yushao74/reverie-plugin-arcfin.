"""Build a reproducible ReveriePaint plugin archive from tracked release files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

root = Path(__file__).resolve().parent
manifest = json.loads((root / 'manifest.json').read_text())
version = manifest['version']
files = [
    'manifest.json', 'README.md', 'README.zh-CN.md',
    'i18n/zh-CN.json', 'licenses/GPL-3.0.txt',
    'licenses/OFL-Anton.txt', 'licenses/OFL-Noto-Sans-CJK.txt',
    'icon.png', 'fonts/anton.woff', 'fonts/hei.woff',
    'scripts/main.js', 'ui/base.css', 'ui/boot.js', 'ui/core.js',
    'ui/dock.css', 'ui/dock.js', 'ui/heist.css', 'ui/heist.js',
    'ui/marks.js', 'ui/panel.html',
]
out = root.parent / f'仿p5r笔刷界面-{version}.revplugin'
with ZipFile(out, 'w', ZIP_DEFLATED) as z:
    for rel in files:
        z.write(root / rel, rel)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert json.loads(z.read('manifest.json'))['version'] == version
print(out)
