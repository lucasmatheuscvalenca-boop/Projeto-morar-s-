#!/bin/bash
# remenda.sh saida.mp4 inicio1 parte1.mp4 inicio2 parte2.mp4 : troca trechos do filme sem refazer o resto (quadros, a 30 por segundo)
cd "$(dirname "$0")"; O="$1"; ./nivel.sh ../som/som.wav /tmp/nivel-r.m4a; q(){ ffprobe -v error -show_entries stream=nb_frames -of csv=p=0 "$1"; }; F1=$(($2+$(q "$3"))); F2=$(($4+$(q "$5")))
Z="setpts=PTS-STARTPTS,fps=30,format=yuv420p"; T=$(q seg/tudo.mp4); FIM=""; N=4; [ $F2 -lt $T ] && { FIM="[0:v]trim=start_frame=$F2,$Z[e];"; N=5; }
ffmpeg -v error -y -i seg/tudo.mp4 -i "$3" -i "$5" -i /tmp/nivel-r.m4a -filter_complex "[0:v]trim=start_frame=0:end_frame=$2,$Z[a];[1:v]$Z[b];[0:v]trim=start_frame=$F1:end_frame=$4,$Z[c];[2:v]$Z[d];$FIM[a][b][c][d]$([ $N = 5 ] && echo '[e]')concat=n=$N:v=1:a=0[v]" -map "[v]" -map 3:a -c:v libx264 -preset fast -b:v 6M -maxrate 10M -bufsize 20M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -c:a copy -movflags +faststart $CORTE "$O"; rm -f /tmp/nivel-r.m4a
ffprobe -v error -show_entries stream=codec_type,nb_frames,duration -of csv=p=0 "$O"; ffmpeg -hide_banner -i "$O" -vn -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:" | tail -2
# prova: compara o arquivo pronto com cada trecho novo (perto de 1 = trocou mesmo)
p(){ ffmpeg -hide_banner -i "$O" -i "$1" -filter_complex "[0:v]trim=start_frame=$2:end_frame=$3,setpts=PTS-STARTPTS,scale=270:-1[a];[1:v]setpts=PTS-STARTPTS,scale=270:-1[b];[a][b]ssim" -f null - 2>&1 | grep -o "All:[0-9.]*" | tail -1; }
echo "trecho 1 $(p "$3" $2 $F1)"; echo "trecho 2 $(p "$5" $4 $F2)"; echo FIM
