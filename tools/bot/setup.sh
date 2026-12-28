#!/bin/bash
# Stores the bot token in Cloudflare and adds a Report button that opens the mini app.
#
#   ./tools/bot/setup.sh https://site-report-bot.<subdomain>.workers.dev
#
# This leaves the bot's messages alone, so another program can keep running the
# same bot. Add --take-over-messages only for a bot that nothing else runs: every
# message then goes to this Worker, and any other program stops receiving them. It
# also gets the two texts beside this script, which people see before they press Start and on the
# bot's profile page.
set -euo pipefail
cd "$(dirname "$0")/../.."
URL="${1:?Usage: ./tools/bot/setup.sh <worker-url> [--take-over-messages]}"
URL="${URL%/}"
MODE="${2:-}"
[[ -z "$MODE" || "$MODE" == "--take-over-messages" ]] || { echo "Unknown option: $MODE"; exit 1; }
read -rsp "Paste the bot token from @BotFather (hidden): " TOKEN; echo
[[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]] || { echo "That does not look like a bot token."; exit 1; }

telegram() { # keeps the token out of the process list
  local reply
  reply=$(curl -sS -K - "${@:2}" <<<"url = \"https://api.telegram.org/bot$TOKEN/$1\"")
  [[ "$reply" == *'"ok":true'* ]] || { echo "Telegram refused $1: $reply"; exit 1; }
}
secret() { npx --yes -p node@22 -p wrangler@latest wrangler secret put "$1"; }

telegram getMe
printf %s "$TOKEN" | secret TELEGRAM_BOT_TOKEN
telegram setChatMenuButton --data-urlencode \
  "menu_button={\"type\":\"web_app\",\"text\":\"Report\",\"web_app\":{\"url\":\"$URL/\"}}"

if [[ "$MODE" == "--take-over-messages" ]]; then
  SECRET=$(openssl rand -hex 32)
  printf %s "$SECRET" | secret WEBHOOK_SECRET
  telegram setWebhook --data-urlencode "url=$URL/webhook" \
    --data-urlencode "secret_token=$SECRET" --data-urlencode 'allowed_updates=["message","my_chat_member","callback_query"]'
  telegram setMyDescription --data-urlencode "description@tools/bot/start-page.txt"
  telegram setMyShortDescription --data-urlencode "short_description@tools/bot/profile.txt"
fi
echo "Done. Open the bot in Telegram and tap Report next to the message box."
