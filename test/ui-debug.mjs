import puppeteer from 'puppeteer-core'
const BASE = 'http://localhost:8787'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] })
const page = await browser.newPage()
const logs = []
page.on('console', m => logs.push(m.type() + ': ' + m.text()))
page.on('pageerror', e => logs.push('pageerror: ' + e.message))
page.on('requestfailed', r => logs.push('reqfail: ' + r.url() + ' ' + r.failure()?.errorText))
await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 })
await page.type('#typed', 'AC service chahiye kal shaam, pincode 560038')
await page.click('#send')
await new Promise(r => setTimeout(r, 15000))
const dump = await page.evaluate(() => ({
  turns: [...document.querySelectorAll('.turn')].map(t => t.className + ' :: ' + t.textContent.slice(0, 120)),
  chips: [...document.querySelectorAll('.chip')].map(c => c.textContent),
  typed: document.getElementById('typed').value,
  ttft: document.getElementById('l-ttft').textContent
}))
console.log(JSON.stringify({ dump, logs }, null, 1))
await browser.close()
