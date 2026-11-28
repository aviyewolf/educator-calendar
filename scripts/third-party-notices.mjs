// Collects the license texts of every third-party package that ships inside the
// app (bundled by Vite or copied as node_modules) into THIRD_PARTY_NOTICES.md.
// Run with: node scripts/third-party-notices.mjs  (also part of `npm run dist`)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const NODE_MODULES = join(ROOT, 'node_modules')

/** Packages whose code or assets end up in the installed app. Their dependencies are added automatically. */
const SHIPPED = [
  'react',
  'react-dom',
  'lucide-react',
  '@hebcal/core',
  '@fontsource-variable/heebo',
  'electron-updater'
]

function pkgDir(name) {
  const dir = join(NODE_MODULES, ...name.split('/'))
  return existsSync(join(dir, 'package.json')) ? dir : null
}

function licenseText(dir) {
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f))
  return file ? readFileSync(join(dir, file), 'utf8').trim() : null
}

const seen = new Map()
function visit(name) {
  if (seen.has(name)) return
  const dir = pkgDir(name)
  if (!dir) return
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  seen.set(name, { version: pkg.version, license: pkg.license ?? 'UNKNOWN', homepage: pkg.homepage, text: licenseText(dir) })
  for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep)
}
SHIPPED.forEach(visit)

const names = [...seen.keys()].sort()
let out = `# Third-party notices

The calendar app includes the following third-party software. The app itself is
licensed under GPL-2.0-or-later (see LICENSE). Electron and Chromium ship their
own license files (LICENSE.electron.txt, LICENSES.chromium.html) next to the app.

| Package | Version | License |
|---|---|---|
${names.map((n) => `| ${n} | ${seen.get(n).version} | ${seen.get(n).license} |`).join('\n')}
`
for (const n of names) {
  const p = seen.get(n)
  out += `\n---\n\n## ${n} ${p.version} (${p.license})\n\n`
  if (p.homepage) out += `${p.homepage}\n\n`
  out += p.text ? '```text\n' + p.text + '\n```\n' : `License: ${p.license}. No license file was included in the package.\n`
}

writeFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), out)
console.log(`THIRD_PARTY_NOTICES.md: ${names.length} packages`)
const missing = names.filter((n) => !seen.get(n).text)
if (missing.length) console.log('without a license file:', missing.join(', '))
