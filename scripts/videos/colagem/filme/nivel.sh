#!/bin/bash
# nivel.sh entrada.wav saida.m4a : volume perto de -14 LUFS sem estourar (ganho fixo, limitador em 192 kHz e corte acima de 16,5 kHz, que é o que faz o AAC passar do limite)
med(){ ffmpeg -hide_banner -nostats -i "$1" -vn -af ebur128=peak=true -f null - 2>&1 | sed -n '/Summary/,$p' | awk '/I:/{i=$2}/Peak:/{p=$2}END{print i,p}'; }
read I P < <(med "$1"); G=$(python3 -c "print(round(-13.7-($I),2))")
ffmpeg -v error -y -i "$1" -af "volume=${G}dB,aresample=192000,alimiter=limit=0.6:attack=1:release=80:level=false,aresample=48000,lowpass=f=16500" -c:a aac -b:a 320k "$2"; read I P < <(med "$2"); echo "ganho $G: $I LUFS, pico $P dB"
