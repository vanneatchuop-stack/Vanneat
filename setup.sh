#!/bin/bash
# Stores the bot token in Cloudflare and points Telegram at the Worker.
# Usage: ./setup.sh https://site-report-bot.<subdomain>.workers.dev
set -euo pipefail
cd "$(dirname "$0")"
URL="${1:?Usage: ./setup.sh <worker-url>}"
read -rsp "Paste the bot token from @BotFather (hidden): " TOKEN; echo
[[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]] || { echo "That does not look like a bot token."; exit 1; }
telegram() { # keeps the token out of the process list
  curl -sS -K - "${@:2}" <<<"url = \"https://api.telegram.org/bot$TOKEN/$1\""
}
telegram getMe | grep -q '"ok":true' || { echo "Telegram rejected that token."; exit 1; }
SECRET=$(openssl rand -hex 32)
wr() { npx --yes -p node@22 -p wrangler@latest wrangler "$@"; }
printf %s "$TOKEN" | wr secret put TELEGRAM_BOT_TOKEN
printf %s "$SECRET" | wr secret put WEBHOOK_SECRET
telegram setWebhook --data-urlencode "url=${URL%/}/webhook" \
  --data-urlencode "secret_token=$SECRET" --data-urlencode 'allowed_updates=["message"]'
echo
telegram setChatMenuButton --data-urlencode \
  "menu_button={\"type\":\"web_app\",\"text\":\"Report\",\"web_app\":{\"url\":\"${URL%/}/\"}}"
echo; echo "Done. Send /start to your bot."
