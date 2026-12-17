/**
 * Drives the real app through the acceptance checklist.
 * Usage: node scripts/e2e.mjs [path to a packaged .exe]
 */
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import electronPath from 'electron'
import XLSX from 'xlsx'
import { _electron } from 'playwright-core'

const exe = process.argv[2]
const data = mkdtempSync(join(tmpdir(), 'pos-e2e-'))
const shots = resolve('.tmp/shots'); mkdirSync(shots, { recursive: true })
const pdfs = resolve('.tmp/slips'); mkdirSync(pdfs, { recursive: true })
let app, page
const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
const until = async (fn) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 100)) } throw new Error('timed out') }
const step = (m) => console.log('✔', m)

async function launch() {
  app = await _electron.launch({ executablePath: exe ?? electronPath, args: [...(exe ? [] : ['.']), `--user-data-dir=${data}`, '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'], env: { ...process.env, POS_PRINT_TO_PDF: pdfs } })
  page = await app.firstWindow()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => { console.error('PAGE ERROR', e); process.exitCode = 1 })
  page.on('console', (m) => { if (m.type() === 'error' && !/example\.com|Content Security Policy/.test(m.text())) { console.error('CONSOLE', m.text()); process.exitCode = 1 } })
  await page.waitForSelector('h1')
}
const shot = (n) => page.screenshot({ path: join(shots, `${n}.png`) })
const keys = async (...k) => { for (const x of k) await page.keyboard.press(x) }
const text = (s) => page.getByText(s, { exact: false }).first()
const api = (c, i) => page.evaluate(([c, i]) => window.pos.invoke(c, i), [c, i])
const must = async (c, i) => { const r = await api(c, i); assert.ok(r.ok, `${c}: ${JSON.stringify(r)}`); return r.data }
const nav = (hash) => page.evaluate((h) => { location.hash = h }, hash)
const login = async (name, pin) => { await page.getByRole('button', { name }).click(); await keys(...pin, 'Enter'); await page.waitForSelector('nav') }
const logout = async () => { await page.getByRole('button', { name: /log out/i }).click(); await page.waitForSelector('text=Who is using') }
const resize = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows()[0]; x.unmaximize(); x.setContentSize(w, h) }, [w, h])

try {
  // ---- first run
  await launch(); await resize(1366, 700)
  await shot('01-setup')
  await page.getByLabel('Shop name').fill('Dollar Store Islamabad')
  await page.getByLabel('Address').fill('Shop 12, G-9 Markaz, Islamabad')
  await page.getByLabel('Phone').fill('0300-1234567')
  await keys('Enter')
  await page.getByLabel('Your name').fill('Sana'); await page.getByLabel('Username').fill('sana')
  await page.getByLabel('PIN (4–6 digits)').fill('9876'); await page.getByLabel('Repeat PIN').fill('9876'); await keys('Enter')
  await text('These become the buttons').waitFor(); await shot('02-setup-tiers')
  await page.getByRole('button', { name: 'Open the store' }).click()
  await text("Today's net sales").waitFor()
  step('first-run wizard')

  // ---- owner prepares the shop
  const tiers = await must('tiers.list', { all: true })
  assert.deepEqual(tiers.map((t) => t.price), [100, 150, 199, 250, 299, 399, 499])
  await must('stock.purchase', { supplierId: null, purchaseDate: new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), notes: '', items: tiers.map((t) => ({ tierId: t.id, qty: 100, cost: Math.round(t.price * 0.6) })) })
  await must('users.save', { name: 'Ali', username: 'ali', role: 'cashier', is_active: true, pin: '1111' })
  await logout(); await shot('03-login')

  // ---- cashier: keyboard only
  await login('Ali Cashier', '1111')
  await page.getByLabel('Opening cash').fill('2000'); await shot('04-open-shift'); await keys('Enter')
  await text('Tap a price').waitFor()
  const t0 = Date.now()
  await keys('1', '1', '3', '7', 'F2'); await page.keyboard.type('1000'); await page.waitForSelector('[data-testid=change]')
  assert.equal(await page.textContent('[data-testid=change]'), 'Rs 102') // 1000 − (200 + 199 + 499)
  await shot('05-cash'); await keys('Enter')
  await text('Sale saved — Invoice #').waitFor()
  const ms = Date.now() - t0
  assert.ok(ms < 10_000)
  step(`3-tier cash bill with receipt, keyboard only: ${ms} ms`)
  await shot('06-after-sale')
  const lag = await page.evaluate(async () => {
    const worst = []
    for (let i = 0; i < 30; i++) {
      const s = performance.now()
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2' }))
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r)))
      worst.push(performance.now() - s)
    }
    return Math.max(...worst)
  })
  assert.ok(lag < 50, `adding an item took ${lag} ms`)
  assert.equal(await page.textContent('[data-testid=total]'), 'Rs 4,500')
  step(`adding an item, worst of 30 including repaint: ${lag.toFixed(1)} ms`)
  await keys('*', '5'); assert.equal(await page.textContent('[data-testid=total]'), 'Rs 750'); await keys('Enter')
  await page.getByRole('button', { name: 'Toys' }).click(); await keys('4', '+'); await page.keyboard.type('75'); await keys('Enter')
  assert.equal(await page.textContent('[data-testid=total]'), 'Rs 1,075')
  await shot('07-cart')
  await keys('Delete'); assert.equal(await page.textContent('[data-testid=total]'), 'Rs 1,000')
  await keys('F8'); await page.keyboard.type('100'); await keys('Enter')
  await text('Ask the owner').waitFor(); await keys('1', '1', '1', '1', 'Enter'); await text('Wrong PIN').waitFor(); await shot('08-owner-pin')
  await keys('9', '8', '7', '6', 'Enter'); await page.waitForFunction(() => document.querySelector('[data-testid=total]')?.textContent === 'Rs 900')
  step('discount refused with the cashier PIN, accepted with the owner PIN')
  await keys('F6'); await text('Bill held').waitFor(); await keys('F7'); await page.getByRole('dialog').waitFor(); await shot('09-held'); await keys('Enter'); await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.querySelector('[data-testid=total]')?.textContent === 'Rs 900')
  await keys('F5'); await page.keyboard.type('400'); await shot('10-split'); await keys('Enter')
  await page.waitForFunction(() => document.querySelector('[data-testid=total]')?.textContent === 'Rs 0')
  await keys('1', 'Escape'); await text('Remove everything').waitFor(); await keys('Enter')
  await page.waitForFunction(() => document.querySelector('[data-testid=total]')?.textContent === 'Rs 0')
  await keys('F1'); await text('Keyboard shortcuts').waitFor(); await shot('11-help'); await keys('Escape')
  step('hold, recall, split payment, clear and help by keyboard')

  // ---- permissions over raw IPC, from the cashier's own page
  for (const c of ['reports.summary', 'reports.dashboard', 'stock.adjust', 'stock.purchase', 'settings.save', 'users.list', 'backup.restore', 'audit.list', 'sales.void', 'tiers.save'])
    assert.equal((await api(c, {})).error?.key, 'err.forbidden', c)
  await nav('#/reports'); await page.waitForTimeout(200); assert.match(page.url(), /#\/sale$/)
  step('cashier refused at the IPC level and by the router')
  assert.equal(await page.evaluate(() => fetch('https://example.com').then(() => 'reached', () => 'blocked')), 'blocked')
  assert.equal(await page.evaluate(() => typeof window.require + typeof window.process), 'undefinedundefined')
  step('no network access, no Node in the page')

  // ---- power cut: kill the process right after a sale is confirmed
  await keys('5', 'F4', 'Enter'); await text('Sale saved').waitFor()
  const before = (await must('sales.list', { from: '2020-01-01', to: '2099-01-01', search: '', status: 'all', offset: 0 })).total
  // app.process() is only a cmd.exe wrapper on Windows; kill Electron itself.
  const pid = await app.evaluate(() => process.pid)
  process.kill(pid, 'SIGKILL'); await until(() => !alive(pid))
  await launch(); await resize(1366, 700); await login('Ali Cashier', '1111')
  assert.equal((await must('sales.list', { from: '2020-01-01', to: '2099-01-01', search: '', status: 'all', offset: 0 })).total, before)
  assert.equal(before, 3)
  step(`killed without warning: all ${before} sales still there, shift still open`)

  // ---- return through the screen
  await nav('#/returns'); await text("Today's bills").waitFor(); await page.getByRole('button', { name: 'View' }).last().click()
  await page.getByRole('button', { name: 'One more' }).first().click(); await page.getByLabel('Reason').fill('Broken'); await text('Refund Rs 100').waitFor(); await shot('12-return')
  await page.getByRole('button', { name: 'Refund Rs 100' }).click(); await keys('9', '8', '7', '6', 'Enter'); await text('Return saved').waitFor()
  step('return with owner PIN')

  // ---- close shift: 2000 + 898 + 500 − 100 = 3298
  await nav('#/shift'); await page.getByRole('button', { name: 'Close shift' }).click(); await page.getByLabel('Cash counted').fill('3300'); await keys('Enter')
  await text('cannot be reopened').waitFor(); await keys('Enter'); await text('Excess Rs 2').waitFor(); await shot('13-shift-closed')
  assert.match(await page.getByRole('dialog').innerText(), /Expected cash\s+Rs 3,298/)
  step('shift close: expected Rs 3,298, counted 3,300, excess Rs 2')
  await keys('Enter'); await page.getByRole('dialog').waitFor({ state: 'hidden' }); await keys('Enter'); await page.waitForTimeout(300)
  assert.equal(await must('shift.current'), null, 'Enter after closing must not open a new shift')
  await nav('#/history'); await page.waitForTimeout(400); await shot('14-cashier-receipts')
  await logout(); await login('Sana', '9876')

  // ---- owner screens
  const pages = ['dashboard', 'history', 'stock', 'tiers', 'expenses', 'reports', 'users', 'backup', 'audit', 'settings']
  for (const p of pages) { await nav(`#/${p}`); await page.waitForTimeout(500); await shot(`20-${p}`) }
  for (const s of ['58', '80']) {
    await must('settings.save', { receipt_width_mm: Number(s) })
    await must('print.last', undefined).catch(() => undefined)
    const sale = (await must('sales.list', { from: '2020-01-01', to: '2099-01-01', search: '', status: 'all', offset: 0 })).rows[1]
    await must('print.sale', { saleId: sale.id }); await must('print.zreport', { from: sale.created_at.slice(0, 10), to: sale.created_at.slice(0, 10) })
  }
  assert.ok(readdirSync(pdfs).length >= 4); step('slips rendered at 58 and 80 mm')

  // ---- a broken printer must not cost a sale
  await app.evaluate(() => { delete process.env.POS_PRINT_TO_PDF })
  await must('settings.save', { printer_name: 'Unplugged printer' }); await page.reload(); await page.waitForSelector('nav')
  await nav('#/sale'); await page.getByLabel('Opening cash').fill('0'); await keys('Enter'); await text('Tap a price').waitFor()
  await keys('2', 'F2', 'Enter'); await text('printing failed').waitFor(); await shot('15-printer-failed')
  assert.equal((await must('sales.held')).length, 0)
  assert.equal((await must('reports.summary', { from: '2020-01-01', to: '2099-01-01' })).bills, 4)
  await must('settings.save', { printer_name: '' }); step('printer failure: sale saved, Reprint offered')

  // ---- Excel export, answering the save window from here
  const xlsx = join(data, 'report.xlsx')
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, xlsx)
  await nav('#/reports'); await page.getByRole('tab', { name: 'By price' }).click(); await page.getByRole('button', { name: 'Export to Excel' }).click(); await text('Excel file saved').waitFor()
  const sheet = XLSX.read(readFileSync(xlsx)); const cells = XLSX.utils.sheet_to_json(sheet.Sheets[sheet.SheetNames[0]], { header: 1 })
  assert.deepEqual(cells.at(-1).slice(0, 3), ['Total', 12, 2347]); step('Excel export opens and its total matches')

  // ---- auto-lock
  await must('settings.save', { auto_lock_minutes: 1 }); await page.reload(); await page.waitForSelector('nav')
  await text('Locked after no activity').waitFor({ timeout: 75_000 }); assert.equal((await api('reports.dashboard')).error.key, 'err.login')
  await keys('9', '8', '7', '6', 'Enter'); await page.waitForSelector('nav'); step('auto-lock after 1 minute, in the main process too')

  // ---- every page in Roman Urdu: nothing left undefined, nothing overflowing
  await must('settings.save', { language: 'ur' }); await page.reload(); await page.waitForSelector('nav')
  for (const p of ['dashboard', 'sale', 'shift', 'returns', ...pages.slice(1)]) {
    await nav(`#/${p}`); await page.waitForTimeout(300)
    const bad = await page.evaluate(() => ({ text: /undefined|NaN|\[object/.test(document.body.innerText), wide: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll('body *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).length }))
    assert.deepEqual(bad, { text: false, wide: false, small: 0 }, p)
  }
  await shot('30-urdu'); await must('settings.save', { language: 'en' })
  step('Roman Urdu on every page; no text under 16px')

  // ---- backup on close, then restore
  await app.close()
  const folder = join(data, 'backups')
  const file = readdirSync(folder).filter((f) => f.startsWith('pos-backup-')).sort().at(-1) // the first one is from opening the app
  assert.ok(file); step(`backup written on close: ${file}`)
  await launch(); await resize(1366, 700); await login('Sana', '9876')
  await must('expenses.add', { category: 'Other', amount: 777, notes: 'after backup', expenseDate: '2026-01-01', fromDrawer: false })
  const pid2 = await app.evaluate(() => process.pid)
  page.evaluate((p) => window.pos.invoke('backup.restore', { path: p, ownerPin: '9876' }), join(folder, file)).catch(() => undefined)
  await until(() => !alive(pid2))
  // The app has restarted itself outside the test tool: stop that copy (and only it), then open the data again.
  const ours = () => execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -ne 'powershell.exe' -and $_.Name -ne 'cmd.exe' -and $_.CommandLine -like '*${data.split('\\').pop()}*' -and $_.CommandLine -notlike '*--type=*' } | ForEach-Object { $_.ProcessId }"`).toString().trim().split(/\s+/).filter(Boolean).map(Number)
  await until(() => ours().length === 1); step('restore accepted, app restarted itself')
  const again = ours()[0]; process.kill(again, 'SIGKILL'); await until(() => !alive(again))
  await launch(); await login('Sana', '9876')
  const all = { from: '2020-01-01', to: '2099-01-01' }
  assert.equal((await must('expenses.list', all)).length, 0)
  assert.equal((await must('sales.list', { ...all, search: '', status: 'all', offset: 0 })).total, 4)
  step('restored data is back: 4 sales, later expense gone')
  await app.close()
} catch (e) {
  console.error(e); process.exitCode = 1
  await shot('99-failure').catch(() => undefined)
  await app?.close().catch(() => undefined)
}
const log = join(data, 'logs'); if (existsSync(log)) for (const f of readdirSync(log)) { const bad = readFileSync(join(log, f), 'utf8').split('\n').filter((l) => l.includes('[error]')); if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1 } }
console.log('data:', data)
process.exit(process.exitCode ?? 0)
