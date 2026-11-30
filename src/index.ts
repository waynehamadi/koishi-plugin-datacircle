// A Koishi plugin on Datacircle's open API: find the best GTM APIs. The API needs no key: https://api.datacircle.dev/v1
// (its spec: https://api.datacircle.dev/v1/openapi.json). More at https://datacircle.dev

import { Context, Schema, h } from 'koishi'

export const name = 'datacircle'

/** ctx.http, which every Koishi app loads as its http plugin. */
export const inject = ['http']

/** The API's address. */
export const BASE_URL = 'https://api.datacircle.dev/v1'

/** This package's version, sent in each call's User-Agent. */
export const VERSION = '1.0.1'

export interface Config {
  limit: number
  endpoint: string
}

export const Config: Schema<Config> = Schema.object({
  limit: Schema.number().min(1).max(20).step(1).default(5)
    .description('How many lines a reply gives when the user asks for no number with -l.'),
  endpoint: Schema.string().role('link').default(BASE_URL)
    .description("The API's address. Change it only to call a copy of the API."),
})

export const usage = `Find the best GTM APIs. We benchmark all the GTM APIs and we put the results on our website.

Our website: https://datacircle.dev

The commands call Datacircle's open API, https://api.datacircle.dev/v1. You need no key and no account.

- datacircle.apis email: the GTM APIs with your words in the name
- datacircle.best email-finder: the best plans for one API
- datacircle.plans getprospect: the plans of a provider on every API. Add -a email-finder to see one API. Add -s price to list the cheapest plans first.
- datacircle.provider Bright Data: the rank of a provider on each API`

/** An answer of 4xx or a network fault: its words are the reply. */
export class DatacircleError extends Error {
  constructor(readonly status: number, message: string, readonly answer: Answer = {}) {
    super(message)
    this.name = 'DatacircleError'
  }
}

export type Answer = Record<string, any>

type Query = Record<string, string | number | undefined>

/** The API's rule for a slug: the name in lowercase letters and digits, the rest a hyphen. */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** A plan's price of 1,000 items in dollars, as a reply shows it. */
export function dollars(perThousand: unknown): string | undefined {
  if (typeof perThousand !== 'number') return undefined
  const shown = perThousand === 0 || perThousand >= 0.01
    ? perThousand.toFixed(2).replace(/\.00$/, '')
    : String(Number(perThousand.toPrecision(2)))
  return `$${shown} per 1,000`
}

/** A plan's name and the call of the provider's API the plan prices, as one provider's plans of one API differ by their call. */
function named(plan: Answer): string {
  return plan.call ? `${plan.plan} (${plan.call})` : String(plan.plan)
}

/** A plan's score and price, the parts the API gives. */
function worth(plan: Answer): string {
  const parts: string[] = []
  parts.push(typeof plan.score === 'number' ? `${plan.score}/100` : 'no score yet')
  const price = dollars(plan.perThousand)
  if (price) parts.push(price)
  return parts.join(', ')
}

/** A count as a reply shows it, like 4,556. */
const count = (n: unknown) => (typeof n === 'number' ? n.toLocaleString('en-US') : String(n))

function words(text: string): string[] {
  return text.toLowerCase().replace(/-/g, ' ').split(/\s+/).filter(Boolean)
}

export function apply(ctx: Context, config: Config) {
  const base = (config.endpoint || BASE_URL).replace(/\/+$/, '')
  const logger = ctx.logger('datacircle')

  /** Calls one path and gives its JSON. A 429 of a few seconds is waited for once. */
  async function get(path: string, query: Query = {}): Promise<any> {
    const params: Record<string, string> = {}
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params[key] = String(value)
    }
    for (let attempt = 0; ; attempt++) {
      let response: { status: number, statusText: string, headers: Headers, data: string }
      try {
        response = await ctx.http(base + path, {
          method: 'GET',
          params,
          headers: { Accept: 'application/json', 'User-Agent': `datacircle-koishi/${VERSION}` },
          responseType: 'text',
          validateStatus: () => true,
        })
      } catch (error) {
        logger.warn(error)
        throw new DatacircleError(0, `Datacircle's API did not answer: ${(error as Error).message}`)
      }
      if (response.status === 429) {
        const wait = Number.parseInt(response.headers.get('Retry-After') ?? '', 10) || 60
        if (attempt === 0 && wait <= 10) {
          await new Promise((resolve) => setTimeout(resolve, wait * 1000))
          continue
        }
        throw new DatacircleError(429, `Datacircle's API takes 60 calls a minute from one address. Try again in ${wait} ${wait === 1 ? 'second' : 'seconds'}.`)
      }
      let answer: any
      try {
        answer = JSON.parse(response.data)
      } catch {
        answer = undefined
      }
      if (response.status >= 400) {
        const message = typeof answer?.error === 'string' && answer.error ? answer.error : `${response.status} ${response.statusText}`.trim()
        throw new DatacircleError(response.status, message, answer ?? {})
      }
      if (answer === undefined) throw new DatacircleError(response.status, "Datacircle's API gave no JSON.")
      return answer
    }
  }

  /** The APIs whose name or slug holds the most of the words, the sheet's order within each. */
  async function findApis(text: string): Promise<{ apis: Answer[], all: number, matched: number }> {
    const apis: Answer[] = await get('/apis')
    const wanted = words(text)
    const found = apis
      .map((api, order) => {
        const named = `${api.api ?? ''} ${String(api.slug ?? '').replace(/-/g, ' ')}`.toLowerCase()
        return { api, order, matched: wanted.filter((word) => named.includes(word)).length }
      })
      .filter(({ matched }) => matched > 0 || wanted.length === 0)
      .sort((a, b) => b.matched - a.matched || a.order - b.order)
    return { apis: found.map(({ api }) => api), all: apis.length, matched: found[0]?.matched ?? 0 }
  }

  const reply = (lines: string[]) => h.text(lines.join('\n'))
  const fault = (error: unknown) => {
    if (error instanceof DatacircleError) return h.text(error.message)
    throw error
  }

  ctx.command('datacircle', 'Find the best GTM APIs on Datacircle')
    .usage('Datacircle benchmarks all the GTM APIs: https://datacircle.dev')

  ctx.command('datacircle.apis [words:text]', 'List the GTM APIs on Datacircle')
    .option('limit', '-l <n:posint> How many APIs to give')
    .usage('Give words to see the APIs whose name holds them, like: datacircle.apis email')
    .example('datacircle.apis linkedin profile')
    .action(async ({ options = {} }, text = '') => {
      try {
        const { apis, all, matched } = await findApis(text)
        const wanted = words(text)
        if (wanted.length > 0 && matched === 0) {
          return reply([`No API's name holds "${text}". To see a provider: datacircle.provider ${text}`])
        }
        const shown = apis.slice(0, options.limit ?? config.limit)
        const lines = [wanted.length > 0
          ? `${count(apis.length)} of the ${count(all)} GTM APIs on Datacircle match "${text}":`
          : `${count(all)} GTM APIs on Datacircle. The first ${shown.length}:`]
        for (const api of shown) {
          const best = api.best ? `. Best: ${api.best.provider}, ${api.best.plan}, ${worth(api.best)}` : ''
          lines.push(`${api.api} (${api.slug}): ${count(api.plans)} plans from ${count(api.providers)} providers${best}`)
        }
        if (shown.length > 0) lines.push(`Who is best for one, like: datacircle.best ${shown[0].slug}`)
        return reply(lines)
      } catch (error) {
        return fault(error)
      }
    })

  ctx.command('datacircle.best <api:text>', 'See who is best for a GTM API')
    .option('limit', '-l <n:posint> How many plans to give, 50 at most')
    .usage("Give the API's slug or name, like email-finder. datacircle.apis gives each API's slug.")
    .example('datacircle.best email-finder')
    .action(async ({ options = {} }, text) => {
      if (!text?.trim()) return reply(["Give an API's slug, like: datacircle.best email-finder"])
      const limit = Math.min(options.limit ?? config.limit, 50)
      try {
        let answer: Answer
        try {
          answer = await get(`/apis/${slugify(text)}/best`, { limit })
        } catch (error) {
          if (!(error instanceof DatacircleError && error.status === 404)) throw error
          // A name or words in place of the slug, like Employee email or email finder: the API whose name holds them all.
          const { apis, matched } = await findApis(text)
          if (apis.length === 0 || matched < words(text).length) {
            return reply([`No API is named "${text}". datacircle.apis gives each API's slug. To see a provider: datacircle.provider ${text}`])
          }
          answer = await get(`/apis/${apis[0].slug}/best`, { limit })
        }
        const lines = [`Who is best for ${answer.api} (${answer.slug}), of ${count(answer.total)} plans:`]
        for (const plan of answer.plans ?? []) {
          lines.push(`${plan.rank ?? '-'}. ${plan.provider}, ${named(plan)}: ${worth(plan)}`)
        }
        lines.push(answer.bestPage ?? answer.sheetPage)
        return reply(lines)
      } catch (error) {
        return fault(error)
      }
    })

  ctx.command('datacircle.plans [words:text]', 'Search the plans of the GTM APIs on Datacircle')
    .option('api', '-a <api:string> Only the plans of this API, by its slug or name')
    .option('sort', '-s <sort:string> score (best first), provider (A to Z) or price (the cheapest first)')
    .option('limit', '-l <n:posint> How many plans to give, 50 at most')
    .usage("Give words of a provider's or plan's name. Options go before the words.")
    .example('datacircle.plans bright data')
    .example('datacircle.plans -a email-finder -s price')
    .action(async ({ options = {} }, text = '') => {
      const limit = Math.min(options.limit ?? config.limit, 50)
      try {
        const answer: Answer = await get('/plans', { api: options.api, query: text.trim(), sort: options.sort, limit })
        const plans: Answer[] = answer.plans ?? []
        if (plans.length === 0) {
          const where = options.api ? `of ${options.api}` : 'on Datacircle'
          return reply([text.trim() ? `No plan ${where} matches "${text}".` : `No plan ${where}.`])
        }
        const lines = [`${count(answer.total)} plans match. The first ${plans.length}:`]
        for (const plan of plans) {
          const rank = typeof plan.rank === 'number' ? ` #${plan.rank}` : ''
          lines.push(`${plan.provider}, ${named(plan)}, on ${plan.api}${rank}: ${worth(plan)}`)
        }
        lines.push('https://datacircle.dev')
        return reply(lines)
      } catch (error) {
        return fault(error)
      }
    })

  ctx.command('datacircle.provider <name:text>', 'See where a provider ranks on each GTM API')
    .option('limit', '-l <n:posint> How many APIs to give')
    .usage("Give the provider's name or slug, like Bright Data or bright-data.")
    .example('datacircle.provider Bright Data')
    .action(async ({ options = {} }, text) => {
      if (!text?.trim()) return reply(["Give a provider's name, like: datacircle.provider Bright Data"])
      try {
        let answer: Answer
        try {
          answer = await get(`/providers/${slugify(text)}`)
        } catch (error) {
          if (!(error instanceof DatacircleError && error.status === 404)) throw error
          // A name whose slug is not the provider's, like a part of it: the provider of the best plan whose provider's name holds it.
          const found: Answer = await get('/plans', { query: text.trim(), limit: 50 })
          const wanted = words(text)
          const provider = (found.plans ?? [])
            .map((plan: Answer) => String(plan.provider ?? ''))
            .find((named: string) => wanted.every((word) => named.toLowerCase().includes(word)))
          if (!provider) return reply([`No provider on Datacircle is named "${text}".`])
          answer = await get(`/providers/${slugify(provider)}`)
        }
        const apis: Answer[] = answer.apis ?? []
        const rank = (api: Answer) => (typeof api.rank === 'number' ? api.rank : Infinity)
        apis.sort((a, b) => rank(a) - rank(b))
        const ranked = apis.filter((api) => typeof api.rank === 'number').length
        const shown = apis.slice(0, options.limit ?? config.limit)
        const lines = [`${answer.provider} has plans on ${apis.length} GTM APIs, a rank on ${ranked} of them. Its best ranks:`]
        for (const api of shown) {
          const plans: Answer[] = api.plans ?? []
          const best = plans.filter((plan) => typeof plan.rank === 'number').sort((a, b) => a.rank - b.rank)[0] ?? plans[0]
          const where = typeof api.rank === 'number' ? `#${api.rank} on ${api.api}` : `On ${api.api}, no rank yet`
          lines.push(best ? `${where}: ${named(best)}, ${worth(best)}` : where)
        }
        lines.push(`Its plans: datacircle.plans ${answer.provider}`)
        return reply(lines)
      } catch (error) {
        return fault(error)
      }
    })
}
