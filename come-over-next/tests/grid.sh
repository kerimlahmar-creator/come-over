#!/bin/zsh
# grid.sh out.jpg width columns files... : lays pictures out in a grid
o=$1; w=$2; c=$3; shift 3; n=$#; a=(); f=""; l=""; i=0
for p in "$@"; do a+=(-i "$p"); f+="[$i]scale=$w:$((w*9/16)):force_original_aspect_ratio=decrease,pad=$w:$((w*9/16)),setsar=1[v$i];"; l+="$(( (i%c)*w ))_$(( (i/c)*(w*9/16) ))|"; i=$((i+1)); done
v=""; for ((k=0;k<n;k++)); do v+="[v$k]"; done
if [ $n -eq 1 ]; then ffmpeg -v error -y "${a[@]}" -vf "scale=$w:-2" -q:v 3 "$o"; else ffmpeg -v error -y "${a[@]}" -filter_complex "$f${v}xstack=inputs=$n:fill=black:layout=${l%|}" -q:v 3 "$o"; fi
