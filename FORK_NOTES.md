# Patched fork notes

Original package: [`homebridge-phyn`](https://www.npmjs.com/package/homebridge-phyn)
`1.0.0` by [Patrick Kettner (@patrickkettner)](https://github.com/patrickkettner).

This repository is a source snapshot of the npm package `homebridge-phyn@1.0.0`
with two bug fixes applied to the published `dist/` JavaScript. The npm tarball
does not include the original TypeScript sources or tests, so the patches are
against the shipped `dist/` files.

## Fix 1: missing `device_name` crashes discovery

**Symptom**

```
[Phyn] Adding new accessory: undefined [ID: ...]
[Phyn] Discovery phase failed. Plugin will not operate correctly: Accessories must be created with a non-empty displayName.
```

The Phyn API can return a device (for example a Phyn Plus `PP2` shutoff valve
that has never been named in the Phyn app) with only `device_id` and
`product_code` — no `device_name` key. `dist/platform.js` passed
`device.device_name` straight into `new api.platformAccessory(...)`, which
throws on an empty/undefined display name.

**Fix** (`dist/platform.js`, `patches/homebridge-phyn-displayname-fix.patch`)

- Trim `device_name` and use a generated fallback when it is missing/blank:
  - `PP1` / `PP2` / `V2` -> `Phyn Plus <last 4 of device_id>`
  - anything else -> `Phyn <product_code> <last 4 of device_id>`
- Use the resolved name for both the log line and the accessory display name.

## Fix 2: valve stays at “Starting” in Apple Home

**Symptom**

A Phyn Plus valve tile shows `Starting` forever. HomeKit displays `Starting`
when a Valve service has `Active = 1` and `InUse = 0`:

| Active | InUse | Home.app shows |
| ------ | ----- | -------------- |
| 0 | 0 | Off |
| 0 | 1 | Stopping |
| 1 | 0 | Starting |
| 1 | 1 | Running |

The plugin set `Active` from `sov_status` (`Open` -> 1), but derived `InUse`
from `state.flow.v`. The HTTP `GET /devices/{id}/state` response returns flow as
an aggregate object `{mean, max, min, ts}` with no `v` property, so `flow > 0`
was always false and `InUse` never left 0.

**Fix** (`dist/platformAccessory.js`,
`patches/homebridge-phyn-valve-inuse-fix.patch`)

- Derive both `Active` and `InUse` from `sov_status` (`Open` / `Partial` -> 1,
  otherwise 0).
- After a successful `setValveState` API call, update `Active` and `InUse`
  immediately instead of waiting for the next poll.

## Verification

- `node --check dist/platform.js dist/platformAccessory.js`
- Applied on Homebridge 2.6.0 with a `PP2` valve: the accessory registers with
  a fallback name, the discovery-phase error disappears, and after the first
  poll the Valve service reports `Active = 1` / `InUse = 1` while the Phyn API
  reports `sov_status = Open`.

## Applying to an installed plugin

From the Homebridge storage directory (for example `/var/lib/homebridge`):

```bash
cd node_modules/homebridge-phyn
patch -p1 < /path/to/patches/homebridge-phyn-displayname-fix.patch
patch -p1 < /path/to/patches/homebridge-phyn-valve-inuse-fix.patch
```

Then restart Homebridge. Note that reinstalling or updating the plugin through
npm will overwrite the patched `dist/` files.

## Package metadata

The original npm `package.json` declared build/test scripts and devDependencies
that depend on `src/` and `test/`, which the npm tarball does not ship. Those
scripts are omitted here (and `prepare` is not defined) so installing directly
from GitHub with `npm install github:daimexmachina/homebridge-phyn` works
without attempting a TypeScript build.
