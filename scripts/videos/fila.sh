#!/bin/bash
# fila.sh filme quadros partes processos
cd "$(dirname "$0")"; export NODE_PATH=$(npm root -g); F=$1; N=$2; P=$3; J=$4; mkdir -p $F/seg; rm -f $F/seg/*
for i in $(seq 0 $((P-1))); do echo "$i $((N*i/P)) $((N*(i+1)/P))"; done | xargs -P $J -L 1 bash -c 'node render.cjs '$F' $1 $2 '$F'/seg/$(printf %02d $0).mp4 > '$F'/seg/$0.log 2>&1'
for i in $(seq 0 $((P-1))); do echo "file '$(printf %02d $i).mp4'"; done > $F/seg/l.txt; ffmpeg -y -loglevel error -f concat -safe 0 -i $F/seg/l.txt -c copy $F/imagem.mp4 && echo FEITO $F
