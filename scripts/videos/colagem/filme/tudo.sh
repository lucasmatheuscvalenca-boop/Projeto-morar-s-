#!/bin/bash
# tudo.sh saida.mp4 : imagem em 4 partes ao mesmo tempo + som + junta (−14 LUFS)
cd "$(dirname "$0")"; export NODE_PATH=$(npm root -g); O="$1"; mkdir -p seg; rm -f seg/*.mp4
D=$(node -e "global.window={};eval(require('fs').readFileSync('cortes.js','utf8'));console.log(Math.round((window.W.F1.t-.42+11.3)*30))"); Q=$(( (D/4+1)/2*2 ))
for i in 0 1 2; do node rend.cjs $((i*Q)) $(((i+1)*Q)) seg/$i.mp4 & done; node rend.cjs $((3*Q)) $D seg/3.mp4 & 
[ -z "$SOSOM" ] && (cd .. && python3 som/ouro.py | tail -1) &
wait
for i in 0 1 2 3; do echo "file '$PWD/seg/$i.mp4'"; done > seg/l.txt; ffmpeg -v error -y -f concat -safe 0 -i seg/l.txt -c copy seg/tudo.mp4
