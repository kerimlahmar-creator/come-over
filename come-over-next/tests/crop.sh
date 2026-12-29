#!/bin/zsh
# crop.sh out.jpg file:x,y,w,h ... : zoomed pieces side by side, each 480 high
o=$1; shift; a=(); f=""; v=""; i=0
for p in "$@"; do q=(${(s:,:)${p##*:}}); a+=(-i "${p%:*}"); f+="[$i]crop=${q[3]}:${q[4]}:${q[1]}:${q[2]},scale=-2:480,setsar=1[v$i];"; v+="[v$i]"; i=$((i+1)); done
ffmpeg -v error -y "${a[@]}" -filter_complex "$f${v}hstack=inputs=$i" -q:v 2 "$o"
