import { defineRuntimeModule } from 'haku-sdk/runtime'
import type { RuntimeContext, RuntimeReport, RuntimeResource } from 'haku-sdk/runtime'
import { added as addedCapability, library as libraryCapability, most, unfinished as continueCapability, watching as watchingCapability } from './capabilities.ts'

type Settings = { address: string }
type Context = RuntimeContext<Settings>
type Media = {
  Id: string; Name?: string; Type: string; RunTimeTicks?: number | null; ProductionYear?: number; DateCreated?: string
  SeriesName?: string; SeriesId?: string; SeriesPrimaryImageTag?: string; ParentIndexNumber?: number; IndexNumber?: number
  Album?: string; AlbumId?: string; AlbumPrimaryImageTag?: string; AlbumArtist?: string; Artists?: string[]
  ImageTags?: Record<string, string>; BackdropImageTags?: string[]; ParentBackdropItemId?: string; ParentBackdropImageTags?: string[]
  UserData?: { PlayedPercentage?: number; PlaybackPositionTicks?: number }
}
type Session = {
  DeviceId?: string; DeviceName?: string; Client?: string; UserId?: string; UserName?: string; LastPlaybackCheckIn?: string
  NowPlayingItem?: Media | null
  PlayState?: { PositionTicks?: number; IsPaused?: boolean; PlayMethod?: string }
  TranscodingInfo?: { IsVideoDirect?: boolean; IsAudioDirect?: boolean; Height?: number; Bitrate?: number } | null
}
type Playing = Session & { DeviceId: string; NowPlayingItem: Media }
type User = { Id: string; Name: string; Policy?: { IsDisabled?: boolean } }
type Device = { Id: string; Name?: string; CustomName?: string; AppName?: string; LastUserName?: string; DateLastActivity?: string }
type Folder = { FreeSpace: number; UsedSpace: number; DeviceId?: string }

const second = 1_000, minute = 60 * second, day = 24 * 60 * minute
/** How long an answer serves. Haku asks for up to 20 resources a call, so calls close together share one read. */
const fresh = { sessions: 10 * second, shelf: 2 * minute, library: 5 * minute, list: 5 * minute }
/** A screen nobody has used for this long is left out of the list. */
const forgotten = 90 * day

const serverKey = 'server'
const userKey = (id: string) => `user:${id}`
/** Haku takes keys of up to 128 bytes, and a browser's device ID is longer: its whole user agent and a time. */
const deviceKey = (id: string) => /^[\x21-\x7e]{1,100}$/.test(id) ? `device:${id}` : `device:#${digest(id, 1)}${digest(id, 2)}${digest(id, 3)}`
/** A short stand-in for a long ID, the same every time. FNV-1a with a seed. */
function digest(words: string, seed: number) {
  let hash = Math.imul(0x811c9dc5 ^ seed, 0x01000193)
  for (let at = 0; at < words.length; at++) hash = Math.imul(hash ^ words.charCodeAt(at), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, '0')
}

const server = (ctx: Context) => (ctx.settings.address.includes('://') ? ctx.settings.address : `http://${ctx.settings.address}`).replace(/\/+$/, '')
const authorization = (ctx: Context) => `MediaBrowser Token="${ctx.secret('apiKey')}"`

/** Haku refuses a fifth request while four are on their way, so the rest wait here. */
const lanes = Array.from({ length: 4 }, () => Promise.resolve())
let lane = 0
function inTurn<T>(work: () => Promise<T>) {
  const mine = lane++ % lanes.length
  const done = lanes[mine]!.then(work)
  lanes[mine] = done.then(() => {}, () => {})
  return done
}

async function get<T>(ctx: Context, path: string): Promise<T> {
  const response = await inTurn(() => ctx.fetch(`${server(ctx)}${path}`, { headers: { authorization: authorization(ctx) } }))
  if (response.status === 401) throw ctx.keyRejected('Jellyfin doesn’t know this key.')
  const location = response.headers.location
  if (response.status >= 300 && response.status < 400 && location) {
    throw new Error(`This address forwards to another. Use ${new URL(location, server(ctx)).origin} instead.`)
  }
  const answer = response.ok ? await response.json<T>().catch(() => undefined) : undefined
  if (answer !== undefined) return answer
  if (response.ok || response.status === 404) throw new Error('There’s no Jellyfin at this address.')
  throw new Error(`Jellyfin answered ${response.status}.`)
}

/** Keeps what a read found for a while, and forgets a read that failed. */
function remembered<T>(ms: number, read: (ctx: Context, key: string) => Promise<T>) {
  const kept = new Map<string, { at: number; value: Promise<T> }>()
  return {
    get(ctx: Context, key = '') {
      const known = kept.get(key)
      if (known && ctx.now() - known.at < ms) return known.value
      const value = read(ctx, key)
      const entry = { at: ctx.now(), value }
      kept.set(key, entry)
      value.catch(() => { if (kept.get(key) === entry) kept.delete(key) })
      return value
    },
    set: (ctx: Context, value: T, key = '') => { kept.set(key, { at: ctx.now(), value: Promise.resolve(value) }) },
    forget: (key?: string) => { if (key === undefined) kept.clear(); else kept.delete(key) },
  }
}

/** Sessions with something playing. Jellyfin also lists idle ones, and the API key itself. */
const playingIn = (sessions: Session[]) => sessions.filter((session): session is Playing => Boolean(session.NowPlayingItem && session.DeviceId))
  .sort((a, b) => Number(a.PlayState?.IsPaused ?? false) - Number(b.PlayState?.IsPaused ?? false) || (a.UserName ?? '').localeCompare(b.UserName ?? '') || a.DeviceId.localeCompare(b.DeviceId))

const sessions = remembered(fresh.sessions, async ctx => playingIn(await get<Session[]>(ctx, '/Sessions')))
const list = remembered(fresh.list, async ctx => {
  const [{ ServerName }, users, { Items: devices }] = await Promise.all([
    get<{ ServerName?: string }>(ctx, '/System/Info/Public'), get<User[]>(ctx, '/Users'), get<{ Items: Device[] }>(ctx, '/Devices'),
  ])
  return {
    name: cut(ServerName || 'Jellyfin', 64),
    users: users.filter(({ Policy }) => !Policy?.IsDisabled),
    devices: devices.filter(({ Id, DateLastActivity }) => Id && ctx.now() - Date.parse(DateLastActivity ?? '') < forgotten),
  }
})
const unfinished = remembered(fresh.shelf, async (ctx, user) => {
  const [resume, next] = await Promise.all([
    get<{ Items: Media[] }>(ctx, `/UserItems/Resume?userId=${user}&limit=${most.unfinished}&mediaTypes=Video&enableTotalRecordCount=false`),
    // An episode already begun is in the first list.
    get<{ Items: Media[] }>(ctx, `/Shows/NextUp?userId=${user}&limit=${most.unfinished}&enableResumable=false&enableTotalRecordCount=false`),
  ])
  const begun = new Set(resume.Items.map(({ Id }) => Id))
  return [...resume.Items, ...next.Items.filter(({ Id }) => !begun.has(Id))].slice(0, most.unfinished)
})
const added = remembered(fresh.shelf, (ctx, user) => get<Media[]>(ctx, `/Items/Latest?userId=${user}&limit=${most.added}&includeItemTypes=Movie,Episode&groupItems=true`))
const library = remembered(fresh.library, async ctx => {
  const [counts, newest, storage] = await Promise.all([
    get<{ MovieCount: number; SeriesCount: number; EpisodeCount: number; SongCount: number }>(ctx, '/Items/Counts'),
    get<{ Items: Media[] }>(ctx, '/Items?recursive=true&includeItemTypes=Movie,Episode,MusicAlbum&sortBy=DateCreated&sortOrder=Descending&limit=100&fields=DateCreated&enableUserData=false&enableImages=false'),
    // An older Jellyfin doesn't say how full its disks are.
    get<{ Libraries?: { Folders?: Folder[] }[] }>(ctx, '/System/Info/Storage').catch(() => undefined),
  ])
  return { counts, newest: newest.Items, folders: storage?.Libraries?.flatMap(({ Folders }) => Folders ?? []) ?? [] }
})

/** Haku refuses control characters, and half an emoji, which a cut can leave behind. */
const cut = (words: string, length: number) => (words.length > length ? `${words.slice(0, length - 1).trimEnd()}…` : words).replace(/[\p{Cc}\p{Cs}]/gu, ' ')
const image = (ctx: Context, id: string | undefined, kind: string, tag: string | undefined, limit: string) =>
  id && tag ? `${server(ctx)}/Items/${id}/Images/${kind}?${limit}&tag=${tag}` : null
const wide = 'maxWidth=512', tall = 'maxHeight=300'
const poster = (ctx: Context, media: Media) => image(ctx, media.SeriesId, 'Primary', media.SeriesPrimaryImageTag, tall) ?? image(ctx, media.Id, 'Primary', media.ImageTags?.Primary, tall)
  ?? image(ctx, media.AlbumId, 'Primary', media.AlbumPrimaryImageTag, tall)
/** An episode's own picture is a scene from it. A movie's is its poster, so its backdrop is the scene. */
const still = (ctx: Context, media: Media) => (media.Type === 'Episode' ? image(ctx, media.Id, 'Primary', media.ImageTags?.Primary, wide) : null)
  ?? image(ctx, media.Id, 'Backdrop/0', media.BackdropImageTags?.[0], wide) ?? image(ctx, media.ParentBackdropItemId, 'Backdrop/0', media.ParentBackdropImageTags?.[0], wide)
  ?? image(ctx, media.Id, 'Primary', media.ImageTags?.Primary, wide) ?? image(ctx, media.AlbumId, 'Primary', media.AlbumPrimaryImageTag, wide)

const titleOf = (media: Media) => cut(media.SeriesName || media.Name || 'Untitled', 120)
const episodeOf = ({ ParentIndexNumber: season, IndexNumber: episode }: Media) => season !== undefined && episode !== undefined ? `S${season} E${episode}` : ''
const kindOf = (media: Media) => media.Type === 'Episode' ? episodeOf(media) || 'Episode' : media.Type === 'Series' ? 'Show' : media.Type === 'Movie' ? 'Movie' : ''
const listed = (...words: (string | undefined)[]) => words.filter(Boolean).join(' · ')

const ticks = (value: number) => value / 10_000_000
const percentOf = (position: number, length: number) => Math.min(100, Math.round(position / length * 100))
function leftOf(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60))
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  return `${[hours ? `${hours} h` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ')} left`
}

function howOf({ NowPlayingItem: media, PlayState, TranscodingInfo: work }: Playing) {
  const converting = PlayState?.PlayMethod === 'Transcode' && !(work?.IsVideoDirect && work.IsAudioDirect)
  if (!converting) return { converting, how: listed(media.Type === 'Episode' ? episodeOf(media) : '', PlayState?.PlayMethod === 'DirectPlay' ? 'Direct play' : PlayState?.PlayMethod ? 'Direct stream' : '') }
  if (work?.IsVideoDirect) return { converting, how: 'Converting the sound' }
  const rate = work?.Bitrate ? `${work.Bitrate >= 1_000_000 ? `${Math.round(work.Bitrate / 1_000_000)} Mbps` : `${Math.round(work.Bitrate / 1_000)} kbps`}` : ''
  const to = [work?.Height ? `${work.Height}p` : '', rate].filter(Boolean).join(', ')
  return { converting, how: to ? `Converting to ${to}` : 'Converting' }
}

function streamOf(ctx: Context, session: Playing) {
  const { NowPlayingItem: media, PlayState } = session
  // Live TV has no length, so no bar and no time left.
  const [length, position] = [media.RunTimeTicks ? ticks(media.RunTimeTicks) : null, ticks(PlayState?.PositionTicks ?? 0)]
  return {
    title: titleOf(media), person: cut(session.UserName || 'Someone', 64), device: cut(session.DeviceName || session.Client || 'Unknown device', 64), poster: poster(ctx, media),
    percent: length ? percentOf(position, length) : null, left: length ? leftOf(length - position) : '', paused: PlayState?.IsPaused ?? false, ...howOf(session),
  }
}

/** "Robin", "Robin and Sam", "Robin, Sam and 2 more". */
function peopleOf(names: string[]) {
  const people = [...new Set(names)]
  const last = people.length > 3 ? `${people.length - 2} more` : people.length > 1 ? people.at(-1)! : ''
  return cut([people.slice(0, people.length > 3 ? 2 : last ? -1 : undefined).join(', '), last].filter(Boolean).join(' and '), 160)
}

function watchingReport(ctx: Context, name: string, playing: Playing[]) {
  const items = playing.slice(0, most.streams).map(session => streamOf(ctx, session))
  const [first] = items
  return {
    server: name, count: playing.length, converting: playing.filter(session => howOf(session).converting).length, people: peopleOf(items.map(({ person }) => person)),
    more: playing.length > 1 ? `+${playing.length - 1}` : '', title: first?.title ?? '', detail: first ? cut(listed(first.person, first.paused ? 'Paused' : first.left), 120) : '',
    percent: first?.percent ?? null, still: playing[0] ? still(ctx, playing[0].NowPlayingItem) : null, items,
  }
}

function continueReport(ctx: Context, name: string, person: string, media: Media[]) {
  const items = media.map(item => {
    const position = item.UserData?.PlaybackPositionTicks ?? 0
    return {
      title: titleOf(item), detail: kindOf(item), still: still(ctx, item), left: position && item.RunTimeTicks ? leftOf(ticks(item.RunTimeTicks - position)) : 'Next episode',
      percent: position && item.RunTimeTicks ? percentOf(position, item.RunTimeTicks) : 0,
    }
  })
  const [first] = items
  return { server: name, person: cut(person, 64), count: items.length, title: first?.title ?? '', // The small tile has no room to say that it's a movie.
    detail: first ? media[0]!.Type === 'Movie' ? first.left : listed(first.detail, first.left) : '', percent: first?.percent ?? 0, still: first?.still ?? null, items }
}

function addedReport(ctx: Context, name: string, media: Media[]) {
  const year = ({ ProductionYear }: Media) => ProductionYear ? String(ProductionYear) : ''
  const [first] = media
  return {
    server: name, count: media.length, title: first ? titleOf(first) : '', detail: first ? listed(kindOf(first), first.Type === 'Episode' ? '' : year(first)) : '', still: first ? still(ctx, first) : null,
    items: media.slice(0, most.added).map(item => ({ title: titleOf(item), detail: item.Type === 'Movie' ? year(item) || 'Movie' : kindOf(item), poster: poster(ctx, item) })),
  }
}

/** Folders on one disk each report the whole disk. */
function diskOf(folders: Folder[]) {
  const disks = [...new Map(folders.filter(({ FreeSpace, UsedSpace }) => FreeSpace >= 0 && UsedSpace >= 0 && FreeSpace + UsedSpace > 0).map(folder => [`${folder.FreeSpace} ${folder.UsedSpace}`, folder])).values()]
  if (!disks.length) return { free: null, freeUnit: 'GB', used: null }
  const [free, used] = [disks.reduce((sum, { FreeSpace }) => sum + FreeSpace, 0), disks.reduce((sum, { UsedSpace }) => sum + UsedSpace, 0)]
  const large = free >= 1e12
  return { free: large ? Math.round(free / 1e11) / 10 : Math.round(free / 1e9), freeUnit: large ? 'TB' : 'GB', used: Math.round(used / (free + used) * 100) }
}

function libraryReport(ctx: Context, name: string, { counts, newest, folders }: Awaited<ReturnType<typeof library.get>>) {
  const week = newest.filter(({ DateCreated }) => ctx.now() - Date.parse(DateCreated ?? '') < 7 * day).length
  return { server: name, movies: counts.MovieCount, shows: counts.SeriesCount, episodes: counts.EpisodeCount, songs: counts.SongCount, week: week ? `${week}${week === 100 ? '+' : ''} new this week` : '', ...diskOf(folders) }
}

/** A screen or speaker as Haku's own media player, so Haku's Media widgets show it. It can't be controlled yet. */
function playerReport(ctx: Context, session: Playing | undefined) {
  const supports = { play: false, pause: false, next: false, previous: false, setVolume: false }
  if (!session) return { state: 'idle', title: null, artist: null, artwork: null, supports }
  const { NowPlayingItem: media, PlayState } = session
  const episode = media.Type === 'Episode'
  return {
    state: PlayState?.IsPaused ? 'paused' : 'playing', title: cut(media.Name || 'Untitled', 256),
    artist: cut(episode ? listed(media.SeriesName, episodeOf(media)) : media.Artists?.join(', ') || media.AlbumArtist || (media.ProductionYear ? String(media.ProductionYear) : ''), 256) || null,
    album: media.Album ? cut(media.Album, 256) : null, app: 'Jellyfin', artwork: still(ctx, media),
    duration: media.RunTimeTicks ? ticks(media.RunTimeTicks) : null, position: ticks(PlayState?.PositionTicks ?? 0), positionAt: new Date(Date.parse(session.LastPlaybackCheckIn ?? '') > 0 ? Date.parse(session.LastPlaybackCheckIn!) : ctx.now()).toISOString(), supports,
  }
}

type Listed = Awaited<ReturnType<typeof list.get>>
/** What Haku was told there is, to notice a new, renamed or removed person or screen. */
let told = ''
let known = new Set<string>()
let people = new Set<string>()
const signature = ({ name, users, devices }: Listed) => JSON.stringify([name, users.map(({ Id, Name }) => [Id, Name]).sort(), devices.map(device => [device.Id, deviceName(device)]).sort()])
const deviceName = ({ CustomName, Name, AppName }: Device) => CustomName || Name || AppName || 'Device'

const live = 'live'
/** Whether Haku holds the connection. It reconnects by itself once the first try worked. */
let held = false
let up = false
let triedAt = -Infinity
/** Makes changes show at once. Without it, such as behind a proxy that has no WebSockets, Haku still asks every 15 seconds. */
async function follow(ctx: Context) {
  if (held || ctx.now() - triedAt < 5 * minute) return
  triedAt = ctx.now()
  try {
    await ctx.connections.open(live, `${server(ctx).replace(/^http/, 'ws')}/socket`, { headers: { authorization: authorization(ctx) } })
    held = up = true
    await subscribe(ctx)
  } catch (error) { ctx.log('warn', `No live updates: ${(error as Error).message}`) }
}
/** Every 2 seconds while something plays, and at once when it starts or stops. */
const subscribe = (ctx: Context) => ctx.connections.send(live, JSON.stringify({ MessageType: 'SessionsStart', Data: '0,2000' }))

/** The last report sent for each resource, without the seconds that pass by themselves. */
const sent = new Map<string, string>()
/** What each person was playing, to notice when they stop. */
let playingBy = new Map<string, string>()

/** Whether a report says something Haku doesn't know. Haku counts a playing position forward itself. */
function isNews(ctx: Context, { key, capability, value }: RuntimeReport) {
  const { position, positionAt, ...rest } = value as { state?: string; position?: number; positionAt?: string }
  // The moment this title would have started, to the nearest 5 seconds.
  const start = position === undefined ? null : rest.state === 'playing' ? Math.round((Date.parse(positionAt!) / second - position) / 5) : Math.round(position)
  const [id, now] = [`${key} ${capability}`, JSON.stringify([rest, start])]
  if (sent.get(id) === now) return false
  sent.set(id, now)
  return true
}

function sessionReports(ctx: Context, name: string, playing: Playing[], keys: Iterable<string>) {
  return [...keys].flatMap((key): RuntimeReport[] => {
    if (key === serverKey) return [{ key, capability: watchingCapability.name, value: watchingReport(ctx, name, playing) }]
    return key.startsWith('device:') ? [{ key, capability: 'media.playback.v1', value: playerReport(ctx, playing.find(({ DeviceId }) => deviceKey(DeviceId) === key)) }] : []
  })
}
async function continueOf(ctx: Context, from: Listed, id: string): Promise<RuntimeReport> {
  const user = from.users.find(({ Id }) => Id === id)
  return { key: userKey(id), capability: continueCapability.name, value: user ? continueReport(ctx, from.name, user.Name, await unfinished.get(ctx, id)) : null }
}

/** Jellyfin saves where someone stopped, so what they can continue is read again. */
function stoppedSince(playing: Playing[]) {
  const now = new Map<string, string>()
  for (const { UserId, NowPlayingItem } of playing) if (UserId) now.set(UserId, `${now.get(UserId) ?? ''} ${NowPlayingItem.Id}`)
  const changed = [...playingBy].filter(([user, items]) => now.get(user) !== items).map(([user]) => user)
  playingBy = now
  for (const user of changed) unfinished.forget(user)
  return changed
}

export const { catalog, refresh, message } = defineRuntimeModule<Settings>({
  async catalog(ctx) {
    list.forget()
    const [from, playing] = await Promise.all([list.get(ctx), sessions.get(ctx)])
    told = signature(from)
    await follow(ctx)
    const screens = new Map(from.devices.map(device => [device.Id, device]))
    // One that has only just started playing.
    for (const { DeviceId, DeviceName, Client, UserName } of playing) if (!screens.has(DeviceId)) screens.set(DeviceId, { Id: DeviceId, Name: DeviceName, AppName: Client, LastUserName: UserName })
    known = new Set(screens.keys())
    people = new Set(from.users.map(({ Id }) => Id))
    const names = [...screens.values()].map(deviceName)
    const label = (device: Device) => {
      const own = deviceName(device)
      // Browsers are all called Chrome or Safari.
      return cut(names.filter(name => name === own).length > 1 ? listed(own, device.LastUserName) : own, 120)
    }
    return [
      { key: serverKey, label: from.name, icon: 'dns', order: 0, capabilities: [watchingCapability.name, libraryCapability.name] },
      ...from.users.map(({ Id, Name }): RuntimeResource => ({ key: userKey(Id), label: cut(Name, 120), icon: 'person', order: 1, partOf: serverKey, capabilities: [continueCapability.name, addedCapability.name] })),
      ...[...screens.values()].map((device): RuntimeResource => ({ key: deviceKey(device.Id), label: label(device), icon: 'tv', order: 2, partOf: serverKey, capabilities: ['media.playback.v1'] })),
    ]
  },

  async refresh(ctx, keys) {
    await follow(ctx)
    // Jellyfin closes a quiet connection after a minute.
    if (up) await ctx.connections.send(live, JSON.stringify({ MessageType: 'KeepAlive' })).catch(() => {})
    const [from, playing] = await Promise.all([list.get(ctx), sessions.get(ctx)])
    if (signature(from) !== told || playing.some(({ DeviceId }) => !known.has(DeviceId))) await ctx.resources.reload()
    stoppedSince(playing)
    const reports = sessionReports(ctx, from.name, playing, keys)
    if (keys.includes(serverKey)) reports.push({ key: serverKey, capability: libraryCapability.name, value: libraryReport(ctx, from.name, await library.get(ctx)) })
    const asked = keys.filter(key => key.startsWith('user:')).map(key => key.slice('user:'.length))
    reports.push(...(await Promise.all(asked.map(async (id): Promise<RuntimeReport[]> => [
      await continueOf(ctx, from, id),
      { key: userKey(id), capability: addedCapability.name, value: from.users.some(({ Id }) => Id === id) ? addedReport(ctx, from.name, await added.get(ctx, id)) : null },
    ]))).flat())
    for (const report of reports) if (report.value) isNews(ctx, report)
    return reports
  },

  async message(ctx, events) {
    let latest: Playing[] | undefined
    for (const { type, data } of events) {
      if (type === 'open') {
        up = true
        await subscribe(ctx)
      } else if (type === 'closed') up = false
      else if (type === 'message' && typeof data === 'string') {
        const { MessageType, Data } = JSON.parse(data) as { MessageType?: string; Data?: unknown }
        if (MessageType === 'Sessions' && Array.isArray(Data)) latest = playingIn(Data as Session[])
      }
    }
    if (!latest) return []
    sessions.set(ctx, latest)
    const from = await list.get(ctx)
    if (latest.some(({ DeviceId }) => !known.has(DeviceId))) await ctx.resources.reload()
    const reports = sessionReports(ctx, from.name, latest, [serverKey, ...[...known].map(deviceKey)])
    reports.push(...await Promise.all(stoppedSince(latest).filter(user => people.has(user)).map(user => continueOf(ctx, from, user))))
    return reports.filter(report => report.value && isNews(ctx, report))
  },
})
