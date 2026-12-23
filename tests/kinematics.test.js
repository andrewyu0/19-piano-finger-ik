import test from 'node:test'
import assert from 'node:assert/strict'
import {
	LENGTHS, LIMITS, START, BASE_HEIGHT, MAX_X, MAX_STEPS, TOLERANCE,
	bounded, forward, targetAt, step, measure, distance
} from '../kinematics.js'

function near(actual, expected, tol = 1e-9) {
	assert.ok(Math.abs(actual - expected) <= tol, `${actual} != ${expected}`)
}

function checkPose(q) {
	const points = forward(q)
	q.forEach((angle, i) => {
		const [min, max] = LIMITS[i]
		assert.ok(angle >= min && angle <= max)
		near(distance(points[i], points[i + 1]), LENGTHS[i])
	})
}

function solve(x, initial = START.angles) {
	const task = targetAt(x)
	let q = initial
	let state = measure(q, task)
	const trace = [q]
	for (let i = 0; !state.done && i < MAX_STEPS; i++) {
		q = step(q, task, i)
		checkPose(q)
		const next = measure(q, task)
		assert.ok(distance(next.tip, task.goal) < distance(state.tip, task.goal))
		trace.push(q)
		state = next
	}
	assert.ok(state.done)
	assert.deepEqual(step(q, task), q)
	return { ...state, trace }
}

test('straight, right-angle and diagonal forward configurations', () => {
	assert.deepEqual(forward([0, 0, 0]), [
		{x: 0, y: 44}, {x: 45, y: 44}, {x: 73, y: 44}, {x: 93, y: 44}
	])
	const bent = forward([0, 90, 0])
	near(bent[2].x, 45)
	near(bent[2].y, 16)
	near(bent[3].x, 45)
	near(bent[3].y, -4)
	const diagonal = forward([45, 0, 0])[3]
	near(diagonal.x, 93 / Math.SQRT2)
	near(diagonal.y, 44 - 93 / Math.SQRT2)
})

test('manual DIP edit only moves the fingertip', () => {
	const start = forward(START.angles)
	const changed = forward([-12, 42, 57])
	assert.deepEqual(start.slice(0, 3), changed.slice(0, 3))
	near(distance(start[3], changed[3]), 40 * Math.sin(12.5 * Math.PI / 180))
})

test('joint projection and length invariance on a grid of 3,584 poses', () => {
	assert.deepEqual(bounded([-90, -5, -5]), [-20, 0, 0])
	assert.deepEqual(bounded([90, 130, 90]), [45, 105, 75])
	for (let a = -20; a <= 45; a += 5)
		for (let b = 0; b <= 105; b += 7)
			for (let c = 0; c <= 75; c += 5) checkPose([a, b, c])
})

test('step is deterministic and does not jump to the answer on the initial pose', () => {
	const { trace, error } = solve(58)
	assert.equal(trace.length - 1, 7)
	near(error, 0.04755006596534)
	near(measure(trace[1], targetAt(58)).error, 20.94, 0.005)
	assert.deepEqual(solve(58).trace, trace)
})

test('the entire draggable range is checked at 0.1 mm intervals', () => {
	for (let i = 0; i <= 1000; i++) {
		const x = i / 10
		const task = targetAt(x)
		checkPose(task.pose)
		assert.equal(task.reachable, Math.hypot(x, 44) <= 93)
		const { error } = solve(x)
		near(error, Math.max(0, Math.hypot(x, 44) - 93), TOLERANCE)
	}
})

test('straight singular starts, extreme curls and mixed joint limits converge', () => {
	for (const q of [[0,0,0], [45,105,75], [-20,105,0], [45,0,75], [-20,0,0]]) {
		for (const x of [0, 10, 33, 58, 73, 81, MAX_X]) {
			assert.ok(solve(x, q).error <= TOLERANCE)
		}
	}
	// The straight finger is aligned with an interior target. J cannot
	// supply any radial motion here, so the verified fallback is needed.
	const angle = Math.atan2(BASE_HEIGHT, 60) * 180 / Math.PI
	assert.equal(solve(60, [angle, 0, 0]).trace.length, 2)
})

test('geometric reach is independent of the convergence tolerance', () => {
	near(MAX_X, Math.sqrt(93 ** 2 - 44 ** 2))
	assert.ok(targetAt(MAX_X).reachable)
	assert.ok(!targetAt(MAX_X + 0.001).reachable)
	assert.ok(!targetAt(82).reachable)
	const result = solve(100)
	assert.ok(result.error > 16)
	near(result.error, Math.hypot(100, 44) - 93)
	near(solve(82).error, Math.hypot(82, 44) - 93)
	near(result.error, Math.hypot(100 - result.tip.x, result.tip.y))
	assert.deepEqual(targetAt(100).target, { x: 100, y: 0 })
})

test('invalid targets are rejected', () => {
	for (const x of [-1, 101, NaN, Infinity]) assert.throws(() => targetAt(x), RangeError)
})
