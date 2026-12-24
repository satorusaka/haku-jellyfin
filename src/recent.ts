import { artwork, columns, input, preview, repeatList, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode } from 'haku-sdk/widgets'
import { caption, column, heading, lines, name, nothing, palette, picture, quiet, settings, some, spread } from './parts.ts'
import type { Item } from './parts.ts'

const shelf = input('shelf', 'satorusaka.jellyfin.added.v1')
const f = (field: string) => shelf.field(field)
const something = some(f('count'))
const empty = nothing('library_add', 'Nothing here yet', f('server'), f('count'))
const top = heading('library_add', 'Recently added', f('server'))
const poster = (height: number, ...words: ((item: Item) => WidgetNode)[]) => (item: Item) => lines(4, picture(item.poster!, Math.round(height * 2 / 3), height), ...words.map(node => node(item)))

const base = widget('satorusaka.jellyfin.recent', '1.0.1', 'Recently added', [shelf], {
  '2x2': artwork(column(0, empty, when(spread(4, caption('library_add', 'New', f('server')), lines(2, name(f('title'), 15), quiet(f('detail'), 11, 'secondary'))), something)), { image: f('still'), fill: 'image', when: [something] }),
  '4x2': column(0, empty, when(column(8, top, columns(f('items'), { limit: 4, minWidth: 60, gap: 10, item: poster(91) })), something)),
  '4x4': column(0, empty, when(column(8, top, repeatList(f('items'), { limit: 8, columns: 4, gap: 8, item: poster(85, item => lines(1, name(item.title!, 11), quiet(item.detail!))) })), something)),
}, settings, palette)

const titles = [['Moss', '2026'], ['Salt & Cedar', '2025'], ['Night Ferry', '2026'], ['Kestrel', '2024'], ['Low Tide', '2025'], ['Paper Foxes', 'Show'], ['The Long Orbit', '2026'], ['Harbour Lights', 'S1 E4']] as const
export const sample = { server: 'Attic', count: 8, title: 'Moss', detail: 'Movie · 2026', still: 'demo.picture.7', items: titles.map(([title, detail], index) => ({ title, detail, poster: `demo.picture.${(index + 6) % 8 + 1}` })) }
export default preview(base, { reports: { shelf: sample } })
