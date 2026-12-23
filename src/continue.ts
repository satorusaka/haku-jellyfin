import { artwork, columns, input, preview, repeatList, stack, when, widget } from 'haku-sdk/widgets'
import { bar, caption, column, dotted, heading, lines, name, nothing, palette, picture, quiet, settings, some, spread, wide } from './parts.ts'

const shelf = input('shelf', 'satorusaka.jellyfin.continue.v1')
const f = (field: string) => shelf.field(field)
const something = some(f('count'))
const empty = nothing('resume', 'Nothing to continue', f('server'), f('count'))
const top = heading('resume', 'Continue watching', f('server'), quiet(f('person'), 12))

const base = widget('satorusaka.jellyfin.continue', '1.0.0', 'Continue watching', [shelf], {
  '2x2': artwork(column(0, empty, when(spread(4, caption('resume', 'Continue', f('server')),
    lines(3, name(f('title'), 15), quiet(f('detail'), 11, 'secondary'), bar(f('percent'), 'white', 'track'))), something)), { image: f('still'), fill: 'image', when: [something] }),
  '4x2': column(0, empty, when(column(8, top, columns(f('items'), { limit: 3, minWidth: 80, gap: 10,
    item: item => lines(4, picture(item.still!, 84, 47), bar(item.percent!), lines(2, name(item.title!, 12), quiet(item.left!))) })), something)),
  '4x4': column(0, empty, when(column(8, top, repeatList(f('items'), { limit: 4, fit: true, gap: 10,
    item: item => stack({ axis: 'horizontal', align: 'center', gap: 12 }, picture(item.still!, 98, 55), wide(lines(4, name(item.title!, 14), dotted(item.detail!, item.left!), bar(item.percent!)))) })), something)),
}, settings, palette)

const item = (title: string, detail: string, percent: number, left: string, picture: number) => ({ title, detail, left, percent, still: `demo.picture.${picture}` })
export const sample = { server: 'Attic', person: 'Robin', count: 4, title: 'Harbour Lights', detail: 'S1 E4 · 18 min left', percent: 62, still: 'demo.picture.1', items: [
  item('Harbour Lights', 'S1 E4', 62, '18 min left', 1), item('Kestrel', 'Movie', 35, '1 h 10 min left', 4), item('Paper Foxes', 'S2 E1', 0, 'Next episode', 5), item('Low Tide', 'Movie', 78, '24 min left', 6),
] }
export default preview(base, { reports: { shelf: sample } })
