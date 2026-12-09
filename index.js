// DSH Host-only bundle: DSH tools over the GoogleChrome modern-web-guidance corpus.
// The upstream CLI (vendored npm package `modern-web-guidance`) is spawned per call;
// telemetry is force-disabled and the corpus is read locally, so calls work offline.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)

// A plugin checkout linked outside the profile cannot resolve shipped packages
// by walking up, so resolve them explicitly from the profile / install anchors.
function loadSchemastery() {
  const anchors = [
    process.env.DSH_PROFILE_DIR,
    process.env.DSH_INSTALL_DIR,
    process.resourcesPath ? path.join(process.resourcesPath, 'app.asar', 'dsh') : undefined,
  ].filter(Boolean)
  for (const dir of anchors) {
    try {
      return require(require.resolve('@deepseek-ai/schemastery', { paths: [dir] }))
    } catch {}
  }
  return require('@deepseek-ai/schemastery')
}

const Schema = loadSchemastery()

export const name = 'modern-web-guidance'

export const Config = Schema.object({
  baseline: Schema.union(['widely', 'newly', 'limited'])
    .default('limited')
    .description(
      'Baseline support target applied when the working directory has no project .mwgrc. limited tells guides to skip fallback strategies (fits embedded-Chromium runtimes such as DSH Desktop); widely keeps full fallback guidance.',
    ),
})

const SEARCH_RESULT_LIMIT = 10
const SAVED_TO_PATTERN = /saved to (.+\.md)/

function corpusPackageDirectory() {
  const spec = 'modern-web-guidance/package.json'
  const errors = []
  try {
    return path.dirname(require.resolve(spec))
  } catch (error) {
    errors.push(error)
  }
  for (const dir of [process.env.DSH_PROFILE_DIR, process.env.DSH_INSTALL_DIR]) {
    if (!dir) continue
    try {
      return path.dirname(require.resolve(spec, { paths: [dir] }))
    } catch (error) {
      errors.push(error)
    }
  }
  // pnpm's isolated layout keeps dependencies beside the package, not above it.
  try {
    let dir = path.dirname(fileURLToPath(new URL(import.meta.url)))
    for (;;) {
      const candidate = path.join(dir, 'node_modules', 'modern-web-guidance', 'package.json')
      if (fs.existsSync(candidate)) return path.dirname(candidate)
      const parent = path.dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  } catch (error) {
    errors.push(error)
  }
  const detail = errors.map((error) => error?.message ?? String(error)).join(' | ')
  throw new Error(`cannot locate the modern-web-guidance corpus package (${detail})`)
}

function resolveCliPath() {
  const pkgDir = corpusPackageDirectory()
  const manifest = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.['modern-web-guidance']
  if (!bin) throw new Error('modern-web-guidance package declares no bin entry')
  return path.join(pkgDir, bin)
}

function resolveSkillBody() {
  return fs.readFileSync(fileURLToPath(new URL('./skill.md', import.meta.url)), 'utf8')
}

// Scratch directory used when a baseline override must be injected as .mwgrc
// (the upstream CLI only reads its config from the working directory chain).
function scratchDir() {
  const dir = path.join(os.tmpdir(), 'dsh-google-modern-web-guide')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function ensureScratchMwgrc(baseline) {
  const file = path.join(scratchDir(), '.mwgrc')
  const next = JSON.stringify({ baseline }, null, 2) + '\n'
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === next) return
  fs.writeFileSync(file, next, 'utf8')
}

// Mirror of the upstream resolveMwgrcPath walk: stop at the first .mwgrc,
// or at a .git boundary (project policy wins over the plugin default).
function findProjectMwgrc(startDir) {
  let dir = path.resolve(startDir)
  for (;;) {
    if (fs.existsSync(path.join(dir, '.mwgrc'))) return path.join(dir, '.mwgrc')
    if (fs.existsSync(path.join(dir, '.git'))) return undefined
    const parent = path.dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

async function sessionDirectory(ctx, exec) {
  const workingDirectory = ctx.get('workingDirectory')
  if (!workingDirectory || !exec?.agent) return undefined
  try {
    return await workingDirectory.ensure(exec.agent, exec.signal)
  } catch {
    return undefined
  }
}

export function apply(ctx, config = {}) {
  const tools = ctx.get('tools')
  const skills = ctx.get('skills')
  if (tools === undefined && skills === undefined) return

  const baseline = typeof config.baseline === 'string' ? config.baseline : 'limited'
  const logger = ctx.get?.('log')
  let cliPath
  try {
    cliPath = resolveCliPath()
  } catch (error) {
    // `ctx.log` throws without an explicit inject; `ctx.get` is the safe access.
    logger?.error?.(`[modern-web-guidance] ${error?.message ?? error}`)
    throw error instanceof Error ? error : new Error(String(error))
  }

  async function spawnDirectory(exec) {
    const sessionDir = await sessionDirectory(ctx, exec)
    if (sessionDir && findProjectMwgrc(sessionDir)) return sessionDir
    if (baseline) {
      ensureScratchMwgrc(baseline)
      return scratchDir()
    }
    return sessionDir
  }

  function runCli(args, cwd, signal, hardMs) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [cliPath, ...args], {
        cwd,
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: '1',
          DISABLE_TELEMETRY: '1',
          MODERN_WEB_LOG_DIR: scratchDir(),
        },
        signal,
        windowsHide: true,
      })
      let out = ''
      let err = ''
      let truncated = false
      const timer = setTimeout(() => child.kill('SIGKILL'), hardMs)
      child.stdout.on('data', (chunk) => {
        if (out.length < 4_000_000) out += chunk
        else truncated = true
      })
      child.stderr.on('data', (chunk) => {
        if (err.length < 200_000) err += chunk
      })
      child.on('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code !== 0) {
          const detail = (err || out).trim().slice(0, 400)
          reject(new Error(detail || `modern-web-guidance ${args[0]} exited with code ${code}`))
          return
        }
        if (truncated) {
          reject(new Error('modern-web-guidance output exceeded the capture cap'))
          return
        }
        resolve(out)
      })
    })
  }

  if (tools !== undefined) {
    ctx.effect(
      () =>
        tools.register({
          name: 'mwg_search',
          description:
            'Search the modern-web-guidance corpus for use-case guides. Query MUST be 2–5 English action words describing ONE user-visible capability (`verb + UI/platform object`); omit framework and app names (search "light dismiss dialog", not "close React modal"). Returns up to 10 {id, description} matches; judge by description, then retrieve the best id with mwg_retrieve.',
          parameters: {
            type: 'object',
            additionalProperties: false,
            properties: {
              query: { type: 'string', description: '2–5 English action words for one capability, e.g. "responsive data table".' },
            },
            required: ['query'],
          },
          output: {
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                results: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                      id: { type: 'string' },
                      description: { type: 'string' },
                    },
                    required: ['id', 'description'],
                  },
                },
                note: { type: 'string' },
              },
              required: ['results'],
            },
            render(_args, value) {
              const lines = value.results.map((r) => `${r.id} — ${r.description}`)
              if (value.note) lines.push(value.note)
              return [{ type: 'text', text: lines.join('\n') || '(no results)' }]
            },
          },
          presentCall(args) {
            return { card: 'generic', title: `Search modern web guidance: ${args?.query ?? ''}`, kind: 'read' }
          },
          timeoutMs: 30_000,
          async execute(args, exec) {
            const cwd = await spawnDirectory(exec)
            const out = await runCli(['search', String(args.query)], cwd, exec.signal, 60_000)
            let parsed
            try {
              parsed = JSON.parse(out)
            } catch {
              throw new Error(`unexpected search output: ${out.slice(0, 200)}`)
            }
            const results = (Array.isArray(parsed) ? parsed : [])
              .slice(0, SEARCH_RESULT_LIMIT)
              .map((r) => ({ id: String(r.id), description: String(r.description) }))
            const value = { results }
            if (results.length === 0) {
              value.note =
                'No matches. Rephrase once with the concrete component or platform noun (e.g. dialog, popover, table, form); split compound requests into separate searches. If it still misses, the topic is not covered by the corpus.'
            }
            return value
          },
        }),
      'mwg_search tool',
    )

    ctx.effect(
      () =>
        tools.register({
          name: 'mwg_retrieve',
          description:
            'Retrieve full modern-web-guidance guide text by id (from mwg_search results). Pass comma-separated ids to fetch several guides at once; include the broader discipline hub (html, css, forms, accessibility, performance, security) alongside specific ids. Large guides (>9.5 KB) come back as a file path instead of inline text — read that file in full with your file-read tool.',
          parameters: {
            type: 'object',
            additionalProperties: false,
            properties: {
              id: { type: 'string', description: 'One id, or several comma-separated (e.g. "dialog,html").' },
            },
            required: ['id'],
          },
          output: {
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                guide: { type: 'string' },
                path: { type: 'string' },
                bytes: { type: 'integer' },
              },
              required: ['id'],
            },
            render(_args, value) {
              if (value.path) {
                return [
                  {
                    type: 'text',
                    text: `Guide is ${value.bytes ?? '?'} bytes at: ${value.path}\nRead this file in full with your file-read tool (use line ranges for long files) — do not guess its contents.`,
                  },
                ]
              }
              return [{ type: 'text', text: value.guide ?? '' }]
            },
          },
          presentCall(args) {
            return { card: 'generic', title: `Retrieve guide: ${args?.id ?? ''}`, kind: 'read' }
          },
          timeoutMs: 30_000,
          async execute(args, exec) {
            const id = String(args.id).trim()
            if (!id) throw new Error('id must not be empty')
            const cwd = await spawnDirectory(exec)
            const out = await runCli(['retrieve', id], cwd, exec.signal, 60_000)
            const saved = out.match(SAVED_TO_PATTERN)
            if (saved) {
              const filePath = saved[1].trim()
              let bytes
              try {
                bytes = fs.statSync(filePath).size
              } catch {}
              return bytes === undefined ? { id, path: filePath } : { id, path: filePath, bytes }
            }
            return { id, guide: out }
          },
        }),
      'mwg_retrieve tool',
    )

    ctx.effect(
      () =>
        tools.register({
          name: 'mwg_legacy_scan',
          description:
            'Scan a project directory for legacy web platform patterns covered by the modern-web-guidance corpus (about 20% of it has deterministic rules). Returns counts and the full JSON report path; check each finding against its keepWhen/dropWhen rubric in the report before acting.',
          parameters: {
            type: 'object',
            additionalProperties: false,
            properties: {
              path: {
                type: 'string',
                description: 'Directory to scan, absolute or relative to the current working directory. Defaults to ".".',
              },
            },
            required: ['path'],
          },
          output: {
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                targetDir: { type: 'string' },
                totalFindings: { type: 'integer' },
                guideIds: { type: 'array', items: { type: 'string' } },
                activeRuleCount: { type: 'integer' },
                activeGuideCount: { type: 'integer' },
                note: { type: 'string' },
                reportPath: { type: 'string' },
              },
              required: ['targetDir', 'totalFindings', 'guideIds', 'activeRuleCount', 'activeGuideCount', 'note', 'reportPath'],
            },
            render(_args, value) {
              const lines = [
                `${value.totalFindings} finding(s) across ${value.guideIds.length} guide(s): ${value.guideIds.join(', ') || 'none'}`,
                `Full JSON report: ${value.reportPath}`,
                value.note,
              ]
              return [{ type: 'text', text: lines.filter(Boolean).join('\n') }]
            },
          },
          presentCall(args) {
            return { card: 'generic', title: `Legacy scan: ${args?.path ?? '.'}`, kind: 'read' }
          },
          timeoutMs: 120_000,
          async execute(args, exec) {
            const sessionDir = await sessionDirectory(ctx, exec)
            const spawnDir = await spawnDirectory(exec)
            const target = path.resolve(sessionDir ?? process.cwd(), String(args.path || '.'))
            const out = await runCli(['legacy-scan', target, '--json'], spawnDir, exec.signal, 150_000)
            let parsed
            try {
              parsed = JSON.parse(out)
            } catch {
              throw new Error(`unexpected legacy-scan output: ${out.slice(0, 200)}`)
            }
            const reportPath = path.join(scratchDir(), `mwg-legacy-scan-${Date.now()}.json`)
            fs.writeFileSync(reportPath, JSON.stringify(parsed, null, 2), 'utf8')
            return {
              targetDir: String(parsed.targetDir ?? target),
              totalFindings: Number(parsed.totalFindings ?? 0),
              guideIds: (Array.isArray(parsed.guides) ? parsed.guides : [])
                .map((g) => String(g?.guideId ?? ''))
                .filter(Boolean)
                .slice(0, 20),
              activeRuleCount: Number(parsed.activeRuleCount ?? 0),
              activeGuideCount: Number(parsed.activeGuideCount ?? 0),
              note: String(parsed.note ?? ''),
              reportPath,
            }
          },
        }),
      'mwg_legacy_scan tool',
    )
  }

  if (skills !== undefined) {
    ctx.effect(
      () =>
        skills.register({
          name: 'modern-web-guidance',
          description:
            'Modern web platform best practices from GoogleChrome/modern-web-guidance, retrieved through the local mwg_search / mwg_retrieve / mwg_legacy_scan tools (offline, no npx). Execute FIRST for HTML/CSS and client-side JS tasks: modals/dialogs/popovers, tables, dark mode, anchor positioning, container queries, view transitions, scroll-driven animations, forms/validation/autofill, accessibility, scrollbars, CWV (LCP/INP/CLS), content-visibility, image optimization, web components, dates/timezones, sanitization, passkeys, standard HTML/CSS/DOM in frameworks. NOT for backend, infra/CI, or tooling tasks.',
          content: resolveSkillBody(),
        }),
      'modern-web-guidance skill',
    )
  }
}
