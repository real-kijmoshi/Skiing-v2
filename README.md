# Piste

A ski day app for you and your friends: a native app for iPhone and Android, plus a web app that runs in any browser.
The apps need the server below, which you host yourself.

- **The mountain, now**: open the app on the real terrain in 3D, over the whole screen, in the light it has at this hour. Move it like a map:
  one finger to slide, two to turn, tilt and zoom. Everything else is in a panel you pull up over it. Tap a sign to fly to that piste
  and see how steep it is, when it has sun, which lift goes there and when you skied it. Friends stand where they are
- **Look around anywhere**: 30 well-known mountains, or wherever you are standing
- **Weather up there**: temperature, wind, new snow and the next hours. When it snows, rains or is foggy there, you see it on the mountain
- **Every piste**: search them, or list the ones you haven't skied yet or that are in the sun
- **A logbook of mountains**: in the phone apps each day opens on the terrain it happened on, in the light of that day, with your line in the colours of your speed: green for slow, red for fast
- **Relive it**: slide along the day and the sun, your line and the metres follow. Open one run to see its real slope and where you were fastest, and fly down it again behind yourself
- **Race**: on any run, race your own best one or a friend's down the same piste, and see how many seconds are between you
- **A video to share**: a short flight over the mountain and down your biggest runs, or one of them, made on the phone and ready for any app
- **Your day in short**: when you stop, the day is told in a few pages: how far down, how fast, the longest run, and how it compares with your own earlier days
- **Made for gloves**: big figures while you ski, and you hold the button to stop, so a sleeve can't end your day
- **Live map**: see where everyone is, how far away and in which direction, with the real pistes
- **Run tracking**: runs, vertical, distance, average and top speed. Lift rides are left out
- **Jumps**: airtime from the phone's motion sensor
- **Voice in your headphones**: a summary after each run, friends' news, and where everyone is. It stays quiet while you ski
- **Walkie-talkie**: hold to talk, live to everyone in the ski day
- **AI coaches**: Greta (technique), Max (pace and line) and Kai (freestyle) give a tip after each run and answer questions, by text or voice
- **Lessons**: seven short drills read aloud step by step
- **Music**: in the iPhone and Android apps, keep any music app playing and it turns down for messages. The web app plays your own audio files, or a beat that follows your speed
- **Friends**: the mountain with everyone who is out now. Tap someone to fly to them. Below are the days you had together, and how you compare. Leaderboards are among people you've skied with
- **No signal?** Your track is saved on the phone and uploads later

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run seed     # optional demo data: log in as "demo", password "demodemo"
npm run build
npm start        # http://localhost:3000
```

For development, `npm run dev` runs the server and a live-reloading client on http://localhost:5173.
`npm test` runs the tests and `npm run typecheck` checks types.

Don't seed a public server: the demo password is in this file.

## Settings

Copy `.env.example` to `.env`.

| Variable | Use |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on the AI coaches. Without it they give built-in tips. Calls are billed to your key; each user can send 60 an hour |
| `COACH_MODEL` | Use a different Claude model |
| `OVERPASS_URL` | Server for piste and lift data. Default: OpenStreetMap's public Overpass API, free and without a key |
| `WARM` | `0` stops the server from slowly fetching the well-known mountains it doesn't have yet |
| `TERRAIN_URL` | Server for elevation tiles. Default: the open Terrain Tiles on AWS, free and without a key |
| `WEATHER_URL` | Server for the weather. Default: Open-Meteo, free without a key for non-commercial use |
| `PORT` | Default 3000 |
| `DB_PATH` | Default `data/skiing.db` |
| `TRUST_PROXY` | Number of reverse proxies in front of the server |

Pistes, lifts and resort names come from [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL).
The server asks for an area of about 13 km around where people ski, rounded to a few kilometres, and keeps it for 30 days.
It sends no names and no exact positions. Most of the well-known mountains come with the app in `server/resorts.json.gz`, so they
are there even when the public server is busy. That file is OpenStreetMap data under the ODbL too, and `npm run resorts` adds what is missing. OpenStreetMap doesn't know which lifts are open today.

The shape of the mountains comes from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen, with data from NASA, USGS,
Copernicus and national surveys). The server asks for map tiles around a day's track, which are a few kilometres wide, and keeps them.
If they can't be loaded, the app shows an ordinary map instead.

The weather comes from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). The server asks for a place rounded to about a kilometre
and keeps the answer for half an hour. If it can't be loaded, the app leaves the weather out.

The coach gets the skier's name, the day's name and stats, and the chat. It never gets positions.

## Hosting it

The apps and phone browsers need an **https** address, so put the server behind something that provides https
(Caddy, nginx, Fly, Render...). Set `TRUST_PROXY=1`, pass WebSockets through and keep the original `Host` header.
Keep `data/` on a disk that survives restarts.

## iPhone and Android app

The app is in `mobile/`: one Expo (React Native) codebase with native controls on each system.

| | iPhone | Android |
| --- | --- | --- |
| Tabs, titles, search and sheets | The system's own, light or dark | The system's own, light or dark |
| Mountain | Real terrain drawn by the app. It fills the screen. Your line is coloured by speed and gets wider with it | Same |
| Map, one tap away | Apple's 3D satellite map | OpenStreetMap, tilted but flat |
| Ski day | Mountain, replay and the pistes and lifts you took, with their real names and numbers | Same |
| Phone locked | Tracks in the background, with a Live Activity on the Lock Screen and in the Dynamic Island | Tracks in the background, with a notification |

**On your own iPhone** you need a Mac with Xcode. Connect the phone and run:

```bash
cd mobile
npm install
npx expo run:ios --device --configuration Release
```

Choose your team in Xcode if it asks. For Android, install Android Studio and use
`npx expo run:android --variant release` instead.

**For friends**, use TestFlight or Google Play. With an [Expo](https://expo.dev) account, `npx eas-cli build --platform all`
builds both in the cloud, without a Mac. Apple requires a paid Apple Developer account for this. Change `com.realkijmoshi.skiing`
in `app.json` if you want another app ID.

Set `EXPO_PUBLIC_SERVER_URL=https://your-server` when building so people don't have to type the address when they log in.
Android release builds refuse plain http. iPhones allow it only on the local network.

Security: the login is kept in the iOS Keychain or Android Keystore and never leaves the phone in a backup. The app asks for
location only "While Using", never "Always". Changing the password logs out all other devices, and people can delete
their account and data in the app.

### Limits of the web app

- The phone must stay unlocked while tracking: browsers stop GPS when the screen locks. **Pocket** mode keeps the
  screen on but black and ignores most stray touches. Bring a power bank.
- The walkie-talkie and live map need mobile data.
- A web page can't control Spotify. It can play next to this app, but some phones pause it during messages.
- Runs are counted from GPS altitude, so a phone that reports no altitude gets a map trail but no runs.
  Sudden altitude jumps, which phones report now and then, are ignored.

## How it fits together

| Path | What |
| --- | --- |
| `server/tracker.ts` | Turns GPS fixes into runs |
| `server/store.ts` | SQLite queries |
| `server/app.ts` | HTTP API |
| `server/live.ts` | WebSocket: live updates and walkie-talkie |
| `server/resorts.ts` | Pistes and lifts from OpenStreetMap |
| `server/terrain.ts` | Elevation around a track |
| `server/mountains.ts` | A mountain now: pistes, weather and your days there |
| `server/weather.ts` | Weather from Open-Meteo |
| `server/coach.ts` | AI coach |
| `shared/` | Types, coaches, lessons, audio codec, jump detection, position of the sun |
| `web/src/` | Web app |
| `mobile/src/app/` | iPhone and Android screens |
| `mobile/src/ui/Mountain.tsx` | The 3D mountain; `lib/relief.ts` draws it and `lib/camera.ts` finds where to stand |
| `mobile/src/lib/film.ts` | The video of a day; `lib/movie.ts` turns it into a file |
| `mobile/src/lib/race.ts` | Two runs down one piste, started together |
| `mobile/src/lib/slopes.ts` | What a piste is like: length, steepness, sun and its lift |
| `mobile/src/lib/` | Background tracking, live session, voice and radio |

Typeface for names and figures: [Sofia Sans](https://github.com/lettersoup/Sofia-Sans), under the SIL Open Font License 1.1.

Version 2 uses a new database file and API. Data from version 1 isn't imported: its accounts had no passwords.
