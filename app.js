import { LIMITS, KEY_END, START, measure, step, targetAt } from './kinematics.js'
import { draw, keyCoordinate } from './scene.js'

const get = id => document.getElementById(id)
const names = ['MCP', 'PIP', 'DIP']
const locations = ['Knuckle', 'Middle', 'Distal']
const playIcon = get('solve').querySelector('path')
const playPath = playIcon.getAttribute('d')
let angles = START.angles.slice()
let task = targetAt(START.x)
let count = 0
let timer = null

const degrees = value => Number(value.toFixed(1)) + '°'
const number = n => (Math.abs(n) < .005 ? 0 : n).toFixed(2)
const position = p => `(${number(p.x)}, ${number(p.y)}) <small>mm</small>`

const sliders = LIMITS.map(([min, max], i) => {
	const id = names[i]
	get('sliders').insertAdjacentHTML('beforeend', `
		<div class="joint">
			<div class="row">
				<label for="${id}">${id}<span>${locations[i]}</span></label>
				<output id="${id}Value" for="${id}" aria-live="off"></output>
			</div>
			<input type="range" id="${id}" min="${min}" max="${max}" step="0.1">
			<div class="ends row"><span>${degrees(min)}</span><span>${degrees(max)}</span></div>
		</div>`)
	const slider = get(id)
	slider.addEventListener('input', () => {
		angles[i] = slider.valueAsNumber
		restart()
	})
	return slider
})

function render() {
	const { points, tip, error, done } = measure(angles, task)
	const running = timer !== null
	draw(points, angles, task.target)
	get('tipPosition').innerHTML = position(tip)
	get('targetPosition').innerHTML = position(task.target)
	get('error').innerHTML = number(error) + ' <small>mm</small>'
	get('iterations').textContent = count
	const status = task.reachable ? 'Reachable' : 'Unreachable'
	if (get('status').textContent !== status) get('status').textContent = status
	get('status').classList.toggle('outside', !task.reachable)
	get('solve').disabled = done
	get('step').disabled = done || running
	const action = done ? (task.reachable ? 'Solved' : 'At limit') : running ? 'Pause' : 'Solve IK'
	get('solve').querySelector('span').textContent = action
	playIcon.setAttribute('d', running ? 'M6 5h4v14H6zM14 5h4v14h-4z' :
		done ? 'm4 12 5 5L20 6' : playPath)
	playIcon.setAttribute('fill', done ? 'none' : 'currentColor')
	sliders.forEach((slider,i) => {
		const [min,max] = LIMITS[i]
		slider.value = angles[i]
		slider.style.setProperty('--pct', (angles[i]-min)/(max-min)*100 + '%')
		slider.setAttribute('aria-valuetext', degrees(angles[i]))
		get(names[i] + 'Value').textContent = degrees(angles[i])
	})
	if (!running) get('progress').textContent = `${action}. Iterations ${count}. Error ${number(error)} mm.`
}

function stop() {
	clearTimeout(timer)
	timer = null
}

function restart() {
	stop()
	count = 0
	render()
}

function advance(continuous) {
	angles = step(angles, task, count)
	count++
	timer = continuous && !measure(angles, task).done ? setTimeout(() => advance(true), 155) : null
	render()
}

get('solve').addEventListener('click', () => {
	if (timer === null) advance(true)
	else {
		stop()
		render()
	}
})
get('step').addEventListener('click', () => advance(false))
get('reset').addEventListener('click', () => {
	angles = START.angles.slice()
	task = targetAt(START.x)
	restart()
})

function moveTarget(x) {
	task = targetAt(Math.max(0, Math.min(KEY_END, Math.round(x*10)/10)))
	restart()
}

const rail = get('rail')
const target = get('target')
let pointer = null, offset = 0
rail.addEventListener('pointerdown', event => {
	if (event.button !== 0 || pointer !== null) return
	pointer = event.pointerId
	rail.setPointerCapture(pointer)
	target.focus({ preventScroll: true })
	const x = keyCoordinate(event)
	offset = target.contains(event.target) ? x - task.target.x : 0
	moveTarget(x-offset)
})
rail.addEventListener('pointermove', event => {
	if (event.pointerId === pointer) moveTarget(keyCoordinate(event)-offset)
})
rail.addEventListener('lostpointercapture', () => { pointer = null })
target.addEventListener('keydown', event => {
	const x = task.target.x
	const inc = event.shiftKey ? 1 : .1
	const next = {
		ArrowRight: x+inc, ArrowLeft: x-inc, ArrowUp: x+inc, ArrowDown: x-inc,
		Home: 0, End: KEY_END, PageUp: x+10, PageDown: x-10
	}[event.key]
	if (next !== undefined) {
		event.preventDefault()
		moveTarget(next)
	}
})

const figure = document.querySelector('.figure')
const expand = get('expand')
function toggleFigure() {
	const full = figure.classList.toggle('expanded')
	const label = full ? 'Collapse diagram' : 'Expand diagram'
	expand.setAttribute('aria-label', label)
	expand.title = label
	expand.setAttribute('aria-pressed', full)
	document.querySelector('.controls').inert = full
	document.querySelector('header').inert = full
	get('reset').inert = full
	expand.querySelector('path').setAttribute('d', full ?
		'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5' :
		'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5')
}
expand.addEventListener('click', toggleFigure)
document.addEventListener('keydown', event => {
	if (event.key === 'Escape' && figure.classList.contains('expanded')) toggleFigure()
})
const notes = get('notes')
get('notesBtn').addEventListener('click', () => notes.showModal())
get('close').addEventListener('click', () => notes.close())
notes.addEventListener('click', e => {
	if (e.target === notes && !notes.matches(':hover')) notes.close()
})
render()
