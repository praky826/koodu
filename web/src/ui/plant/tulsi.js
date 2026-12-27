/* Koodu's living tulsi. One pure function of (growth, time): draw(ctx, options).
   growth g runs 0..4 through the five stages: seed, sprout, young, full, flowering.
   Everything is a 3D point, bent by wind, projected and shaded. No images, no library. */
const Tulsi = (() => {
  const { sin, cos, PI, max, min, abs, sqrt, exp, hypot, pow } = Math, TAU = PI * 2
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x
  const mix = (a, b, k) => a + (b - a) * k
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x) }
  const spring = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - exp(-6 * x) * cos(8.2 * x) * (1 - x * .0)      // small overshoot
  const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296))
  const V = (x, y, z) => [x, y, z]
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const norm = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
  const mixc = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
  const ramp = (stops, x) => { x = clamp(x) * (stops.length - 1); const i = min(stops.length - 2, x | 0); return mixc(stops[i], stops[i + 1], x - i) }

  // Light and colour for each time of day.
  const MOODS = {
    calm: { sky: ['#dfe8dc', '#e6ece2', '#edf1ea'], floor: ['#d5dfd1', '#c9d5c5'], orb: '#ffffff', orbA: .5, leaf: ['#133a24', '#23633a', '#3f8a49', '#7fb45f', '#c9df97'], light: [-.5, .7, .5], kolam: '#ffffff', haze: '#ffffff', tree: '#8fbf9f' },
    night: { sky: ['#07130e', '#0d2419', '#1b4430'], floor: ['#16382a', '#081610'], orb: '#b9ecb0', orbA: .36, leaf: ['#0a2a1a', '#1b5a35', '#3f9150', '#8fce74', '#dcf3ae'], light: [-.5, .72, .5], kolam: '#eef6dc', haze: '#2c6a49', tree: '#0a1d14' },
    dawn: { sky: ['#16382f', '#4d7d62', '#f0cf9c'], floor: ['#7a8f63', '#24493a'], orb: '#fff0c9', orbA: .75, leaf: ['#12402a', '#2b7440', '#5aa551', '#a5d672', '#f0f6b8'], light: [-.6, .6, .55], kolam: '#fffaf0', haze: '#e7c793', tree: '#1f4d3b' },
    chai: { sky: ['#40231a', '#a8532d', '#f6b45f'], floor: ['#a9592f', '#40211a'], orb: '#ffe2a0', orbA: .8, leaf: ['#1d3a1e', '#3f742f', '#79a63f', '#c5d861', '#fff0a6'], light: [.62, .5, .6], kolam: '#fff6e4', haze: '#ffbe72', tree: '#4a2a1c' },
    day: { sky: ['#8fc7b2', '#c9e6cf', '#f7f3dc'], floor: ['#e6dfc2', '#b9c79c'], orb: '#ffffff', orbA: .8, leaf: ['#174a2b', '#2f7d42', '#5cad52', '#a0d56c', '#e4f5ac'], light: [-.5, .7, .5], kolam: '#ffffff', haze: '#ffffff', tree: '#8fbf9f' },
  }
  for (const m of Object.values(MOODS)) { for (const k of ['sky', 'floor', 'leaf']) m[k] = m[k].map(rgb); for (const k of ['orb', 'kolam', 'haze', 'tree']) m[k] = rgb(m[k]); m.light = norm(m.light) }
  const mood = (a, b, k) => {
    const A = MOODS[a], B = MOODS[b || a]; if (!b || !k) return A; if (k >= 1) return B
    const o = {}; for (const key in A) o[key] = typeof A[key] === 'number' ? mix(A[key], B[key], k) : Array.isArray(A[key][0]) ? A[key].map((c, i) => mixc(c, B[key][i], k)) : A[key].map((c, i) => mix(c, B[key][i], k))
    return o
  }

  // A leaf with no water: olive, straw, then brown. Each leaf turns at its own moment.
  const DRY = ['#2b2114', '#6a4f28', '#a07c40', '#cba85f', '#ead9a6'].map(rgb), hash = n => { const v = sin(n * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v) }
  const RANK = [0, 3, 4, 7, 8, 11, 1, 2, 5, 6, 9, 10]
  // ---- the plant's plan, fixed once ----
  const R = rng(77), N = 8, H = 1
  const stemLen = g => { const p = [[0, 0], [.35, .02], [1, .25], [2, .56], [3, .86], [4, H]]; for (let i = 1; i < p.length; i++) if (g <= p[i][0]) return mix(p[i - 1][1], p[i][1], ease((g - p[i - 1][0]) / (p[i][0] - p[i - 1][0])) * .5 + .5 * (g - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return H }
  const bornAt = h => { let a = 0, b = 4; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; stemLen(m) < h ? a = m : b = m } return a }
  const nodes = [.14, .25, .37, .49, .61, .72, .82, .9].map((h, i) => ({ h, az: i * PI / 2 + .5 + (R() - .5) * .35, size: [.15, .26, .29, .29, .265, .23, .19, .15][i], b: bornAt(h) - .12, i }))
  const branches = []
  nodes.slice(1, 7).forEach((n, i) => [0, PI].forEach((side, k) => branches.push({
    n, az: n.az + side + (R() - .5) * .3, len: [.5, .52, .46, .39, .31, .24][i] * (1 + (R() - .5) * .16), b: 1.55 + i * .2 + k * .12, up: .62 + i * .06, seed: R() * 9,
    pairs: [.2, .38, .56, .73, .88].slice(0, i > 3 ? 4 : 5).map((s, j) => ({ s, az: j * PI / 2 + PI / 2 + (R() - .5) * .4, size: [.19, .195, .175, .145, .115][j] * (1 + (R() - .5) * .16), j })),
    spike: .15 + R() * .05,
  })))

  // leaf half-widths along the midrib, with soft teeth
  const LS6 = [0, .16, .36, .58, .8, 1], LS = [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1], lw = s => .36 * pow(sin(PI * pow(s, .72)), .82), LW = LS.map(lw), LW6 = LS6.map(lw)

  function draw(ctx, o) {
    const t = o.t || 0, S = o.size, M = o.m || mood(o.mood || 'night'), rot = o.rot ?? .28 * sin(t * .17), push = o.push || 0
    const dry = 1 - clamp(o.hp ?? 1), tone = []
    const leafTone = d => { const i = (d * 12 + .5) | 0; return tone[i] ??= M.leaf.map((c, j) => mixc(c, mixc(DRY[j], c, .14), i / 12)) }
    const gust = .55 + .45 * sin(t * .31) * sin(t * .13 + 1), windy = o.wind ?? 1
    const wind = (h, ph) => windy * gust * (sin(t * 1.15 - h * 1.7 + ph) * .62 + sin(t * 2.23 - h * 2.6 + ph * 1.7) * .26 + .28) + push * (.5 + h)
    const windz = (h, ph) => windy * gust * sin(t * .83 - h * 1.4 + ph + 2) * .5
    // a drop of water sends a wave up the plant
    const waves = (o.waves || []).filter(w => t >= w && t < w + 3.2)
    const lift = h => waves.reduce((a, w) => { const T = t - w, d = h - T * .62; return a + exp(-d * d / .018) * exp(-T * .55) }, 0)
    const cr = cos(rot), sr = sin(rot), tilt = .17, ct = cos(tilt), st = sin(tilt), cam = 4.4
    const P = p => { const x = p[0] * cr + p[2] * sr, z = -p[0] * sr + p[2] * cr, y = p[1] * ct - z * st, zz = p[1] * st + z * ct, k = cam / (cam - zz); return [o.x + x * S * k, o.y - y * S * k, zz, k] }
    const Lg = M.light, Lm = [Lg[0] * cr - Lg[2] * sr, Lg[1], Lg[0] * sr + Lg[2] * cr], list = []

    function stem(base, dir, len, seg, w0, w1, ph, h0, curve, col) {
      const pts = [base], dirs = [dir]; let p = base, d = dir
      for (let i = 1; i <= seg; i++) {
        const h = h0 + len * i / seg, bx = wind(h, ph) * .34 * (len + .12) / seg, bz = windz(h, ph) * .3 * (len + .12) / seg
        d = norm([d[0] + bx + curve[0] / seg, d[1] + curve[1] / seg, d[2] + bz + curve[2] / seg]); p = add(p, d, len / seg); pts.push(p); dirs.push(d)
      }
      const q = pts.map(P)
      for (let i = 0; i < seg; i++) list.push({ z: (q[i][2] + q[i + 1][2]) / 2 - .012, f: () => {
        const w = mix(w0, w1, i / seg) * S * q[i][3], glow = clamp(lift(h0 + len * i / seg))
        ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q[i][0], q[i][1]); ctx.lineTo(q[i + 1][0], q[i + 1][1])
        ctx.lineWidth = w; ctx.strokeStyle = css(mixc(col[0], o.amber ? [255, 176, 84] : [226, 250, 170], glow * .8)); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(q[i][0] - w * .2, q[i][1]); ctx.lineTo(q[i + 1][0] - w * .2, q[i + 1][1]); ctx.lineWidth = w * .34; ctx.strokeStyle = css(mixc(col[1], [255, 255, 220], glow)); ctx.stroke()
      } })
      const at = s => { const f = clamp(s) * seg, i = min(seg - 1, f | 0), k = f - i; return [pts[i].map((v, j) => mix(v, pts[i + 1][j], k)), norm(add(dirs[i], dirs[i + 1], k))] }
      return at
    }

    function leaf(p, D, az, size, u, ph, h, young) {
      if (u <= .01) return
      const ha = hash(ph * 3.7 + size * 91), ld = clamp(dry * 1.8 - ha * .75), gone = clamp((dry - .56 - hash(ph * 7.3 + size * 53) * .4) / .06); if (gone >= 1) return
      const LT = ld > .02 ? leafTone(ld) : M.leaf, fine = size * S > 36, A5 = fine ? LS : LS6, B5 = fine ? LW : LW6, n = A5.length - 1, h2 = n >> 1, grow = spring(u), sz = size * grow * (1 - .3 * ld) * (1 - gone), li = lift(h)
      const ref = abs(D[1]) > .2 ? V(0, 0, 1) : V(0, 1, 0), a1 = norm(cross(D, ref)), a2 = cross(D, a1)
      const A = add(a1.map(v => v * cos(az)), a2, sin(az))
      const open = mix(.12, 1.06 + (young ? -.04 : .12), ease(u * 1.15)) - li * .55 + ld * 1.05 + wind(h, ph) * .1 + windy * sin(t * 2.9 + ph * 5) * .035
      const W0 = cross(D, A), tw = windy * sin(t * 1.9 + ph * 3) * .13 * gust + (sin(ph * 9) * .16)
      const fold = mix(1.25, .3, ease(u * 1.2)) + ld * .62, droop = .95 * ease(u) * (young ? .55 : 1) - li * .3 + ld * 1.7
      let m = add(D.map(v => v * cos(open)), A, sin(open)), pos = add(p, m, sz * .1)
      const mid = [], L = [], Rr = []; let N1, W, mm
      const root = P(p)
      for (let i = 0; i <= n; i++) {
        const s = A5[i]
        W = norm(add(W0, cross(m, W0), tw * s)); const Nn = norm(cross(W, m)); if (i === h2) { N1 = Nn; mm = m }
        const w = B5[i] * sz * mix(.4, 1, ease(u * 1.3)), up = sin(fold) * w, out = cos(fold) * w, wav = sin(s * 9 + ph * 4) * (.012 + ld * .05) * sz
        mid.push(P(pos)); L.push(P(add(add(pos, W, -out), Nn, up + wav))); Rr.push(P(add(add(pos, W, out), Nn, up - wav)))
        m = norm([m[0], m[1] - droop / n, m[2]]); if (i < n) pos = add(pos, m, sz * (A5[i + 1] - s))
      }
      const tip = mid[n], z = mid[h2][2], occl = clamp(.62 + z * .55 + h * .28, .3, 1.08)
      const side = (E, sg) => {
        const nrm = norm(add(add([0, 0, 0], N1, cos(fold)), W, -sg * sin(fold)))
        const l = dot(nrm, Lm), facing = -(nrm[0] * sr) + nrm[2] * cr + nrm[1] * .35
        const lit = l > 0 ? .3 + .62 * l : .3 + .34 * -l            // light through the back of a leaf
        const v = clamp((lit * occl) + (young ? .17 : 0) + li * .5 + (facing < 0 ? -.05 : 0), .04, 1)
        const gr = fine ? ctx.createLinearGradient(mid[0][0], mid[0][1], tip[0], tip[1]) : null
        if (fine) {        gr.addColorStop(0, css(ramp(LT, v * .7))); gr.addColorStop(.55, css(ramp(LT, v))); gr.addColorStop(1, css(ramp(LT, min(1, v * 1.16 + .05)))) }
        ctx.beginPath(); ctx.moveTo(mid[0][0], mid[0][1])
        for (let i = 1; i <= n; i++) { const a = E[i - 1], b = E[i], c = mid[i], nx = b[0] - c[0], ny = b[1] - c[1]; ctx.quadraticCurveTo((a[0] + b[0]) / 2 + nx * .13, (a[1] + b[1]) / 2 + ny * .13, b[0], b[1]) }
        for (let i = n - 1; i > 0; i--) ctx.lineTo(mid[i][0], mid[i][1])
        ctx.closePath(); ctx.fillStyle = gr || css(ramp(LT, v * 1.02)); ctx.fill(); if (fine) { ctx.lineWidth = .6; ctx.strokeStyle = gr; ctx.stroke() }
        return v
      }
      list.push({ z, f: () => {
        ctx.beginPath(); ctx.moveTo(root[0], root[1]); ctx.lineTo(mid[0][0], mid[0][1]); ctx.lineWidth = max(.7, .011 * S * min(1, sz * 6)); ctx.strokeStyle = css(ramp(LT, .55 * occl)); ctx.stroke()
        const v = side(L, -1); side(Rr, 1)
        if (o.dew && hash(ph * 5.1 + size * 31) < o.dew * .4) { const q = mid[h2 + (hash(ph) > .5 ? 1 : 0)], R0 = max(1, .009 * S); ctx.fillStyle = 'rgba(226,246,240,.9)'; ctx.beginPath(); ctx.arc(q[0], q[1], R0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q[0] - R0 * .3, q[1] - R0 * .35, R0 * .35, 0, TAU); ctx.fill() }
        const px = hypot(tip[0] - mid[0][0], tip[1] - mid[0][1])
        if (px > 9) {
          ctx.strokeStyle = css(ramp(LT, min(1, v + .3)), .62); ctx.lineWidth = max(.5, px * .016); ctx.beginPath(); ctx.moveTo(mid[0][0], mid[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(mid[i][0], mid[i][1]); ctx.stroke()
          if (fine && px > 24) { ctx.lineWidth = max(.4, px * .009); ctx.globalAlpha *= .6; ctx.beginPath(); for (const i of [1, 3, 5, 7]) for (const E of [L, Rr]) { const a = mid[i], b = E[i + 2]; ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mix(a[0], b[0], .5), mix(a[1], mid[i + 1][1], .5), mix(a[0], b[0], .82), mix(a[1], b[1], .82)) } ctx.stroke(); ctx.globalAlpha /= .6 }
        }
      } })
    }

    function spike(at0, D, len, u, ph, h) {
      if (u <= .01) return
      const L = len * ease(u), at = stem(at0, D, L, 6, .0085, .004, ph, h, [0, .25, 0], [[92, 54, 86], [150, 104, 140]]), whorls = len > .16 ? 9 : 6
      for (let i = 0; i < whorls; i++) {
        const s = (i + .8) / whorls, bloom = spring((u * 1.7 - s * .8)); if (bloom <= .02) continue
        const [p, d] = at(s), a1 = norm(cross(d, V(0, 0, 1))), a2 = cross(d, a1), r = .0225 * (1 - s * .55) * bloom
        for (let k = 0; k < 6; k++) {
          const a = k * TAU / 6 + i * .63, out = add(a1.map(v => v * cos(a)), a2, sin(a)), q = P(add(p, out, r * 1.05)), c = P(add(p, out, r * .5)), l = clamp(.5 + dot(out, Lm) * .5); if (-out[0] * sr + out[2] * cr < -.35) continue; const zz0 = 0
          list.push({ z: q[2] + .004, f: () => {
            const R0 = r * S * q[3]
            ctx.fillStyle = css(mixc(mixc([74, 40, 84], [128, 84, 138], l), [92, 66, 42], clamp(dry * 1.7 - .3))); ctx.beginPath(); ctx.arc(c[0], c[1], R0 * .72, 0, TAU); ctx.fill()
            ctx.fillStyle = css(mixc(mixc([136, 88, 176], [236, 212, 250], l), mixc([120, 88, 56], [190, 158, 112], l), clamp(dry * 1.7 - .3))); ctx.beginPath(); ctx.ellipse(q[0], q[1], R0 * .62, R0 * .44, Math.atan2(q[1] - c[1], q[0] - c[0]), 0, TAU); ctx.fill()
            if (l > .55 && dry < .5) { ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(q[0], q[1], R0 * .17, 0, TAU); ctx.fill() }
          } })
        }
      }
    }

    // ---- assemble: the proposal's shape. Ages are counted in leaf pairs. ----
    const sh = o.sh, hs = n => hash(n * 1.37 + (o.seed || 1) * 17.3), Lx = mix(.135, .245, sh.lf), slump = ease(clamp(dry * 1.25 - .2)), wood = clamp(dry * 1.5 - .4), bare = [[118, 98, 74], [176, 154, 122]]
    const base = V(0, 0, 0), piece = [], cum = []; let L = 0
    for (let i = 0; i < 14; i++) { const q = (i ? .083 * (1 - .016 * i) : .062) * ease((sh.sa - i) / 2.6); L += q; piece.push(q); cum.push(L) }
    if (sh.sa > .05) {
      L = max(L, .008) * (1 - .05 * dry); const cl = cum.map(c => c / (cum[13] || 1)), woody = clamp(sh.wd * .9 + (sh.sa - 4) / 9)
      const col = [mixc([126, 176, 92], [98, 62, 76], woody), mixc([200, 232, 150], [176, 128, 134], woody)].map((c, i) => mixc(c, bare[i], wood)), hook = clamp(1 - sh.sa / 1.6) * 1.6
      const at = stem(base, norm(V(.03, 1, 0)), L, 14, .009 + .008 * clamp(sh.sa / 12) + .026 * sh.wd, .007, 0, 0, V(.05 + hook + slump * .5, -hook * .8 - slump * .35, slump * .12), col)
      const bud = (p, d, q, id, h) => { const u = sh.bl <= 0 ? 0 : clamp((sh.bl - (id ? hs(id) ** 2 * .64 - .1 : -.25)) / .42); if (u > 0) spike(p, d, q, u, hs(id) * 9, h) }
      const sprig = (p, d, az, age, i, id, deep, h0) => {                    // a shoot from a leaf axil
        const ref = norm(cross(d, V(0, 0, 1))), r2 = cross(d, ref), out = add(ref.map(v => v * cos(az)), r2, sin(az)), c = []; let len = 0
        for (let j = 0; j < 8; j++) { const q = (deep ? .06 : .104) * (1 - .05 * j) * (1 - .042 * i) * ease((age - j) / 2.6); if (q <= .0005) break; len += q; c.push(len) }
        if (len < .012) return; const up = (deep ? .7 : .3) + i * .075, t0 = clamp(age / 7)
        const bt = stem(p, norm(add(d.map(v => v * up), out)), len, deep ? 4 : 7, .0055 + .009 * t0 + .006 * sh.wd * (deep ? 0 : 1), .005, hs(id) * 9, h0, V(-out[0] * .3 * (1 - slump), mix(deep ? .7 : .95, -1.15, slump), -out[2] * .3 * (1 - slump)), col)
        for (let j = 0; j < c.length; j++) {
          const u = clamp((age - j + .4) / 2.9), [q, qd] = bt(c[j] / len), a2 = j * PI / 2 + PI / 2 + (hs(id + j) - .5) * .4
          for (const k of [0, PI]) leaf(q, qd, a2 + k, Lx * (deep ? .56 : .74) * (1 - .05 * j), u, hs(id + j * 3.1) * 7 + k, h0 + len * .6, u < .62)
          if (!deep && age > 3 && j % 2) for (const k of [0, 1]) { const as = .52 * (age - 1.05 * j - 2 - .6 * hs(id + j * 7 + k)); if (as > .3) sprig(q, qd, a2 + k * PI, as, i, id * 3.7 + j * 11 + k + 1, 1, h0 + len * .6) }
        }
        const [q, qd] = bt(1); for (const k of [0, PI]) leaf(q, qd, hs(id) * 6 + k, Lx * .3, clamp(age * .7), hs(id) * 5 + k, h0 + len * .7, true)
        if (!deep || age > 1) bud(q, qd, deep ? .15 : .2, id, h0 + len * .6)
      }
      for (let i = 0; i < 14; i++) {
        const u = clamp((sh.sa - i + .4) / 2.9); if (u <= 0) break
        const [p, d] = at(cl[i]), az = i * PI / 2 + .5 + (hs(i) - .5) * .3, hh = cum[i], thin = i < 9 ? clamp((sh.ba - .9 * i - 4) / 6) * .72 : 0
        for (const k of [0, PI]) leaf(p, d, az + k, Lx * (i ? 1 - max(0, i - 3) * .028 : .52) * (1 - thin), u, i + k, hh, u < .62 || sh.sa < 3)
        if (i) for (const k of [0, 1]) { const ab = .56 * (sh.ba - .9 * i - 2 - .5 * hs(i * 2 + k + 40)); if (ab > .15) sprig(p, d, az + k * PI + (hs(i + k * 9) - .5) * .35, ab, i, 100 + i * 2 + k, 0, hh) }
      }
      const [tp, td] = at(1); for (const [k, q] of [[0, 1], [PI, .92], [PI / 2, .55], [-PI / 2, .5]]) leaf(tp, td, 1.1 + sh.sa * 1.57 + k, Lx * mix(.42, .3, sh.bl) * q, clamp(sh.sa * .8) * .85, 20 + k, L, true)
      bud(tp, td, .28, 0, L); list.sort((a, b) => a.z - b.z); ctx.lineJoin = 'round'; for (const c of list) c.f()
    }
    return { tip: P(V(0, L, 0)), P }
  }

  // ---- the pot ----
  function pot(ctx, x, y, S, M, t, g, wet = 0, plain, dry = 0) {          // y is the soil line
    const w = .3 * S, h = .36 * S, L = M.light[0] < 0 ? -1 : 1, warm = M === MOODS.night ? .8 : 1
    const c = (r, gg, b) => css([r * warm, gg * warm, b * warm + (warm < 1 ? 6 : 0)])
    ctx.save()
    const side = ctx.createLinearGradient(x - w, 0, x + w, 0), s = L < 0 ? [0, .28, .7, 1] : [1, .72, .3, 0], cols = [c(214, 112, 72), c(236, 142, 96), c(160, 70, 42), c(84, 34, 24)]
    s.forEach((p, i) => side.addColorStop(p, cols[i]))
    const y0 = y + .05 * S, y1 = y0 + h
    ctx.beginPath(); ctx.moveTo(x - w * .93, y0); ctx.bezierCurveTo(x - w * .98, y0 + h * .45, x - w * .82, y0 + h * .86, x - w * .6, y1); ctx.quadraticCurveTo(x, y1 + .055 * S, x + w * .6, y1); ctx.bezierCurveTo(x + w * .82, y0 + h * .86, x + w * .98, y0 + h * .45, x + w * .93, y0); ctx.closePath(); ctx.fillStyle = side; ctx.fill()
    ctx.save(); ctx.clip()
    if (!plain) {
    // hand-painted band: waves and dots, following the round of the pot
    ctx.strokeStyle = ctx.fillStyle = css([255, 240, 216], .9); ctx.lineWidth = .0085 * S; ctx.lineCap = 'round'
    const band = (a, dy) => [x + sin(a) * w * .93, y0 + h * dy + cos(a) * .045 * S]
    ctx.beginPath(); for (let i = 0; i <= 120; i++) { const a = -PI / 2 + PI * i / 120, q = band(a, .4 + .045 * sin(a * 14)); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]) } ctx.stroke()
    for (const dy of [.27, .55]) { ctx.lineWidth = .005 * S; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const q = band(-PI / 2 + PI * i / 40, dy); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]) } ctx.stroke() }
    for (let i = 0; i < 15; i++) { const a = -PI / 2 + PI * (i + .5) / 15, q = band(a, .66); ctx.beginPath(); ctx.ellipse(q[0], q[1], .0085 * S * max(.3, cos(a)), .0085 * S, 0, 0, TAU); ctx.fill() }
    }
    const sh = ctx.createLinearGradient(0, y0, 0, y0 + h * .24); sh.addColorStop(0, 'rgba(30,8,4,.6)'); sh.addColorStop(1, 'rgba(30,8,4,0)'); ctx.fillStyle = sh; ctx.fillRect(x - w, y0, w * 2, h)
    ctx.restore()
    const rim = (ry, rw, rh, f) => { ctx.beginPath(); ctx.ellipse(x, ry, rw, rh, 0, 0, TAU); ctx.fillStyle = f; ctx.fill() }
    ctx.beginPath(); ctx.moveTo(x - w * 1.08, y); ctx.lineTo(x - w * 1.05, y + .075 * S); ctx.quadraticCurveTo(x, y + .155 * S, x + w * 1.05, y + .075 * S); ctx.lineTo(x + w * 1.08, y); ctx.closePath(); ctx.fillStyle = side; ctx.fill()
    rim(y, w * 1.08, .068 * S, side); rim(y - .002 * S, w * 1.05, .062 * S, css([255, 196, 150], .35)); rim(y + .004 * S, w * .98, .056 * S, c(58, 26, 18))
    const so = ctx.createRadialGradient(x + L * w * .3, y, 0, x, y, w); so.addColorStop(0, css(mixc(mixc([112, 74, 52], [178, 142, 104], dry), [70, 44, 34], wet))); so.addColorStop(1, css(mixc([40, 24, 18], [104, 78, 56], dry * (1 - wet)))); rim(y + .012 * S, w * .95, .048 * S, so)
    const r = rng(5); for (let i = 0; i < 46; i++) { const a = r() * TAU, d = sqrt(r()) * .9; ctx.fillStyle = css(r() > .5 ? [132, 92, 66] : [30, 18, 14], .75); ctx.beginPath(); ctx.ellipse(x + cos(a) * d * w * .92, y + .012 * S + sin(a) * d * .045 * S, .006 * S * (1 + r()), .0035 * S * (1 + r()), 0, 0, TAU); ctx.fill() }
    if (dry > .4) { const q = rng(21); ctx.strokeStyle = css([48, 30, 20], (dry - .4) * 1.5 * (1 - wet)); ctx.lineWidth = .0045 * S; ctx.beginPath(); for (let i = 0; i < 9; i++) { let a = q() * TAU, d = .12 + q() * .2; ctx.moveTo(x + cos(a) * d * w, y + .012 * S + sin(a) * d * .05 * S); for (let k = 0; k < 4; k++) { a += (q() - .5) * .9; d += .15; if (d > .9) break; ctx.lineTo(x + cos(a) * d * w * .95, y + .012 * S + sin(a) * d * .047 * S) } } ctx.stroke() }
    ctx.restore()
  }
  // Leaves that have fallen, on the soil and round the pot.
  function litter(ctx, x, y, fy, S, dry) { const q = rng(33); for (let i = 0; i < 30; i++) { const a = q() * TAU, d = q(), sz = (.028 + q() * .03) * S, on = clamp((dry - .5 - i * .013) / .05), ro = q() * 6; if (on <= 0) continue; const soil = i % 4 == 0, px = x + cos(a) * (soil ? d * .24 : .3 + d * .3) * S, py = soil ? y + .012 * S + sin(a) * d * .035 * S : fy + sin(a) * (.06 + d * .1) * S - (1 - on) * .4 * S; if (!soil && Math.abs(px - x) < .29 * S && py < fy + .03 * S) continue; ctx.save(); ctx.translate(px, py); ctx.rotate(ro); ctx.scale(1, .5); ctx.globalAlpha *= on; ctx.fillStyle = css(DRY[1 + i % 3]); ctx.beginPath(); ctx.moveTo(-sz, 0); ctx.quadraticCurveTo(0, -sz * .8, sz, 0); ctx.quadraticCurveTo(0, sz * .8, -sz, 0); ctx.fill(); ctx.strokeStyle = css(DRY[0], .6); ctx.lineWidth = sz * .09; ctx.beginPath(); ctx.moveTo(-sz, 0); ctx.lineTo(sz, 0); ctx.stroke(); ctx.restore() } }
  function seed(ctx, x, y, S, g, M) {
    const k = clamp(1 - g / .7); if (k <= 0) return
    ctx.save(); ctx.translate(x - .01 * S, y - .012 * S + (1 - k) * .03 * S); ctx.rotate(-.3); ctx.globalAlpha *= ease(k * 2)
    const gr = ctx.createRadialGradient(-.02 * S, -.02 * S, 0, 0, 0, .07 * S); gr.addColorStop(0, '#f0c48c'); gr.addColorStop(.5, '#a8683a'); gr.addColorStop(1, '#4e2a18')
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(0, 0, .062 * S, .042 * S, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,230,190,.45)'; ctx.lineWidth = .005 * S; ctx.beginPath(); ctx.ellipse(0, .004 * S, .05 * S, .02 * S, .1, PI * 1.1, PI * 1.85); ctx.stroke(); ctx.restore()
  }

  // ---- kolam: n dots; one unbroken line weaves twice round them. p of it is drawn. ----
  function kolam(ctx, x, y, r, n, p, M, t, o = {}) {
    const sq = o.flat ? 1 : .3, amp = min(.16, 1.5 / n + .03) * r, pt = (a, s) => { const q = r + s * amp * sin(n * a / 2); return [x + cos(a - PI / 2) * q, y - sin(a - PI / 2) * -q * sq] }
    ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'
    const path = (to, s) => { ctx.beginPath(); const st = 12 * n + 40; for (let i = 0; i <= st * to; i++) { const q = pt(TAU * i / st, s); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]) } }
    const lw = o.lw || max(1, r * .013)
    for (const s of [1, -1]) { path(1, s); ctx.lineWidth = lw * .7; ctx.strokeStyle = css(M.kolam, .2); ctx.stroke() }
    if (p > 0) for (const s of [1, -1]) { path(p, s); ctx.lineWidth = lw * 5; ctx.strokeStyle = css(M.kolam, .1); ctx.stroke(); path(p, s); ctx.lineWidth = lw * 1.25; ctx.strokeStyle = css(M.kolam, .96); ctx.stroke() }
    for (let i = 0; i < n; i++) {
      const a = TAU * (i + .5) / n, q = [x + cos(a - PI / 2) * r, y + sin(a - PI / 2) * r * sq], on = clamp(p * n - i), R0 = (o.dot || r * .022) * (1 + .35 * sin(on * PI))
      if (on > 0) { const gl = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], R0 * 5); gl.addColorStop(0, 'rgba(207,232,166,.6)'); gl.addColorStop(1, 'rgba(207,232,166,0)'); ctx.globalAlpha = on * (.75 + .25 * sin(t * 2 + i)); ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(q[0], q[1], R0 * 5, R0 * 5 * (o.flat ? 1 : .6), 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1 }
      ctx.fillStyle = on > .5 ? '#d6efab' : css(M.kolam, .45); ctx.beginPath(); ctx.ellipse(q[0], q[1], R0, R0 * (o.flat ? 1 : .62), 0, 0, TAU); ctx.fill()
    }
    ctx.restore()
  }

  // ---- the courtyard behind everything. Slow parts are drawn once and kept. ----
  const kept = new Map()
  function backdrop(w, h, M, key, hz) {
    const id = `${w | 0}x${h | 0}:${key}:${hz | 0}`; if (kept.has(id)) return kept.get(id)
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), r = rng(11)
    let gr = x.createLinearGradient(0, 0, 0, hz); M.sky.forEach((s, i) => gr.addColorStop(i / 2, css(s))); x.fillStyle = gr; x.fillRect(0, 0, w, h)
    const ox = w * (M.light[0] < 0 ? .27 : .74), oy = hz * .34, or = max(w, h) * .55
    gr = x.createRadialGradient(ox, oy, 0, ox, oy, or); gr.addColorStop(0, css(M.orb, M.orbA)); gr.addColorStop(.25, css(M.orb, M.orbA * .38)); gr.addColorStop(1, css(M.orb, 0)); x.fillStyle = gr; x.fillRect(0, 0, w, h)
    // three rows of trees, paler with distance
    for (let k = 0; k < 3; k++) {
      const lay = document.createElement('canvas'); lay.width = w; lay.height = h; { const x = lay.getContext('2d'); const col = mixc(mixc(M.sky[2], M.haze, .4), M.tree, .32 + k * .3); x.fillStyle = css(col, .92)
      const y = hz * (1.0 - .02 * k), top = hz * (.3 + k * .12)
      for (let i = 0; i < 9 + k * 3; i++) {
        const tx = (i + r() * .9) / (8.5 + k * 3) * w, cw = w * (.09 + r() * .09), th = top + r() * hz * .2, gap = abs(tx / w - .5) < .2 ? hz * .2 : 0
        for (let j = 0; j < 9; j++) { x.beginPath(); x.ellipse(tx + (r() - .5) * cw * 1.5, th + gap + r() * (y - th - gap) * .75, cw * (.35 + r() * .4), cw * (.3 + r() * .35), r(), 0, TAU); x.fill() }
        x.fillRect(tx - w * .006, th + gap, w * .012, y - th - gap)
      } }
      x.filter = `blur(${(3 - k) * w * .006}px)`; x.drawImage(lay, 0, 0); x.filter = 'none'
    }
    // haze where the wall meets the floor
    gr = x.createLinearGradient(0, hz * .55, 0, hz); gr.addColorStop(0, css(M.haze, 0)); gr.addColorStop(1, css(M.haze, .42)); x.fillStyle = gr; x.fillRect(0, 0, w, hz)
    // low courtyard wall with a coping and jaali openings
    const wt = hz - h * .075; gr = x.createLinearGradient(0, wt, 0, hz); gr.addColorStop(0, css(mixc(M.floor[0], M.haze, .4))); gr.addColorStop(1, css(mixc(M.floor[0], M.tree, .55))); x.fillStyle = gr; x.fillRect(0, wt, w, hz - wt)
    x.fillStyle = css(mixc(M.floor[0], M.orb, .35)); x.fillRect(0, wt - h * .007, w, h * .009)
    const step = h * .052; for (let i = -1; i < w / step + 1; i++) { x.fillStyle = css(mixc(M.floor[1], M.tree, .3), .7); const jx = i * step + step / 2 + (w / 2 % step); x.beginPath(); x.moveTo(jx - step * .28, hz - h * .012); x.lineTo(jx - step * .28, wt + h * .034); x.quadraticCurveTo(jx - step * .24, wt + h * .02, jx, wt + h * .012); x.quadraticCurveTo(jx + step * .24, wt + h * .02, jx + step * .28, wt + h * .034); x.lineTo(jx + step * .28, hz - h * .012); x.fill() }
    gr = x.createLinearGradient(0, hz, 0, h); gr.addColorStop(0, css(M.floor[0])); gr.addColorStop(.7, css(M.floor[1])); gr.addColorStop(1, css(M.floor[1])); x.fillStyle = gr; x.fillRect(0, hz, w, h - hz)
    gr = x.createRadialGradient(ox, hz, 0, ox, hz, w * .8); gr.addColorStop(0, css(M.orb, M.orbA * .3)); gr.addColorStop(1, css(M.orb, 0)); x.save(); x.beginPath(); x.rect(0, hz, w, h - hz); x.clip(); x.translate(0, hz * .7); x.scale(1, .3); x.fillStyle = gr; x.fillRect(0, 0, w, h * 4); x.restore()
    if (kept.size > 40) kept.delete(kept.keys().next().value); kept.set(id, c); return c
  }
  function frond(x, bx, by, len, a, bend, col, w) { // out-of-focus leaves near the lens
    x.fillStyle = col; let px = bx, py = by; const n = 15
    for (let i = 0; i < n; i++) { const k = i / n; a += bend / n; px += cos(a) * len / n; py += sin(a) * len / n; const l = len * .34 * sin(PI * (k * .86 + .12)); for (const s of [-1, 1]) { x.save(); x.translate(px, py); x.rotate(a + s * (1.02 - k * .35)); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .5, -w, l, 0); x.quadraticCurveTo(l * .5, w, 0, 0); x.fill(); x.restore() } }
  }

  /* The full scene. o: w,h,x,y(soil),size,g,t,mood,mood2,mk,n,p,frame,fire,waves,drops:[t0],push */
  function scene(ctx, o) {
    o = { ...o }; const { w, h, t = 0 } = o, M = o.m = mood(o.mood || 'night', o.mood2, o.mk), S = o.size, hz = o.hz ?? o.y + .17 * S, ps = o.ps ?? 1, ground = o.y + .41 * S; o.y = ground - .41 * S * ps; const lit = o.warm || 0, wetB = o.wet || 0, SP = S * ps
    if (!o.bare) {
      ctx.drawImage(backdrop(w, h, MOODS[o.mood || 'night'], o.mood || 'night', hz), 0, 0)
      if (o.mood2 && o.mk > 0) {                                      // the new light eats across the sky from the sun
        const B = MOODS[o.mood2], bx = w * (B.light[0] < 0 ? .27 : .74), by = hz * .34, Rm = hypot(w, h) * 1.12 * o.mk; ctx.save(); ctx.beginPath()
        for (let i = 0; i <= 120; i++) { const a = TAU * i / 120, q = Rm * (1 + .05 * sin(a * 5 + t * 2) + .035 * sin(a * 11 - t * 3) + .02 * sin(a * 23 + t * 5)); i ? ctx.lineTo(bx + cos(a) * q, by + sin(a) * q) : ctx.moveTo(bx + cos(a) * q, by + sin(a) * q) }
        ctx.save(); ctx.clip(); ctx.drawImage(backdrop(w, h, B, o.mood2, hz), 0, 0); ctx.restore()
        if (o.mk < 1) { ctx.globalCompositeOperation = 'lighter'; for (const [l, a] of [[.05, .1], [.022, .22], [.006, .8]]) { ctx.lineWidth = w * l; ctx.strokeStyle = css(B.orb, a); ctx.stroke() } }
        ctx.restore() }
      ctx.save(); ctx.globalCompositeOperation = 'screen'                 // slow shafts of light
      for (let i = 0; i < 4; i++) { const a = .5 + .5 * sin(t * .35 + i * 1.9), d = M.light[0] < 0 ? 1 : -1, sx = (d > 0 ? .02 : .98) * w + d * i * w * .15 + sin(t * .11 + i) * w * .03, gr = ctx.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, css(M.orb, .17 * a * M.orbA)); gr.addColorStop(1, css(M.orb, 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + w * .07, 0); ctx.lineTo(sx + d * w * .34 + w * .2, hz); ctx.lineTo(sx + d * w * .34, hz); ctx.fill() }
      ctx.restore()
    }
    const fy = ground + .03 * S, dry = 1 - clamp(o.hp ?? 1)
    if (dry > .05 && !o.bare) { ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(120,120,120,${dry * .72})`; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(96,70,36,${dry * .2})`; ctx.fillRect(0, 0, w, h); ctx.restore() }
    if (o.n) kolam(ctx, o.x, fy, .62 * S, o.n, o.p ?? 0, M, t)
    ctx.save(); let gr = ctx.createRadialGradient(0, 0, 0, 0, 0, .52 * S); gr.addColorStop(0, 'rgba(20,44,28,.36)'); gr.addColorStop(.45, 'rgba(20,44,28,.17)'); gr.addColorStop(1, 'rgba(20,44,28,0)'); ctx.translate(o.x + (M.light[0] < 0 ? .1 : -.1) * S, fy - .02 * S); ctx.scale(ps, .26 * ps); ctx.fillStyle = gr; ctx.fillRect(-S, -S, 2 * S, 2 * S); ctx.restore()
    if (o.aura) { gr = ctx.createRadialGradient(o.x, o.y - .55 * S, 0, o.x, o.y - .55 * S, S * 1.1); gr.addColorStop(0, css([214, 242, 170], .42 * o.aura)); gr.addColorStop(.5, css([150, 214, 130], .14 * o.aura)); gr.addColorStop(1, 'rgba(150,214,130,0)'); ctx.fillStyle = gr; ctx.fillRect(o.x - 1.2 * S, o.y - 1.7 * S, 2.4 * S, 2.4 * S) }
    const waves = (o.drops || []).map(d => d + .62).concat(o.waves || []), wet = waves.reduce((a, d) => max(a, t > d ? exp(-(t - d) * .5) : 0), wetB)
    if (lit > 0) { ctx.save(); ctx.globalCompositeOperation = 'screen'; gr = ctx.createRadialGradient(o.x - .5 * S, o.y - 1.2 * S, 0, o.x - .1 * S, o.y - .5 * S, 1.5 * S); gr.addColorStop(0, `rgba(255,196,110,${.42 * lit})`); gr.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); ctx.restore() }
    pot(ctx, o.x, o.y, SP, M, t, 0, wet, o.plain, dry); seed(ctx, o.x, o.y, SP, o.sh.sa * .9, M)
    const res = draw(ctx, { ...o, waves, y: o.y + .01 * S })
    if (dry > .5) litter(ctx, o.x, o.y, fy, S * mix(.8, 1, ps), dry)
    for (const d of o.drops || []) {
      const T = t - d; if (T < 0 || T > 1.6) continue; const dx = o.x + .13 * S
      if (T < .62) { const k = T / .62, y = mix(o.y - 1.35 * S, o.y, k * k), r = .026 * S, st = 1 + k * .9; ctx.fillStyle = 'rgba(206,238,240,.95)'; ctx.beginPath(); ctx.moveTo(dx, y - r * 2.1 * st); ctx.bezierCurveTo(dx + r * .5, y - r * .8, dx + r, y - r * .3, dx + r, y); ctx.arc(dx, y, r, 0, PI); ctx.bezierCurveTo(dx - r, y - r * .3, dx - r * .5, y - r * .8, dx, y - r * 2.1 * st); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(dx - r * .35, y - r * .1, r * .18, r * .34, .3, 0, TAU); ctx.fill() }
      else { const k = (T - .62) / .98, a = 1 - k; ctx.strokeStyle = `rgba(214,242,230,${a * .8})`; ctx.lineWidth = .008 * S * a + .3; for (const q of [1, .55]) { ctx.beginPath(); ctx.ellipse(dx, o.y + .012 * S, .17 * S * ease(k) * q, .035 * S * ease(k) * q, 0, 0, TAU); ctx.stroke() } for (let i = 0; i < 9; i++) { const an = -PI * (i + .8) / 10.6, v = .3 + (i % 3) * .09, px = dx + cos(an) * v * k * .6 * S, py = o.y + sin(an) * v * k * S * 1.1 + .75 * k * k * S * .6; ctx.fillStyle = `rgba(214,242,240,${a})`; ctx.beginPath(); ctx.arc(px, py, .009 * S * (1 - k * .5), 0, TAU); ctx.fill() } }
    }
    if (o.pour != null) { const T = t - o.pour; if (T > 0 && T < 2.4) { const top = o.y - 1.5 * S, k = clamp(T / .35), q = clamp((T - 1.7) / .5), x0 = o.x + .1 * S; ctx.save(); ctx.globalAlpha = .75; const g2 = ctx.createLinearGradient(0, top, 0, o.y); g2.addColorStop(0, 'rgba(190,226,236,0)'); g2.addColorStop(.4, 'rgba(206,236,242,.75)'); g2.addColorStop(1, 'rgba(236,250,252,.95)'); ctx.fillStyle = g2; ctx.beginPath(); const w0 = .02 * S; for (let i = 0; i <= 24; i++) { const u = mix(q, k, i / 24), yy = mix(top, o.y, u); ctx.lineTo(x0 + sin(u * 14 - t * 17) * .006 * S - w0 * (1 + .4 * sin(u * 23 - t * 21)), yy) } for (let i = 24; i >= 0; i--) { const u = mix(q, k, i / 24), yy = mix(top, o.y, u); ctx.lineTo(x0 + sin(u * 14 - t * 17) * .006 * S + w0 * (1 + .4 * sin(u * 19 - t * 23)), yy) } ctx.fill(); if (k >= 1 && q < 1) for (let i = 0; i < 12; i++) { const c = (t * 2.6 + i / 12) % 1, an = -PI * (i + .7) / 13; ctx.globalAlpha = .8 * (1 - c); ctx.fillStyle = '#e2f5f8'; ctx.beginPath(); ctx.arc(x0 + cos(an) * .14 * S * c, o.y + sin(an) * .16 * S * c + .16 * S * c * c, .007 * S, 0, TAU); ctx.fill() } ctx.restore() } }
    if (o.motes != null) { const T = t - o.motes; if (T > 0 && T < 4) { const q = rng(8); ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 46; i++) { const d = q() * 1.2, k = clamp((T - d) / 2.6), a = q() * TAU, x1 = o.x + cos(a) * S * (.12 + q() * .42) + sin(T * 2 + i) * .03 * S, y1 = o.y - .1 * S - k * S * (.5 + q() * .9), R0 = S * (.012 + q() * .02); if (k <= 0 || k >= 1) continue; const g3 = ctx.createRadialGradient(x1, y1, 0, x1, y1, R0); g3.addColorStop(0, `rgba(255,244,196,${sin(k * PI)})`); g3.addColorStop(1, 'rgba(200,230,130,0)'); ctx.fillStyle = g3; ctx.fillRect(x1 - R0, y1 - R0, R0 * 2, R0 * 2) } ctx.restore() } }
    if (o.beam != null) { const T = t - o.beam; if (T > 0 && T < 3) { const a = sin(T / 3 * PI), bx = mix(-.5, 1.1, T / 3) * w; ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .45; const g4 = ctx.createLinearGradient(bx, 0, bx + w * .5, h * .12); g4.addColorStop(0, 'rgba(255,206,120,0)'); g4.addColorStop(.5, `rgba(255,214,140,${.6 * a})`); g4.addColorStop(1, 'rgba(255,206,120,0)'); ctx.fillStyle = g4; ctx.fillRect(0, 0, w, h); ctx.restore() } }
    const fire = ((o.fire ?? 14) * (1 - dry)) | 0
    if (fire) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = rng(3); for (let i = 0; i < fire; i++) { const a = r() * TAU, sp = .1 + r() * .2, x = (r() + .06 * sin(t * sp * 2 + a)) * w, y = hz * (.2 + r() * .72) + sin(t * sp * 3 + a * 2) * h * .03, tw = pow(max(0, sin(t * (.5 + r()) + a)), 2), R0 = w * (.008 + r() * .014); const q = ctx.createRadialGradient(x, y, 0, x, y, R0); q.addColorStop(0, css(M.orb, .95 * tw)); q.addColorStop(.25, css([190, 230, 130], .4 * tw)); q.addColorStop(1, 'rgba(190,230,130,0)'); ctx.fillStyle = q; ctx.fillRect(x - R0, y - R0, R0 * 2, R0 * 2) } ctx.restore() }
    if (o.frame) { const id = `f${w | 0}x${h | 0}${o.mood}`; let f = kept.get(id); if (!f) { f = document.createElement('canvas'); f.width = w; f.height = h; const fx = f.getContext('2d'), l2 = document.createElement('canvas'); l2.width = w; l2.height = h; const x = l2.getContext('2d'), col = css(mixc(M.tree, [4, 12, 8], .45), .94); frond(x, -w * .06, h * .02, w * .62, .9, .9, col, w * .022); frond(x, w * 1.06, -h * .02, w * .55, 2.1, -.7, col, w * .02); fx.filter = `blur(${w * .008}px)`; fx.drawImage(l2, 0, 0); kept.set(id, f) } ctx.save(); ctx.translate(sin(t * .4) * w * .008, cos(t * .33) * w * .006); ctx.drawImage(f, 0, 0); ctx.restore() }
    return res
  }
  // Petals on the breeze after flowering.
  function petals(ctx, w, h, t0, t, x, y, S, n = 26) { const T = t - t0; if (T < 0 || T > 7) return; const r = rng(9); for (let i = 0; i < n; i++) { const d = r() * 1.6, k = T - d; if (k < 0) continue; const a = -PI * r(), v = (.25 + r() * .5) * S, px = x + cos(a) * v * (1 - exp(-k * 1.4)) + sin(k * 1.3 + i) * .07 * S + k * .05 * S, py = y + sin(a) * v * (1 - exp(-k * 1.4)) + .07 * k * k * S, al = clamp(1.4 - k / 3.6); ctx.save(); ctx.translate(px, py); ctx.rotate(k * (1 + r() * 2) + i); ctx.scale(1, .35 + .6 * abs(sin(k * 2.2 + i))); ctx.globalAlpha = al; ctx.fillStyle = i % 3 ? '#cfa6ea' : '#f1e0fb'; ctx.beginPath(); const s = S * (.014 + r() * .012); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s, 0, 0, s); ctx.quadraticCurveTo(-s, 0, 0, -s); ctx.fill(); ctx.restore() } }
  // ---- the points system, as proposed ----
  const PTS = { snap: 8, instant: 5, task: 10, call: 15, elder: 10 }, LEAN = { snap: 'leaf', instant: 'leaf', task: 'stem', call: 'branch', elder: 'wood' }, K = .0195, JUMP = [0, 0, 1, 2.2, 3], AT = [0, 1, 90, 250, 500], FULL = 800
  const NAMES = ['Seed', 'Sprout', 'Young plant', 'Full plant', 'Flowering'], stageOf = g => { let s = 0; while (s < 4 && g >= AT[s + 1]) s++; return s }, newPot = () => ({ g: 0, stem: 0, leaf: 0, branch: 0, wood: 0 })
  // st: { pots, stage, quiet, today: { did, by, together, light, dew, wet } }. Returns the points this activity added.
  function apply(st, kind, who) {
    const d = st.today, first = !Object.keys(d.did).length, why = []; let p = st.pots[st.pots.length - 1]
    if (first && p.g >= FULL) st.pots.push(p = newPot())
    const plus = (n, t, k) => { p.g += n; if (k) p[k] += n; why.push([n, t]) }
    if (!d.did[kind]) { plus(PTS[kind], kind, LEAN[kind]); if (first) { plus(15, 'first'); if (st.quiet) plus(4 * min(st.quiet, 5), 'quiet') } d.did[kind] = 1 }
    if (kind === 'snap' || kind === 'instant') { if (d.by == null) d.by = who; else if (d.by !== who && !d.together) { d.together = 1; plus(7, 'two', 'leaf') } d[kind === 'snap' ? 'light' : 'dew'] = 1 }
    if (kind === 'task') d.wet = 1
    st.stage = max(st.stage, stageOf(p.g)); st.quiet = 0; return why
  }
  function shape(p) {
    const s = stageOf(p.g), t = p.g ? 1.2 + K * min(p.g, 500) + .009 * max(0, p.g - 500) + JUMP[s] : 0
    return { sa: t && t + .4 * K * p.stem, ba: t && t + .6 * K * p.branch + .3 * K * p.wood, lf: clamp((.5 * p.g + 1.2 * p.leaf) / 450), wd: clamp((.4 * p.g + 1.6 * p.wood) / 420), bl: p.g < 500 ? 0 : clamp(.16 + .84 * (p.g - 500) / 300), ps: [.6, .6, .74, .88, 1][s], zm: [1.75, 1.7, 1.32, 1.08, 1][s] }
  }
  return { draw, scene, pot, kolam, petals, mood, MOODS, NAMES, AT, FULL, PTS, LEAN, apply, shape, stageOf, newPot, ease, spring, clamp, mix }
})()

export default Tulsi
