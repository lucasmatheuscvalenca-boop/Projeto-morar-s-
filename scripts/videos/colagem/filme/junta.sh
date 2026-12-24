#!/bin/bash
cd "$(dirname "$0")"; O="$1"; A=../som/som.wav
M=$(ffmpeg -hide_banner -i $A -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p'); v(){ echo "$M" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -v error -y -i seg/tudo.mp4 -i $A -map 0:v -map 1:a -c:v libx264 -preset ${P:-medium} -b:v ${B:-9M} -maxrate ${X:-13M} -bufsize 20M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true,aresample=48000" -c:a aac -b:a 256k -shortest -movflags +faststart "$O"
ffprobe -v error -show_entries stream=codec_type,nb_frames,duration -of csv=p=0 "$O"; ffmpeg -hide_banner -i "$O" -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:" | tail -2; ls -la "$O" | awk '{print $5}'
