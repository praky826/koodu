import { expect, newBrowser, newHandle, PIN, test } from './fixtures'

test('R4 riskiest assumption: a fake-camera capture comes back through SQLite and disk', async ({ newPerson }) => {
  const { page } = await newPerson()
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const media = await navigator.mediaDevices.getUserMedia({ video: true })
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = media
    await video.play()
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')!.drawImage(video, 0, 0)
    media.getTracks().forEach((track) => track.stop())
    const shot = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.9))

    const form = new FormData()
    form.append('file', shot, 'shot.jpg')
    const sent = await fetch('/api/test/capture', { method: 'POST', body: form })
    const { id, width, height } = await sent.json()
    const stored = await fetch(`/api/test/capture/${id}`)
    const bitmap = await createImageBitmap(await stored.blob())
    const check = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    check.drawImage(bitmap, 0, 0)
    const pixels = check.getImageData(0, 0, bitmap.width, bitmap.height).data
    const colours = new Set<number>()
    for (let i = 0; i < pixels.length; i += 4 * 97)
      colours.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
    return {
      status: sent.status,
      type: stored.headers.get('content-type'),
      sent: [canvas.width, canvas.height],
      got: [bitmap.width, bitmap.height],
      said: [width, height],
      colours: colours.size,
    }
  })
  expect(result.status).toBe(200)
  expect(result.type).toBe('image/webp')
  expect(result.sent[0]).toBeGreaterThan(0)
  expect(result.got).toEqual(result.sent)
  expect(result.said).toEqual(result.sent)
  expect(result.colours).toBeGreaterThan(2) // a real picture, not a blank frame
})
