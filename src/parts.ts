// What the four widgets share: their colours, the server's name and the small pieces they are made of.
import { clip, frame, icon, image, joined, layoutPriority, level, mapClamp, modify, background, rect, scene, sceneSize, setting, stack, text, toggleSetting, when } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetPredicate, WidgetRef } from 'haku-sdk/widgets'

export type Item = Readonly<Record<string, WidgetRef>>
type Words = string | WidgetRef
type Glyph = Parameters<typeof icon>[0]

export const palette = {
  warn: { light: '#b86e00', dark: '#f5b83d' }, rail: { light: '#dbdbd8', dark: '#313236' },
  // On a picture, which is dark in both themes.
  white: { light: '#ffffff', dark: '#ffffff' }, track: { light: '#7d818b', dark: '#7d818b' },
}
export const settings = { serverName: toggleSetting('Server name', true) }
const named: WidgetPredicate = { field: setting(settings, 'serverName'), equals: true }

export const size = (size: number, weight: 'light' | 'regular' | 'medium' = 'regular') => ({ size, weight })
export const is = (field: WidgetRef, equals: string | boolean | number): WidgetPredicate => ({ field, equals })
export const some = (field: WidgetRef): WidgetPredicate => ({ field, above: 0 })
export const filled = (field: WidgetRef): WidgetPredicate => ({ field, equals: '', not: true })

export const row = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', gap }, ...nodes)
export const line = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'start', gap }, ...nodes)
export const apart = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'between', gap }, ...nodes)
export const lines = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', gap }, ...nodes)
export const column = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'start', gap, fill: true }, ...nodes)
export const spread = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'between', gap, fill: true }, ...nodes)
export const wide = (node: WidgetNode) => modify(node, frame({ width: 'fill' }))

export const name = (words: Words, points = 13) => text(words, 'body', { ...size(points, 'medium'), lines: 1 })
export const quiet = (words: Words, points = 11, ink: 'secondary' | 'tertiary' = 'tertiary') => level(text(words, 'body', { size: points, lines: 1 }), ink)
export const dotted = (...parts: WidgetRef[]) => level(text(joined(' · ', ...parts), 'body', { size: 11, lines: 1 }), 'tertiary')

/** The widget's title, then the server's own name: quieter, first to shorten, and the Owner can hide it. */
export const heading = (glyph: Glyph, title: string, server: WidgetRef, end?: WidgetNode) => apart(8,
  line(6, level(icon(glyph, undefined, 16), 'secondary'), level(modify(name(title), layoutPriority(1)), 'secondary'), when(quiet(server, 12), named)), ...(end ? [end] : []))
/** The same on top of a picture. */
export const caption = (glyph: Glyph, title: string | undefined, server: WidgetRef) => line(5, icon(glyph, undefined, 14),
  ...(title ? [modify(name(title, 12), layoutPriority(1))] : []), when(quiet(server, 12, 'secondary'), named))

/** A middle-of-the-tile line for when there is nothing to show. */
export const nothing = (glyph: Glyph, words: string, server: WidgetRef, unless: WidgetRef) => when(stack({ axis: 'vertical', align: 'center', justify: 'center', gap: 6, fill: true },
  level(icon(glyph, undefined, 28), 'tertiary'), quiet(words, 13, 'secondary'), when(quiet(server), named)), is(unless, 0))

export const bar = (percent: WidgetRef, ink = 'accent', rail = 'rail', height = 3) => modify(scene('fill', [
  rect(0, 0, sceneSize.width, height, rail, height / 2), rect(0, 0, mapClamp(percent, 0, 100, 0, sceneSize.width), height, ink, height / 2),
], { equivalent: percent, fallback: 'No position' }), frame({ width: 'fill', height }))

/** What stands in for a title without a picture. */
const blank = modify(stack({ axis: 'vertical', align: 'center', justify: 'center', fill: true }, level(icon('movie', undefined, 18), 'tertiary')), frame('fill'), background('surface'))
export const picture = (source: WidgetRef, width: number, height: number, corner = 7) => modify(image(source, blank), frame({ width, height }), clip(corner))
