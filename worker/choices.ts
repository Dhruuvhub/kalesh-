import voting from './voting-prompts.json' with { type: 'json' }
import type { Genre, Level, Options } from '../src/shared'
type Pack = { never: string[]; likely: string[]; rather: Options[] }
export const packs = voting as Record<Genre, Record<Level, Pack>>
