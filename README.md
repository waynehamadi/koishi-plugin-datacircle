# Datacircle plugin for Koishi

Find the best GTM APIs. We benchmark all the GTM APIs and we put the results on our website.

Our website: https://datacircle.dev

This [Koishi](https://koishi.chat) plugin gives your bot four commands. The commands call Datacircle's open API, https://api.datacircle.dev/v1. You need no key and no account.

| Command | Gives | Call |
| --- | --- | --- |
| `datacircle.apis [words]` | The GTM APIs on Datacircle, or the APIs with your words in the name. Each API comes with a slug and the best plan | `GET /apis` |
| `datacircle.best <api>` | The best plans for one API, by score out of 100. Each plan shows a price per 1,000 and the call of the provider's API | `GET /apis/{slug}/best` |
| `datacircle.plans [words]` | Plans with your words in the plan name or provider name. Search one API or every API | `GET /plans` |
| `datacircle.provider <name>` | The provider's rank on each API, the best rank first | `GET /providers/{slug}` |

## Install

In your Koishi console, open the **Market** page and search for `datacircle`. Install the plugin. Then turn the plugin on in the **Plugins** page.

Or run this in the folder of your Koishi app:

```bash
npm install @datacircle/koishi-plugin-datacircle
```

The plugin works with Koishi 4.18 and later. The plugin uses Koishi's `http` service. Every Koishi app has the `http` service.

## Use

Send a command to your bot in your chat app:

```text
datacircle.best email-finder
```

The bot answers:

```text
Who is best for Employee email (email-finder), of 5,456 plans:
1. GetProspect, Growth 50k (Email Finder): 84.1/100, $7.98 per 1,000
2. GetProspect, Growth 20k (Email Finder): 82.2/100, $9.95 per 1,000
3. WizLeads, Cartel (Find Work Email): 78.2/100, $4.49 per 1,000
4. DataForB2B, Growth (Enrich Profile, work email): 78.1/100, $0.10 per 1,000
5. WizLeads, Kingpin (Find Work Email): 78.1/100, $4.99 per 1,000
https://datacircle.dev/best-email-finder-api
```

More examples:

- `datacircle.apis linkedin` lists the APIs with "linkedin" in the name.
- `datacircle.best Employee email` gives the same answer as `datacircle.best email-finder`. The plugin finds the API by name.
- `datacircle.plans -a email-finder -s price getprospect` gives the GetProspect plans on the email-finder API, cheapest first. Put the options before the provider name.
- `datacircle.provider Bright Data` gives the rank of Bright Data on each API.

Add `-l <n>` to any command to get n lines. `datacircle -h` shows every command.

## Settings

| Setting | Default | Use |
| --- | --- | --- |
| `limit` | `5` | Lines per reply without `-l` |
| `endpoint` | `https://api.datacircle.dev/v1` | The address of the API |

## Network

Each command makes one or two HTTPS GET requests to https://api.datacircle.dev/v1 through Koishi's `http` service. Your proxy settings apply to these requests. A request holds the words of the command and nothing more. No user ID and nothing else from your chats goes in a request. The API takes up to 60 calls a minute from one IP address. The API can ask the plugin to wait. For a wait of a few seconds, the plugin waits and tries once more. For a longer wait, the plugin tells the user the number of seconds to wait. The plugin stores nothing.

## Links

- Datacircle: https://datacircle.dev
- The API: https://datacircle.dev/api
- The spec of the API: https://api.datacircle.dev/v1/openapi.json
- The meaning of each field: https://datacircle.dev/fields

MIT license.
