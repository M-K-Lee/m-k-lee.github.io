#!/usr/bin/env bash
# Download the DNS statistics (ASCII profiles and their standard deviations)
# from the original UT Austin server into data/, saved with a .txt extension.
# Run from the repository root:  bash tools/fetch_dns_data.sh
# Then update the file headers:   python3 tools/fix_headers.py
set -uo pipefail
SRC="https://turbulence.oden.utexas.edu"
KINDS="mean vel_fluc vor_pres_fluc vp RSTE_uu RSTE_vv RSTE_ww RSTE_uv RSTE_k"
ok=0; missing=()

get() {  # $1 = URL, $2 = output file
  if curl -fsSL --retry 2 "$1" -o "$2.part"; then mv "$2.part" "$2"; ok=$((ok+1));
  else rm -f "$2.part"; missing+=("$1"); fi
}

for re in 0180 0550 1000 2000 5200; do
  d="data/channel/Re${re}"; mkdir -p "$d"
  for k in $KINDS; do for t in prof stdev; do
    get "$SRC/channel2015/data/LM_Channel_${re}_${k}_${t}.dat" "$d/LM_Channel_${re}_${k}_${t}.txt"
  done; done
done

for c in R0093_020PI R0093_100PI R0220_020PI R0220_100PI R0500_020PI R0500_100PI; do
  d="data/couette/${c}"; mkdir -p "$d"
  for k in $KINDS; do for t in prof stdev; do
    get "$SRC/couette2018/data/LM_Couette_${c}_${k}_${t}.dat" "$d/LM_Couette_${c}_${k}_${t}.txt"
  done; done
done

echo "Downloaded $ok files."
if [ ${#missing[@]} -gt 0 ]; then
  echo "Not found (${#missing[@]}):"; printf '  %s\n' "${missing[@]}"
fi
