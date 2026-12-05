#!/usr/bin/env python3
"""Update outdated links in the '%' header lines of the DNS data files.

Only header lines (starting with '%') are touched; numeric data is left
byte-for-byte unchanged. Safe to run more than once.
Run from the repository root:  python3 tools/fix_headers.py
"""
import pathlib, re

SITE = "https://m-k-lee.github.io"
DOI = {"Channel": "https://doi.org/10.1017/jfm.2015.268",
       "Couette": "https://doi.org/10.1017/jfm.2018.131"}

def fix_line(line, flow):
    if not line.startswith("%"):
        return line
    line = re.sub(r"https?://turbulence\.ices\.utexas\.edu/?", SITE, line)
    line = line.replace("rmoser@ices.utexas.edu", "rmoser@oden.utexas.edu")
    line = re.sub(r"https?://journals\.cambridge\.org/\S+", DOI[flow], line)
    line = re.sub(r"\b(LM_\w+)\.dat\b", r"\1.txt", line)
    line = line.replace("mnlee@sandia.gov", "leemk@uh.edu")
    line = line.replace("http://doi.org/", "https://doi.org/")
    return line

changed = files = 0
for p in sorted(pathlib.Path("data").rglob("LM_*.txt")):
    flow = "Couette" if "Couette" in p.name else "Channel"
    old = p.read_text(encoding="latin-1").splitlines(keepends=True)
    new = [fix_line(l, flow) for l in old]
    files += 1
    if new != old:
        p.write_text("".join(new), encoding="latin-1")
        changed += 1
print(f"Checked {files} files, updated headers in {changed}.")
