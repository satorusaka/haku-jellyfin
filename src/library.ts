import { icon, input, level, preview, stack, value, when, widget } from 'haku-sdk/widgets'
import { apart, bar, filled, heading, is, line, lines, palette, quiet, settings, size, some, spread } from './parts.ts'

const library = input('library', 'satorusaka.jellyfin.library.v1')
const f = (field: string) => library.field(field)
const music = some(f('songs'))

const count = (words: string, field: string) => stack({ axis: 'vertical', align: 'start', gap: 0 }, value(f(field), { digits: 0, typography: size(24, 'light') }), quiet(words, 12, 'secondary'))
const total = (glyph: Parameters<typeof icon>[0], words: string, field: string) => apart(8, line(6, level(icon(glyph, undefined, 15), 'secondary'), quiet(words, 13, 'secondary')), value(f(field), { digits: 0, typography: size(14, 'medium') }))
const disk = when(lines(5, apart(8, quiet('Media disk'), stack({ axis: 'horizontal', align: 'baseline', gap: 3 },
  value(f('free'), { unit: f('freeUnit'), unitStyle: 'compact', typography: size(11), unitTypography: size(11) }), quiet('free'))), bar(f('used'), 'accent', 'rail', 4)), { field: f('free'), present: true })

const base = widget('satorusaka.jellyfin.library', '1.0.0', 'Media library', [library], {
  '2x2': spread(4, heading('video_library', 'Library', f('server')), total('movie', 'Movies', 'movies'), total('live_tv', 'Shows', 'shows'),
    when(total('library_music', 'Songs', 'songs'), music), when(total('video_library', 'Episodes', 'episodes'), is(f('songs'), 0))),
  '4x2': spread(8, heading('video_library', 'Library', f('server'), when(quiet(f('week'), 12, 'secondary'), filled(f('week')))),
    stack({ axis: 'horizontal', align: 'start', justify: 'between', gap: 8 }, count('Movies', 'movies'), count('Shows', 'shows'), count('Episodes', 'episodes'), when(count('Songs', 'songs'), music)), disk),
}, settings, palette)

export const sample = { server: 'Attic', movies: 412, shows: 58, episodes: 2914, songs: 6120, week: '14 new this week', free: 3.2, freeUnit: 'TB', used: 73 }
export default preview(base, { reports: { library: sample } })
