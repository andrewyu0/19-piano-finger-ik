import { LENGTHS, KEY_END } from './kinematics.js'

const get = id => document.getElementById(id)
const svg = get('diagram')
const origin = { x: 180, y: 370 }
const scale = 5.2
const screen = p => ({ x: origin.x + p.x * scale, y: origin.y - p.y * scale })
const xy = p => [p.x, p.y].join(',')
const rad = Math.PI / 180
const joints = ['MCP', 'PIP', 'DIP']

// A local frame whose x axis follows a phalanx.
function frame(p, angle) {
	const c = Math.cos(angle * rad), s = Math.sin(angle * rad)
	return (x, y) => xy({ x: p.x + c*x - s*y, y: p.y + s*x + c*y })
}

let ticks = ''
for (let x = 0; x <= KEY_END; x += 2) {
	ticks += `<path d="M${x*scale} 8v${x % 10 ? 7 : 14}" stroke="#838796" stroke-width="1.2"/>`
	if (x % 20 === 0) ticks += `<text class="tick" x="${x*scale}" y="46" text-anchor="middle">${x}</text>`
}
get('scale').innerHTML = ticks + '<text x="-43" y="46" class="tick">mm</text>'

// Skin is a drawing around the rigid chain, never a contact constraint.
// Smooth the outline between the local frames at successive knuckles.
function drawSkin(p, headings) {
	const [a,b,c] = headings.map((angle,i) => frame(p[i],angle))
	const [base,middle,last] = LENGTHS.map(l => l * scale)
	const wrist = frame(p[0],0)
	const bend = frame(p[1], (headings[0]+headings[1])/2)
	const joint = frame(p[2], (headings[1]+headings[2])/2)
	const inner1 = 42 / Math.cos((headings[1]-headings[0])*rad/2)
	const inner2 = 34 / Math.cos((headings[2]-headings[1])*rad/2)
	const top = `M${wrist(-850,54)}
		C${wrist(-280,16)} ${wrist(-125,-28)} ${wrist(-56,-43)}
		Q${wrist(-15,-62)} ${a(17,-51)}
		C${a(82,-38)} ${a(base-65,-44)} ${a(base-30,-43)}
		Q${a(base-15,-47)} ${bend(0,-44)}
		Q${b(18,-45)} ${b(37,-39)}
		C${b(62,-35)} ${b(middle-45,-31)} ${b(middle-20,-35)}
		Q${joint(4,-39)} ${c(22,-33)}
		C${c(39,-29)} ${c(last-28,-29)} ${c(last-15,-24)}
		Q${c(last,-20)} ${c(last,0)}`
	const bottom = `C${c(last,32)} ${c(last-44,40)} ${joint(3,inner2)}
		Q${joint(-3,inner2-2)} ${joint(-10,inner2+1)}
		Q${b(middle*.49,45)} ${bend(6,inner1)}
		Q${bend(0,inner1-2)} ${bend(-10,inner1+1)}
		C${a(base-60,49)} ${a(107,48)} ${a(67,54)}
		C${a(35,61)} ${wrist(26,86)} ${wrist(-10,98)}
		C${wrist(-70,123)} ${wrist(-159,163)} ${wrist(-250,176)}
		L${wrist(-850,200)}Z`
	get('clipOutline').setAttribute('d', top + bottom)
	get('hand').innerHTML = `
		<path d="${top + bottom}" fill="url(#handWash)" fill-opacity=".78" stroke="#ab9be9" stroke-width="1.7"/>
		<g clip-path="url(#skinClip)">
			<path d="${top}" fill="none" stroke="#fff" stroke-width="15" opacity=".56" transform="translate(0 11)"/>
			<path d="M${c(last,0)}${bottom}" fill="none" stroke="url(#shade)" stroke-width="39"/>
			<path d="M${c(last,0)}${bottom}" fill="none" stroke="#8a6cde" stroke-width="12" opacity=".11"/>
			<g stroke="#ac9be8" stroke-width="1.4" stroke-linecap="round" fill="none">
				<path d="M${wrist(-250,13)} Q${wrist(-170,14)} ${wrist(-58,-9)}
								 M${wrist(-212,48)} Q${wrist(-169,53)} ${wrist(-75,28)}
								 M${wrist(-62,94)} Q${wrist(-8,73)} ${a(26,45)}
								 M${wrist(-20,83)} Q${wrist(6,73)} ${a(22,51)}
								 M${wrist(-35,-25)} Q${wrist(-10,-42)} ${a(19,-34)}
								 M${wrist(-22,-23)} Q${wrist(-8,-32)} ${a(11,-29)}"/>
				<path d="M${bend(-20,-30)} Q${bend(0,-39)} ${bend(17,-29)}
								 M${bend(-11,-25)} Q${bend(0,-30)} ${bend(11,-24)}
								 M${bend(-22,inner1+4)} Q${bend(-5,inner1-12)} ${bend(17,inner1-11)}
								 M${bend(2,inner1+4)} Q${bend(12,inner1-5)} ${bend(25,inner1-5)}
								 M${joint(-14,-24)} Q${joint(0,-29)} ${joint(13,-23)}
								 M${joint(-9,-19)} Q${joint(0,-22)} ${joint(8,-19)}
								 M${joint(-13,inner2+4)} Q${joint(0,inner2-9)} ${joint(16,inner2-10)}"/>
				<path d="M${c(33,-30)} Q${c(49,-31)} ${c(last-10,-25)}
								 L${c(last-5,-18)} Q${c(last-38,-12)} ${c(37,-19)}
								 Q${c(28,-22)} ${c(33,-30)}Z" fill="#faf8ff"/>
			</g>
		</g>`
}

function drawBones(p, headings) {
	let bones = '', labels = ''
	headings.forEach((angle,i) => {
		const start = p[i], end = p[i+1]
		const a = frame(start, angle)
		const prev = headings[i-1] || 0
		const ref = frame(start,prev)
		const theta = angle-prev
		bones += `<path d="M${xy(start)}L${xy(end)}" stroke="#b6a6fa" stroke-width="17" stroke-linecap="round"/>
			<path d="M${xy(start)}L${xy(end)}" stroke="#6748e6" stroke-width="9" stroke-linecap="round"/>`
		if (Math.abs(theta) > 4) bones += `
			<path d="M${ref(15,0)}L${ref(61,0)}" stroke="#856ed6" stroke-width="1.6" stroke-dasharray="4 4"/>
			<path d="M${ref(34,0)} A34 34 0 0 ${theta > 0 ? 1 : 0} ${a(34,0)}" stroke="#795dd7" fill="none" stroke-width="2"/>`
		// Keep length labels upright even on a folded link.
		const flip = angle > 90 ? 180 : 0
		const mid = a(LENGTHS[i]*scale/2, i === 0 ? -23 : 22)
		labels += `<g transform="translate(${mid}) rotate(${angle-flip})">
			<text class="length" text-anchor="middle" y="5">${LENGTHS[i]} mm</text></g>`
	})
	for (let i = 0; i < 3; i++) {
		// Send the distal label off to the right, clear of the key's scale.
		const dipAngle = Math.min(-5, -34 + (headings[1]-30)*.58)
		const dipY = p[2].y
		const labelY = dipY > 409 ? Math.max(456, dipY) :
			Math.min(339, dipY + 80 * Math.sin(dipAngle * rad))
		const direction = [-112, -70, Math.asin((labelY - dipY)/80)/rad][i]
		const leader = frame(p[i], direction)
		const radius = [82, 65, 80][i]
		labels += `<path d="M${leader(22,0)}L${leader(radius-13,0)}" stroke="#716690" stroke-width="1.35"/>
			<circle cx="0" cy="0" r="2.6" fill="#716690" transform="translate(${leader(22,0)})"/>
			<text transform="translate(${leader(radius,0)})" y="5" text-anchor="${i === 2 ? 'start' : 'middle'}">${joints[i]}</text>
			<g transform="translate(${xy(p[i])})">
				<circle r="16" fill="#b5a5fb"/>
				<circle r="12.5" stroke="#5c3ddd" stroke-width="4.5" fill="white"/>
				<circle r="4.5" fill="#704de7"/>
			</g>`
	}
	get('skeleton').innerHTML = bones + labels
}

export function draw(points, angles, target) {
	const p = points.map(screen)
	let sum = 0
	const headings = angles.map(angle => sum += angle)
	// Maintain the same world scale for all links, widening the view only
	// when an extreme manual pose would otherwise go outside the drawing.
	const top = Math.min(0, p[1].y - 90, p[2].y - 88, p[3].y - 50)
	const bottom = Math.max(460, p[2].y + 83, p[3].y + 45)
	const width = 800 * (bottom-top)/460
	svg.setAttribute('viewBox', [400-width/2, top, width, bottom-top].join(' '))
	drawSkin(p, headings)
	drawBones(p, headings)
	get('tip').setAttribute('transform', `translate(${xy(p[3])})`)
	const focus = screen(target)
	const overlap = Math.hypot(focus.x - p[3].x, focus.y - p[3].y) < 17
	get('contact').setAttribute('visibility', overlap ? 'visible' : 'hidden')
	get('contact').setAttribute('transform', `translate(${xy(p[3])})`)
	get('target').setAttribute('transform', `translate(${xy(screen(target))})`)
	get('target').setAttribute('aria-valuenow', target.x)
	get('gap').setAttribute('d', `M${xy(p[3])}L${xy(screen(target))}`)
}

export function keyCoordinate(event) {
	const cursor = new DOMPoint(event.clientX, event.clientY)
	const point = cursor.matrixTransform(svg.getScreenCTM().inverse())
	return (point.x - origin.x) / scale
}
