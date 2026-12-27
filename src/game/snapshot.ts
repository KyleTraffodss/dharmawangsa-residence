const REVOKE_AFTER_MS = 60_000
let lastTimestamp = ''
let timestampCount = 0

function snapshotFilename(now: Date): string {
  if (!Number.isFinite(now.getTime())) throw new Error('Waktu foto tidak valid.')
  const pad = (value: number, width = 2) => String(value).padStart(width, '0')
  const stamp = `${pad(now.getFullYear(), 4)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  if (stamp === lastTimestamp) timestampCount++
  else {
    lastTimestamp = stamp
    timestampCount = 1
  }
  const sequence = timestampCount > 1 ? `-${pad(timestampCount)}` : ''
  return `dharmawangsa-${stamp}${sequence}.png`
}

/** Request a browser-native download of the renderer's PNG; return its suggested filename. */
export function downloadSnapshot(blob: Blob, now = new Date()): string {
  if (!(blob instanceof Blob) || blob.type !== 'image/png' || blob.size === 0) {
    throw new Error('Data PNG foto kosong atau tidak valid.')
  }
  const filename = snapshotFilename(now)
  const url = URL.createObjectURL(blob)
  let link: HTMLAnchorElement | undefined
  try {
    link = document.createElement('a')
    link.href = url
    link.download = filename
    link.hidden = true
    document.body.append(link)
    link.click()
    // Keep the URL alive while the browser starts reading the downloaded Blob.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
    return filename
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  } finally {
    link?.remove()
  }
}
