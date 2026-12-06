#!/usr/bin/env node
// Inspect INTENTRA's live DOM after the demo's first actions. Reports real
// node attributes so the demo script matches the redesigned UI.
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { createRequire } from 'node:module'
const require = createRequire('/Users/ikhaisoshuare/.config/opencode/skills/record-verified-demo/package.json')
const { chromium } = require('playwright')
function cc() {
  const e = chromium.executablePath()
  if (fs.existsSync(e)) return e
  const c = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright')
  if (!fs.existsSync(c)) return null
  for (const d of fs.readdirSync(c).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1])) {
    const p = path.join(c, d, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing')
    if (fs.existsSync(p)) return p
  }
  return null
}
const b = await chromium.launch({ executablePath: cc() })
const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
await p.goto('http://127.0.0.1:5180/', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(800)
for (const id of ['#act-reset','#act-grantRoot','#act-delegateAB','#act-spendBeforeAccept','#act-acceptAB','#act-delegateBC','#act-acceptBC','#act-attackA','#act-attackB','#act-spendA','#act-revokeRoot','#act-attackAfterRevoke','#tree','#result']) {
  console.log(id, await p.locator(id).count())
}
await p.click('#act-reset'); await p.waitForTimeout(800)
await p.click('#act-grantRoot'); await p.waitForTimeout(800)
await p.click('#act-delegateAB'); await p.waitForTimeout(1000)
console.log('--- tree text ---')
console.log((await p.locator('#tree').innerText()).slice(0, 1200))
console.log('--- tree html ---')
console.log((await p.locator('#tree').innerHTML()).slice(0, 2000))
console.log('--- errors ---', errs.slice(0, 5))
await b.close()
