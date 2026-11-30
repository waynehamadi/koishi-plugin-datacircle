// Runs each command through a Koishi app's mock client on a stub of the API, and checks the replies.
// node tests/stub.cjs [the plugin's module, ../lib when left out]

const http = require('node:http')
const assert = require('node:assert/strict')
const { Context } = require('koishi')
const mock = require('@koishijs/plugin-mock').default
const HTTP = require('@koishijs/plugin-http')

const plugin = require(process.argv[2] || '../lib')

const plan = (rank, provider, name, score, perThousand, api = 'Employee email') =>
  ({ api, rank, provider, plan: name, score, perThousand, page: `https://datacircle.dev/p/${rank}`, terms: 'long' })

const APIS = [
  { api: 'Employee profile', slug: 'linkedin-profile', plans: 4556, providers: 425, best: plan(1, 'Reverse Contact', 'Plus', 76.9, 0.1497) },
  { api: 'Employee email', slug: 'email-finder', plans: 5456, providers: 300, best: plan(1, 'GetProspect', 'Growth 50k', 84.1, 7.98) },
  { api: 'Email validation', slug: 'email-verification', plans: 900, providers: 80, best: null },
]

const seen = []
let busy = 0

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  seen.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), agent: req.headers['user-agent'] })
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
    res.end(JSON.stringify(body))
  }
  const path = url.pathname.replace(/^\/v1/, '')
  if (path === '/apis') {
    if (busy > 0) {
      busy--
      return send(429, { error: 'too many calls' }, { 'Retry-After': '1' })
    }
    return send(200, APIS)
  }
  if (path === '/apis/email-finder/best') {
    const plans = [{ ...plan(1, 'GetProspect', 'Growth 50k', 84.1, 7.98), call: 'Email Finder' }, plan(2, 'A&B <Data>', 'Pro', 80, 0.0045), plan(3, 'Zero', 'Free', null, 0)]
    return send(200, { api: 'Employee email', slug: 'email-finder', bestPage: 'https://datacircle.dev/best-email-finder-api', total: 5456, plans: plans.slice(0, Number(url.searchParams.get('limit') || 10)) })
  }
  if (path.startsWith('/apis/')) return send(404, { error: `no API has the slug ${path.split('/')[2]}`, slugs: APIS.map((a) => a.slug) })
  if (path === '/plans') {
    if (url.searchParams.get('sort') && !['score', 'provider', 'price'].includes(url.searchParams.get('sort'))) {
      return send(400, { error: 'sort must be one of: score, provider, price' })
    }
    const query = (url.searchParams.get('query') || '').toLowerCase()
    const all = [plan(322, 'Bright Data', 'Pay as you go', 41.2, 1.5, 'Employee profile'), plan(null, 'Bright Data', 'Free Tier', null, 0, 'Employee search'), plan(5, 'Growth Labs', 'Growth', 70, 2)]
    const found = all.filter((p) => `${p.provider} ${p.plan}`.toLowerCase().includes(query))
    return send(200, { total: found.length, offset: 0, plans: found.slice(0, Number(url.searchParams.get('limit') || 10)) })
  }
  if (path === '/providers/bright-data') {
    return send(200, {
      provider: 'Bright Data', slug: 'bright-data', website: 'https://brightdata.com', apis: [
        { api: 'Employee search', slug: 'linkedin-people-search', rank: null, plans: [plan(null, 'Bright Data', 'Free Tier', null, 0)] },
        { api: 'Employee profile', slug: 'linkedin-profile', rank: 86, plans: [plan(322, 'Bright Data', 'Pay as you go', 41.2, 1.5), plan(367, 'Bright Data', 'Scale', 38.6, 1.2995)] },
        { api: 'Bilibili video', slug: 'bilibili-video', rank: 3, plans: [plan(7, 'Bright Data', 'Pay as you go', 70.5, 1.5)] },
      ],
    })
  }
  if (path.startsWith('/providers/')) return send(404, { error: `no provider has the slug ${path.split('/')[2]}` })
  send(404, { error: 'no such path' })
})

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const endpoint = `http://127.0.0.1:${server.address().port}/v1`

  const app = new Context()
  app.plugin(mock)
  app.plugin(HTTP.default ?? HTTP)
  app.plugin(plugin, { endpoint, limit: 5 })
  const client = app.mock.client('123')
  await app.start()

  const ask = async (message) => {
    const replies = await client.receive(message)
    console.log(`> ${message}\n${replies.join('\n---\n')}\n`)
    return replies.join('\n')
  }

  let out = await ask('datacircle.apis')
  assert.match(out, /^3 GTM APIs on Datacircle\. The first 3:/)
  assert.match(out, /Employee profile \(linkedin-profile\): 4,556 plans from 425 providers\. Best: Reverse Contact, Plus, 76\.9\/100, \$0\.15 per 1,000/)
  assert.match(out, /Email validation \(email-verification\): 900 plans from 80 providers\nWho is best for one, like: datacircle\.best linkedin-profile$/)

  out = await ask('datacircle.apis email')
  assert.match(out, /^2 of the 3 GTM APIs on Datacircle match "email":\nEmployee email/)

  out = await ask('datacircle apis -l 1')
  assert.match(out, /The first 1:\nEmployee profile/)

  out = await ask('datacircle.apis brightdata')
  assert.match(out, /No API's name holds "brightdata"\. To see a provider: datacircle\.provider brightdata/)

  out = await ask('datacircle.best email-finder')
  assert.match(out, /^Who is best for Employee email \(email-finder\), of 5,456 plans:\n1\. GetProspect, Growth 50k \(Email Finder\): 84\.1\/100, \$7\.98 per 1,000\n2\. A&B <Data>, Pro: 80\/100, \$0\.0045 per 1,000\n3\. Zero, Free: no score yet, \$0 per 1,000\nhttps:\/\/datacircle\.dev\/best-email-finder-api$/)
  assert.equal(seen.at(-1).query.limit, '5')

  out = await ask('datacircle.best Employee email')
  assert.match(out, /^Who is best for Employee email \(email-finder\)/)

  out = await ask('datacircle.best -l 2 email finder')
  assert.match(out, /\n2\. A&B <Data>, Pro: 80\/100, \$0\.0045 per 1,000\nhttps/)
  assert.equal(seen.at(-1).query.limit, '2')

  out = await ask('datacircle.best bright data')
  assert.match(out, /^No API is named "bright data"\. datacircle\.apis gives each API's slug\. To see a provider: datacircle\.provider bright data$/)

  out = await ask('datacircle.plans bright data')
  assert.match(out, /^2 plans match\. The first 2:\nBright Data, Pay as you go, on Employee profile #322: 41\.2\/100, \$1\.50 per 1,000\nBright Data, Free Tier, on Employee search: no score yet, \$0 per 1,000\nhttps:\/\/datacircle\.dev$/)
  assert.deepEqual(seen.at(-1).query, { query: 'bright data', limit: '5' })

  out = await ask('datacircle.plans -a email-finder -s price -l 3')
  assert.deepEqual(seen.at(-1).query, { api: 'email-finder', sort: 'price', limit: '3' })

  out = await ask('datacircle.plans -s cheapest')
  assert.equal(out, 'sort must be one of: score, provider, price')

  out = await ask('datacircle.plans nobody')
  assert.equal(out, 'No plan on Datacircle matches "nobody".')

  out = await ask('datacircle.plans -a email-finder nobody')
  assert.equal(out, 'No plan of email-finder matches "nobody".')

  out = await ask('datacircle.provider Bright Data')
  assert.match(out, /^Bright Data has plans on 3 GTM APIs, a rank on 2 of them\. Its best ranks:\n#3 on Bilibili video: Pay as you go, 70\.5\/100, \$1\.50 per 1,000\n#86 on Employee profile: Pay as you go, 41\.2\/100, \$1\.50 per 1,000\nOn Employee search, no rank yet: Free Tier, no score yet, \$0 per 1,000\nIts plans: datacircle\.plans Bright Data$/)

  out = await ask('datacircle.provider bright')
  assert.match(out, /^Bright Data has plans on 3 GTM APIs/)

  out = await ask('datacircle.provider tier')
  assert.equal(out, 'No provider on Datacircle is named "tier".')

  busy = 1
  out = await ask('datacircle.apis')
  assert.match(out, /^3 GTM APIs on Datacircle/)

  busy = 2
  out = await ask('datacircle.apis')
  assert.equal(out, "Datacircle's API takes 60 calls a minute from one address. Try again in 1 second.")
  busy = 0

  assert.ok(seen.every((call) => call.agent === `datacircle-koishi/${plugin.VERSION}`), 'User-Agent')

  await app.stop()
  server.close()
  console.log('stub: every command answered as expected')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
