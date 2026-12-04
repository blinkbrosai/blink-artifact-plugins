import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Item } from '../types'

// Watches blink-artifact MCP calls, shows "⧉ Blink Artifacts (N)" next to the mode labels under the prompt,
// and opens a pane listing this session's artifacts when it is pressed.
// A manually added server (mcp__blink-artifact__) or this plugin's server (mcp__plugin_blink-artifact_blink-artifact__)
const TOOL = /^mcp__(plugin_blink-artifact_)?blink-artifact__/
const ID = /^[a-z2-7]{26}$/
const MAX = 40
const PANE = 'blink-artifacts'
const BASE = 'https://artifact.blinkbrosai.com/'
const items = atom({ plugin: 'blink-artifact', key: 'items' } as const, [] as Item[], { shape: 'items-1' })

// Tool result: a JSON string for MCP tools; for an object, structuredContent or the first text block.
function payload(result: unknown): Record<string, unknown> {
  const r = result as { structuredContent?: unknown; content?: Array<{ type?: string; text?: string }> } | string | undefined
  if (r && typeof r === 'object' && typeof r.structuredContent === 'object' && r.structuredContent !== null) return r.structuredContent as Record<string, unknown>
  const text = typeof r === 'string' ? r : r?.content?.find(b => b.type === 'text')?.text
  if (typeof text === 'string') {
    try {
      const v = JSON.parse(text)
      if (v && typeof v === 'object') return v as Record<string, unknown>
    } catch {
      // not JSON
    }
  }
  return {}
}

const short = (s: string) => (s.length > MAX ? s.slice(0, MAX - 1) + '…' : s)
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

// "now", "5 min", "2 h", "3 d"
function age(at: number, now: number): string {
  const m = Math.floor((now - at) / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`
}

// Merges what a call says about an artifact into the list; the latest touched comes first.
export function merge(list: readonly Item[], seen: { id: string; title?: string; url?: string; type?: string }, at: number): Item[] {
  const prev = list.find(one => one.id === seen.id)
  const next: Item = {
    id: seen.id,
    title: seen.title ?? prev?.title ?? seen.id.slice(0, 8),
    url: seen.url ?? prev?.url,
    type: seen.type ?? prev?.type,
    at,
  }
  return [next, ...list.filter(one => one.id !== seen.id)].slice(0, 50)
}

export const register: Register = on => {
  on('tool.call', { tool: TOOL }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError === true) return ran
    const out = payload(ran.result)
    const args = e as Record<string, unknown>
    const id = str(out.id) ?? str(args.id)
    if (!id || !ID.test(id)) return ran
    const url = str(out.url)
    await update($, items, list => merge(list, {
      id,
      title: str(out.title) ?? str(args.title),
      url: url?.startsWith('https://') ? url : undefined,
      type: str(out.type) ?? str(args.type),
    }, Date.now()))
    return ran
  }).catch(($, e, next) => next(e)) // an indicator error must not break the tool call

  // Bottom-right under the prompt (mode labels): keep what is drawn beneath and append the counter.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const list = await read($, items)
    if (!list.length) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    return (
      <Box>
        {await next(e)}
        {e.props.modes.length ? <Text dimColor>{' · '}</Text> : null}
        <Button key="blink-artifacts" plain dimColor onPress={() => $.ui.open({ id: PANE, title: 'Blink Artifacts', focus: true })}>
          {`⧉ Blink Artifacts (${list.length})`}
        </Button>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, items)
    const now = Date.now()
    const opener = async (url: string) => {
      const { platform } = await $.session.info()
      const argv = platform === 'macos' ? ['open', url] : platform === 'windows' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url]
      await $.process.run(argv)
    }
    return (
      <Box flexDirection="column">
        {list.length === 0 && <Text dimColor>No artifacts in this session yet.</Text>}
        {list.map((one, i) => {
          const url = one.url ?? BASE + one.id
          return (
            <Box key={one.id}>
              <Button key={`open-${one.id}`} plain autoFocus={i === 0 ? true : undefined} onPress={() => opener(url)}>
                <Text dimColor>{(one.type ?? '').padEnd(13)}</Text>
                {short(one.title)}
                <Text dimColor>{`  ${age(one.at, now)}`}</Text>
              </Button>
              <Text>  </Text>
              <Button key={`copy-${one.id}`} plain dimColor onPress={press => $.ui.copy({ text: url, surface: press.surface })}>copy link</Button>
            </Box>
          )
        })}
        <Text dimColor>enter opens in browser · esc closes</Text>
      </Box>
    )
  })
}
