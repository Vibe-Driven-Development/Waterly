import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'
import type { HistoryRequest, Report } from '../src/contracts'
import { makePeriod } from './periods'

type Event = { at: number, turn?: string, tokens?: number }
type Log = { id: string, events: Event[] }
const cache = new Map<string, {mtime: number, size: number, log: Log}>()

// Retain only timestamps, identifiers and token counts. Ignore conversation payloads.
async function parse(path: string): Promise<Log> {
  const file = createReadStream(path)
  const input = path.endsWith('.zst') ? file.pipe(createZstdDecompress()) : file
  if (input !== file) file.on('error', e => input.destroy(e))
  const lines = createInterface({ input, crlfDelay: Infinity })
  const log: Log = { id: path, events: [] }
  let hasMeta = false
  let previousTotal = 0
  try {
    for await (const line of lines) {
      const head = line.slice(0, 256)
      if (!head.includes('session_meta') && !head.includes('task_started') &&
          !head.includes('token_count') && !head.includes('user_message')) continue
      let row
      try { row = JSON.parse(line) } catch { continue } // An active log may end mid-write.
      const p = row.payload
      if (!p) continue
      if (!hasMeta && row.type === 'session_meta') {
        hasMeta = true
        log.id = p.id || path
        if ((p.thread_source && p.thread_source !== 'user') ||
            p.source?.subagent || p.source === 'subagent' || p.parent_thread_id) break
      }
      if (row.type !== 'event_msg') continue
      const at = Date.parse(row.timestamp)
      if (!Number.isFinite(at)) continue
      if (p.type === 'task_started' || p.type === 'user_message') {
        log.events.push({ at, turn: p.type === 'user_message' ? 'legacy-' + at : p.turn_id || 'turn-' + at })
      }
      if (p.type === 'token_count') {
        const total = p.info?.total_token_usage?.total_tokens
        const last = p.info?.last_token_usage?.total_tokens
        if (!Number.isSafeInteger(total) || total === previousTotal) continue
        // A session can inherit another session's counters. Only add the latest increment.
        const tokens = last ?? Math.max(0, total - previousTotal)
        previousTotal = total
        if (Number.isSafeInteger(tokens) && tokens > 0) log.events.push({ at, tokens })
      }
    }
  } finally {
    lines.close()
    input.destroy()
    file.destroy()
  }
  if (log.events.some(e => e.turn && !e.turn.startsWith('legacy-'))) {
    log.events = log.events.filter(e => !e.turn?.startsWith('legacy-'))
  }
  return log
}

export async function readUsage(history?: HistoryRequest): Promise<Report> {
  const now = new Date()
  const day = makePeriod('day', now), week = makePeriod('week', now), month = makePeriod('month', now)
  // Fetch long history only for a user-selected year or date range.
  const extra = history === undefined ? undefined : history === 'year' ? makePeriod('year', now) :
    makePeriod('custom', now, history)
  const cutoff = Math.min(week.start, month.start, extra?.start ?? Infinity)
  const root = process.env.CODEX_HOME || join(homedir(), '.codex')
  const report: Report = {
    asOf: now.getTime(), skipped: 0, found: false,
    periods: { day: day.usage, week: week.usage, month: month.usage }
  }
  if (extra) report.periods[history === 'year' ? 'year' : 'custom'] = extra.usage
  const files: string[] = []
  async function collect(directory: string) {
    try {
      const entries = await readdir(directory, { withFileTypes: true })
      for (const entry of entries) {
        const path = join(directory, entry.name)
        if (entry.isDirectory()) await collect(path)
        if (!entry.isFile() || !/\.jsonl(?:\.zst)?$/.test(entry.name)) continue
        report.found = true
        files.push(path)
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') report.skipped++
    }
  }
  await Promise.all(['sessions', 'archived_sessions'].map(name => collect(join(root, name))))
  const turns = new Set<string>(), sessions = new Set<string>()
  const active = new Set(files)
  async function scan() {
    for (let path = files.pop(); path; path = files.pop()) {
      try {
        const { mtimeMs: mtime, size } = await stat(path)
        if (mtime < cutoff) continue
        const old = cache.get(path)
        const log = old && old.mtime === mtime && old.size === size ? old.log : await parse(path)
        cache.set(path, { mtime, size, log })
        const duplicate = sessions.has(log.id)
        sessions.add(log.id)
        for (const event of log.events) {
          if (event.turn) {
            if (turns.has(event.turn)) continue
            turns.add(event.turn)
          } else if (duplicate) continue
          day.add(log.id, event)
          week.add(log.id, event)
          month.add(log.id, event)
          extra?.add(log.id, event)
        }
      } catch { report.skipped++ }
    }
  }
  await Promise.all(Array.from({ length: 4 }, scan))
  for (const path of cache.keys()) if (!active.has(path)) cache.delete(path)
  return report
}
