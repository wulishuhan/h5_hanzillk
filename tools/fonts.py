"""Optional subset builder. Run with the paths to MaShanZheng-Regular.ttf
and the directory @fontsource/noto-serif-sc/files. Requires fonttools & brotli.
"""
from pathlib import Path
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
brush, serif = Path(sys.argv[1]), Path(sys.argv[2])
sources = [p.read_text(encoding="utf-8") for p in (root / "js").glob("*.js")]
chars = set("".join(re.sub("//[^\n]*", "", s) for s in sources) + "0123456789:/ ")
chars.discard("\n")


def export(font, name):
    missing = chars - set(map(chr, font.getBestCmap()))
    if missing:
        raise ValueError(f"{name} lacks {missing}")
    options = subset.Options()
    options.name_IDs = ["*"]
    options.drop_tables.extend(["vhea", "vmtx"])
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text="".join(chars))
    subsetter.subset(font)
    font.flavor = None
    font.save(root / "assets" / (name + ".ttf"))


def supplement(font, source, codes):
    if font["head"].unitsPerEm != source["head"].unitsPerEm:
        raise ValueError("Cannot combine outlines with different em sizes")
    for code in sorted(codes):
        glyph = source.getBestCmap()[code]
        outline = source["glyf"][glyph]
        if outline.isComposite():
            raise ValueError(f"Composite glyph {glyph} requires a full font")
        name = f"extra{code:04X}"
        font["glyf"][name] = outline
        font["hmtx"][name] = source["hmtx"][glyph]
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[code] = name


base = TTFont(serif / "noto-serif-sc-chinese-simplified-600-normal.woff2")
# Scan each file only once, even when many uncommon characters are missing.
required = set(map(ord, chars))
missing = required - base.getBestCmap().keys()
for filename in sorted(serif.glob("noto-serif-sc-*-600-normal.woff2")):
    if not missing:
        break
    with TTFont(filename) as extra:
        found = missing.intersection(extra.getBestCmap())
        supplement(base, extra, found)
        missing -= found
# The native canvas cannot rely on the device having radicals or rare forms.
hand = TTFont(brush)
supplement(hand, base, required - hand.getBestCmap().keys())
export(hand, "brush")
export(base, "serif")
