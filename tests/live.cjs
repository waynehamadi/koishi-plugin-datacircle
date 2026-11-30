// Runs each command through a Koishi app's mock client on the live API, https://api.datacircle.dev/v1, and checks the replies.
// node tests/live.cjs [the plugin's module, ../lib when left out]

const assert = require('node:assert/strict')
const { Context } = require('koishi')
const mock = require('@koishijs/plugin-mock').default
const HTTP = require('@koishijs/plugin-http')

const plugin = require(process.argv[2] || '../lib')

async function main() {
  const app = new Context()
  app.plugin(mock)
  app.plugin(HTTP.default ?? HTTP)
  app.plugin(plugin)
  const client = app.mock.client('123')
  await app.start()

  const ask = async (message) => {
    const replies = await client.receive(message)
    console.log(`> ${message}\n${replies.join('\n---\n')}\n`)
    return replies.join('\n')
  }

  let out = await ask('datacircle.apis')
  assert.match(out, /^\d[\d,]* GTM APIs on Datacircle\. The first 5:\n.+ \([a-z0-9-]+\): [\d,]+ plans from [\d,]+ providers/)

  out = await ask('datacircle.apis email')
  assert.match(out, /match "email":\n.*email/i)

  out = await ask('datacircle.best email-finder')
  assert.match(out, /^Who is best for .+ \(email-finder\), of [\d,]+ plans:\n1\. .+: [\d.]+\/100(, \$[\d.]+ per 1,000)?\n2\. /)
  assert.match(out, /\nhttps:\/\/datacircle\.dev\/best-email-finder-api$/)

  out = await ask('datacircle.best linkedin profile')
  assert.match(out, /^Who is best for .+ \(linkedin-profile\)/)

  out = await ask('datacircle.plans bright data')
  assert.match(out, /^[\d,]+ plans match\. The first 5:\nBright Data, /)

  out = await ask('datacircle.plans -a email-finder -s price -l 3')
  assert.match(out, /^[\d,]+ plans match\. The first 3:\n/)

  out = await ask('datacircle.provider Bright Data')
  assert.match(out, /^Bright Data has plans on \d+ GTM APIs, a rank on \d+ of them\. Its best ranks:\n#\d+ on /)

  out = await ask('datacircle.provider nobody-at-all')
  assert.equal(out, 'No provider on Datacircle is named "nobody-at-all".')

  await app.stop()
  console.log('live: every command answered as expected')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
