"""Run with the path to a built en-wl/wordlist rel-2026.02.25 checkout."""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

source = Path(sys.argv[1]).resolve()
root = Path(__file__).resolve().parents[1]
raw = subprocess.check_output(
    [sys.executable, "-X", "utf8", "scowl", "word-list", "80", "A,B,Z", "1",
     "--dot=False", "--wo-poses=abbr", "--wo-pos-classes=abbr", "--wo-pos-categories=nonword,special,wordpart"],
    cwd=source, encoding="utf8",
)
# Before case folding, exclude capitalized names, initials and non-ASCII entries.
words = sorted({w.upper() for w in raw.splitlines() if re.fullmatch("[a-z]{2,16}", w)})
# Some unit abbreviations are also tagged as lowercase nouns.
exclude = set("CD CF CH CM CT CU DD DG DM FT HG HL HR HT JR KB KC KG KM LX MG ML MM MS OZ PG PL PP PT QT SQ VS WK WT YD YR ETC".split())
words = [w for w in words if w not in exclude]
assert {"AT", "CAT", "CAR", "CATS", "COLOUR", "COLOR"} <= set(words)
# Space-delimited buckets allow exact lookup without allocating a Set on each cold start.
buckets = {}
for word in words:
    buckets.setdefault(word[:2], []).append(word)
result = {"notice": "Copyright 2000-2026 by Kevin Atkinson. See public/SCOWL-Copyright.txt.",
          "words": {k: " " + " ".join(v) + " " for k, v in buckets.items()}}
(root / "worker/words.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf8", newline="\n")
shutil.copyfile(source / "Copyright", root / "public/SCOWL-Copyright.txt")
print(len(words), "words,", len(buckets), "buckets")
print(" ".join(w for w in words if len(w) == 2))
