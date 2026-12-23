// Optional end-to-end check. Playwright drives a real Chrome instance.
// Reads the ruler and outputs from the page without importing the solver.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const url = process.argv[2] || 'http://127.0.0.1:8791/'

async function check(browser) {
	const page = await browser.newPage({ viewport: { width: 1366, height: 860 }, hasTouch: true })
	const failures = []
	page.on('pageerror', error => failures.push(error.message))
	page.on('response', response => {
		if (response.status() >= 400) failures.push(response.status() + ' ' + response.url())
	})
	const response = await page.goto(url, { waitUntil: 'load' })
	assert.equal(response.status(), 200)
	assert.equal(page.url(), url)
	console.log('HTTP', response.status(), page.url(), 'Chrome', browser.version())
	const read = async label => {
		const state = await page.evaluate(() => {
			const text = id => document.getElementById(id).textContent.trim()
			return {
				target: text('targetPosition'), tip: text('tipPosition'),
				status: text('status'), error: parseFloat(text('error')),
				count: Number(text('iterations')), action: text('solve')
			}
		})
		console.log(label, JSON.stringify(state))
		return state
	}
	const center = async locator => {
		const box = await locator.boundingBox()
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
	}
	const target = page.locator('#target')
	const tick = mm => page.locator('#scale').getByText(String(mm), { exact: true })
	const drag = async (mm, touch = false) => {
		const start = await center(target.locator('circle').last())
		const end = await center(tick(mm))
		if (touch) {
			const driver = await page.context().newCDPSession(page)
			const send = (type, x) => driver.send('Input.dispatchTouchEvent', {
				type, touchPoints: x == null ? [] : [{ x, y: start.y }]
			})
			await send('touchStart', start.x)
			await send('touchMove', (start.x + end.x) / 2)
			await send('touchMove', end.x)
			await send('touchEnd')
			await driver.detach()
		} else {
			await page.mouse.move(start.x, start.y)
			await page.mouse.down()
			await page.mouse.move(end.x, start.y, { steps: 12 })
			await page.mouse.up()
		}
		assert.equal(Number(await target.getAttribute('aria-valuenow')), mm)
	}
	const run = async () => {
		await page.locator('#solve').click()
		await page.locator('#solve:disabled').waitFor({ timeout: 12000 })
	}
	await page.locator('#tipPosition').getByText(/77.65/).waitFor({ timeout: 8000 })
	const initial = await read('Initial')
	assert.equal(initial.error, 29.28)
	await page.locator('#step').click()
	const single = await read('Step')
	assert.equal(single.count, 1)
	assert.equal(single.error, 20.94)
	await run()
	const solved = await read('Solved')
	assert.equal(solved.action, 'Solved')
	assert.equal(solved.count, 7)
	assert.ok(solved.error <= 0.05)

	await drag(100)
	const far = await read('Drag to 100')
	assert.equal(far.status, 'Unreachable')
	assert.equal(far.count, 0)
	await run()
	const limit = await read('At limit')
	assert.equal(limit.action, 'At limit')
	assert.equal(limit.error, 16.25)
	assert.equal(limit.target, '(100.00, 0.00) mm')
	assert.equal(limit.status, 'Unreachable')

	await drag(40)
	assert.equal((await read('Drag to 40')).status, 'Reachable')
	await run()
	const back = await read('Back in reach')
	assert.ok(back.error <= 0.05)
	await page.locator('#DIP').press('Home')
	const edited = await read('DIP to 0')
	assert.equal(edited.count, 0)
	assert.equal(edited.target, back.target)
	assert.notEqual(edited.tip, back.tip)
	assert.equal(await page.locator('#DIPValue').textContent(), '0°')

	await page.locator('#reset').click()
	assert.deepEqual(await read('Reset'), initial)
	await target.press('End')
	await target.press('ArrowLeft')
	assert.equal(await target.getAttribute('aria-valuenow'), '99.9')
	await page.locator('#solve').click()
	await page.locator('#solve').click()
	const paused = await read('Pause')
	assert.equal(paused.action, 'Solve IK')
	await page.waitForTimeout(350)
	assert.deepEqual(await read('Still paused'), paused)

	await page.setViewportSize({ width: 390, height: 844 })
	await page.locator('#reset').click()
	await drag(80, true)
	await run()
	const mobile = await read('Phone width')
	assert.ok(mobile.error <= 0.05)
	assert.equal(mobile.target, '(80.00, 0.00) mm')
	assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
	await page.locator('#expand').click()
	await page.keyboard.press('Escape')
	assert.equal(await page.locator('#expand').getAttribute('aria-pressed'), 'false')
	await page.locator('#notesBtn').click()
	await page.locator('dialog[open]').waitFor()
	await page.keyboard.press('Escape')
	assert.deepEqual(failures, [])
	console.log('PASS', new Date().toISOString())
}

async function main() {
	const browser = await chromium.launch({ channel: 'chrome' })
	try {
		await check(browser)
	} finally {
		await browser.close()
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
