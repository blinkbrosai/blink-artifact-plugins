import { expect, test } from 'claude-code/testing'

const A = 'aaaaaaaaaaaaaaaaaaaaaaaaaa'
const B = 'bbbbbbbbbbbbbbbbbbbbbbbbbb'
const TOOL = 'mcp__plugin_blink-artifact_blink-artifact__create_artifact'
const json = (v: unknown) => ({ result: { content: [{ type: 'text', text: JSON.stringify(v) }] } })

const PANE = {
  plugin: 'blink-artifact',
  component: 'Pane',
  requestId: 'blink-artifacts',
  props: { title: 'Blink Artifacts', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

test('the counter shows the session artifacts and the pane lists them, latest first', async ($, on) => {
  let n = 0
  on('tool.call', () => (n++ === 0
    ? json({ id: A, url: `https://artifact.blinkbrosai.com/${A}`, title: 'Plan', type: 'docs' })
    : json({ id: B, url: `https://artifact.blinkbrosai.com/${B}`, title: 'Rapor', type: 'dashboard' })))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  await $.tool.call({ tool: TOOL, type: 'docs', title: 'Plan' } as never)
  await $.tool.call({ tool: TOOL, type: 'dashboard', title: 'Rapor' } as never)
  await $.tool.call({ tool: 'mcp__plugin_blink-artifact_blink-artifact__read_file', id: A } as never)

  const mode = await $.ui.mount({ plugin: 'blink-artifact', component: 'SessionMode', props: { modes: [] }, surface: 'terminal' } as never)
  const counter = await mode.find({ type: 'Button', key: 'blink-artifacts' } as never)
  expect(JSON.stringify(counter)).toContain('Blink Artifacts (2)')
  await mode.unmount()

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' } as never)
  const first = await ui.find({ type: 'Button', key: `open-${B}` } as never)
  expect(JSON.stringify(first)).toContain('Rapor')
  expect(await ui.find({ type: 'Button', key: `copy-${A}` } as never)).toBeTruthy()
  await ui.unmount()
})

test('no artifact yet: the mode labels stay the engine\'s', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const mode = await $.ui.mount({ plugin: 'blink-artifact', component: 'SessionMode', props: { modes: [] }, surface: 'terminal' } as never)
  expect((await mode.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await mode.unmount()
})
