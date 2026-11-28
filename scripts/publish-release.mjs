// Publishes the installer built by `npm run dist` as a GitHub release, which is
// where installed copies look for updates. Requires the GitHub CLI (`gh`) to be
// logged in. Usage: npm run release  (builds first, then runs this script)
//
// electron-builder's own publishing can race and fail to create the tag, so the
// release is created with `gh` from the three files the build produced.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = join(import.meta.dirname, '..')
const REPO = 'aviyewolf/educator-calendar'
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const dir = join(ROOT, 'release')
const exe = `educator-calendar-setup-${version}.exe`
const files = [exe, `${exe}.blockmap`, 'latest.yml'].map((f) => join(dir, f))

for (const f of files) {
  if (!existsSync(f)) throw new Error(`Missing ${f} — run "npm run dist" first.`)
}
// latest.yml tells installed copies which file to download and its checksum; it must match.
const sha = createHash('sha512').update(readFileSync(files[0])).digest('base64')
const yml = readFileSync(files[2], 'utf8')
if (!yml.includes(`version: ${version}`) || !yml.includes(sha)) {
  throw new Error('latest.yml does not match the installer — rebuild with "npm run dist".')
}

const gh = process.env.GH_PATH || 'gh'
const notes = process.env.RELEASE_NOTES || `גרסה ${version}`
execFileSync(gh, ['release', 'create', `v${version}`, '--repo', REPO, '--target', 'main', '--title', version, '--notes', notes, ...files], {
  stdio: 'inherit'
})
console.log(`Published v${version} to https://github.com/${REPO}/releases`)
