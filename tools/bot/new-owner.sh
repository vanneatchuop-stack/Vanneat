#!/bin/bash
# Makes a one-time link that decides who owns the bot.
#
#   ./tools/bot/new-owner.sh <bot-username>
#
# Whoever opens the link first becomes the owner and replaces the previous one, so
# send it to nobody else. Only the owner can connect groups and choose who may use
# the bot, under Members in the app.
set -euo pipefail
cd "$(dirname "$0")/../.."
BOT="${1:?Usage: ./tools/bot/new-owner.sh <bot-username>}"
CODE=$(openssl rand -hex 20)
printf %s "$CODE" | npx --yes -p node@22 -p wrangler@latest wrangler secret put OWNER_CODE
echo
echo "Open this link yourself, then press Start:"
echo "https://t.me/${BOT#@}?start=own-$CODE"
