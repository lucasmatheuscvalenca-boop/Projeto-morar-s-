#!/bin/bash
cd "$(dirname "$0")"; O="$1"; A=../som/som.wav
./nivel.sh $A /tmp/nivel-$$.m4a
ffmpeg -v error -y -i seg/tudo.mp4 -i /tmp/nivel-$$.m4a -map 0:v -map 1:a -c:v libx264 -preset ${P:-medium} -b:v ${B:-9M} -maxrate ${X:-13M} -bufsize 20M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -c:a copy -shortest -movflags +faststart "$O"; rm -f /tmp/nivel-$$.m4a
ffprobe -v error -show_entries stream=codec_type,nb_frames,duration -of csv=p=0 "$O"; ffmpeg -hide_banner -i "$O" -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:" | tail -2; ls -la "$O" | awk '{print $5}'
