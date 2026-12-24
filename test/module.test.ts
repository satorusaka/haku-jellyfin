// Runs the module in Haku's own sandbox against a made-up Jellyfin.
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { ModuleError, startModule } from 'haku-sdk/testing'
import type { ModuleRequest } from 'haku-sdk/testing'
import { startSocket } from './socket.ts'

const now = '2026-12-24T12:00:00.000Z'
const minutes = (count: number) => count * 60 * 10_000_000
const at = 'http://192.168.1.20:8096'
const robin = { Id: 'u1', Name: 'Robin' }, sam = { Id: 'u2', Name: 'Sam' }
const movie = (Id: string, Name: string, change: object = {}) => ({ Id, Name, Type: 'Movie', ProductionYear: 2026, RunTimeTicks: minutes(100), ImageTags: { Primary: `${Id}p` }, BackdropImageTags: [`${Id}b`], ...change })
const episode = (Id: string, change: object = {}) => ({
  Id, Name: 'The Tide Turns', Type: 'Episode', SeriesName: 'Harbour Lights', SeriesId: 's1', SeriesPrimaryImageTag: 's1p', ParentIndexNumber: 1, IndexNumber: 4,
  RunTimeTicks: minutes(48), ImageTags: { Primary: `${Id}p` }, ParentBackdropItemId: 's1', ParentBackdropImageTags: ['s1b'], ...change,
})
const session = (device: string, user: typeof robin, item: object, position: number, state: object = {}, change: object = {}) => ({
  DeviceId: device, DeviceName: 'Living room TV', Client: 'Jellyfin Android TV', UserId: user.Id, UserName: user.Name, LastPlaybackCheckIn: now,
  NowPlayingItem: item, PlayState: { PositionTicks: minutes(position), IsPaused: false, PlayMethod: 'DirectPlay', ...state }, ...change,
})
// Jellyfin lists the API key itself, and screens that are only open.
const idle = [{ DeviceId: 'key', DeviceName: 'Jellyfin Server', Client: 'Haku' }, { DeviceId: 'phone', DeviceName: 'Phone', Client: 'Findroid', UserId: 'u1', UserName: 'Robin' }]
const seen = '2026-12-23T20:00:00.0000000Z'
const devices = [{ Id: 'tv', Name: 'Living room TV', LastUserName: 'Robin', DateLastActivity: seen }, { Id: 'c1', Name: 'Chrome', LastUserName: 'Robin', DateLastActivity: seen },
  { Id: 'c2', Name: 'Chrome', LastUserName: 'Sam', DateLastActivity: seen }, { Id: 'old', Name: 'Old phone', DateLastActivity: '2026-01-01T00:00:00Z' }]
const disk = { FreeSpace: 3.2e12, UsedSpace: 8.8e12 }

type Answers = Record<string, unknown>
const start = (answers: Answers = {}, answer?: (request: ModuleRequest) => Response | undefined, socket?: { port: number }, address = '192.168.1.20:8096', slow = 0) => startModule({
  settings: { address, apiKey: 'made-up-key' }, now, route: () => socket && { address: '127.0.0.1', port: socket.port },
  respond: async request => {
    if (slow) await wait(slow)
    const { searchParams } = request.url
    const pathname = request.url.pathname.replace(/^\/jellyfin/, '')
    const made = answer?.(request)
    if (made) return made
    const user = searchParams.get('userId')
    const found: Answers = {
      '/System/Info/Public': { ServerName: 'Attic' }, '/Users': [robin, sam, { Id: 'u3', Name: 'Gone', Policy: { IsDisabled: true } }], '/Devices': { Items: devices }, '/Sessions': idle,
      '/UserItems/Resume': { Items: [] }, '/Shows/NextUp': { Items: [] }, '/Items/Latest': [],
      '/Items/Counts': { MovieCount: 412, SeriesCount: 58, EpisodeCount: 2914, SongCount: 6120 }, '/Items': { Items: [] }, '/System/Info/Storage': { Libraries: [{ Folders: [disk] }, { Folders: [disk] }] }, ...answers,
    }
    const body = found[`${pathname}?${user}`] ?? found[pathname]
    return body === undefined ? new Response('', { status: 404 }) : Response.json(body)
  },
})
const rejects = (work: Promise<unknown>, pattern: RegExp) => assert.rejects(work, error => error instanceof ModuleError && pattern.test(error.message))
const value = (reports: { key: string; capability: string; value: unknown }[], key: string, capability: string) =>
  reports.find(report => report.key === key && report.capability === (capability.includes('.') ? capability : `satorusaka.jellyfin.${capability}.v1`))?.value as any
/** Hands over what the socket sent, once it is there. */
async function delivered(module: Awaited<ReturnType<typeof start>>, done: (reports: any[]) => boolean) {
  const reports: any[] = []
  for (let tries = 0; tries < 100 && !done(reports); tries++) { await wait(20); reports.push(...await module.deliver()) }
  assert.ok(done(reports), 'nothing arrived')
  return reports
}

test('lists the server, its people and their screens, and sends the key only to Jellyfin', async () => {
  await using module = await start()
  assert.deepEqual((await module.catalog()).map(({ key, label, partOf }) => [key, label, partOf]), [
    ['server', 'Attic', undefined], ['user:u1', 'Robin', 'server'], ['user:u2', 'Sam', 'server'],
    ['device:tv', 'Living room TV', 'server'], ['device:c1', 'Chrome · Robin', 'server'], ['device:c2', 'Chrome · Sam', 'server'],
  ])
  await module.refresh()
  assert.ok(module.requests.every(({ url, method, headers }) => url.origin === at && method === 'GET' && headers.authorization === 'MediaBrowser Token="made-up-key"'))
})

test('gives a browser, whose ID is longer than Haku allows, a short key of its own', async () => {
  const browser = (time: number) => btoa(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36|${time}`)
  const [first, second] = [browser(1798000000000), browser(1798000000001)]
  assert.ok(first.length > 128)
  await using module = await start({
    '/Devices': { Items: [{ ...devices[1], Id: first }, { ...devices[2], Id: second, CustomName: `Den\u0007${'🎬'.repeat(90)}` }] },
    '/Sessions': [session(first, robin, movie('m1', 'Night Ferry'), 79)],
  })
  const screens = (await module.catalog()).filter(({ key }) => key.startsWith('device:'))
  assert.equal(new Set(screens.map(({ key }) => key)).size, 2)
  for (const { key, label } of screens) {
    assert.ok(Buffer.byteLength(key) <= 128, key)
    assert.ok(label.length <= 120 && !/[\p{Cc}\p{Cs}]/u.test(label), label)
  }
  assert.deepEqual((await module.catalog()).filter(({ key }) => key.startsWith('device:')), screens)
  const reports = await module.refresh()
  assert.deepEqual(screens.map(({ key }) => value(reports, key, 'media.playback.v1').state), ['playing', 'idle'])
})

test('reports who is watching, with paused ones last', async () => {
  await using module = await start({ '/Sessions': [
    ...idle, session('phone', sam, movie('m1', 'Night Ferry'), 79, { IsPaused: true }), session('tv', robin, episode('e4'), 30),
    session('c2', sam, movie('m2', 'The Long Orbit', { RunTimeTicks: minutes(122) }), 30, { PlayMethod: 'Transcode' }, { DeviceName: 'Chrome', TranscodingInfo: { Height: 1080, Bitrate: 8_100_000 } }),
  ] })
  await module.catalog()
  const report = value(await module.refresh(['server']), 'server', 'watching')
  assert.deepEqual({ ...report, items: undefined }, {
    server: 'Attic', count: 3, converting: 1, people: 'Robin and Sam', more: '+2', title: 'Harbour Lights', detail: 'Robin · 18 min left', percent: 63, still: `${at}/Items/e4/Images/Primary?maxWidth=512&tag=e4p`, items: undefined,
  })
  assert.deepEqual(report.items, [
    { title: 'Harbour Lights', person: 'Robin', device: 'Living room TV', poster: `${at}/Items/s1/Images/Primary?maxHeight=300&tag=s1p`, percent: 63, left: '18 min left', paused: false, converting: false, how: 'S1 E4 · Direct play' },
    { title: 'The Long Orbit', person: 'Sam', device: 'Chrome', poster: `${at}/Items/m2/Images/Primary?maxHeight=300&tag=m2p`, percent: 25, left: '1 h 32 min left', paused: false, converting: true, how: 'Converting to 1080p, 8 Mbps' },
    { title: 'Night Ferry', person: 'Sam', device: 'Living room TV', poster: `${at}/Items/m1/Images/Primary?maxHeight=300&tag=m1p`, percent: 79, left: '21 min left', paused: true, converting: false, how: 'Direct play' },
  ])
})

test('reports nobody watching', async () => {
  await using module = await start()
  await module.catalog()
  const reports = await module.refresh(['server', 'device:tv'])
  assert.deepEqual([value(reports, 'server', 'watching').count, value(reports, 'server', 'watching').still], [0, null])
  assert.equal(value(reports, 'device:tv', 'media.playback.v1').state, 'idle')
})

test('manages with live TV, which has no length or picture, and with music', async () => {
  const song = { Id: 'a1', Name: 'Tidewater', Type: 'Audio', Artists: ['The Moorings'], Album: 'Low Water', AlbumId: 'al', AlbumPrimaryImageTag: 'alp', RunTimeTicks: minutes(4) }
  await using module = await start({ '/Sessions': [session('tv', robin, { Id: 't1', Name: 'Channel 5', Type: 'TvChannel' }, 0, {}, { TranscodingInfo: null }), session('c2', sam, song, 1)] })
  await module.catalog()
  const reports = await module.refresh(['server', 'device:tv', 'device:c2'])
  const { items: [channel, music] } = value(reports, 'server', 'watching')
  assert.deepEqual([channel.title, channel.percent, channel.left, channel.poster], ['Channel 5', null, '', null])
  assert.deepEqual([music.title, music.percent, music.poster], ['Tidewater', 25, `${at}/Items/al/Images/Primary?maxHeight=300&tag=alp`])
  const player = value(reports, 'device:c2', 'media.playback.v1')
  assert.deepEqual([player.title, player.artist, player.album, player.duration, player.position], ['Tidewater', 'The Moorings', 'Low Water', 240, 60])
  assert.equal(value(reports, 'device:tv', 'media.playback.v1').duration, null)
})

test('reports a screen as a media player', async () => {
  await using module = await start({ '/Sessions': [session('tv', robin, episode('e4'), 30, { IsPaused: true })] })
  await module.catalog()
  const { supports, ...player } = value(await module.refresh(['device:tv']), 'device:tv', 'media.playback.v1')
  assert.deepEqual(player, { state: 'paused', title: 'The Tide Turns', artist: 'Harbour Lights · S1 E4', album: null, app: 'Jellyfin', artwork: `${at}/Items/e4/Images/Primary?maxWidth=512&tag=e4p`, duration: 2880, position: 1800, positionAt: now })
  assert.ok(Object.values(supports).every(can => can === false))
})

test('reports what a person can continue, then their next episodes', async () => {
  const begun = movie('m1', 'Kestrel', { UserData: { PlaybackPositionTicks: minutes(35) } })
  await using module = await start({ '/UserItems/Resume?u1': { Items: [begun] }, '/Shows/NextUp?u1': { Items: [episode('e5', { IndexNumber: 5, ImageTags: {} }), begun] } })
  await module.catalog()
  const reports = await module.refresh(['user:u1', 'user:u2', 'user:gone'])
  const report = value(reports, 'user:u1', 'continue')
  assert.deepEqual([report.person, report.count, report.title, report.detail, report.percent], ['Robin', 2, 'Kestrel', '1 h 5 min left', 35])
  assert.deepEqual(report.items, [
    { title: 'Kestrel', detail: 'Movie', left: '1 h 5 min left', percent: 35, still: `${at}/Items/m1/Images/Backdrop/0?maxWidth=512&tag=m1b` },
    { title: 'Harbour Lights', detail: 'S1 E5', left: 'Next episode', percent: 0, still: `${at}/Items/s1/Images/Backdrop/0?maxWidth=512&tag=s1b` },
  ])
  assert.equal(value(reports, 'user:u2', 'continue').count, 0)
  assert.equal(value(reports, 'user:gone', 'continue'), null)
})

test('reports what is new to a person', async () => {
  const show = { Id: 's1', Name: 'Harbour Lights', Type: 'Series', ProductionYear: 2025, ImageTags: { Primary: 's1p' }, BackdropImageTags: ['s1b'] }
  await using module = await start({ '/Items/Latest?u1': [movie('m1', 'Moss'), show, episode('e4')] })
  await module.catalog()
  const report = value(await module.refresh(['user:u1']), 'user:u1', 'added')
  assert.deepEqual([report.count, report.title, report.detail, report.still], [3, 'Moss', 'Movie · 2026', `${at}/Items/m1/Images/Backdrop/0?maxWidth=512&tag=m1b`])
  assert.deepEqual(report.items.map(({ title, detail }: any) => [title, detail]), [['Moss', '2026'], ['Harbour Lights', 'Show'], ['Harbour Lights', 'S1 E4']])
})

test('sums the library up, counting a disk once', async () => {
  const answers: Answers = { '/Items': { Items: [{ Id: '1', Type: 'Movie', DateCreated: '2026-12-20T00:00:00.0000000Z' }, { Id: '2', Type: 'Movie', DateCreated: '2026-11-01T00:00:00Z' }] } }
  await using module = await start(answers)
  await module.catalog()
  assert.deepEqual(value(await module.refresh(['server']), 'server', 'library'), { server: 'Attic', movies: 412, shows: 58, episodes: 2914, songs: 6120, week: '1 new this week', free: 3.2, freeUnit: 'TB', used: 73 })
  // A Jellyfin that can't say how full its disks are.
  await using older = await start({ '/System/Info/Storage': undefined })
  await older.catalog()
  const report = value(await older.refresh(['server']), 'server', 'library')
  assert.deepEqual([report.free, report.used, report.week], [null, null, ''])
})

test('reads a big household without asking for too much at once', async () => {
  const people = Array.from({ length: 12 }, (_, index) => ({ Id: `p${index}`, Name: `Person ${index}` }))
  await using module = await start({ '/Users': people }, undefined, undefined, undefined, 20)
  await module.catalog()
  const reports = await module.refresh()
  assert.equal(reports.filter(({ capability, value }) => capability.endsWith('added.v1') && value).length, 12)
})

test('shares one read between calls close together', async () => {
  await using module = await start()
  await module.catalog()
  await module.refresh()
  const requests = module.requests.length
  await module.refresh()
  assert.equal(module.requests.length, requests)
  module.advance(15_000)
  await module.refresh()
  assert.deepEqual(module.requests.slice(requests).map(({ url }) => url.pathname), ['/Sessions'])
})

test('lists again when a new screen plays or a person is added', async () => {
  const answers: Answers = {}
  await using module = await start(answers)
  await module.catalog()
  answers['/Sessions'] = [session('new', robin, movie('m1', 'Moss'), 1)]
  module.advance(15_000)
  await module.refresh(['server'])
  assert.equal(module.reloads, 1)
  assert.ok((await module.catalog()).some(({ key }) => key === 'device:new'))
  await module.refresh(['server'])
  assert.equal(module.reloads, 1)
  answers['/Users'] = [robin, sam, { Id: 'u4', Name: 'Alex' }]
  module.advance(5 * 60_000)
  await module.refresh(['server'])
  assert.equal(module.reloads, 2)
})

test('follows Jellyfin live, and says only what is new', async () => {
  await using socket = await startSocket()
  const answers: Answers = {}
  await using module = await start(answers, undefined, socket)
  await module.catalog()
  await delivered(module, () => socket.received.length > 0)
  assert.deepEqual(socket.paths, [{ path: '/socket', authorization: 'MediaBrowser Token="made-up-key"' }])
  assert.deepEqual(socket.received, [{ MessageType: 'SessionsStart', Data: '0,2000' }])

  await module.refresh()
  const playing = (position: number, state: object = {}, later = 0) => ({ MessageType: 'Sessions', Data: [...idle, session('tv', robin, episode('e4'), position, state, { LastPlaybackCheckIn: new Date(Date.parse(now) + later).toISOString() })] })
  socket.send(playing(30))
  const started = await delivered(module, reports => reports.length > 0)
  assert.deepEqual(started.map(({ key }) => key), ['server', 'device:tv'])
  assert.equal(started[1].value.state, 'playing')

  // Two seconds on, as expected: nothing to say. Then a pause.
  socket.send(playing(30 + 2 / 60, {}, 2_000))
  await wait(100)
  assert.deepEqual(await module.deliver(), [])
  socket.send(playing(30 + 4 / 60, { IsPaused: true }, 4_000))
  assert.equal((await delivered(module, reports => reports.length > 0)).find(({ key }) => key === 'device:tv').value.state, 'paused')

  // Stopping changes what Robin can continue.
  answers['/UserItems/Resume?u1'] = { Items: [episode('e4', { UserData: { PlaybackPositionTicks: minutes(30) } })] }
  socket.send({ MessageType: 'Sessions', Data: idle })
  const stopped = await delivered(module, reports => reports.some(({ key }) => key === 'user:u1'))
  assert.equal(value(stopped, 'server', 'watching').count, 0)
  assert.equal(value(stopped, 'device:tv', 'media.playback.v1').state, 'idle')
  assert.equal(value(stopped, 'user:u1', 'continue').detail, 'S1 E4 · 18 min left')

  module.advance(15_000)
  await module.refresh(['server'])
  await wait(50)
  assert.equal(socket.received.at(-1)!.MessageType, 'KeepAlive')
})

test('reads a Jellyfin under a base path', async () => {
  await using module = await start({}, undefined, undefined, 'https://media.lan/jellyfin/')
  assert.equal((await module.catalog())[0]!.label, 'Attic')
  assert.ok(module.requests.every(({ url }) => url.href.startsWith('https://media.lan/jellyfin/')))
})

test('says what is wrong with a key or an address', async () => {
  const failing = async (answer: () => Response, pattern: RegExp) => {
    await using module = await start({}, answer)
    await rejects(module.catalog(), pattern)
  }
  await failing(() => new Response('', { status: 401 }), /doesn’t know this key/)
  await failing(() => new Response('<html>', { status: 200 }), /no Jellyfin at this address/)
  await failing(() => new Response('', { status: 301, headers: { location: 'https://media.lan/Users' } }), /Use https:\/\/media\.lan instead/)
  await failing(() => new Response('', { status: 503 }), /answered 503/)
})
