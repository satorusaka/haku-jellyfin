import { choiceSetting, concat, defineComplication, fmt, input, setting } from 'haku-sdk/widgets'
import { library as libraryCapability, watching as watchingCapability } from './capabilities.ts'
import { sample as librarySample } from './library.ts'
import { sample as watchingSample } from './watching.ts'

// One stream by its title, more as a number.
const streams = input('watching', watchingCapability.name)
const count = streams.field('count')
const one = [{ field: count, equals: 1 }]
const watchingText = fmt.when([{ field: count, equals: 0 }], 'Nothing playing', fmt.when(one, streams.field('title'), concat(fmt.number(count), ' watching')))

const watching = defineComplication({
  key: 'satorusaka.jellyfin.watching-reading', release: '1.0.0', title: 'Now watching', shape: 'inline', inputs: [streams],
  content: {
    icon: 'play_circle', text: watchingText, label: fmt.when(one, streams.field('detail'), 'Jellyfin'),
    spoken: concat('Jellyfin: ', watchingText), short: 'Jellyfin',
  },
  preview: { reports: { watching: watchingSample } },
})

const media = input('library', libraryCapability.name)
const settings = {
  kind: choiceSetting('Count', 'movies', [{ value: 'movies', label: 'Movies' }, { value: 'shows', label: 'Shows' }, { value: 'episodes', label: 'Episodes' }, { value: 'songs', label: 'Songs' }]),
}
const kind = setting(settings, 'kind')
const total = (key: string) => concat(fmt.number(media.field(key)), ` ${key}`)
const libraryText = fmt.when([{ field: kind, equals: 'movies' }], total('movies'),
  fmt.when([{ field: kind, equals: 'shows' }], total('shows'), fmt.when([{ field: kind, equals: 'episodes' }], total('episodes'), total('songs'))))

const library = defineComplication({
  key: 'satorusaka.jellyfin.library-reading', release: '1.0.0', title: 'Media library', shape: 'inline', inputs: [media], settings,
  content: { icon: 'video_library', text: libraryText, label: 'Jellyfin', spoken: concat(libraryText, ' in Jellyfin'), short: 'Jellyfin' },
  preview: { reports: { library: librarySample } },
})

export const complications = [watching, library]
