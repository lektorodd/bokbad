#!/usr/bin/env bash
# Byggjer appen og lastar han opp til one.com over SFTP. Skriptet er likt i admin, Bokbad,
# Påskequiz og Styrke. Berre dei tre linjene under er ulike.
#
#   npm run deploy              legg ut
#   npm run deploy -- --sjekk   prøver innlogginga og mappa, utan å laste opp noko
#
# SFTP-brukaren og passordet ligg i nøkkelringen på Mac, i same oppføring som Tavlo brukar.
# Nytt passord blir lagt inn éin stad for alle appane:
#   security add-generic-password -U -s tavlo-deploy -a BRUKAR_ssh -w
set -euo pipefail

NAMN="Bokbad"
ADRESSE="https://bok.lektorodd.no"
MAPPE="webroots/by-route/bok.lektorodd.no_"

cd "$(dirname "$0")/.."
umask 022
stopp() { printf '%s\n' "$@" >&2; exit 1; }
[ $# = 0 ] || [ "$*" = "--sjekk" ] || stopp "Bruk: npm run deploy   eller   npm run deploy -- --sjekk"

# Utan nøkkelring (ikkje Mac) kan SFTP_USER og SFTP_PASSWORD setjast som miljøvariablar
nokkelring() { security find-generic-password -s tavlo-deploy "$@" 2>/dev/null || true; }
SFTP_USER="${SFTP_USER:-$(nokkelring | sed -n 's/.*"acct"<blob>="\(.*\)"$/\1/p')}"
SFTP_PASSWORD="${SFTP_PASSWORD:-$(nokkelring -w)}"
if [ -z "$SFTP_USER" ] || [ -z "$SFTP_PASSWORD" ]; then
  stopp "Fann ikkje SFTP-passordet i nøkkelringen. Legg det inn med:" \
    "  security add-generic-password -U -s tavlo-deploy -a BRUKAR_ssh -w"
fi
# Hos one.com høyrer brukaren <id>_ssh til tenaren ssh.<id>.service.one
SFTP_HOST="${SFTP_HOST:-ssh.${SFTP_USER%_ssh}.service.one}"

arbeid=$(mktemp -d)
trap 'rm -rf "$arbeid"' EXIT

# sftp hentar passordet ved å køyre dette vesle programmet
printf '#!/bin/sh\nprintf "%%s\\n" "$SFTP_PASSWORD"\n' > "$arbeid/passord"
chmod 700 "$arbeid/passord"

# Køyrer sftp-kommandoar frå stdin og stoppar ved første feil. Passordet blir berre sendt til
# ein tenar Mac-en kjenner frå før. BatchMode må stå før -b, elles blir passord avvist.
koyr_sftp() {
  SFTP_PASSWORD="$SFTP_PASSWORD" SSH_ASKPASS="$arbeid/passord" SSH_ASKPASS_REQUIRE=force DISPLAY="${DISPLAY:-:0}" \
    sftp -oBatchMode=no -oStrictHostKeyChecking=yes -oPubkeyAuthentication=no \
    -oNumberOfPasswordPrompts=1 -oConnectTimeout=20 -P "${SFTP_PORT:-22}" -b - "$SFTP_USER@$SFTP_HOST" > /dev/null 2> "$arbeid/feil"
}

echo "▸ Koplar til $SFTP_HOST …"
# config.php finst berre på tenaren, så han viser at mappa er rett
if ! printf '%s\n' "cd $MAPPE" "ls api/config/config.php" | koyr_sftp; then
  case "$(cat "$arbeid/feil")" in
    *"Permission denied"*) stopp "Feil passord. Legg inn det nye i nøkkelringen:" \
      "  security add-generic-password -U -s tavlo-deploy -a $SFTP_USER -w" ;;
    *"Host key verification failed"*) stopp "Tenaren er ukjend, eller nøkkelen hans er endra. Er han ny for Mac-en, godta han éin gong med:" \
      "  sftp $SFTP_USER@$SFTP_HOST" ;;
    *"o such file"* | *"not found"*) stopp "Fann ikkje $MAPPE/api/config/config.php på tenaren. Er mappa rett øvst i scripts/deploy.sh?" ;;
    *) stopp "Fekk ikkje kontakt:" "$(cat "$arbeid/feil")" ;;
  esac
fi
echo "✓ Innlogginga og mappa er i orden"
[ $# = 0 ] || exit 0

# api/ blir henta frå siste commit
endra=$(git diff HEAD --name-only -- api)
[ -z "$endra" ] || stopp "Desse filene er endra, men ikkje lagra i git, og kjem ikkje med:" "$endra" \
  "Sjå på dei med «git diff api». Skal dei ut, må dei committast. Elles legg du dei til side med «git stash»."
usporbare=$(git ls-files --others --exclude-standard -- api)
[ -z "$usporbare" ] || printf '%s\n' "▸ Desse filene er ikkje i git og blir ikkje lasta opp:" "$usporbare"

echo "▸ Testar og byggjer …"
npm test --if-present
npm run build

# Samlar det som skal ut. api/ kjem frå siste commit, så config.php og loggar på tenaren
# blir aldri rørte.
ut="$arbeid/ut"
mkdir "$ut"
git -c tar.umask=0022 archive HEAD api | tar -x -C "$ut"
find "$ut/api" -name '*.md' -delete
cp -R dist/. "$ut/"
find "$ut" -name .DS_Store -delete

echo "▸ Lastar opp $(git log -1 --format='%h %s') …"
{
  echo "cd $MAPPE"
  echo "lcd $ut"
  echo "put -r api"
  # index.html og sw.js til slutt, så sida aldri peikar på filer som manglar
  (cd "$ut" && find . -mindepth 1 -maxdepth 1 ! -name api ! -name index.html ! -name sw.js) | while read -r sti; do
    echo "put -r ${sti#./}"
  done
  echo "put index.html"
  [ ! -f "$ut/sw.js" ] || echo "put sw.js"
} | koyr_sftp || stopp "Opplastinga stoppa undervegs. Rett feilen og køyr på nytt:" "$(cat "$arbeid/feil")"

echo "✓ $NAMN er lagt ut: $ADRESSE"
