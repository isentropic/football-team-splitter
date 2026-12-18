import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const main = readFileSync(resolve(dist, 'index.html'), 'utf8')
const wrapped = readFileSync(resolve(dist, 'wrapped-2026/index.html'), 'utf8')
assert.match(main, /id="root"/, 'The root page must remain the Team Splitter React entry')
assert.doesNotMatch(main, /id="intro-title"/, 'Wrapped must not replace the root page')
assert.match(wrapped, /Seoul Nomads Wrapped 2026/, 'Wrapped must have its own built HTML page')

for (const [html, url] of [[main, '/'], [wrapped, '/wrapped-2026/']]) {
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const value = match[1]
    if (/^(?:https?:|data:|#)/.test(value)) continue
    const pathname = new URL(value, 'https://build.invalid' + url).pathname
    assert.ok(existsSync(resolve(dist, '.' + pathname)), `Missing built asset: ${pathname}`)
  }
}

const recap = JSON.parse(readFileSync(resolve(dist, 'wrapped-2026/data.json'), 'utf8'))
const youtube = JSON.parse(readFileSync(resolve(dist, 'wrapped-2026/youtube.json'), 'utf8'))
assert.ok(recap.ready && recap.players.length > 0, 'The committed player snapshot must be available without Cloudflare credentials')
assert.equal(recap.club.sessions, recap.sessions.length)
assert.ok(Number.isInteger(recap.club.goals) && recap.club.goals >= 0, 'Club goals must be included')
for (const player of recap.players) {
  assert.equal(player.matches, player.wins + player.draws + player.losses)
  assert.equal(player.attendance.length, recap.sessions.length)
}
assert.ok(youtube.videos.length > 0, 'The public footage snapshot must be included')

function inspect(folder) {
  for (const name of readdirSync(folder)) {
    assert.ok(!['.private', '.dev.vars', 'snapshot.json'].includes(name), `Private file in build: ${name}`)
    assert.ok(!name.endsWith('.py'), `Maintenance script in public build: ${name}`)
    const path = resolve(folder, name)
    if (statSync(path).isDirectory()) inspect(path)
  }
}
inspect(dist)
console.log('Production build verified: / serves Team Splitter; /wrapped-2026/ serves Wrapped with all assets and snapshots.')
