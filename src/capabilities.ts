import { defineCapability } from 'haku-sdk/extension'

const count = { type: 'number' } as const
const reading = { type: 'number', nullable: true } as const
const flag = { type: 'boolean' } as const
const words = (maxLength: number) => ({ type: 'string', maxLength }) as const
const picture = { type: 'string', maxLength: 512, format: 'picture', nullable: true } as const
const object = <P extends Record<string, unknown>>(properties: P) => ({ type: 'object' as const, required: Object.keys(properties), properties })

/** The most streams, unfinished titles and new titles a report holds. */
export const most = { streams: 20, unfinished: 4, added: 8 }

/** Everyone watching or listening now. The fields beside `items` are about the first one, for the small sizes. */
export const watching = defineCapability({
  name: 'satorusaka.jellyfin.watching.v1',
  report: object({
    server: words(64), count, converting: count, people: words(160), more: words(8),
    title: words(120), detail: words(120), percent: reading, still: picture,
    items: { type: 'array', maxItems: most.streams, items: object({
      title: words(120), person: words(64), device: words(64), poster: picture, percent: reading, left: words(24), paused: flag, converting: flag, how: words(64),
    }) },
  }),
  actions: {},
})

/** What one person hasn't finished, then their next episodes. */
export const unfinished = defineCapability({
  name: 'satorusaka.jellyfin.continue.v1',
  report: object({
    server: words(64), person: words(64), count, title: words(120), detail: words(64), percent: count, still: picture,
    items: { type: 'array', maxItems: most.unfinished, items: object({ title: words(120), detail: words(64), left: words(24), percent: count, still: picture }) },
  }),
  actions: {},
})

/** The newest movies and shows one person may see. */
export const added = defineCapability({
  name: 'satorusaka.jellyfin.added.v1',
  report: object({
    server: words(64), count, title: words(120), detail: words(64), still: picture,
    items: { type: 'array', maxItems: most.added, items: object({ title: words(120), detail: words(64), poster: picture }) },
  }),
  actions: {},
})

export const library = defineCapability({
  name: 'satorusaka.jellyfin.library.v1',
  report: object({ server: words(64), movies: count, shows: count, episodes: count, songs: count, week: words(32), free: reading, freeUnit: words(4), used: reading }),
  actions: {},
})
