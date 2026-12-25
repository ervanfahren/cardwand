import type { Plugin } from 'vite'
export function papanApi(options?: { pickFolder?: () => Promise<string | null>; reveal?: (path: string) => Promise<void> }): Plugin
