// The page lives by four things: the paint runs in the cover's night; one walks into the first picture; he flies from frame to frame
// with paint behind him; lost things are carried home. Whoever wants no motion gets the same page standing still.
(() => {
	const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const root = document.documentElement;
	const $ = (s, from = document) => from.querySelector(s), $$ = (s, from = document) => [...from.querySelectorAll(s)];
	const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
	const soft = (v, a, b) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
	const upright = matchMedia("(max-aspect-ratio: 1/1)");
	const phone = () => Math.min(innerWidth, innerHeight) < 600;
	const sizer = document.createElement("div"); // the height of the window without the address bar, and it does not jump
	sizer.style.cssText = "position:absolute;top:0;width:0;height:var(--full);visibility:hidden";
	document.body.append(sizer);

	/* ---------- what happens on every drawn picture ---------- */

	const jobs = []; // each: (now, dt) => true while it has something to do
	let running = false, last = 0, sy = scrollY; // sy: read once for each picture, before anything is written
	function tick(now) {
		sy = scrollY;
		const dt = Math.min((now - last) / 1000, 0.05);
		last = now;
		let more = false;
		for (const j of jobs) more = j(now, dt) || more;
		if (more && !document.hidden) requestAnimationFrame(tick); else running = false;
	}
	function wake() {
		if (running) return;
		running = true; last = performance.now();
		requestAnimationFrame(tick);
	}
	const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 30);
	const measures = [];
	let lastW = 0, lastH = 0;
	function measure(force) {
		if (force !== true && root.clientWidth === lastW && Math.abs(sizer.offsetHeight - lastH) < 2) return;
		lastW = root.clientWidth; lastH = sizer.offsetHeight; sy = scrollY;
		for (const m of measures) m();
		wake();
	}

	/* ---------- films: loaded when near, and only one runs at a time ---------- */

	// With two films running side by side Chrome slows the whole screen down to the films' thirty pictures a second, and every
	// push of the page begins with a jerk. So the one nearest to him runs, and the others hold their breath.
	const source = (v) => (v.dataset.tall && (v.id === "film" ? phone() : upright.matches) ? v.dataset.tall : v.dataset.src);
	const loops = $$("video[data-src]:not(#film)");
	const film = $("#film"), play = $("#play");
	const reel = loops.map((v) => ({ v, seen: false, a: 0, b: 0 })); // a to b: where on the page its middle can be
	let runs = null, alone = null; // alone: a film that is not to be disturbed
	for (const v of loops) v.addEventListener("playing", () => v.classList.add("runs"));
	if (!calm && !(navigator.connection && navigator.connection.saveData)) {
		const near = new IntersectionObserver((seen) => {
			for (const s of seen) if (s.isIntersecting && !s.target.src) { s.target.src = source(s.target); near.unobserve(s.target); }
		}, { rootMargin: "70% 0px" });
		const sight = new IntersectionObserver((seen) => {
			for (const s of seen) reel.find((r) => r.v === s.target).seen = s.isIntersecting;
			wake();
		}, { threshold: 0.2 });
		for (const v of loops) { near.observe(v); sight.observe(v); }
		measures.push(() => {
			for (const r of reel) {
				const pin = r.v.closest(".pin"), e = (pin ? pin.parentElement : r.v).getBoundingClientRect();
				r.a = e.top + sy + (pin ? lastH / 2 : e.height / 2);
				r.b = pin ? e.bottom + sy - lastH / 2 : r.a;
			}
		});
		jobs.push(() => {
			const line = sy + lastH * 0.54, far = (r) => Math.max(r.a - line, line - r.b, 0);
			let best = null;
			if (!alone) for (const r of reel) if (r.seen && (!best || far(r) < far(best) - (best === runs ? 50 : r === runs ? -50 : 0))) best = r;
			if (best !== runs) {
				if (runs) runs.v.pause();
				runs = best;
				if (runs) runs.v.play().catch(() => {});
			}
			return false;
		});
		// Turned round, a window wants the other cut.
		upright.addEventListener("change", () => { for (const r of reel) if (r.v.src && r.v.dataset.tall) { r.v.classList.remove("runs"); r.v.src = source(r.v); if (r === runs) r.v.play().catch(() => {}); } });
	}
	// All others hold still for this one, until it is over.
	const still = (v) => { if (alone && alone !== v && !alone.paused) alone.pause(); alone = v; wake(); };
	const over = (v) => { if (alone === v) { alone = null; wake(); } };

	play.addEventListener("click", () => {
		play.closest(".frame").classList.add("playing");
		film.src = source(film);
		film.controls = true;
		film.play().catch(() => {});
		film.focus();
	});
	film.addEventListener("play", () => still(film));
	for (const n of ["pause", "ended"]) film.addEventListener(n, () => over(film));

	/* ---------- the cover ---------- */

	if (!calm) cover();
	function cover() {
		const head = $(".cover"), stage = $(".stage"), canvas = $("#alive"), there = $(".there"), him = $(".he");
		const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
		if (!gl) return;
		const PIC = `#version 300 es
precision highp float;
in vec2 at; out vec4 o;
uniform sampler2D pic, way;
uniform float t, tall;
uniform vec4 hand; // where it is, how it moves
void main() {
	vec4 f = texture(way, at);
	vec2 v = f.rg * 2.0 - 1.0039;
	float m = smoothstep(0.05, 0.22, length(v));
	v *= m;
	// Two copies of the paint run on by turns, and each is out of sight when it starts anew.
	float s = t * 0.13 + 0.22 * sin(at.x * 11.0 + at.y * 7.0);
	float a = fract(s), b = fract(s + 0.5), w = abs(a * 2.0 - 1.0);
	vec2 k = vec2(tall, 1.0) * 0.016;
	vec2 d = (at - hand.xy) / vec2(tall, 1.0);
	vec2 stir = hand.zw * exp(-dot(d, d) * 60.0) * m;
	// The wave heaves; near its frame it is still.
	vec2 sway = f.b * vec2(sin(t * 0.8 + at.y * 9.0) * 0.0042 * tall, sin(t * 0.63 + at.x * 8.0) * 0.0032);
	vec2 q = at - stir - sway;
	vec3 c = mix(texture(pic, q - v * (a - 0.5) * k).rgb, texture(pic, q - v * (b - 0.5) * k).rgb, w);
	vec3 still = texture(pic, q).rgb;
	c = mix(still, c, m);
	float glow = m * smoothstep(0.35, 0.8, c.r + 0.25 * c.g - 0.6 * c.b);
	c *= 1.0 + 0.10 * glow * sin(t * 1.1 + at.x * 14.0 - at.y * 9.0);
	o = vec4(c, 1.0);
}`;
		const HIM = `#version 300 es
precision highp float;
in vec2 at; out vec4 o;
uniform sampler2D pic;
void main() { o = texture(pic, at); }`;
		const FLAT = `#version 300 es
in vec2 p; out vec2 at;
uniform vec4 box; // left, top, width, height of the picture in the window (0 to 1)
void main() { at = (p - box.xy) / box.zw; gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); }`;
		const CLOTH = `#version 300 es
in vec2 p; out vec2 at;
uniform vec4 box; uniform float t, turn, shape;
void main() {
	at = p;
	// The scarf streams, the coat's tail follows, the raised hand reaches.
	float scarf = pow(smoothstep(0.58, 0.0, p.x), 1.4) * smoothstep(0.36, 0.13, p.y);
	float coat = smoothstep(0.52, 0.12, p.x) * smoothstep(0.12, 0.42, p.y) * 0.32;
	float hand = smoothstep(0.80, 1.0, p.x) * smoothstep(0.42, 0.05, p.y);
	vec2 q = p;
	q.y += (scarf * 0.045 + coat * 0.022) * sin(p.x * 10.0 + t * 2.3) + scarf * 0.012 * sin(p.x * 21.0 + t * 3.7);
	q.x += scarf * 0.010 * cos(p.x * 9.0 + t * 1.9) + hand * 0.012 * sin(t * 1.7);
	q.y += hand * 0.010 * cos(t * 1.7);
	vec2 c = (q - 0.5) * vec2(shape, 1.0);
	c = vec2(c.x * cos(turn) - c.y * sin(turn), c.x * sin(turn) + c.y * cos(turn)) / vec2(shape, 1.0) + 0.5;
	vec2 w = box.xy + c * box.zw;
	gl_Position = vec4(w.x * 2.0 - 1.0, 1.0 - w.y * 2.0, 0.0, 1.0);
}`;
		const FLECK = `#version 300 es
in vec2 p; in vec4 put; in vec4 tint; out vec2 at; out vec4 col;
uniform vec2 win;
void main() {
	at = p; col = tint;
	vec2 c = (p - 0.5) * vec2(put.w, put.w * 0.3);
	c = vec2(c.x * cos(put.z) - c.y * sin(put.z), c.x * sin(put.z) + c.y * cos(put.z));
	vec2 w = (put.xy + c) / win;
	gl_Position = vec4(w.x * 2.0 - 1.0, 1.0 - w.y * 2.0, 0.0, 1.0);
}`;
		const DAB = `#version 300 es
precision highp float;
in vec2 at; in vec4 col; out vec4 o;
uniform sampler2D pic;
void main() { o = col * texture(pic, at).a; }`;
		// All are handed over at once and asked for later: the page need not wait while they are being made.
		function program(v, f) {
			const g = gl.createProgram();
			for (const [kind, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
				const s = gl.createShader(kind);
				gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(g, s);
			}
			gl.bindAttribLocation(g, 0, "p");
			gl.linkProgram(g);
			return { g, u: {} };
		}
		async function made(all) {
			const ask = gl.getExtension("KHR_parallel_shader_compile");
			if (ask) for (let n = 0; n < 200 && !all.every((p) => gl.getProgramParameter(p.g, ask.COMPLETION_STATUS_KHR)); n++) await new Promise((ok) => setTimeout(ok, 16));
			for (const { g, u } of all) {
				if (!gl.getProgramParameter(g, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(g)); return false; }
				for (let i = gl.getProgramParameter(g, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(g, i).name; u[n] = gl.getUniformLocation(g, n); }
			}
			return true;
		}
		let ground, cloth, fleck, tex = {}, mesh, flecks, w = 0, h = 0, rect, box, tall = false, ready = false, lost = false, seen = true, t = 0, dead = false;
		let share = 1, slow = 0, counted = 0, before = 0, drawn = 0, wasAt = -1;
		const hand = { x: 0.5, y: 0.5, vx: 0, vy: 0, px: null, py: 0 }, lean = { x: 0, y: 0, tx: 0, ty: 0 };
		const COLS = [[0.95, 0.76, 0.19], [0.97, 0.63, 0.25], [0.85, 0.34, 0.11], [0.18, 0.44, 0.77], [0.96, 0.92, 0.82]];
		const paint = Array.from({ length: 16 }, (_, i) => ({ f: i / 16, c: COLS[i % 5], a: Math.random(), b: Math.random(), k: 0.7 + Math.random() * 0.8 }));

		function texture(img, mips) {
			const x = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, x);
			gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
			gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			if (mips) gl.generateMipmap(gl.TEXTURE_2D);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
			return x;
		}
		// Unpacked beside the page, not in its way.
		const bitmap = (img) => (window.createImageBitmap ? createImageBitmap(img, { premultiplyAlpha: "premultiply", colorSpaceConversion: "none" }).catch(() => img) : img);
		const breath = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
		const got = (img) => (img.complete && img.naturalWidth ? img.decode().catch(() => {}) : new Promise((ok) => img.addEventListener("load", ok, { once: true })));
		async function load() {
			ready = false;
			tall = matchMedia("(max-aspect-ratio: 4/5)").matches;
			const now = tall, way = new Image();
			way.src = tall ? "a/flow_tall.webp" : "a/flow_wide.webp";
			await Promise.all([got(there), got(him), way.decode()]);
			const [picture, figure, ways] = await Promise.all([bitmap(there), bitmap(him), bitmap(way)]);
			if (now !== tall || lost) return;
			if (!ground) {
				const three = [program(FLAT, PIC), program(CLOTH, HIM), program(FLECK, DAB)];
				if (!(await made(three))) { dead = true; return; }
				if (now !== tall || lost) return;
				[ground, cloth, fleck] = three;
				const flat = gl.createVertexArray(); gl.bindVertexArray(flat);
				gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
				gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
				gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
				ground.v = flat;
				const nx = 40, ny = 16, pts = [];
				for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
					const a = x / nx, b = y / ny, c = (x + 1) / nx, d = (y + 1) / ny;
					pts.push(a, b, c, b, a, d, a, d, c, b, c, d);
				}
				mesh = pts.length / 2;
				cloth.v = gl.createVertexArray(); gl.bindVertexArray(cloth.v);
				gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
				gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
				gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
				fleck.v = gl.createVertexArray(); gl.bindVertexArray(fleck.v);
				gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
				gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
				gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
				flecks = { b: gl.createBuffer(), d: new Float32Array(paint.length * 8) };
				gl.bindBuffer(gl.ARRAY_BUFFER, flecks.b);
				gl.bufferData(gl.ARRAY_BUFFER, flecks.d.byteLength, gl.DYNAMIC_DRAW);
				["put", "tint"].forEach((n, i) => { const l = gl.getAttribLocation(fleck.g, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, 16 * i); gl.vertexAttribDivisor(l, 1); });
				gl.bindVertexArray(null);
				tex.dab = texture(stamp("#ffffff"), true);
			}
			for (const n of ["pic", "way", "him"]) if (tex[n]) gl.deleteTexture(tex[n]);
			tex.pic = texture(picture, true); tex.way = texture(ways, false);
			await breath();
			if (now !== tall || lost) return;
			tex.him = texture(figure, true);
			for (const b of [picture, figure, ways]) if (b.close) b.close();
			tex.shape = him.naturalWidth / him.naturalHeight;
			ready = true; place(); wake();
		}
		function place() {
			w = head.clientWidth; h = head.clientHeight;
			const s = stage.getBoundingClientRect(), o = head.getBoundingClientRect(), css = getComputedStyle(stage);
			rect = [(s.left - o.left) / w, (s.top - o.top) / h, s.width / w, s.height / h];
			const hx = parseFloat(css.getPropertyValue("--hx")) / 100, hy = parseFloat(css.getPropertyValue("--hy")) / 100, hw = parseFloat(css.getPropertyValue("--hw")) / 100;
			const bw = hw * rect[2];
			box = [rect[0] + hx * rect[2], rect[1] + hy * rect[3], bw, bw * w / (tex.shape || 1.15) / h];
			// Never more than two and a half million pixels; fewer still where that is too slow.
			const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.5e6 / (w * h))) * share;
			canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
		}
		function draw(now, dt) {
			if (!ready || lost || dead || !seen) return false;
			t += dt;
			if (dt > 0 && ++counted > 30) {
				slow = slow * 0.95 + dt * 0.05;
				if (counted === 120 && before && slow > before * 0.85) { // coarser did not help: the screen itself is that slow (a phone saving power)
					if (slow > 0.045) { dead = true; root.classList.remove("living"); return false; }
					share = 1; counted = -Infinity; place();
				} else if (counted >= 120 && slow > 0.022) {
					if (share < 0.5) { dead = true; root.classList.remove("living"); return false; }
					before = slow; share *= 0.7; counted = 0; slow = 0; place();
				}
			}
			// While nobody scrolls, sixty times a second are enough, also on a screen that could do more.
			if (sy === wasAt && now - drawn < 12) return true;
			wasAt = sy; drawn = now;
			const p = clamp(sy / h);
			hand.vx *= Math.exp(-dt * 2.2); hand.vy *= Math.exp(-dt * 2.2);
			lean.x += (lean.tx - lean.x) * (1 - Math.exp(-dt * 3)); lean.y += (lean.ty - lean.y) * (1 - Math.exp(-dt * 3));
			const r = [rect[0] - lean.x * 0.006 - 0.01 * p, rect[1] + p * 0.24 - lean.y * 0.004, rect[2], rect[3]];
			gl.viewport(0, 0, canvas.width, canvas.height);
			gl.disable(gl.BLEND);
			gl.useProgram(ground.g); gl.bindVertexArray(ground.v);
			gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.way);
			gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.pic);
			gl.uniform1i(ground.u.pic, 0); gl.uniform1i(ground.u.way, 1);
			gl.uniform4fv(ground.u.box, r); gl.uniform1f(ground.u.t, t); gl.uniform1f(ground.u.tall, tall ? 2 : 0.5625);
			gl.uniform4f(ground.u.hand, (hand.x - r[0]) / r[2], (hand.y - r[1]) / r[3], hand.vx, hand.vy);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			// He flies on as one reads on.
			const big = 1 + 0.05 * p, bx = box[0] + lean.x * 0.012 + 0.10 * p, by = box[1] + p * 0.10 + lean.y * 0.010 + 0.006 * Math.sin(t * 0.9);
			for (let i = 0; i < paint.length; i++) {
				const c = paint[i];
				c.f += dt * 0.09 * c.k;
				if (c.f > 1) { c.f -= 1; c.a = Math.random(); c.b = Math.random(); c.k = 0.7 + Math.random() * 0.8; }
				const x = (bx + box[2] * (0.05 + 0.5 * c.a) - 0.16 * c.f * box[2]) * w + 10 * Math.sin(t * 0.8 + i * 2), y = (by + box[3] * (0.12 + 0.5 * c.a * c.b) + c.f * box[3] * 0.85) * h;
				const a = soft(c.f, 0, 0.12) * (1 - soft(c.f, 0.55, 1)) * 0.95, long = box[2] * w * (0.035 + 0.03 * c.b);
				flecks.d.set([x, y, 1.1 + 1.6 * c.a + 1.2 * Math.sin(t * 0.7 * c.k + i), long, c.c[0] * a, c.c[1] * a, c.c[2] * a, a], i * 8);
			}
			gl.useProgram(fleck.g); gl.bindVertexArray(fleck.v); gl.bindTexture(gl.TEXTURE_2D, tex.dab);
			gl.bindBuffer(gl.ARRAY_BUFFER, flecks.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, flecks.d);
			gl.uniform1i(fleck.u.pic, 0); gl.uniform2f(fleck.u.win, w, h);
			gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, paint.length);
			gl.useProgram(cloth.g); gl.bindVertexArray(cloth.v); gl.bindTexture(gl.TEXTURE_2D, tex.him);
			gl.uniform1i(cloth.u.pic, 0); gl.uniform4f(cloth.u.box, bx, by, box[2] * big, box[3] * big);
			gl.uniform1f(cloth.u.t, t); gl.uniform1f(cloth.u.turn, 0.014 * Math.sin(t * 0.7) - 0.10 * p); gl.uniform1f(cloth.u.shape, tex.shape);
			gl.drawArrays(gl.TRIANGLES, 0, mesh);
			root.classList.add("living");
			return true;
		}
		head.addEventListener("pointermove", (e) => {
			const x = e.clientX / w, y = (e.clientY + sy) / h;
			if (hand.px !== null) { hand.vx = clamp(hand.vx + (x - hand.px) * 0.25, -0.02, 0.02); hand.vy = clamp(hand.vy + (y - hand.py) * 0.12, -0.012, 0.012); }
			hand.x = hand.px = x; hand.y = hand.py = y;
			if (e.pointerType === "mouse") { lean.tx = x * 2 - 1; lean.ty = y * 2 - 1; }
		}, { passive: true });
		for (const n of ["pointerdown", "pointerleave", "pointercancel"]) head.addEventListener(n, () => { hand.px = null; lean.tx = lean.ty = 0; }, { passive: true });
		canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; root.classList.remove("living"); });
		canvas.addEventListener("webglcontextrestored", () => { lost = false; ground = null; tex = {}; load(); });
		new IntersectionObserver((s) => { seen = s[s.length - 1].isIntersecting; if (seen) wake(); }).observe(head);
		matchMedia("(max-aspect-ratio: 4/5)").addEventListener("change", () => { root.classList.remove("living"); setTimeout(load, 60); });
		measures.push(() => ready && place());
		jobs.push(draw);
		// First the page, then its play.
		const begin = () => load().catch(() => {});
		if (document.readyState === "complete") begin(); else addEventListener("load", begin, { once: true });
	}

	/* ---------- one dab of a stiff brush, for each colour once ---------- */

	const stamps = {};
	function stamp(colour) {
		if (stamps[colour]) return stamps[colour];
		const c = document.createElement("canvas");
		c.width = 128; c.height = 40;
		const g = c.getContext("2d");
		g.lineCap = "round";
		for (let i = 0; i < 26; i++) {
			const y = 6 + 28 * ((i * 0.618) % 1), a = 6 + 26 * ((i * 0.377) % 1), b = 122 - 34 * ((i * 0.731) % 1);
			g.globalAlpha = 0.55 + 0.45 * ((i * 0.29) % 1);
			g.strokeStyle = colour;
			g.lineWidth = 2.5 + 4 * ((i * 0.53) % 1);
			g.beginPath(); g.moveTo(a, y); g.quadraticCurveTo(64, y + 3 * Math.sin(i), b, y + 2 * Math.cos(i * 2)); g.stroke();
			if (i % 5 === 0) { g.globalAlpha = 0.35; g.strokeStyle = "#fff6dc"; g.lineWidth = 1.2; g.stroke(); }
		}
		// A stroke is thin where the brush comes down and frays where it lifts.
		g.globalAlpha = 1; g.globalCompositeOperation = "destination-in";
		g.beginPath(); g.moveTo(2, 21); g.bezierCurveTo(22, 2, 78, 1, 126, 13); g.lineTo(104, 18); g.lineTo(122, 24); g.lineTo(98, 28);
		g.bezierCurveTo(70, 41, 24, 38, 2, 21); g.fill();
		return stamps[colour] = c;
	}

	/* ---------- into the first picture ---------- */

	const step = $(".step"), open = $(".open"), lead = $(".lead"), under = $(".door figcaption");
	if (calm) root.classList.add("quiet");
	else {
		root.classList.add("dark");
		step.style.height = "calc(var(--full) * 2.5)";
		let top = 0, run = 1, from = 0.58, down = 0.06, was = -1;
		measures.push(() => {
			top = step.getBoundingClientRect().top + scrollY;
			run = step.offsetHeight - lastH;
			const w = lastW, h = lastH, r = parseFloat(getComputedStyle(open, "::after").borderTopWidth) || 60;
			// Small enough to hang on the wall whole, under the words.
			from = Math.min((w * 0.9) / (w + 2 * r), (h * 0.66) / (h + 2 * r));
			down = 0.09;
			was = -1;
		});
		jobs.push(() => {
			const p = clamp((sy - top) / run);
			if (p === was) return false;
			was = p;
			const k = soft(p, 0.05, 0.72), s = Math.exp(Math.log(from) * (1 - k));
			open.style.transform = `translateY(${(down * 100 * (1 - k)).toFixed(3)}%) scale(${s.toFixed(4)})`;
			lead.style.transform = `translateY(${(-60 * k).toFixed(1)}px)`;
			lead.style.opacity = (1 - soft(k, 0.1, 0.45)).toFixed(3);
			under.style.opacity = soft(p, 0.66, 0.8).toFixed(3);
			return false;
		});
	}

	/* ---------- the flight ---------- */

	// The paint lies on the page itself and scrolls with it; nothing as large as the window is ever drawn anew.
	const wall = $("#wall"), spray = $("#paint"), pen = spray.getContext("2d");
	const pieces = $$(".piece"), paints = pieces.map((p) => p.dataset.paint.split(" "));
	const first = ["#23477f", "#8fb7cf", "#efe6cf", "#f4f0e2"];
	let stops = [], dabs = [], w = 0, h = 0, dpr = 1, size = 200, small = false, bottom = 0, wallTop = 0;
	const he = { x: 0, y: 0, turn: 0, side: 1, face: 1, big: 0, set: false };
	const look = []; // his scarf in twelve moments
	const flier = document.createElement("canvas"), him = flier.getContext("2d"); // he himself, moved about by the compositor
	flier.id = "flier"; flier.setAttribute("aria-hidden", "true");
	let shown = -1, seenHim = false;
	for (const p of pieces) { const s = document.createElement("span"); s.className = "shade"; $(".frame", p).append(s); }

	function scarves(img) {
		const W = small ? 330 : 520, H = Math.round(W * img.naturalHeight / img.naturalWidth), pad = Math.round(W * 0.05);
		look.length = 0;
		flier.width = W; flier.height = H + 2 * pad;
		const cutAt = img.naturalHeight * 0.5, sx = img.naturalWidth / W, wide = 4;
		(function one() { // one moment at a time, whenever the page has nothing better to do
			const n = look.length, c = document.createElement("canvas"), g = c.getContext("2d");
			c.width = W; c.height = H + 2 * pad;
			// Only the scarf waves: the rest in one piece.
			const still = Math.ceil(0.44 * W / wide) * wide;
			g.drawImage(img, still * sx, 0, img.naturalWidth - still * sx, img.naturalHeight, still, pad, W - still, H);
			for (let x = 0; x < still; x += wide) {
				const u = x / W, k = Math.pow(clamp((0.44 - u) / 0.44), 1.1), a = Math.sin(u * 11 + n / 12 * Math.PI * 2);
				const up = a * k * W * 0.034, low = Math.sin(u * 8 + n / 12 * Math.PI * 2 + 1) * k * W * 0.012;
				g.drawImage(img, x * sx, 0, wide * sx, cutAt, x, pad + up, wide, H / 2);
				g.drawImage(img, x * sx, cutAt, wide * sx, cutAt, x, pad + H / 2 + low, wide, H / 2);
			}
			look.push(c);
			if (look.length < 12) idle(one); else wake();
		})();
	}

	// Where he should be when this line of the page is read: x, y on the page, how large, which way he flies.
	function place(line) {
		const n = stops.length;
		let i = 0;
		while (i < n - 1 && line > stops[i + 1].y) i++;
		if (line <= stops[0].y) return { x: stops[0].x, y: stops[0].y, big: 0, at: 0, side: 1 };
		if (i === n - 1) return { x: stops[i].x, y: stops[i].y, big: 0, at: i, gone: false, side: 1 };
		const a = stops[i], b = stops[i + 1];
		const rest = i === 0 ? 0 : 0.14; // he stays a while where he is
		let t = ((line - a.y) / (b.y - a.y) - rest) / (1 - rest - 0.12);
		const at = t >= 1 ? i + 1 : i;
		t = clamp(t);
		const e = t * t * (3 - 2 * t), side = Math.abs(b.x - a.x) > w * 0.12 ? (b.x >= a.x ? 1 : -1) : (i % 2 ? 1 : -1);
		const out = Math.sin(Math.PI * t);
		return {
			x: a.x + (b.x - a.x) * e + side * out * (small ? w * 0.2 : Math.min(w * 0.05, 60)),
			y: a.y + (b.y - a.y) * (t * 0.7 + e * 0.3) - out * Math.min(h * 0.06, 50),
			big: Math.min(1, Math.min(t, 1 - t) * 6), at, gone: t > 0.02 && t < 1, side,
		};
	}

	function dab(x, y, turn, long, wide, colour, vx = 0, vy = 0, life = 1.6) {
		const k = small ? 0.66 : 1;
		if (dabs.length < (small ? 220 : 420)) dabs.push({ x, y, turn, long: long * k, wide: wide * k, s: stamp(colour), vx, vy, age: 0, life: life * (0.75 + Math.random() * 0.5) });
	}

	function splash(x, y, width, height, colours, many = 30) {
		for (let k = 0; k < many; k++) {
			const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 300;
			dab(x + Math.cos(a) * width * 0.12, y + Math.sin(a) * height * 0.12, a, 18 + Math.random() * 40, 5 + Math.random() * 8,
				colours[k % colours.length], Math.cos(a) * v, Math.sin(a) * v - 40, 1.0);
		}
	}

	// The way he flies, laid down once as strokes: broad between the frames, nothing over a picture, and thin where words stand.
	// Between every two frames it has a canvas of its own, lying on the page.
	let ways = [];
	function lay_trail() {
		for (const s of ways) s.c.remove();
		ways = [];
		let seed = 7;
		const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		const keep = pieces.map((p) => { const r = $(".frame", p).getBoundingClientRect(); return [r.left, r.top + sy, r.right, r.bottom + sy]; }), words = [];
		for (const e of [...$$("figcaption > *", wall), ...$$(".lost-words > *", wall)]) {
			const r = e.getBoundingClientRect();
			if (r.width) words.push([r.left - 14, r.top + sy - 10, r.right + 14, r.bottom + sy + 10]);
		}
		const broad = size * (small ? 0.34 : 0.4), lanes = 7;
		for (let i = 0; i < stops.length - 1; i++) {
			const cols = i === 0 ? first : paints[i - 1], all = [];
			let p = null;
			for (let line = stops[i].y; line < stops[i + 1].y; line += small ? 7 : 9) {
				const q = place(line);
				if (p && Math.hypot(q.x - p.x, q.y - p.y) > 1) {
					const way = Math.atan2(q.y - p.y, q.x - p.x);
					for (let n = 0; n < 3; n++) {
						const lane = Math.floor(any() * lanes), off = ((lane + any()) / lanes - 0.5) * broad * (0.35 + 0.65 * q.big);
						const x = q.x - Math.sin(way) * off, y = q.y + Math.cos(way) * off, long = (46 + any() * 64) * (small ? 0.7 : 1);
						const ex = Math.abs(Math.cos(way)) * long * 0.5, ey = Math.abs(Math.sin(way)) * long * 0.5;
						const on = (m) => (r) => x + ex * m > r[0] && x - ex * m < r[2] && y + ey * m > r[1] && y - ey * m < r[3];
						if (keep.some(on(0.45))) continue;
						const thin = words.some(on(0.5));
						all.push({ x, y, line, turn: way + (any() - 0.5) * 0.14, long, wide: (7 + any() * 9) * (small ? 0.75 : 1), stay: (0.6 + 0.4 * any()) * (thin ? 0.32 : 1), s: stamp(cols[(lane + (any() < 0.2 ? 1 : 0)) % cols.length]) });
					}
				}
				p = q;
			}
			if (!all.length) continue;
			const x0 = Math.max(0, Math.floor(Math.min(...all.map((d) => d.x)) - 70)), x1 = Math.min(w, Math.ceil(Math.max(...all.map((d) => d.x)) + 70));
			const y0 = Math.floor(Math.min(...all.map((d) => d.y)) - 70), y1 = Math.ceil(Math.max(...all.map((d) => d.y)) + 70);
			const c = document.createElement("canvas");
			c.className = "way"; c.width = c.height = 0; c.setAttribute("aria-hidden", "true");
			c.style.cssText = `left:${x0}px;top:${y0 - wallTop}px;width:${x1 - x0}px;height:${y1 - y0}px`;
			ways.push({ c, g: null, all, x0, y0, x1, y1, half: 0, full: 0 });
			wall.append(c);
		}
	}
	// A stroke is set down under him, first short, then whole; whoever goes back up takes it off again.
	function put(s, d, much) {
		const c = Math.cos(d.turn) * dpr, v = Math.sin(d.turn) * dpr;
		s.g.globalAlpha = d.stay * (much < 1 ? 0.7 : 1);
		s.g.setTransform(c, v, -v, c, (d.x - s.x0) * dpr, (d.y - s.y0) * dpr);
		s.g.drawImage(d.s, -d.long / 2, -d.wide / 2, d.long * much, d.wide);
	}
	function paint_way(s) {
		const far = Math.max(s.y0 - sy - h, sy - s.y1);
		if (far > h * 1.5) { if (s.g) { s.c.width = s.c.height = 0; s.g = null; } return; } // far away it needs no memory
		if (far > h * 0.6 && !s.g) return;
		if (!s.g) { s.c.width = Math.round((s.x1 - s.x0) * dpr); s.c.height = Math.round((s.y1 - s.y0) * dpr); s.g = s.c.getContext("2d"); s.half = s.full = 0; }
		let half = s.half, full = s.full;
		const all = s.all, a = he.line - 38, b = he.line - 84;
		while (half < all.length && all[half].line < a) half++;
		while (half > 0 && all[half - 1].line >= a) half--;
		while (full < all.length && all[full].line < b) full++;
		while (full > 0 && all[full - 1].line >= b) full--;
		if (half < s.half) {
			s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.clearRect(0, 0, s.c.width, s.c.height);
			s.half = full; s.full = 0;
		}
		for (let i = s.full; i < full; i++) put(s, all[i], 1);
		for (let i = Math.max(s.half, full); i < half; i++) put(s, all[i], 0.5);
		s.half = half; s.full = full;
	}

	// A stroke of a brush that has several colours on it, each keeping to its own hairs.
	function stroke(x, y, dx, dy, colours, broad) {
		const far = Math.hypot(dx, dy), way = Math.atan2(dy, dx), n = Math.min(6, Math.ceil(far / 8));
		for (let i = 0; i < n; i++) {
			const hair = Math.random() - 0.5, lane = colours[Math.floor((hair + 0.5) * colours.length * 0.999)];
			const f = i / n, off = hair * broad;
			dab(x + dx * f - Math.sin(way) * off, y + dy * f + Math.cos(way) * off, way + (Math.random() - 0.5) * 0.16, 38 + Math.random() * 60, 6 + Math.random() * 9, lane);
		}
	}

	// Paint that flies about: on a small sheet that is laid where it happens, and gone afterwards.
	const sheet = { x: 0, y: 0, w: 0, h: 0, out: false };
	function aim(x, y) {
		const nx = Math.round(clamp(x - sheet.w / 2, 0, w - sheet.w)), ny = Math.round(y - sheet.h / 2);
		if (nx !== sheet.x || ny !== sheet.y) { sheet.x = nx; sheet.y = ny; dabs.length = 0; }
		spray.style.transform = `translate(${sheet.x}px, ${sheet.y - wallTop}px)`;
	}
	function sprinkle(dt) {
		if (!dabs.length) { if (sheet.out) { sheet.out = false; spray.style.display = "none"; } return false; }
		if (!sheet.out) { sheet.out = true; spray.style.display = "block"; }
		const k = sheet.k;
		pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, spray.width, spray.height);
		dabs = dabs.filter((d) => (d.age += dt) < d.life);
		for (const d of dabs) {
			d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - 3.2 * dt; d.vy = d.vy * (1 - 3.2 * dt) + 34 * dt;
			const f = d.age / d.life, c = Math.cos(d.turn) * k, s = Math.sin(d.turn) * k, wide = d.wide * (1 - f * 0.5);
			pen.globalAlpha = Math.min(1, (1 - f) * 1.7) * 0.94;
			pen.setTransform(c, s, -s, c, (d.x - sheet.x) * k, (d.y - sheet.y) * k);
			pen.drawImage(d.s, -d.long / 2, -wide / 2, d.long, wide);
		}
		return true;
	}

	function fly(now, dt) {
		const y0 = sy;
		if (!stops.length) return false;
		const flakes = sprinkle(dt), on = y0 + h > stops[0].y - h && y0 < bottom + h * 0.5;
		if (!on) { if (seenHim) { seenHim = false; flier.style.visibility = "hidden"; } he.set = false; return flakes; }
		const to = place(y0 + h * 0.56);
		if (!he.set) Object.assign(he, { x: to.x, y: to.y, big: to.big, side: to.side, face: to.side, line: y0 + h * 0.56, set: true });
		const k = 1 - Math.exp(-dt * 7.5), ox = he.x, oy = he.y;
		he.line += (y0 + h * 0.56 - he.line) * k;
		he.x += (to.x - he.x) * k; he.y += (to.y - he.y) * k; he.big += (to.big - he.big) * (1 - Math.exp(-dt * 9));
		const dx = he.x - ox, dy = he.y - oy, far = Math.hypot(dx, dy);
		if (far > 0.4 && Math.abs(dx) > 0.35) he.side = dx > 0 ? 1 : -1;
		else if (far <= 0.4) he.side = to.side;
		he.face += (he.side - he.face) * (1 - Math.exp(-dt * 11)); // he turns, he does not flip
		const want = far > 0.4 ? clamp(Math.atan2(dy, Math.abs(dx) + 1.5) * 0.7, -0.5, 0.8) : 0.05 * Math.sin(now / 900);
		he.turn += (want - he.turn) * (1 - Math.exp(-dt * 6));

		for (let i = 0; i < pieces.length; i++) {
			const s = stops[i + 1];
			if (i + 1 <= to.at && !s.lit && (Math.hypot(he.x - s.x, he.y - s.y) < h * 0.2 || to.gone || i + 1 < to.at)) {
				s.lit = true;
				pieces[i].classList.add("lit");
				if (i + 1 === to.at && !to.gone) { aim(s.x, s.y); splash(s.x, s.y, s.w, s.h, paints[i]); }
			}
		}

		for (const s of ways) paint_way(s);
		const see = look.length > 11 && he.big > 0.02;
		if (see) {
			const s = 0.35 + 0.65 * he.big, n = Math.floor(now / 75) % 12, high = size * flier.height / flier.width;
			if (n !== shown) { shown = n; him.clearRect(0, 0, flier.width, flier.height); him.drawImage(look[n], 0, 0); }
			const face = s * (Math.abs(he.face) < 0.12 ? 0.12 * he.side : he.face);
			flier.style.transform = `translate(${(he.x - size * 0.55).toFixed(2)}px, ${(he.y - wallTop - high * 0.5 + Math.sin(now / 420) * 4 * he.big).toFixed(2)}px) scale(${face.toFixed(4)}, ${s.toFixed(4)}) rotate(${he.turn.toFixed(4)}rad)`;
			flier.style.opacity = Math.min(1, he.big * 1.6).toFixed(3);
		}
		if (see !== seenHim) { seenHim = see; flier.style.visibility = see ? "visible" : "hidden"; }
		return flakes || !(far < 0.05 && he.big < 0.01 && Math.abs(he.side - he.face) < 0.02);
	}

	if (!calm) {
		measures.push(() => {
			w = lastW; h = lastH; small = w < 760;
			dpr = Math.min(devicePixelRatio || 1, 2);
			size = clamp(w * 0.15, small ? 132 : 150, 240);
			flier.style.width = size + "px";
			wallTop = wall.getBoundingClientRect().top + sy;
			sheet.w = Math.min(w, 1300); sheet.h = small ? 760 : 940; sheet.k = Math.min(dpr, 1.5);
			spray.width = Math.round(sheet.w * sheet.k); spray.height = Math.round(sheet.h * sheet.k);
			spray.style.width = sheet.w + "px"; spray.style.height = sheet.h + "px";
			const d = step.getBoundingClientRect(), old = stops;
			stops = [{ x: w * 0.5, y: d.bottom + sy + h * 0.05 }];
			pieces.forEach((p, i) => {
				const r = $(".frame", p).getBoundingClientRect();
				stops.push({ x: r.left + r.width / 2, y: r.top + sy + r.height / 2, w: r.width, h: r.height, lit: !!(old[i + 1] && old[i + 1].lit) });
			});
			bottom = stops[stops.length - 1].y + h;
			lay_trail();
		});
		jobs.push(fly);
		wall.append(flier);
		const img = new Image();
		new IntersectionObserver((s, o) => { if (s.some((e) => e.isIntersecting)) { o.disconnect(); img.src = "a/glide.webp"; img.decode().then(() => scarves(img)).catch(() => {}); } }, { rootMargin: "100% 0px" }).observe(wall);
	}

	// The lamps light the wall's own silk: a brighter piece of it, laid exactly over the dark one.
	measures.push(() => {
		const a = wall.getBoundingClientRect();
		for (const p of pieces) {
			const r = p.getBoundingClientRect();
			p.style.setProperty("--sx", ((a.width - 400) / 2 - (r.left - a.left - r.width * 0.26)).toFixed(1) + "px");
			p.style.setProperty("--sy", (-(r.top - a.top - r.height * 0.34)).toFixed(1) + "px");
		}
	});

	/* ---------- the lost things ---------- */

	const home = $("#home"), tale = $("#said"), scene = $("video", home), wish = $(".wish", home), plate = $("#whose");
	const asks = [
		{ wants: "key", at: [36, 7, 27], film: "bird", after: "Off it goes.", who: "Carel Fabritius", what: "The Goldfinch", ask: tale.textContent },
		{ wants: "compass", at: [40, 55, 22], film: "gust", after: "The storm lifts.", who: "Willem van de Velde the Younger", what: "The Gust", ask: "A ship has lost its way." },
		{ wants: "fish", at: [17, 11, 27], film: "lion", after: "Good night, lion.", who: "Henri Rousseau", what: "The Sleeping Gypsy", ask: "Now, what would a lion like?" },
	];
	const scenes = $$(".scene", home).reverse();
	let turn = 0, busy = false;
	const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
	const buttons = $$(".shelf button");

	function thought() {
		const a = asks[turn];
		scenes.forEach((s, i) => s.classList.toggle("on", i === turn));
		plate.innerHTML = `<b>${a.who}</b> <cite>${a.what}</cite>`;
		tale.textContent = a.ask;
		wish.replaceChildren($(`.shelf [data-thing=${a.wants}] picture`).cloneNode(true));
		[wish.style.left, wish.style.top, wish.style.width] = a.at.map((v) => v + "%");
		wish.classList.remove("gone");
	}
	// The thing leaves the shelf in a bow and lands with the one who longs for it.
	function carry(button) {
		const img = $("img", button), a = img.getBoundingClientRect(), b = $(".hole", home).getBoundingClientRect();
		if (calm || !img.animate) return Promise.resolve();
		const go = document.createElement("div"), pic = img.cloneNode();
		go.className = "flies"; pic.src = img.currentSrc; pic.style.width = a.width + "px"; go.append(pic); document.body.append(go);
		const to = { x: b.left + b.width * 0.56 - a.width / 2, y: b.top + b.height * 0.42 - a.height / 2 }, up = Math.min(a.top, to.y) - 70;
		const colours = paints[paints.length - 1];
		const point = (t) => { const c = 1 - t; return { x: a.left * c * c + 2 * c * t * (a.left * 0.4 + to.x * 0.6) + to.x * t * t, y: a.top * c * c + 2 * c * t * up + to.y * t * t }; };
		const steps = Array.from({ length: 21 }, (_, i) => { const t = i / 20, p = point(t); return { transform: `translate(${p.x}px, ${p.y}px) rotate(${(-22 * Math.sin(t * Math.PI)).toFixed(1)}deg) scale(${(1 + 0.35 * Math.sin(t * Math.PI) - 0.25 * t).toFixed(3)})`, opacity: i === 20 ? 0.2 : 1 }; });
		const long = 950, run = go.animate(steps, { duration: long, easing: "cubic-bezier(.45,.05,.4,1)", fill: "forwards" });
		let old = null;
		const began = performance.now();
		aim((a.left + a.width / 2 + to.x + a.width / 2) / 2, (a.top + to.y) / 2 + a.height / 2 + scrollY);
		(function trail() {
			const t = (performance.now() - began) / long;
			if (t >= 1) return;
			const r = go.firstChild.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2 + scrollY;
			if (old) stroke(old.x, old.y, x - old.x, y - old.y, colours, 20);
			old = { x, y }; wake();
			requestAnimationFrame(trail);
		})();
		return run.finished.then(() => { go.remove(); splash(to.x + a.width / 2, to.y + a.height / 2 + scrollY, b.width * 0.5, b.height * 0.5, colours, 18); wake(); });
	}
	async function give(button) {
		if (busy || turn >= asks.length || button.hasAttribute("aria-disabled")) return;
		const a = asks[turn];
		if (button.dataset.thing !== a.wants) {
			button.classList.remove("no"); void button.offsetWidth; button.classList.add("no");
			return;
		}
		busy = true;
		button.setAttribute("aria-disabled", "true");
		if (!scene.src || !scene.src.endsWith(`/${a.film}.mp4`)) scene.src = `a/${a.film}.mp4`;
		wish.classList.add("gone");
		await carry(button);
		const ends = new Promise((ok) => { scene.onended = ok; setTimeout(ok, 11000); });
		scene.loop = false; scene.currentTime = 0;
		if (calm) { scene.addEventListener("loadedmetadata", () => { scene.currentTime = scene.duration - 0.1; scene.classList.add("runs"); }, { once: true }); if (scene.duration) { scene.currentTime = scene.duration - 0.1; scene.classList.add("runs"); } await wait(4000); }
		else {
			scene.onplaying = () => scene.classList.add("runs");
			still(scene);
			await scene.play().catch(() => {});
			setTimeout(() => { tale.textContent = a.after; }, 1800);
			await ends;
			over(scene);
		}
		tale.textContent = a.after;
		await wait(600);
		turn++;
		if (turn < asks.length) {
			thought();
			await wait(50);
			scene.classList.remove("runs");
			await wait(700);
			scene.src = `a/${asks[turn].film}.mp4`; scene.preload = "auto"; scene.load();
		} else tale.textContent = "Three are home. Fifty-seven to go.";
		busy = false;
	}
	for (const b of buttons) b.addEventListener("click", () => give(b));
	new IntersectionObserver((s, o) => { if (s.some((e) => e.isIntersecting)) { o.disconnect(); if (!scene.src) { scene.preload = "auto"; scene.src = "a/bird.mp4"; } } }, { rootMargin: "30% 0px" }).observe(home);

	/* ---------- one painting, then all of them ---------- */

	const all = $(".all"), whole = $("#whole"), moonWords = $(".moon"), allWords = $(".all h2");
	if (!calm) {
		all.style.height = "calc(var(--full) * 3.1)";
		all.classList.add("draws");
		const night = document.createElement("video");
		Object.assign(night, { muted: true, playsInline: true, preload: "none" });
		night.setAttribute("playsinline", ""); night.setAttribute("muted", ""); night.tabIndex = -1;
		night.onended = () => over(night);
		// In units of the game's map, 1280 across: what each picture shows of it, and the canvas of the Starry Night.
		const NIGHT = { x: 676.6, y: 226.9, w: 66.5, h: 54.4 }, MID = { x: 709.8, y: 254.1 };
		// Three layers, moved and enlarged by the compositor alone. u: how large a unit of the map is in the layer itself.
		let far, near, moon, tall = null, top = 0, run = 1, W = 0, H = 0, from = 1, to = 1, was = -1, seen = false, asked = false;
		function layer(what, r) {
			const e = document.createElement("div");
			e.className = "layer"; e.append(what);
			whole.append(e);
			return { ...r, e, u: 1 };
		}
		function picture(name, r) {
			const i = new Image(), l = layer(i, r);
			i.decoding = "async"; i.alt = "";
			i.onerror = () => { if (i.src.endsWith("avif")) i.src = `a/${name}.webp`; };
			i.onload = () => i.decode().catch(() => {}).then(() => { l.e.classList.add("here"); was = -1; wake(); }); // shown only when it is unpacked
			i.src = `a/${name}.avif`;
			return l;
		}
		function sizes() {
			if (!far) return;
			const d = Math.min(devicePixelRatio || 1, 3);
			far.u = to; near.u = (tall ? 7.56 : 5.4) / d; moon.u = from;
			for (const l of [far, near, moon]) { l.e.style.width = (l.w * l.u).toFixed(2) + "px"; l.e.style.height = (l.h * l.u).toFixed(2) + "px"; }
			far.e.style.setProperty("--dusk", 56 * far.u + "px");
		}
		function bring() {
			if (!asked || tall === upright.matches) return;
			tall = upright.matches;
			whole.replaceChildren();
			far = picture(tall ? "wall_far_tall" : "wall_far", { x: tall ? 709.67 - 360 : 0, y: 0, w: tall ? 720 : 1280, h: 628 });
			far.e.classList.add("far");
			near = picture(tall ? "wall_near_tall" : "wall_near", { x: 709.8 - (tall ? 70 : 177.8), y: 254.5 - 100, w: tall ? 140 : 355.6, h: 200 });
			moon = layer(night, NIGHT);
			if (night.readyState > 1) moon.e.classList.add("here");
			if (!night.src) { night.onloadeddata = () => { moon.e.classList.add("here"); was = -1; wake(); }; night.src = "a/moon.mp4"; night.preload = "auto"; night.load(); }
			sizes();
		}
		measures.push(() => {
			top = all.getBoundingClientRect().top + sy;
			run = all.offsetHeight - lastH;
			W = lastW; H = lastH;
			from = Math.min(W * 0.86 / 78, H * 0.58 / 64);
			to = W > H ? Math.max(W / 1280, H * 0.92 / 628) : Math.max(W / 720, H * 0.52 / 628);
			was = -1; bring(); sizes();
		});
		new IntersectionObserver((s) => {
			seen = s[s.length - 1].isIntersecting;
			if (seen) { asked = true; bring(); wake(); } else if (!night.paused) { night.pause(); over(night); }
		}, { rootMargin: "80% 0px" }).observe(all);
		jobs.push(() => {
			if (!seen || !far) return false;
			const p = clamp((sy - top) / run), here = sy > top - H * 0.45 && p < 0.75;
			if (here && alone !== film && night.readyState > 1 && night.paused && !night.ended) { still(night); night.play().catch(() => {}); }
			if (!here && !night.paused) { night.pause(); over(night); }
			if (p === was) return false;
			was = p;
			const e = soft(p, 0.16, 0.84), s = Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * e);
			// From the one painting's middle to the wall's.
			const share = (1 / s - 1 / from) / (1 / to - 1 / from), cx = MID.x + ((W > H ? 640 : MID.x) - MID.x) * share, cy = MID.y + (318 - MID.y) * share;
			const px = W / 2, py = H * (0.44 + 0.02 * e);
			const close = soft(s / to, 1.5, 2.6);
			for (const l of [far, near, moon]) l.e.style.transform = `translate(${(px + (l.x - cx) * s).toFixed(2)}px, ${(py + (l.y - cy) * s).toFixed(2)}px) scale(${(s / l.u).toFixed(5)})`;
			near.e.style.opacity = moon.e.style.opacity = close.toFixed(3);
			moonWords.style.opacity = (1 - soft(p, 0.12, 0.24)).toFixed(3);
			allWords.style.opacity = soft(p, 0.66, 0.8).toFixed(3);
			return false;
		});
	}

	/* ---------- the rest ---------- */

	const words = $(".calm-words");
	if (!calm) new IntersectionObserver((s, o) => { if (s.some((e) => e.isIntersecting)) { words.classList.add("said-so"); o.disconnect(); } }, { threshold: 0.6 }).observe(words);

	addEventListener("scroll", wake, { passive: true });
	addEventListener("resize", measure);
	document.addEventListener("visibilitychange", wake);
	addEventListener("load", () => measure(true));
	if (document.fonts) document.fonts.ready.then(() => measure(true));
	new ResizeObserver(() => measure(true)).observe($(".wall"));
	measure(true);
})();
