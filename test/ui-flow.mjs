import puppeteer from 'puppeteer-core'
const BASE = 'http://localhost:8787'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000 })
const logs = []
page.on('pageerror', e => logs.push('pageerror: ' + e.message))

async function say (text) {
  await page.type('#typed', text)
  await page.click('#send')
  await new Promise(r => setTimeout(r, 9000))
}

await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 })
await new Promise(r => setTimeout(r, 4000))
await say('Hi, mera AC kal se cooling nahi kar raha. Indiranagar, pincode 560038.')
await say('Haan kal shaam 6 baje theek hai, book kar do. Naam Aditya, 12th Main Indiranagar.')
await say('Haan, confirm hai. Book kar do aur technician ka naam bata do.')
await new Promise(r => setTimeout(r, 3000))
const out = await page.evaluate(() => ({
  turns: [...document.querySelectorAll('.turn')].map(t => t.className.replace('turn ', '') + ': ' + t.textContent.replace(/^(Caller|Deskline)/, '').slice(0, 200)),
  chips: [...document.querySelectorAll('.chip')].map(c => c.textContent),
  board: [...document.querySelectorAll('.job')].map(j => j.innerText.replace(/\n/g, ' | ')),
  lat: ['asr', 'ret', 'ttft', 'total'].map(k => k + '=' + document.getElementById('l-' + k).textContent)
}))
await page.screenshot({ path: '/tmp/ui-flow.png' })
console.log(JSON.stringify({ out, logs }, null, 1))
await browser.close()
