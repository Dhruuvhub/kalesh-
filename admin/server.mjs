import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'
import { catalog, change, InputError } from './catalog.mjs'

const project = fileURLToPath(new URL('../', import.meta.url))
const port = 5178
const bookmark = 'http://127.0.0.1:' + port + '/custom'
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

export async function startAdmin(root = project, listenPort = 0) {
  const assets = await frontend()
  const secret = randomBytes(32).toString('hex')
  const auth = Buffer.from('Bearer ' + secret)
  // Hand off a short-lived, single-use code. The browser keeps the session key off the URL.
  const code = randomBytes(32).toString('hex')
  let expires = Date.now() + 120000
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
    const reject = () =>
      send(403, {
        error:
          'Open the private link from Kalesh Admin.cmd in this browser. If it expired, restart the launcher.',
      })
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin))
      return reject()
    if (req.url === '/api/unlock') {
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        Date.now() >= expires ||
        req.headers.authorization !== 'Bearer ' + code
      )
        return reject()
      expires = 0
      return send(200, { key: secret })
    }
    if (req.url !== '/api/questions') {
      const path = req.url === '/' || req.url === '/custom' ? '/index.html' : req.url
      if (req.method !== 'GET' || !assets.has(path)) return send(404, { error: 'Not found.' })
      if (path === '/index.html') res.setHeader('X-Kalesh-Admin', 'local')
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
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(listenPort, '127.0.0.1', resolve),
  )
  const host = '127.0.0.1:' + server.address().port
  const origin = 'http://' + host
  return { server, link: origin + '/custom#' + code }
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

async function launch() {
  let instance
  try {
    instance = await startAdmin(project, port)
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    const response = await fetch(bookmark, { redirect: 'error', signal: AbortSignal.timeout(2500) })
    if (response.headers.get('X-Kalesh-Admin') !== 'local')
      throw new Error('Port ' + port + ' is already being used by another program.')
    console.log('Opening the running dashboard at ' + bookmark)
    openBrowser(bookmark)
    return
  }
  const { server, link } = instance
  server.once('libraryOpened', (count) => console.log('Connected. Loaded ' + count + ' prompts.'))
  console.log(
    '\nKalesh - Question library\n\nBookmark ' +
      bookmark +
      '\nKeep this window open while editing.\nIf the browser does not open, use this one-time link within two minutes\n' +
      link +
      '\n\nKeep the link private. Press Ctrl+C to stop the dashboard.\n',
  )
  openBrowser(link)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await launch()
