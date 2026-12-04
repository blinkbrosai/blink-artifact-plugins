export type Item = { id: string; title: string; url?: string; type?: string; at: number }

declare module 'claude-code' {
  interface PluginState {
    'blink-artifact': { items: Shaped<Item[]> }
  }
}
