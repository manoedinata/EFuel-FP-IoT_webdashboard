# EFuel dashboard

Web dashboard that talks to the ESP32-C3 firmware over USB serial, using the requests in
[`contracts/UART-Command.md`](https://github.com/manoedinata/EFuel-FP-IoT_esp32/blob/main/contracts/UART-Command.md)
of the firmware repo.

```sh
npm install
npm run dev     # http://localhost:5173
npm test        # unit tests
npm run build   # static site in dist/
```

Deployed at <https://efuel-dashboard.vercel.app> on every push to `main`.

Needs a Chromium browser (Chrome, Edge), because the Web Serial API does not exist in
Firefox or Safari. The page must be served from `localhost` or over HTTPS.

Close the PlatformIO serial monitor before connecting: only one program can hold the port.

Today it covers `WIFI_CONNECT` with its `ACTION_RESP WIFI_CONNECT` state, `WIFI_SCAN` as a list of
networks to pick from, `WIFI_TXPOWER` as a Range switch, and a box for sending any request by
hand. `PUMP` has an On/Off page, and the gas sensors (`MQ2`, `MQ3`, `MQ5`,
`MQ6`, `MQ135`) have a live page and a recorder, which read them all with one `MQ` request. Firmware
without `MQ` has to be updated.

Range is `WIFI_TXPOWER LOW` (8.5 dBm) or `MAX` (19.5 dBm). The board keeps the choice in flash and
applies it to the next association, so the switch says so; it is read once per connection instead
of being polled. It raises transmit power only, so a network the board can barely hear stays out
of reach on either setting.

The WiFi page scans only while it is on screen: it sends `WIFI_SCAN ON` when the card appears and
`WIFI_SCAN OFF` when it goes away, because every sweep briefly drops the board's own connection.
Picking a network fills the SSID field; an open network sends no password field at all. A WiFi
password is never logged, stored or put in a URL: the board keeps it in its own flash.

The password box is a text input masked with `-webkit-text-security`, not `type="password"`.
Chrome reads an SSID field next to a password field as a login form and offers saved credentials
there whatever `autocomplete` says; with no credential field on the page it offers nothing and
asks to save nothing. That also means a password manager cannot fill it, which is the point.

An action request is answered with one `ACTION_ACK <name> OK|ERROR` line, which says only that the
board accepted it; `ERROR` and silence both surface as an error in the UI. Whether the network came
up is a separate question, and the board pushes only `EVENT HEARTBEAT`, so the dashboard polls
`ACTION_RESP WIFI_CONNECT` once a second while the port is open and shows that state. Those polls
and their replies are kept out of the serial log, which would otherwise hold nothing else; acks are
logged.

The board is shown as `EFuel-ESP32`, matched on `303a:1001` from `port.getInfo()`. Those USB
descriptors are fixed in the C3's silicon, so the browser's own port picker calls it
“USB JTAG/serial debug unit”; the page says so while no port is open. Any other adapter keeps its
raw `vendor:product` ids rather than being mislabelled.

Reloading the page takes the port back without the picker, because the browser remembers which
ports this origin may open; pressing Disconnect clears that, and so does opening the page on
another origin. The first connection always needs a click.

Pages: `#/` read-only overview, `#/wifi`, `#/pump`, `#/sensors`, `#/acquisition`, `#/prediction`, `#/serial`. The connection stays open across pages,
because the connection lives in `src/store.js`, not in a component. Add a page by adding a route
with `meta.title`, `meta.icon` and `meta.description` in `src/router.js`; the sidebar picks it up.

## MQTT

The Hubungkan button in the header connects over USB or through MQTT, with the same request and
reply lines. Only one of the two is open at a time, and the page reconnects by itself after a reload.

The browser never talks to the broker. `src/mqtt.js` opens a WebSocket to `api/mqtt.ts`, a Vercel
Function that holds the broker connection with the login in its environment: `MQTT_URL`,
`MQTT_USERNAME`, `MQTT_PASSWORD` and optionally `MQTT_TOPIC` (default `efuel/board1`). A function
ends at its max duration (300 s on Hobby), so every 240 s the page opens a second socket and drops
the first once the new one is subscribed; a run goes on across the swap. While a page is connected,
the function stays running and is billed for it.

- There is no heartbeat, so `<topic>/status` decides whether the board is there.
- The board refuses WiFi changes over MQTT, so those controls are off and nothing is sent.
- Requests go out at QoS 0 and only while connected, so a `PUMP ON` is never sent again after a
  reconnect. After a pump request the state is read back and must match.
- Every host sees every reply, so an ack that names another request is ignored.
- When the link comes back after a drop, a run ends as `terputus` and `PUMP OFF` is sent if the
  run may have left the pump on.

## Login

The site is public, so every `/api` request needs the dashboard login: one shared password in
`DASHBOARD_PASSWORD` on Vercel. Logging in sets an HttpOnly cookie for 30 days; changing the
password logs everyone out. The page shows only the login form until then. `npm run dev` has no
`/api`, so it skips the login and only USB works there.

Server settings live in Vercel's environment (Production, Preview, Development). `vercel dev`
reads them from `.env` instead, which git ignores. It does not pass WebSocket upgrades to
functions, so MQTT can be tried only on a deployment.

## Prediction

`#/prediction` guesses what was in the glass: water, fuel, or fuel mixed with water. It follows the
run being recorded, with a first guess after 30 s of `sampel`, and can open any saved run or an uploaded CSV. The
model is a random forest in `src/model.json`, trained by `ml/train.py` on recorded runs and
evaluated by `src/predict.js` in the browser; nothing is sent anywhere. To update it, train again
and copy `ml/model.json` over `src/model.json`.

It reads the rise of MQ2, MQ3, MQ5 and MQ6 over the run's own baseline. It cannot tell Pertalite
from Pertamax, and fuel on water without soap reads as fuel, because the fuel floats on top.

## Data acquisition

`#/acquisition` records labelled sensor runs and exports each one as a CSV.
A run has three phases: `baseline` and `sampel` last until the operator clicks, whatever their
target duration, and `bilas` stops by itself. `sampel` and `bilas` are skipped when set to 0
seconds; the last phase left stops by itself. Temperature and humidity are optional and typed in by hand.

With "Pompa otomatis" on, the pump sets the phases instead of the clicks: `PUMP OFF` at the start,
`PUMP ON <sampel + 5>` at the baseline target and `PUMP OFF` at the sampel target, each phase
changing once the board acks. The 5 s margin makes the board's own limit a backstop for a lost tab
or cable. A failed request ends the run as `terputus`, and any end of the run sends `PUMP OFF`
while the port is open. This needs firmware that knows `PUMP ON <seconds>`. There is one relay, so
during `bilas` the operator moves the hose from the fuel glass to clean air.

Sampling is driven by every second `EVENT HEARTBEAT`, so it stays at 1 Hz in a background tab.
WiFi polling pauses meanwhile. A failed read leaves empty cells; a read in the second after a
pump switch is skipped, so that row is missing.

A run in progress lives in this browser's IndexedDB, saved after every row. A run is stored as
`terputus` until it finishes as `selesai`, so a reload, a closed port or a board reboot leaves it
marked `terputus` with its rows kept.

A finished run goes to Postgres (Neon) through `api/runs.ts`, a Vercel Function using Prisma, and
then leaves IndexedDB. A run the database did not take stays in the browser and is sent again the
next time the page opens. The saved list comes from the database without readings; a run's
readings are fetched when its table or CSV is opened. Tables: `Run` and `Reading` (one row per
sample, sensor values as JSON), in `prisma/schema.prisma`.

`DATABASE_URL` is set on Vercel; for the Prisma CLI put it in `.env` (git ignores it). `npm run dev`
has no `/api`, so run `vercel dev` to try the database locally. After changing the schema:
`npx prisma migrate dev --name <change>`, and commit the migration.

Readings also show as a table, one row per sample with each sensor's volts: the latest 60 rows
while recording, and every row of a saved run from its table button. The CSV has the raw counts too.

## Layout

| Path | What it does |
|---|---|
| `src/serial/port.js` | Opens the port, splits incoming lines. The only Web Serial code. |
| `src/serial/protocol.js` | Encoding, line parsing, and one-request-at-a-time queue with timeouts. |
| `src/mqtt.js` | The browser side of the MQTT bridge. |
| `api/mqtt.ts` | Vercel Function: the broker connection, behind the login. The only MQTT client. |
| `api/login.ts`, `api/_auth.ts` | The dashboard password and its session cookie. |
| `src/auth.js`, `src/views/Login.vue` | Shows the login form until the cookie is set. |
| `src/store.js` | Device state, heartbeat watchdog, reboot detection, actions. |
| `src/recorder.js` | Data acquisition: run phases, IndexedDB, database upload, CSV. |
| `api/runs.ts` | Vercel Function: runs in Postgres through Prisma. Input checks in `api/_run.ts`. |
| `prisma/` | Schema and migrations. The client is generated into `generated/` by `npm run build`. |
| `src/components/` | Bootstrap UI. |
| `src/App.vue` | Admin shell: header, sidebar, content area. |
| `src/router.js` | Routes, hash history. The sidebar is built from this table. |
| `src/views/` | One component per page. |
| `src/ui/` | Light/dark theme switch, taken from the template. |
| `src/styles/scss/` | Metis theme SCSS, compiled by Vite. Edit `abstracts/_variables.scss` to restyle. |

## Theme

The UI uses [Metis](https://github.com/puikinsh/Bootstrap-Admin-Template) (Bootstrap 5.3 admin
template by Colorlib, MIT), restyled after a Dribbble IoT dashboard shot: warm off-white ground,
orange accent, top tabs instead of the sidebar (see `DESIGN.md`). Only the SCSS and the theme script were copied; the
template's Alpine.js, Chart.js and demo pages were left out. The icon font is the template's
Bootstrap Icons subset, so an icon class outside that subset renders as nothing: see
`src/styles/scss/components/_bootstrap-icons-subset.scss` for the list.
