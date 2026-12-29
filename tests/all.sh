#!/bin/bash
# Checks the whole app: the server, the pages on a phone, and the finished PDF.
#
#   ./tests/all.sh                     every check, about half a minute
#   ./tests/all.sh devices             also opens every page on 26 kinds of screen, from a small phone to a large computer
#   ./tests/all.sh devices pictures    and keeps a picture of each of them
#
# Needs Node and Google Chrome. Everything runs on this computer with a made-up bot
# token: nothing is sent to Telegram and the live bot is not touched. The work happens
# in a temporary folder, so pictures and logs stay out of this one.
set -uo pipefail
TESTS="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$(dirname "$TESTS")"
WORK="${WORK:-${TMPDIR:-/tmp}/photo-report-tests}"

mkdir -p "$WORK" && cd "$WORK" || exit 1
rm -f ./*.log
cp "$TESTS"/*.mjs "$TESTS"/package.json "$TESTS"/samples/* . && ln -sfn "$PROJECT" project || exit 1
[ -d "$PROJECT/node_modules/esbuild" ] || (cd "$PROJECT" && npm ci --silent) || exit 1
[ -d node_modules/playwright-core ] || npm install --silent --no-audit --no-fund || exit 1
for file in pdf.min.js pdf.worker.min.js; do # reads the finished PDFs
  [ -s "$file" ] || curl -sSfo "$file" "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/$file" || { rm -f "$file"; exit 1; }
done
(cd "$PROJECT" && npm run --silent build -- --log-level=error) || exit 1
"$PROJECT/node_modules/.bin/esbuild" project/app/client/raster.js --bundle --global-name=R --format=iife --outfile=raster.js --allow-overwrite --log-level=error || exit 1

NODE="${NODE:-$(npx --yes -p node@22 which node)}" || exit 1
run() { # run <name> <file> [options]
  "$NODE" --no-warnings --import ./hook.mjs "${@:2}" >"$1.log" 2>&1 || echo "FAIL $1 stopped early" >>"$1.log"
}
export NODE && export -f run
# The longest ones first. Too many at once slow the computer down until pages open too late.
jobs=()
if [ "${1:-}" = devices ]; then
  shots=${2:+ shots}
  jobs+=("devices-1 devices.mjs fold,small,android,iphone,max$shots" "devices-2 devices.mjs bigtext,sideSmall,side,desk$shots"
    "devices-3 devices.mjs deskwide,foldopen,split,ipadkeys$shots" "devices-4 devices.mjs kmphone,kmandroid,dark,kmsmall$shots"
    "devices-5 devices.mjs pcsmall,pc,pcmax,pcwide$shots" "devices-6 devices.mjs mini,ipad,ipadair,ipadpro,ipadside$shots")
fi
for file in run-[akwy01].mjs run-[!akwy01].mjs; do jobs+=("${file%.mjs} $file"); done
for name in several sort week lines small computer tablet evening server layout clip names handover; do jobs+=("$name $name.mjs"); done
jobs+=("drag drag.mjs 24")
printf '%s\n' "${jobs[@]}" | xargs -L 1 -P "${AT_ONCE:-8}" "$BASH" -c 'run "$@"' run

bad=0
for name in "${jobs[@]%% *}"; do
  problems=$(grep -E 'FAIL|Timeout|^ERR|^[A-Za-z]*Error: ' "$name.log" | cut -c1-300)
  echo "$name: $(grep -vE '^FAIL .* stopped early$' "$name.log" | tail -1 | cut -c1-200)"
  [ -z "$problems" ] || { echo "$problems"; bad=1; }
done
echo "Pictures and logs: $WORK"
[ $bad = 0 ] && echo "All checks passed" || echo "Something is wrong, see above"
exit $bad
