var __module = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/module.ts
  var module_exports = {};
  __export(module_exports, {
    catalog: () => catalog,
    message: () => message,
    refresh: () => refresh
  });

  // node_modules/haku-sdk/lib/chunk-M73TU4LD.js
  var sandboxUnavailableModules = [
    "assert",
    "async_hooks",
    "buffer",
    "child_process",
    "cluster",
    "crypto",
    "dgram",
    "diagnostics_channel",
    "dns",
    "domain",
    "events",
    "fs",
    "fs/promises",
    "http",
    "http2",
    "https",
    "inspector",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "querystring",
    "readline",
    "repl",
    "stream",
    "string_decoder",
    "sys",
    "timers",
    "tls",
    "trace_events",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "wasi",
    "worker_threads",
    "zlib"
  ];
  var builtins = new RegExp(`^(node:.*|${sandboxUnavailableModules.map((name) => name.replace("/", "\\/")).join("|")})(\\/.*)?$`);
  function defineRuntimeModule(module) {
    return module;
  }

  // node_modules/haku-sdk/lib/extension.js
  function defineCapability(definition) {
    return definition;
  }

  // src/capabilities.ts
  var count = { type: "number" };
  var reading = { type: "number", nullable: true };
  var flag = { type: "boolean" };
  var words = (maxLength) => ({ type: "string", maxLength });
  var picture = { type: "string", maxLength: 512, format: "picture", nullable: true };
  var object = (properties) => ({ type: "object", required: Object.keys(properties), properties });
  var most = { streams: 20, unfinished: 4, added: 8 };
  var watching = defineCapability({
    name: "satorusaka.jellyfin.watching.v1",
    report: object({
      server: words(64),
      count,
      converting: count,
      people: words(160),
      more: words(8),
      title: words(120),
      detail: words(120),
      percent: reading,
      still: picture,
      items: { type: "array", maxItems: most.streams, items: object({
        title: words(120),
        person: words(64),
        device: words(64),
        poster: picture,
        percent: reading,
        left: words(24),
        paused: flag,
        converting: flag,
        how: words(64)
      }) }
    }),
    actions: {}
  });
  var unfinished = defineCapability({
    name: "satorusaka.jellyfin.continue.v1",
    report: object({
      server: words(64),
      person: words(64),
      count,
      title: words(120),
      detail: words(64),
      percent: count,
      still: picture,
      items: { type: "array", maxItems: most.unfinished, items: object({ title: words(120), detail: words(64), left: words(24), percent: count, still: picture }) }
    }),
    actions: {}
  });
  var added = defineCapability({
    name: "satorusaka.jellyfin.added.v1",
    report: object({
      server: words(64),
      count,
      title: words(120),
      detail: words(64),
      still: picture,
      items: { type: "array", maxItems: most.added, items: object({ title: words(120), detail: words(64), poster: picture }) }
    }),
    actions: {}
  });
  var library = defineCapability({
    name: "satorusaka.jellyfin.library.v1",
    report: object({ server: words(64), movies: count, shows: count, episodes: count, songs: count, week: words(32), free: reading, freeUnit: words(4), used: reading }),
    actions: {}
  });

  // src/module.ts
  var second = 1e3;
  var minute = 60 * second;
  var day = 24 * 60 * minute;
  var fresh = { sessions: 10 * second, shelf: 2 * minute, library: 5 * minute, list: 5 * minute };
  var forgotten = 90 * day;
  var serverKey = "server";
  var userKey = (id) => `user:${id}`;
  var deviceKey = (id) => /^[\x21-\x7e]{1,100}$/.test(id) ? `device:${id}` : `device:#${digest(id, 1)}${digest(id, 2)}${digest(id, 3)}`;
  function digest(words2, seed) {
    let hash = Math.imul(2166136261 ^ seed, 16777619);
    for (let at = 0; at < words2.length; at++) hash = Math.imul(hash ^ words2.charCodeAt(at), 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  var server = (ctx) => (ctx.settings.address.includes("://") ? ctx.settings.address : `http://${ctx.settings.address}`).replace(/\/+$/, "");
  var authorization = (ctx) => `MediaBrowser Token="${ctx.secret("apiKey")}"`;
  var lanes = Array.from({ length: 4 }, () => Promise.resolve());
  var lane = 0;
  function inTurn(work) {
    const mine = lane++ % lanes.length;
    const done = lanes[mine].then(work);
    lanes[mine] = done.then(() => {
    }, () => {
    });
    return done;
  }
  async function get(ctx, path) {
    const response = await inTurn(() => ctx.fetch(`${server(ctx)}${path}`, { headers: { authorization: authorization(ctx) } }));
    if (response.status === 401) throw ctx.keyRejected("Jellyfin doesn\u2019t know this key.");
    const location = response.headers.location;
    if (response.status >= 300 && response.status < 400 && location) {
      throw new Error(`This address forwards to another. Use ${new URL(location, server(ctx)).origin} instead.`);
    }
    const answer = response.ok ? await response.json().catch(() => void 0) : void 0;
    if (answer !== void 0) return answer;
    if (response.ok || response.status === 404) throw new Error("There\u2019s no Jellyfin at this address.");
    throw new Error(`Jellyfin answered ${response.status}.`);
  }
  function remembered(ms, read) {
    const kept = /* @__PURE__ */ new Map();
    return {
      get(ctx, key = "") {
        const known2 = kept.get(key);
        if (known2 && ctx.now() - known2.at < ms) return known2.value;
        const value = read(ctx, key);
        const entry = { at: ctx.now(), value };
        kept.set(key, entry);
        value.catch(() => {
          if (kept.get(key) === entry) kept.delete(key);
        });
        return value;
      },
      set: (ctx, value, key = "") => {
        kept.set(key, { at: ctx.now(), value: Promise.resolve(value) });
      },
      forget: (key) => {
        if (key === void 0) kept.clear();
        else kept.delete(key);
      }
    };
  }
  var playingIn = (sessions2) => sessions2.filter((session) => Boolean(session.NowPlayingItem && session.DeviceId)).sort((a, b) => Number(a.PlayState?.IsPaused ?? false) - Number(b.PlayState?.IsPaused ?? false) || (a.UserName ?? "").localeCompare(b.UserName ?? "") || a.DeviceId.localeCompare(b.DeviceId));
  var sessions = remembered(fresh.sessions, async (ctx) => playingIn(await get(ctx, "/Sessions")));
  var list = remembered(fresh.list, async (ctx) => {
    const [{ ServerName }, users, { Items: devices }] = await Promise.all([
      get(ctx, "/System/Info/Public"),
      get(ctx, "/Users"),
      get(ctx, "/Devices")
    ]);
    return {
      name: cut(ServerName || "Jellyfin", 64),
      users: users.filter(({ Policy }) => !Policy?.IsDisabled),
      devices: devices.filter(({ Id, DateLastActivity }) => Id && ctx.now() - Date.parse(DateLastActivity ?? "") < forgotten)
    };
  });
  var unfinished2 = remembered(fresh.shelf, async (ctx, user) => {
    const [resume, next] = await Promise.all([
      get(ctx, `/UserItems/Resume?userId=${user}&limit=${most.unfinished}&mediaTypes=Video&enableTotalRecordCount=false`),
      // An episode already begun is in the first list.
      get(ctx, `/Shows/NextUp?userId=${user}&limit=${most.unfinished}&enableResumable=false&enableTotalRecordCount=false`)
    ]);
    const begun = new Set(resume.Items.map(({ Id }) => Id));
    return [...resume.Items, ...next.Items.filter(({ Id }) => !begun.has(Id))].slice(0, most.unfinished);
  });
  var added2 = remembered(fresh.shelf, (ctx, user) => get(ctx, `/Items/Latest?userId=${user}&limit=${most.added}&includeItemTypes=Movie,Episode&groupItems=true`));
  var library2 = remembered(fresh.library, async (ctx) => {
    const [counts, newest, storage] = await Promise.all([
      get(ctx, "/Items/Counts"),
      get(ctx, "/Items?recursive=true&includeItemTypes=Movie,Episode,MusicAlbum&sortBy=DateCreated&sortOrder=Descending&limit=100&fields=DateCreated&enableUserData=false&enableImages=false"),
      // An older Jellyfin doesn't say how full its disks are.
      get(ctx, "/System/Info/Storage").catch(() => void 0)
    ]);
    return { counts, newest: newest.Items, folders: storage?.Libraries?.flatMap(({ Folders }) => Folders ?? []) ?? [] };
  });
  var cut = (words2, length) => (words2.length > length ? `${words2.slice(0, length - 1).trimEnd()}\u2026` : words2).replace(/[\p{Cc}\p{Cs}]/gu, " ");
  var image = (ctx, id, kind, tag, limit) => id && tag ? `${server(ctx)}/Items/${id}/Images/${kind}?${limit}&tag=${tag}` : null;
  var wide = "maxWidth=512";
  var tall = "maxHeight=300";
  var poster = (ctx, media) => image(ctx, media.SeriesId, "Primary", media.SeriesPrimaryImageTag, tall) ?? image(ctx, media.Id, "Primary", media.ImageTags?.Primary, tall) ?? image(ctx, media.AlbumId, "Primary", media.AlbumPrimaryImageTag, tall);
  var still = (ctx, media) => (media.Type === "Episode" ? image(ctx, media.Id, "Primary", media.ImageTags?.Primary, wide) : null) ?? image(ctx, media.Id, "Backdrop/0", media.BackdropImageTags?.[0], wide) ?? image(ctx, media.ParentBackdropItemId, "Backdrop/0", media.ParentBackdropImageTags?.[0], wide) ?? image(ctx, media.Id, "Primary", media.ImageTags?.Primary, wide) ?? image(ctx, media.AlbumId, "Primary", media.AlbumPrimaryImageTag, wide);
  var titleOf = (media) => cut(media.SeriesName || media.Name || "Untitled", 120);
  var episodeOf = ({ ParentIndexNumber: season, IndexNumber: episode }) => season !== void 0 && episode !== void 0 ? `S${season} E${episode}` : "";
  var kindOf = (media) => media.Type === "Episode" ? episodeOf(media) || "Episode" : media.Type === "Series" ? "Show" : media.Type === "Movie" ? "Movie" : "";
  var listed = (...words2) => words2.filter(Boolean).join(" \xB7 ");
  var ticks = (value) => value / 1e7;
  var percentOf = (position, length) => Math.min(100, Math.round(position / length * 100));
  function leftOf(seconds) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
    return `${[hours ? `${hours} h` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ")} left`;
  }
  function howOf({ NowPlayingItem: media, PlayState, TranscodingInfo: work }) {
    const converting = PlayState?.PlayMethod === "Transcode" && !(work?.IsVideoDirect && work.IsAudioDirect);
    if (!converting) return { converting, how: listed(media.Type === "Episode" ? episodeOf(media) : "", PlayState?.PlayMethod === "DirectPlay" ? "Direct play" : PlayState?.PlayMethod ? "Direct stream" : "") };
    if (work?.IsVideoDirect) return { converting, how: "Converting the sound" };
    const rate = work?.Bitrate ? `${work.Bitrate >= 1e6 ? `${Math.round(work.Bitrate / 1e6)} Mbps` : `${Math.round(work.Bitrate / 1e3)} kbps`}` : "";
    const to = [work?.Height ? `${work.Height}p` : "", rate].filter(Boolean).join(", ");
    return { converting, how: to ? `Converting to ${to}` : "Converting" };
  }
  function streamOf(ctx, session) {
    const { NowPlayingItem: media, PlayState } = session;
    const [length, position] = [media.RunTimeTicks ? ticks(media.RunTimeTicks) : null, ticks(PlayState?.PositionTicks ?? 0)];
    return {
      title: titleOf(media),
      person: cut(session.UserName || "Someone", 64),
      device: cut(session.DeviceName || session.Client || "Unknown device", 64),
      poster: poster(ctx, media),
      percent: length ? percentOf(position, length) : null,
      left: length ? leftOf(length - position) : "",
      paused: PlayState?.IsPaused ?? false,
      ...howOf(session)
    };
  }
  function peopleOf(names) {
    const people2 = [...new Set(names)];
    const last = people2.length > 3 ? `${people2.length - 2} more` : people2.length > 1 ? people2.at(-1) : "";
    return cut([people2.slice(0, people2.length > 3 ? 2 : last ? -1 : void 0).join(", "), last].filter(Boolean).join(" and "), 160);
  }
  function watchingReport(ctx, name, playing) {
    const items = playing.slice(0, most.streams).map((session) => streamOf(ctx, session));
    const [first] = items;
    return {
      server: name,
      count: playing.length,
      converting: playing.filter((session) => howOf(session).converting).length,
      people: peopleOf(items.map(({ person }) => person)),
      more: playing.length > 1 ? `+${playing.length - 1}` : "",
      title: first?.title ?? "",
      detail: first ? cut(listed(first.person, first.paused ? "Paused" : first.left), 120) : "",
      percent: first?.percent ?? null,
      still: playing[0] ? still(ctx, playing[0].NowPlayingItem) : null,
      items
    };
  }
  function continueReport(ctx, name, person, media) {
    const items = media.map((item) => {
      const position = item.UserData?.PlaybackPositionTicks ?? 0;
      return {
        title: titleOf(item),
        detail: kindOf(item),
        still: still(ctx, item),
        left: position && item.RunTimeTicks ? leftOf(ticks(item.RunTimeTicks - position)) : "Next episode",
        percent: position && item.RunTimeTicks ? percentOf(position, item.RunTimeTicks) : 0
      };
    });
    const [first] = items;
    return {
      server: name,
      person: cut(person, 64),
      count: items.length,
      title: first?.title ?? "",
      // The small tile has no room to say that it's a movie.
      detail: first ? media[0].Type === "Movie" ? first.left : listed(first.detail, first.left) : "",
      percent: first?.percent ?? 0,
      still: first?.still ?? null,
      items
    };
  }
  function addedReport(ctx, name, media) {
    const year = ({ ProductionYear }) => ProductionYear ? String(ProductionYear) : "";
    const [first] = media;
    return {
      server: name,
      count: media.length,
      title: first ? titleOf(first) : "",
      detail: first ? listed(kindOf(first), first.Type === "Episode" ? "" : year(first)) : "",
      still: first ? still(ctx, first) : null,
      items: media.slice(0, most.added).map((item) => ({ title: titleOf(item), detail: item.Type === "Movie" ? year(item) || "Movie" : kindOf(item), poster: poster(ctx, item) }))
    };
  }
  function diskOf(folders) {
    const disks = [...new Map(folders.filter(({ FreeSpace, UsedSpace }) => FreeSpace >= 0 && UsedSpace >= 0 && FreeSpace + UsedSpace > 0).map((folder) => [`${folder.FreeSpace} ${folder.UsedSpace}`, folder])).values()];
    if (!disks.length) return { free: null, freeUnit: "GB", used: null };
    const [free, used] = [disks.reduce((sum, { FreeSpace }) => sum + FreeSpace, 0), disks.reduce((sum, { UsedSpace }) => sum + UsedSpace, 0)];
    const large = free >= 1e12;
    return { free: large ? Math.round(free / 1e11) / 10 : Math.round(free / 1e9), freeUnit: large ? "TB" : "GB", used: Math.round(used / (free + used) * 100) };
  }
  function libraryReport(ctx, name, { counts, newest, folders }) {
    const week = newest.filter(({ DateCreated }) => ctx.now() - Date.parse(DateCreated ?? "") < 7 * day).length;
    return { server: name, movies: counts.MovieCount, shows: counts.SeriesCount, episodes: counts.EpisodeCount, songs: counts.SongCount, week: week ? `${week}${week === 100 ? "+" : ""} new this week` : "", ...diskOf(folders) };
  }
  function playerReport(ctx, session) {
    const supports = { play: false, pause: false, next: false, previous: false, setVolume: false };
    if (!session) return { state: "idle", title: null, artist: null, artwork: null, supports };
    const { NowPlayingItem: media, PlayState } = session;
    const episode = media.Type === "Episode";
    return {
      state: PlayState?.IsPaused ? "paused" : "playing",
      title: cut(media.Name || "Untitled", 256),
      artist: cut(episode ? listed(media.SeriesName, episodeOf(media)) : media.Artists?.join(", ") || media.AlbumArtist || (media.ProductionYear ? String(media.ProductionYear) : ""), 256) || null,
      album: media.Album ? cut(media.Album, 256) : null,
      app: "Jellyfin",
      artwork: still(ctx, media),
      duration: media.RunTimeTicks ? ticks(media.RunTimeTicks) : null,
      position: ticks(PlayState?.PositionTicks ?? 0),
      positionAt: new Date(Date.parse(session.LastPlaybackCheckIn ?? "") > 0 ? Date.parse(session.LastPlaybackCheckIn) : ctx.now()).toISOString(),
      supports
    };
  }
  var told = "";
  var known = /* @__PURE__ */ new Set();
  var people = /* @__PURE__ */ new Set();
  var signature = ({ name, users, devices }) => JSON.stringify([name, users.map(({ Id, Name }) => [Id, Name]).sort(), devices.map((device) => [device.Id, deviceName(device)]).sort()]);
  var deviceName = ({ CustomName, Name, AppName }) => CustomName || Name || AppName || "Device";
  var live = "live";
  var held = false;
  var up = false;
  var triedAt = -Infinity;
  async function follow(ctx) {
    if (held || ctx.now() - triedAt < 5 * minute) return;
    triedAt = ctx.now();
    try {
      await ctx.connections.open(live, `${server(ctx).replace(/^http/, "ws")}/socket`, { headers: { authorization: authorization(ctx) } });
      held = up = true;
      await subscribe(ctx);
    } catch (error) {
      ctx.log("warn", `No live updates: ${error.message}`);
    }
  }
  var subscribe = (ctx) => ctx.connections.send(live, JSON.stringify({ MessageType: "SessionsStart", Data: "0,2000" }));
  var sent = /* @__PURE__ */ new Map();
  var playingBy = /* @__PURE__ */ new Map();
  function isNews(ctx, { key, capability, value }) {
    const { position, positionAt, ...rest } = value;
    const start = position === void 0 ? null : rest.state === "playing" ? Math.round((Date.parse(positionAt) / second - position) / 5) : Math.round(position);
    const [id, now] = [`${key} ${capability}`, JSON.stringify([rest, start])];
    if (sent.get(id) === now) return false;
    sent.set(id, now);
    return true;
  }
  function sessionReports(ctx, name, playing, keys) {
    return [...keys].flatMap((key) => {
      if (key === serverKey) return [{ key, capability: watching.name, value: watchingReport(ctx, name, playing) }];
      return key.startsWith("device:") ? [{ key, capability: "media.playback.v1", value: playerReport(ctx, playing.find(({ DeviceId }) => deviceKey(DeviceId) === key)) }] : [];
    });
  }
  async function continueOf(ctx, from, id) {
    const user = from.users.find(({ Id }) => Id === id);
    return { key: userKey(id), capability: unfinished.name, value: user ? continueReport(ctx, from.name, user.Name, await unfinished2.get(ctx, id)) : null };
  }
  function stoppedSince(playing) {
    const now = /* @__PURE__ */ new Map();
    for (const { UserId, NowPlayingItem } of playing) if (UserId) now.set(UserId, `${now.get(UserId) ?? ""} ${NowPlayingItem.Id}`);
    const changed = [...playingBy].filter(([user, items]) => now.get(user) !== items).map(([user]) => user);
    playingBy = now;
    for (const user of changed) unfinished2.forget(user);
    return changed;
  }
  var { catalog, refresh, message } = defineRuntimeModule({
    async catalog(ctx) {
      list.forget();
      const [from, playing] = await Promise.all([list.get(ctx), sessions.get(ctx)]);
      told = signature(from);
      await follow(ctx);
      const screens = new Map(from.devices.map((device) => [device.Id, device]));
      for (const { DeviceId, DeviceName, Client, UserName } of playing) if (!screens.has(DeviceId)) screens.set(DeviceId, { Id: DeviceId, Name: DeviceName, AppName: Client, LastUserName: UserName });
      known = new Set(screens.keys());
      people = new Set(from.users.map(({ Id }) => Id));
      const names = [...screens.values()].map(deviceName);
      const label = (device) => {
        const own = deviceName(device);
        return cut(names.filter((name) => name === own).length > 1 ? listed(own, device.LastUserName) : own, 120);
      };
      return [
        { key: serverKey, label: from.name, icon: "dns", order: 0, capabilities: [watching.name, library.name] },
        ...from.users.map(({ Id, Name }) => ({ key: userKey(Id), label: cut(Name, 120), icon: "person", order: 1, partOf: serverKey, capabilities: [unfinished.name, added.name] })),
        ...[...screens.values()].map((device) => ({ key: deviceKey(device.Id), label: label(device), icon: "tv", order: 2, partOf: serverKey, capabilities: ["media.playback.v1"] }))
      ];
    },
    async refresh(ctx, keys) {
      await follow(ctx);
      if (up) await ctx.connections.send(live, JSON.stringify({ MessageType: "KeepAlive" })).catch(() => {
      });
      const [from, playing] = await Promise.all([list.get(ctx), sessions.get(ctx)]);
      if (signature(from) !== told || playing.some(({ DeviceId }) => !known.has(DeviceId))) await ctx.resources.reload();
      stoppedSince(playing);
      const reports = sessionReports(ctx, from.name, playing, keys);
      if (keys.includes(serverKey)) reports.push({ key: serverKey, capability: library.name, value: libraryReport(ctx, from.name, await library2.get(ctx)) });
      const asked = keys.filter((key) => key.startsWith("user:")).map((key) => key.slice("user:".length));
      reports.push(...(await Promise.all(asked.map(async (id) => [
        await continueOf(ctx, from, id),
        { key: userKey(id), capability: added.name, value: from.users.some(({ Id }) => Id === id) ? addedReport(ctx, from.name, await added2.get(ctx, id)) : null }
      ]))).flat());
      for (const report of reports) if (report.value) isNews(ctx, report);
      return reports;
    },
    async message(ctx, events) {
      let latest;
      for (const { type, data } of events) {
        if (type === "open") {
          up = true;
          await subscribe(ctx);
        } else if (type === "closed") up = false;
        else if (type === "message" && typeof data === "string") {
          const { MessageType, Data } = JSON.parse(data);
          if (MessageType === "Sessions" && Array.isArray(Data)) latest = playingIn(Data);
        }
      }
      if (!latest) return [];
      sessions.set(ctx, latest);
      const from = await list.get(ctx);
      if (latest.some(({ DeviceId }) => !known.has(DeviceId))) await ctx.resources.reload();
      const reports = sessionReports(ctx, from.name, latest, [serverKey, ...[...known].map(deviceKey)]);
      reports.push(...await Promise.all(stoppedSince(latest).filter((user) => people.has(user)).map((user) => continueOf(ctx, from, user))));
      return reports.filter((report) => report.value && isNews(ctx, report));
    }
  });
  return __toCommonJS(module_exports);
})();
