#!/bin/bash
# Añade avisos.json a la rama «datos» sin tocar lo demás: así sabe la app cómo fue el último envío. Uso: scan/apunta.sh <avisos.json>
[ -f "$1" ] || exit 0
for i in 1 2 3; do
  d=$(mktemp -d)
  git clone -q --depth 1 --branch datos "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "$d" || continue
  cp "$1" "$d/avisos.json"
  git -C "$d" add avisos.json
  git -C "$d" -c user.name=buscador -c user.email=actions@users.noreply.github.com commit -qm "Último aviso" || exit 0 # ya estaba
  git -C "$d" push -q && exit 0 # si otra tarea ha publicado entretanto, se repite sobre lo nuevo
done
echo "No se ha podido apuntar el aviso"
