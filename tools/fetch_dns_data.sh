#!/usr/bin/env bash
# Download the DNS statistics (ASCII profiles) from the old group site into data/.
# Run once from the repository root:  bash tools/fetch_dns_data.sh
set -euo pipefail
BASE="https://lee.me.uh.edu/wp-content/uploads/2023/06"
KINDS="mean_prof mean_stdev vel_fluc_prof vel_fluc_stdev vor_pres_fluc_prof vp_prof RSTE_uu_prof RSTE_vv_prof RSTE_ww_prof RSTE_uv_prof RSTE_k_prof"
n=0
for re in 0180 0550 1000 2000 5200; do
  d="data/channel/Re${re}"; mkdir -p "$d"
  for k in $KINDS; do
    f="LM_Channel_${re}_${k}.txt"
    curl -fsSL "$BASE/$f" -o "$d/$f"; n=$((n+1))
  done
done
for case in R0093_020PI R0093_100PI R0220_020PI R0220_100PI R0500_020PI R0500_100PI; do
  d="data/couette/${case}"; mkdir -p "$d"
  for k in $KINDS; do
    f="LM_Couette_${case}_${k}.txt"
    curl -fsSL "$BASE/$f" -o "$d/$f"; n=$((n+1))
  done
done
echo "Downloaded $n files."
du -sh data
