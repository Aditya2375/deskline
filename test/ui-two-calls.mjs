import puppeteer from 'puppeteer-core'
const BASE = 'http://localhost:8787'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000 })
const logs = []
page.on('pageerror', e => logs.push('pageerror: ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 })
await new Promise(r => setTimeout(r, 3500))
await page.click('#replay')
await new Promise(r => setTimeout(r, 45000))
const out = await page.evaluate(() => ({
  turns: [...document.querySelectorAll('.turn')].map(t => t.className.replace('turn ', '') + ': ' + t.textContent.replace(/^(Caller|Deskline)/, '').slice(0, 160)),
  divider: [...document.querySelectorAll('.divider')].map(d => d.textContent),
  board: [...document.querySelectorAll('.job')].map(j => j.innerText.replace(/\n/g, ' | ')),
  lat: ['asr', 'ret', 'ttft', 'total'].map(k => k + '=' + document.getElementById('l-' + k).textContent)
}))
await page.screenshot({ path: '/tmp/ui-two-calls.png' })
console.log(JSON.stringify({ out, logs }, null, 1))
await browser.close()
