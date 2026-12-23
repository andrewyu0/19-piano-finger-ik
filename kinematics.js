// Public coordinates are millimetres, +y up from the key.
// Joint angles are relative, in degrees, positive clockwise (flexion).
export const LENGTHS = Object.freeze([45, 28, 20])
export const LIMITS = Object.freeze([[-20, 45], [0, 105], [0, 75]].map(Object.freeze))
export const BASE_HEIGHT = 44
export const KEY_END = 100
export const TOLERANCE = 0.05
export const MAX_STEPS = 48
export const START = Object.freeze({ angles: Object.freeze([-12, 42, 32]), x: 58 })
const RAD = Math.PI / 180
const reach = LENGTHS.reduce((a, b) => a + b)
export const MAX_X = Math.sqrt(reach ** 2 - BASE_HEIGHT ** 2)

const clamp = (value, [min, max]) => Math.max(min, Math.min(max, value))
export const bounded = angles => angles.map((q, i) => clamp(q, LIMITS[i]))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

export function forward(angles) {
	let heading = 0
	const points = [{ x: 0, y: BASE_HEIGHT }]
	for (const [i, length] of LENGTHS.entries()) {
		heading += angles[i] * RAD
		points.push({
			x: points[i].x + length * Math.cos(heading),
			y: points[i].y - length * Math.sin(heading)
		})
	}
	return points
}

// Find one feasible pose independently of the iterative solver. As u goes
// from 0 to 1, all pairwise angles between links increase within [0, pi].
// The squared radius is a sum of constants and positive multiples of
// their cosines, so it decreases monotonically. Then rotate at the base.
function radialPose(goal) {
	const radius = Math.hypot(goal.x, BASE_HEIGHT - goal.y)
	let lo = 0, hi = 1
	for (let i = 0; i < 48; i++) {
		const u = (lo + hi) / 2
		const points = forward([0, u * LIMITS[1][1], u * LIMITS[2][1]])
		if (distance(points[0], points[3]) > radius) lo = u
		else hi = u
	}
	const q = [0, hi * LIMITS[1][1], hi * LIMITS[2][1]]
	const tip = forward(q)[3]
	q[0] = (Math.atan2(BASE_HEIGHT - goal.y, goal.x) -
		Math.atan2(BASE_HEIGHT - tip.y, tip.x)) / RAD
	return q
}

// Only for the horizontal key. The outer radius rules out further targets
// even without joint limits. Check an actual in-bounds solution otherwise.
export function targetAt(x) {
	if (!Number.isFinite(x) || x < 0 || x > KEY_END) throw new RangeError('Outside key')
	const target = { x, y: 0 }
	const reachable = x <= MAX_X
	const bearing = Math.atan2(BASE_HEIGHT, x) / RAD
	const pose = bounded(reachable ? radialPose(target) : [bearing, 0, 0])
	const closest = forward(pose)[3]
	const goal = reachable ? target : closest
	if (Math.abs(distance(closest, target) -
		Math.max(0, Math.hypot(x, BASE_HEIGHT) - reach)) > 1e-8) {
		throw new Error('Could not verify the reach bound for this model')
	}
	return { target, reachable, goal, pose }
}

export function measure(angles, task) {
	const points = forward(angles)
	const tip = points[3]
	return {
		points, tip,
		error: distance(tip, task.target),
		done: distance(tip, task.goal) <= (task.reachable ? TOLERANCE : 1e-9)
	}
}

// One damped least-squares update. Each Jacobian column is the vector
// from a joint to the tip, rotated 90 degrees clockwise. Invert the 2x2
// matrix J J^T + lambda^2 I and multiply by J^T. No matrix library needed.
export function step(angles, task, iteration = 0) {
	const { points, tip, done } = measure(angles, task)
	if (done) return angles.slice()
	const columns = points.slice(0, 3).map(p => [tip.y - p.y, p.x - tip.x])
	const damping = 1.5
	let a = damping ** 2, b = 0, c = damping ** 2
	for (const [x, y] of columns) {
		a += x * x
		b += x * y
		c += y * y
	}
	const dx = task.goal.x - tip.x, dy = task.goal.y - tip.y
	const det = a * c - b * b
	const u = (c * dx - b * dy) / det, v = (a * dy - b * dx) / det
	const delta = columns.map(([x, y]) => (x * u + y * v) / RAD)
	const scale = Math.min(0.65, 7 / Math.max(...delta.map(Math.abs)))
	const before = distance(tip, task.goal)
	// Project into the joint box, halving the step if projection interferes.
	if (iteration + 1 < MAX_STEPS) {
		for (let k = 0; k < 8; k++) {
			const trial = bounded(angles.map((q, i) => q + scale * delta[i] / 2 ** k))
			const after = distance(forward(trial)[3], task.goal)
			// On the outer boundary finish exactly straight to show the true
			// minimum error, even a fraction of a millimetre past the limit.
			if (!task.reachable && after <= TOLERANCE) return task.pose.slice()
			if (after < before * 0.999) return trial
		}
	}
	// At a singularity, a blocked joint or the step budget, use the verified
	// pose. Failure to make local progress is never proof of unreachability.
	return task.pose.slice()
}
