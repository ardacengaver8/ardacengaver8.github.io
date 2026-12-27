// He flies from painting to painting as the page is read, a stroke of paint behind him; where he arrives, the light comes on.
(() => {
	const calm = matchMedia("(prefers-reduced-motion: reduce)");

	// Loops play only while they are in sight.
	const loops = document.querySelectorAll("video[loop]");
	const sight = new IntersectionObserver((seen) => {
		for (const s of seen) {
			if (s.isIntersecting && !calm.matches) s.target.play().catch(() => {});
			else s.target.pause();
		}
	}, { threshold: 0.25 });
	loops.forEach((v) => sight.observe(v));

	const film = document.getElementById("film");
	const play = document.getElementById("play");
	if (play) play.addEventListener("click", () => {
		play.closest(".piece").classList.add("playing");
		film.controls = true;
		film.play();
		film.focus();
	});

	const wall = document.getElementById("wall");
	if (!wall || calm.matches) return;
	document.documentElement.classList.add("dark");

	const canvas = document.getElementById("paint");
	const pen = canvas.getContext("2d");
	const flyer = document.getElementById("flyer");
	const pieces = [...wall.querySelectorAll(".piece")];
	const paints = pieces.map((p) => p.dataset.paint.split(" "));
	const first = ["#f7a040", "#d9561c", "#f2c230", "#2f6fc4"];
	let stops = [], w = 0, h = 0, dpr = 1, size = 200, small = false, dabs = [], running = false, last = 0;
	const he = { x: 0, y: 0, turn: 0, side: 1, big: 0, set: false };

	// One dab of a stiff brush, for each colour once.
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

	function measure() {
		const wide = document.documentElement.clientWidth;
		// (A phone's address bar comes and goes while one reads: that is no new page.)
		if (wide !== w || Math.abs(innerHeight - h) > 140) {
			dpr = Math.min(devicePixelRatio || 1, 2);
			w = wide; h = innerHeight;
			canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
			canvas.style.height = h + "px";
		}
		small = w < 760;
		size = flyer.offsetWidth;
		const top = wall.getBoundingClientRect().top + scrollY;
		stops = [{ x: w * 0.5, y: top - h * 0.12 }];
		for (const p of pieces) {
			const r = p.querySelector(".frame").getBoundingClientRect();
			stops.push({ x: r.left + r.width / 2, y: r.top + scrollY + r.height / 2 });
		}
		wake();
	}

	// Where he should be when this line of the page is read: x, y on the page, how large, which way he flies.
	function place(line) {
		const n = stops.length;
		let i = 0;
		while (i < n - 1 && line > stops[i + 1].y) i++;
		if (line <= stops[0].y) return { x: stops[0].x, y: stops[0].y, big: 0, at: 0, side: 1 };
		if (i === n - 1) return { x: stops[i].x, y: stops[i].y, big: 0, at: i, gone: false, side: 1 };
		const a = stops[i], b = stops[i + 1];
		const rest = i === 0 ? 0 : 0.16; // he stays a while where he is
		let t = ((line - a.y) / (b.y - a.y) - rest) / (1 - rest - 0.14);
		const at = t >= 1 ? i + 1 : i;
		t = Math.min(Math.max(t, 0), 1);
		const e = t * t * (3 - 2 * t), side = Math.abs(b.x - a.x) > w * 0.15 ? (b.x >= a.x ? 1 : -1) : (i % 2 ? 1 : -1);
		const out = Math.sin(Math.PI * t);
		return {
			x: a.x + (b.x - a.x) * e + side * out * (small ? w * 0.3 : Math.min(w * 0.05, 60)),
			y: a.y + (b.y - a.y) * t - out * Math.min(h * 0.07, 60),
			big: Math.min(1, Math.min(t, 1 - t) * 6.5), at, gone: t > 0.02 && t < 1, side,
		};
	}

	function dab(x, y, turn, long, wide, colour, vx = 0, vy = 0, life = 1.5) {
		const k = small ? 0.62 : 1;
		if (dabs.length < (small ? 200 : 420)) dabs.push({ x, y, turn, long: long * k, wide: wide * k, s: stamp(colour), vx, vy, age: 0, life: life * (0.7 + Math.random() * 0.6) });
	}

	function splash(i) {
		const s = stops[i + 1], r = pieces[i].querySelector(".frame").getBoundingClientRect();
		for (let k = 0; k < 34; k++) {
			const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 300;
			dab(s.x + Math.cos(a) * r.width * 0.12, s.y + Math.sin(a) * r.height * 0.12, a, 18 + Math.random() * 38, 6 + Math.random() * 9,
				paints[i][k % paints[i].length], Math.cos(a) * v, Math.sin(a) * v - 40, 1.0);
		}
	}

	function frame(now) {
		const dt = Math.min((now - last) / 1000, 0.05);
		last = now;
		const to = place(scrollY + h * 0.56);
		if (!he.set) { Object.assign(he, { x: to.x, y: to.y, big: to.big, side: to.side, set: true }); }
		const k = 1 - Math.exp(-dt * 7.5);
		const ox = he.x, oy = he.y;
		he.x += (to.x - he.x) * k; he.y += (to.y - he.y) * k; he.big += (to.big - he.big) * (1 - Math.exp(-dt * 9));
		const dx = he.x - ox, dy = he.y - oy, far = Math.hypot(dx, dy);
		if (far > 0.4 && Math.abs(dx) > 0.3) he.side = dx > 0 ? 1 : -1;
		else if (far <= 0.4) he.side = to.side;
		const want = far > 0.4 ? Math.max(-0.5, Math.min(0.75, Math.atan2(dy, Math.abs(dx) + 1.5) * 0.7)) : 0.06;
		he.turn += (want - he.turn) * (1 - Math.exp(-dt * 6));

		// Paint behind him, in the colours of the painting he comes from.
		if (far > 0.6 && he.big > 0.15) {
			const mix = to.at === 0 ? first : paints[Math.min(to.at, paints.length) - 1];
			const n = Math.min(5, Math.ceil(far / 9)), way = Math.atan2(dy, dx);
			for (let i = 0; i < n; i++) {
				const back = size * (0.22 + 0.2 * Math.random()) * he.big, off = (Math.random() - 0.5) * size * 0.2 * he.big, f = i / n;
				dab(ox + dx * f - Math.cos(way) * back - Math.sin(way) * off, oy + dy * f - Math.sin(way) * back + Math.cos(way) * off,
					way + (Math.random() - 0.5) * 0.35, 30 + Math.random() * 54, 9 + Math.random() * 11, mix[(Math.random() * mix.length) | 0]);
			}
		}
		for (let i = 0; i < pieces.length; i++) {
			if (i + 1 <= to.at && !pieces[i].classList.contains("lit") && (Math.hypot(he.x - stops[i + 1].x, he.y - stops[i + 1].y) < h * 0.2 || to.gone || i + 1 < to.at)) {
				pieces[i].classList.add("lit");
				if (i + 1 === to.at && !to.gone) splash(i);
			}
		}

		const bob = Math.sin(now / 420) * 4 * he.big;
		flyer.style.opacity = Math.min(1, he.big * 1.6).toFixed(3);
		flyer.style.transform = `translate(${(he.x - size / 2).toFixed(1)}px, ${(he.y - scrollY - size * 0.24 + bob).toFixed(1)}px) scale(${(he.side * (0.35 + 0.65 * he.big)).toFixed(3)}, ${(0.35 + 0.65 * he.big).toFixed(3)}) rotate(${he.turn.toFixed(3)}rad)`;

		pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		pen.clearRect(0, 0, w, h);
		dabs = dabs.filter((d) => (d.age += dt) < d.life);
		for (const d of dabs) {
			d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - 3.2 * dt; d.vy = d.vy * (1 - 3.2 * dt) + 60 * dt;
			const f = d.age / d.life, y = d.y - scrollY;
			if (y < -80 || y > h + 80) continue;
			pen.globalAlpha = Math.min(1, (1 - f) * 1.7) * 0.92;
			pen.translate(d.x, y); pen.rotate(d.turn);
			pen.drawImage(d.s, -d.long / 2, -d.wide / 2 * (1 - f * 0.5), d.long, d.wide * (1 - f * 0.5));
			pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		}
		pen.globalAlpha = 1;

		const still = far < 0.05 && dabs.length === 0 && he.big < 0.01;
		const gone = wall.getBoundingClientRect().bottom < -h * 0.3 && dabs.length === 0;
		if (still || gone || document.hidden) running = false;
		else requestAnimationFrame(frame);
	}

	function wake() {
		if (running) return;
		running = true;
		last = performance.now();
		requestAnimationFrame(frame);
	}

	addEventListener("scroll", wake, { passive: true });
	addEventListener("resize", measure);
	document.addEventListener("visibilitychange", wake);
	addEventListener("load", measure);
	new ResizeObserver(measure).observe(wall);
	measure();
})();
