"""Builds the CrazyGames HTML5 upload zip for Quarantine Cut.

Usage: python tools/build-package.py
Output: dist/quarantine-cut-crazygames-v<version>.zip  (only runtime files, < 20 MB, < 1500 files)
"""
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')

EXCLUDE_DIRS = {'Video', 'tools', 'tests', 'mockup', 'submission', 'dist', 'node_modules', '.git', 'tmp_qa'}
EXCLUDE_FILES = {'.gitignore', '.DS_Store', 'Thumbs.db', '.nojekyll', 'splash.js'}
# Legacy art / data from the original Acre by Acre build that Quarantine Cut doesn't load at runtime
EXCLUDE_RUNTIME = {
    'assets/hero_crab.png', 'assets/card_daily.png', 'assets/card_endless.png',
    'assets/tab_home.png', 'assets/tab_shop.png', 'assets/tab_stages.png',
    'assets/icon_coin.png', 'assets/icon_crown.png', 'assets/icon_droplet_cracked.png',
    'assets/icon_retry.png', 'assets/icon_shield.png', 'assets/icon_slowmo.png',
    'core/levels-apk-1000.json', 'core/campaign-v51.json', 'core/source-index-and-replays.json',
}
EXCLUDE_EXT = {'.md', '.log', '.py', '.ps1', '.sh'}


def is_runtime(rel):
    parts = rel.replace('\\', '/').split('/')
    if any(p in EXCLUDE_DIRS for p in parts[:-1]):
        return False
    name = parts[-1]
    if name in EXCLUDE_FILES or name.startswith('_qa') or name.startswith('.'):
        return False
    if rel.replace('\\', '/') in EXCLUDE_RUNTIME:
        return False
    if os.path.splitext(name)[1].lower() in EXCLUDE_EXT:
        return False
    return True


def main():
    with open(os.path.join(ROOT, 'version.json'), encoding='utf-8') as f:
        version = json.load(f)['v']
    os.makedirs(DIST, exist_ok=True)
    out = os.path.join(DIST, f'quarantine-cut-crazygames-v{version}.zip')
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in sorted(dirnames) if d not in EXCLUDE_DIRS]
        for name in sorted(filenames):
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, ROOT)
            if is_runtime(rel):
                files.append(rel)
    total = sum(os.path.getsize(os.path.join(ROOT, rel)) for rel in files)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in files:
            zf.write(os.path.join(ROOT, rel), rel.replace('\\', '/'))
    zsize = os.path.getsize(out)
    print(f'version: v{version}')
    print(f'files: {len(files)} (limit 1500)')
    print(f'uncompressed: {total / 1024 / 1024:.2f} MB (initial download limit 50 MB, mobile home 20 MB)')
    print(f'zip: {os.path.relpath(out, ROOT)} ({zsize / 1024 / 1024:.2f} MB)')
    for rel in files:
        print('  ', rel.replace('\\', '/'), os.path.getsize(os.path.join(ROOT, rel)))
    # sanity checks
    problems = []
    if len(files) > 1500:
        problems.append('too many files')
    if total > 20 * 1024 * 1024:
        problems.append('uncompressed size > 20 MB')
    if 'index.html' not in files or 'version.json' not in files:
        problems.append('missing index.html/version.json')
    for rel in files:
        if rel.lower().endswith('.md') or rel.replace('\\', '/').startswith(('Video/', 'tools/', 'tests/', 'submission/')):
            problems.append(f'non-runtime file included: {rel}')
    with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as f:
        html = f.read()
    if f'var V = \'{version}\'' not in html or f'app.mjs?v={version}' not in html:
        problems.append('index.html version mismatch')
    if '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>' not in html:
        problems.append('CrazyGames SDK script tag missing from index.html')
    if problems:
        print('PROBLEMS:', problems)
        sys.exit(1)
    print('OK: zip ready')


if __name__ == '__main__':
    main()
