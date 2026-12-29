import { artwork, capsule, fitList, icon, input, layoutPriority, level, modify, padding, paint, preview, stack, text, value, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetRef } from 'haku-sdk/widgets'
import { apart, bar, caption, column, dotted, filled, heading, is, line, lines, name, nothing, palette, picture, quiet, row, settings, size, some, spread, wide } from './parts.ts'
import type { Item } from './parts.ts'

const watching = input('watching', 'satorusaka.jellyfin.watching.v1')
const f = (field: string) => watching.field(field)
const someone = some(f('count'))

/** The title gives way before the time does. */
const left = (item: Item) => row(4, when(level(icon('pause', 'Paused', 14), 'secondary'), is(item.paused!, true)), modify(quiet(item.left!, 11, 'secondary'), layoutPriority(1)))
/** Converting works the server hard, so it stands out. */
const converting = (item: Item, node: WidgetNode) => when(paint(node, 'warn'), is(item.converting!, true))
const how = (item: Item) => when(line(3, converting(item, icon('autorenew', undefined, 12)), converting(item, text(item.how!, 'body', { ...size(11), lines: 1 })), when(quiet(item.how!), is(item.converting!, false))), filled(item.how!))
const progress = (percent: WidgetRef) => when(bar(percent), { field: percent, present: true })

const large = (item: Item) => stack({ axis: 'horizontal', align: 'center', gap: 12, fill: true }, picture(item.poster!, 44, 66, 6),
  wide(lines(3, apart(8, name(item.title!, 14), left(item)), dotted(item.person!, item.device!), how(item), modify(progress(item.percent!), padding({ horizontal: 0, vertical: 3 })))))
const small = (item: Item) => stack({ axis: 'horizontal', align: 'center', gap: 10, fill: true }, picture(item.poster!, 28, 42, 4),
  wide(lines(4, apart(8, name(item.title!), row(4, converting(item, icon('autorenew', 'Converting', 13)), left(item))), dotted(item.person!, item.device!), progress(item.percent!))))
const streams = (one: (item: Item) => WidgetNode, air: number) => fitList(f('items'), { limit: 20, overflow: 'scroll', row: item => modify(column(0, one(item)), padding({ horizontal: 0, vertical: air })) })

const idle = nothing('tv', 'Nobody is watching', f('server'), f('count'))
const top = heading('smart_display', 'Now watching', f('server'), when(row(4, paint(icon('autorenew', undefined, 13), 'warn'), value(f('converting'), { unit: 'converting', typography: size(12), unitTypography: size(12) })), some(f('converting'))))

const base = widget('satorusaka.jellyfin.watching', '1.1.0', 'Now watching', [watching], {
  '2x1': capsule(stack({ axis: 'horizontal', align: 'center', justify: 'start', gap: 12, fill: true }, icon('smart_display', undefined, 24),
    when(stack({ axis: 'vertical', align: 'start', gap: 0 }, stack({ axis: 'horizontal', align: 'baseline', gap: 4 }, value(f('count'), { typography: size(15, 'medium') }), name('watching', 15)), quiet(f('people'), 12, 'secondary')), someone),
    when(quiet('Nobody watching', 13, 'secondary'), is(f('count'), 0)))),
  '2x2': artwork(column(0, idle, when(spread(4, apart(6, caption('smart_display', undefined, f('server')), name(f('more'), 12)),
    lines(3, name(f('title'), 15), quiet(f('detail'), 11, 'secondary'), when(bar(f('percent'), 'white', 'track'), { field: f('percent'), present: true }))), someone)), { image: f('still'), fill: 'image', when: [someone] }),
  '4x2': column(0, idle, when(column(4, top, streams(small, 4)), someone)),
  '4x3..4x6': column(0, idle, when(column(6, top, streams(large, 7)), someone)),
}, settings, palette)

const stream = (title: string, person: string, device: string, poster: number, percent: number, left: string, how: string, change: object = {}) =>
  ({ title, person, device, poster: `demo.picture.${poster}`, percent, left, paused: false, converting: false, how, ...change })
export const sample = {
  server: 'Attic', count: 3, converting: 1, people: 'Robin, Sam and Alex', more: '+2', title: 'Harbour Lights', detail: 'Robin · 18 min left', percent: 62, still: 'demo.picture.1', items: [
    stream('Harbour Lights', 'Robin', 'Living room TV', 1, 62, '18 min left', 'S1 E4 · Direct play'),
    stream('The Long Orbit', 'Sam', 'iPad', 2, 24, '1 h 32 min left', 'Converting to 1080p, 8 Mbps', { converting: true }),
    stream('Night Ferry', 'Alex', 'Bedroom Chromecast', 3, 81, '21 min left', 'Direct play', { paused: true }),
  ],
}
export default preview(base, { reports: { watching: sample } })
