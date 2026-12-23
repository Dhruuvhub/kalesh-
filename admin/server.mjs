import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'
import { catalog, change, InputError } from './catalog.mjs'

const project = fileURLToPath(new URL('../', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}
async function frontend() {
  // Build in memory. No Vite development routes, project files or dashboard assets in dist.
  const result = await build({
    root: join(project, 'admin'),
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: { write: false, assetsInlineLimit: 0 },
  })
  const assets = new Map()
  for (const item of result.output)
    assets.set('/' + item.fileName, item.type === 'chunk' ? item.code : item.source)
  for (const name of ['chilli', 'game-0', 'game-1', 'game-2', 'game-3', 'game-4', 'game-5'])
    assets.set('/' + name + '.svg', readFileSync(join(project, 'public', name + '.svg')))
  return assets
}

export async function startAdmin(root = project) {
  const assets = await frontend()
  const secret = randomBytes(32).toString('hex')
  const auth = Buffer.from('Bearer ' + secret)
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    )
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const reject = () => send(403, { error: 'Open the private link from your admin terminal.' })
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin))
      return reject()
    if (req.url !== '/api/questions') {
      const path = req.url === '/' ? '/index.html' : req.url
      if (req.method !== 'GET' || !assets.has(path)) return send(404, { error: 'Not found.' })
      res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream' })
      return res.end(assets.get(path))
    }
    const supplied = Buffer.from(req.headers.authorization ?? '')
    if (supplied.length !== auth.length || !timingSafeEqual(auth, supplied)) return reject()
    try {
      if (req.method === 'GET') {
        const decks = catalog(root).decks
        send(200, decks)
        server.emit(
          'libraryOpened',
          decks.reduce((count, deck) => count + deck.entries.length, 0),
        )
        return
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['content-type'] !== 'application/json'
      )
        return reject()
      const length = Number(req.headers['content-length'])
      if (!length || length > 4096) return send(413, { error: 'Send one short question at a time.' })
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) body += chunk
      let data
      try {
        data = JSON.parse(body)
      } catch {
        return send(400, { error: 'Invalid question.' })
      }
      return send(200, change(root, data))
    } catch (e) {
      if (e instanceof InputError) return send(400, { error: e.message })
      console.error(e)
      send(500, { error: 'Check the question files and terminal, then reload.' })
    }
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const host = '127.0.0.1:' + server.address().port
  const origin = 'http://' + host
  return { server, link: origin + '/#' + secret }
}
function openBrowser(link) {
  // Keep the session key out of the shell command and never interpolate it into script text.
  const windows = process.platform === 'win32'
  const program = windows ? 'powershell.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = windows
    ? [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Start-Process -FilePath $env:KALESH_ADMIN_LINK -ErrorAction Stop',
      ]
    : [link]
  execFile(
    program,
    args,
    { windowsHide: true, env: { ...process.env, KALESH_ADMIN_LINK: link } },
    (error) => {
      if (error)
        console.error(
          'Could not start your browser. Copy the full private link above into your browser.',
        )
    },
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, link } = await startAdmin()
  server.once('libraryOpened', (count) => console.log('Connected. Loaded ' + count + ' prompts.'))
  console.log(
    '\nKalesh - Question library\n\nKeep this window open while editing.\nIf the browser does not open, copy this entire private link\n' +
      link +
      '\n\nKeep the link private. Press Ctrl+C to stop the dashboard.\n',
  )
  openBrowser(link)
}
