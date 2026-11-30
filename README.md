# Datacircle plugin for Koishi

Find the best GTM APIs. We benchmark all the GTM APIs and we put the results on our website.

Our website: https://datacircle.dev

This [Koishi](https://koishi.chat) plugin gives your bot four commands that call Datacircle's open API, https://api.datacircle.dev/v1. You need no key and no account.

| Command | What the command gives | Call |
| --- | --- | --- |
| `datacircle.apis [words]` | The GTM APIs on Datacircle, or the APIs whose name holds your words. Each API comes with its slug and best plan | `GET /apis` |
| `datacircle.best <api>` | Who is best for one API: its plans by score out of 100, best first, each with its price per 1,000 | `GET /apis/{slug}/best` |
| `datacircle.plans [words]` | The plans whose provider's or plan's name holds your words, on every API or on one API | `GET /plans` |
| `datacircle.provider <name>` | Where a provider ranks on each API, its best ranks first | `GET /providers/{slug}` |

## Install

In your Koishi console, open the **Market** page, search for `datacircle` and install the plugin. Then enable it on the **Plugins** page.

Or run this in your Koishi app's folder:

```bash
npm install @datacircle/koishi-plugin-datacircle
```

The plugin works with Koishi 4.18 and later. It uses Koishi's `http` service, which every Koishi app has.

## Use it

Send a command to your bot on any chat platform it runs on:

```text
datacircle.best email-finder
```

The bot answers:

```text
Who is best for Employee email (email-finder), of 5,456 plans:
1. GetProspect, Growth 50k: 84.1/100, $7.98 per 1,000
2. GetProspect, Growth 20k: 82.2/100, $9.95 per 1,000
3. WizLeads, Cartel: 78.2/100, $4.49 per 1,000
4. DataForB2B, Growth: 78.1/100, $0.10 per 1,000
5. WizLeads, Kingpin: 78.1/100, $4.99 per 1,000
https://datacircle.dev/best-email-finder-api
```

More examples:

- `datacircle.apis linkedin` lists the APIs whose name holds "linkedin".
- `datacircle.best Employee email` works too. The plugin finds the API by its name.
- `datacircle.plans -a email-finder -s price bright data` gives Bright Data's plans on one API, the cheapest first. Put the options before the words.
- `datacircle.provider Bright Data` gives Bright Data's best ranks.

Each command takes `-l <n>` for how many lines to give. `datacircle -h` shows every command.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `limit` | `5` | How many lines a reply gives when the user sends no `-l` |
| `endpoint` | `https://api.datacircle.dev/v1` | The API's address |

## Network

Each command makes one or two HTTPS GET requests to https://api.datacircle.dev/v1 through Koishi's `http` service, so your proxy settings apply. A request holds only the command's own words: no user ID and nothing else from your chats. The API takes up to 60 calls a minute from one IP address. When the API asks the plugin to wait a few seconds, the plugin waits once. When the wait is longer, the bot says when to try again. The plugin stores nothing.

## Links

- Datacircle: https://datacircle.dev
- The API: https://datacircle.dev/api
- The API's spec: https://api.datacircle.dev/v1/openapi.json
- What each field means: https://datacircle.dev/fields

MIT license.
