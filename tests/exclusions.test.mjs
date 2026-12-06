import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'

const root = new URL('../', import.meta.url)

async function filesUnder(relative) {
  const out = []
  async function walk(url) {
    for (const entry of await readdir(url, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || ['node_modules', '.nuxt', '.output', 'dist'].includes(entry.name)) continue
      const child = new URL(entry.name + (entry.isDirectory() ? '/' : ''), url)
      if (entry.isDirectory()) await walk(child)
      else out.push(child)
    }
  }
  await walk(new URL(relative, root))
  return out
}

test('the excluded Claude IP tool is absent', async () => {
  const files = await filesUnder('src/')
  const names = files.map(file => file.pathname.toLowerCase())
  for (const name of names) {
    assert.equal(name.includes('claude-ip'), false, name)
    assert.equal(name.includes('private-relay'), false, name)
  }
  const forbidden = [
    '/shop/tools/ip',
    '/shop/tools/relay',
    'relayCheck',
    'Claude IP Risk Check',
    'Claude IP 风险检测',
  ]
  for (const file of files.filter(file => /\.(?:vue|ts|js|mjs)$/.test(file.pathname))) {
    const text = await readFile(file, 'utf8')
    for (const token of forbidden) assert.equal(text.includes(token), false, `${token} in ${file.pathname}`)
  }
})

test('the public tool routes are present', async () => {
  const route = await readFile(new URL('../src/backend/modules/tools/route/tools.ts', import.meta.url), 'utf8')
  for (const path of ['/shop/tools/ai-resets', '/shop/tools/outlook', '/shop/tools/gmail']) {
    assert.equal(route.includes(path), true, path)
  }
})
