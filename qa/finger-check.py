"""Optional red switch check on the 1280 × 800 browser captures.
Install Pillow, then set LOW=1 and QA_DIR when running qa/dock-browser.py.
Pass the same output directory as an argument to this script.
"""
from pathlib import Path
from sys import argv
from PIL import Image

def read(name):
    with Image.open(Path(argv[1])/(name+'.jpg')) as img:
        assert img.size==(1280,800)
        def red(top,bottom):
            crop=img.crop((320,top,710,bottom))
            pixels=crop.get_flattened_data() if hasattr(crop,'get_flattened_data') else crop.getdata()
            return sum(r>90 and r>1.7*g and r>1.4*b for r,g,b in pixels)
        return red(210,411),red(411,620)

base,up,down = (read(n) for n in ['alt6','4250-switch-e','4250-switch-q'])
print('Visible red areas in pixels, upper and lower')
print('Released',base,'E',up,'Q',down)
for i,pressed in enumerate([up,down]):
    assert base[i]>150 and .45*base[i]<pressed[i]<.96*base[i]
    assert abs(pressed[1-i]-base[1-i])<.035*base[1-i]
print('PASS')
