#!/usr/bin/env python3
"""Makes the font files of the app from Google Sans (Google Fonts, free under the Open Font License).

    pip install fonttools brotli
    python3 tools/fonts/make.py

app/public/fonts gets the Khmer and Latin letters as Google serves them, for the app (.woff2). The two .ttf are for the Latin
text in a PDF, cut down to the characters of WinAnsi, and app/client/font-metrics.json gets their widths. Phones keep these
files for a year, so another font needs other file names.
"""
import json
import re
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

APP = Path(__file__).resolve().parents[2] / "app"
FONTS = APP / "public/fonts"
NAME = "google-sans"
STYLES = "https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700"
LICENSE = "https://raw.githubusercontent.com/google/fonts/main/ofl/googlesans/OFL.txt"
BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
WINANSI = [bytes([i]).decode("cp1252", errors="ignore") for i in range(32, 256)]


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": BROWSER})) as answer:
        return answer.read()


def cut_down(name, weight):
    font = TTFont(FONTS / f"{NAME}-latin.woff2")
    font.flavor = None
    font = instancer.instantiateVariableFont(font, {"wght": weight})
    options = subset.Options()
    options.layout_features = []
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.notdef_outline = True
    options.hinting = False
    options.drop_tables += ["GSUB", "GPOS", "GDEF", "STAT"]
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=[ord(c) for c in WINANSI if c])
    cutter.subset(font)
    font.save(FONTS / f"{NAME}-{name}.ttf")

    glyphs, widths, box, lines = font.getBestCmap(), font["hmtx"], font["head"], font["hhea"]
    size = lambda units: round(units * 1000 / box.unitsPerEm)
    return {
        "widths": [size(widths[glyphs[ord(c)]][0]) if c and ord(c) in glyphs else 0 for c in WINANSI],
        "box": [size(edge) for edge in (box.xMin, box.yMin, box.xMax, box.yMax)],
        "ascent": size(lines.ascent), "descent": size(lines.descent), "capHeight": size(font["OS/2"].sCapHeight),
    }


styles = fetch(STYLES).decode()
for name in ("khmer", "latin"):
    (FONTS / f"{NAME}-{name}.woff2").write_bytes(fetch(re.search(rf"/\* {name} \*/.*?url\((.*?)\)", styles, re.S)[1]))
(FONTS / "LICENSE.txt").write_bytes(fetch(LICENSE))
metrics = {"regular": cut_down("regular", 400), "bold": cut_down("bold", 700)}
rows = [f'  "{name}": {json.dumps(values)}' for name, values in metrics.items()]
(APP / "client/font-metrics.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")
