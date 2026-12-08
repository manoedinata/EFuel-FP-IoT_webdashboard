# EFuel dashboard

Web dashboard that talks to the ESP32-C3 firmware over USB serial, using the requests in
[`contracts/UART-Command.md`](https://github.com/manoedinata/EFuel-FP-IoT_esp32/blob/main/contracts/UART-Command.md)
of the firmware repo.

```sh
npm install
npm run dev     # http://localhost:5173
npm test        # protocol unit tests
npm run build   # static site in dist/
```

Needs a Chromium browser (Chrome, Edge), because the Web Serial API does not exist in
Firefox or Safari. The page must be served from `localhost` or over HTTPS.

Close the PlatformIO serial monitor before connecting: only one program can hold the port.

Today it covers `STATUS WIFI`, `WIFI_CONNECT` and a box for sending any request by hand.
`PUMP` has no card yet.

Pages: `#/` dashboard (empty), `#/wifi`, `#/serial`. The serial port stays open across pages,
because the connection lives in `src/store.js`, not in a component. Add a page by adding a route
with `meta.title` and `meta.icon` in `src/router.js`; the sidebar picks it up.

## Layout

| Path | What it does |
|---|---|
| `src/serial/port.js` | Opens the port, splits incoming lines. The only Web Serial code. |
| `src/serial/protocol.js` | Encoding, line parsing, and one-request-at-a-time queue with timeouts. |
| `src/store.js` | Device state, heartbeat watchdog, reboot detection, actions. |
| `src/components/` | Bootstrap UI. |
| `src/App.vue` | Admin shell: header, sidebar, content area. |
| `src/router.js` | Routes, hash history. The sidebar is built from this table. |
| `src/views/` | Page components that are not cards (Dashboard). |
| `src/ui/` | Sidebar collapse and light/dark theme, taken from the template. |
| `src/styles/scss/` | Metis theme SCSS, compiled by Vite. Edit `abstracts/_variables.scss` to restyle. |

## Theme

The UI uses [Metis](https://github.com/puikinsh/Bootstrap-Admin-Template) (Bootstrap 5.3 admin
template by Colorlib, MIT). Only the SCSS plus the sidebar and theme scripts were copied; the
template's Alpine.js, Chart.js and demo pages were left out. The icon font is the template's
Bootstrap Icons subset, so an icon class outside that subset renders as nothing: see
`src/styles/scss/components/_bootstrap-icons-subset.scss` for the list.
