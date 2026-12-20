"""Export either live truck at 170 mm lift, unloaded and centred.

From the source root, install dependencies with npm ci and Python Playwright.
Run python tools/dock-glb.py [chromium] --truck 7500 > verification/7500-export.log
The original invocation without --truck still selects the 4250.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright


def export_truck(model, chromium, output):
    root = Path(__file__).resolve().parent.parent
    output.mkdir(parents=True, exist_ok=True)
    name = f"ReachWorks-{model}.glb"
    with tempfile.TemporaryDirectory() as td, sync_playwright() as p:
        out = Path(td)
        bundle = ("require('esbuild').buildSync({entryPoints:['tools/dock-glb.js'],"
                  "bundle:true,outfile:process.argv[1]})")
        subprocess.run(['node', '-e', bundle, str(out / 'build.js')], cwd=root, check=True)
        pagefile = out / 'export.html'
        pagefile.write_text('<!doctype html><meta charset=utf-8><button id=horn></button>'
                            '<script src="build.js"></script>', encoding='utf8')
        browser = p.chromium.launch(executable_path=chromium)
        page = browser.new_page(accept_downloads=True)
        page.on('pageerror', lambda error: print(error, file=sys.stderr))
        page.on('console', lambda m: print(m.text[:300], file=sys.stderr) if m.type == 'error' else None)
        page.goto(pagefile.as_uri())
        with page.expect_download(timeout=120000) as received:
            result = page.evaluate("model => exportTruck(model)", model)
        download = received.value
        assert download.suggested_filename == name
        download.save_as(output / name)
        browser.close()
    assert (output / name).stat().st_size == result['bytes']
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('chromium', nargs='?', default=os.getenv('CHROMIUM'))
    parser.add_argument('--truck', choices=('4250', '7500'), default='4250')
    parser.add_argument('--out-dir', type=Path, default=Path.cwd())
    args = parser.parse_args()
    print(json.dumps(export_truck(args.truck, args.chromium, args.out_dir), indent=2))
