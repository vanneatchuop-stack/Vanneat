# Photo Report

A Telegram bot with a mini app. The team takes photos, writes short captions, and gets a finished PDF report in the chat.

bot Telegram ដែលមានកម្មវិធី៖ ក្រុមការងារថតរូប សរសេរការពិពណ៌នាខ្លីៗ ហើយទទួលបានរបាយការណ៍ PDF ក្នុងការជជែក។

## Folders / ថត

| Folder | What is in it | មានអ្វីខ្លះ |
| --- | --- | --- |
| `guide` | The guides to hand out: pictures, and films with a voice, in Khmer | ការណែនាំជាភាសាខ្មែរ៖ រូបភាព និងវីដេអូមានសំឡេង |
| `poster` | The poster, for A4 and A3 | ផ្ទាំងរូបភាព សម្រាប់ A4 និង A3 |
| `logo` | The bot's logo, and the company's logo for reports | ឡូហ្គោរបស់ bot និងឡូហ្គោក្រុមហ៊ុនសម្រាប់របាយការណ៍ |
| `samples` | The sample photos and the plan in the guides, the films and the poster | រូបថតគំរូ និងប្លង់ សម្រាប់ការណែនាំ វីដេអូ និងផ្ទាំងរូបភាព |
| `app` | The program | កូដរបស់កម្មវិធី |
| `tools` | Scripts that make the guides, the poster, the logos and the sample photos, and that set up the bot | កូដសម្រាប់បង្កើតការណែនាំ ផ្ទាំងរូបភាព ឡូហ្គោ និងរូបថតគំរូ |
| `tests` | Checks of everything the app does | កូដសម្រាប់សាកល្បងកម្មវិធី |
| `archive` | The first version of the bot, in Python | កំណែដំបូងរបស់ bot |

The three files beside this one, `package.json`, `package-lock.json` and `wrangler.jsonc`, have to stay here: Cloudflare looks for them in the top folder.

## The program

- `app/client`: the mini app, which makes the PDF on the phone
- `app/server`: the bot, a Cloudflare Worker that keeps its data in a Durable Object
- `app/shared`: what both of them use
- `app/public`: the files that phones load. The build adds `app.js`.

## For developers

```sh
npm ci                                    # once
tests/all.sh devices                      # every check, on every size of screen (needs Google Chrome)
npx -p node@22 -p wrangler wrangler deploy   # puts it live
tools/bot/setup.sh <address>              # connects a new bot, once
```

Each script in `tools` says at its top what it makes and how to run it.
