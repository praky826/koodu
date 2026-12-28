// Draws the film. The page has one function, seek(t), that draws the moment t, so every run is identical.
//   node render.cjs events            write the sound cues the score needs
//   node render.cjs part I N FPS      film part I of N
//   node render.cjs stills T [T...]   save single moments, in seconds, to look at
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path')
const OUT = path.join(__dirname, '../../data/film'), [mode, ...rest] = process.argv.slice(2)
;(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] })
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } })
  p.on('pageerror', e => { console.error(e.message); process.exit(1) })
  await p.goto('file://' + path.join(__dirname, 'page/index.html'))
  const r = await p.evaluate(() => window.ready), dur = await p.evaluate(() => TT.dur)
  if (r.bad.length) { console.error('These pictures are missing (see README.md):\n' + r.bad.join('\n')); process.exit(1) }
  if (mode === 'events') fs.writeFileSync(path.join(OUT, 'ev.json'), JSON.stringify(r.ev))
  else if (mode === 'stills') {
    fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true })
    for (const t of rest) { await p.evaluate(t => seek(t), +t); await p.screenshot({ path: path.join(OUT, 'stills', `${t}.jpg`), type: 'jpeg', quality: 90 }) }
  } else if (mode === 'part') {
    const [i, n, fps] = rest.map(Number), total = Math.round(dur * fps), from = Math.floor(total * i / n), to = Math.floor(total * (i + 1) / n)
    const cdp = await p.context().newCDPSession(p)
    const f = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', fps, '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', '-threads', '1', path.join(OUT, `part${i}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise(ok => f.on('close', ok))
    for (let k = from; k < to; k++) {
      await p.evaluate(t => { seek(t); return new Promise(ok => requestAnimationFrame(ok)) }, k / fps + 1e-4)
      const s = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94 })
      if (!f.stdin.write(Buffer.from(s.data, 'base64'))) await new Promise(ok => f.stdin.once('drain', ok))
    }
    f.stdin.end(); if (await done) process.exit(1)
    console.log(`part ${i}: ${to - from} frames`)
  } else { console.error('events, part or stills?'); process.exit(1) }
  await b.close()
})()
