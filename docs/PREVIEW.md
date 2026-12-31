# The app on your own phone

The test build talks to a server on your Windows computer. Phone and computer must be in the same Wi-Fi. No key, no account and no `.env` file is needed. Everything made up says «نسخهٔ آزمایشی — دادهٔ نمایشی».

## 1. Once: install the tools

| Tool | Where |
|---|---|
| **Git** | https://git-scm.com |
| **Node.js 22** (22.12 or newer) | https://nodejs.org |
| **Docker Desktop** | https://www.docker.com/products/docker-desktop. Start it and wait until it says it is running |

Then in PowerShell:

```bash
corepack enable
```

If that is refused, open PowerShell as administrator, or use `npm i -g pnpm@10`.

## 2. Once: get the code

`-b main` matters: the default branch on GitHub is an old one.

```bash
git clone -b main https://github.com/amirhosseintowfighi/ride.git
```

```bash
cd ride
```

```bash
pnpm install
```

## 3. Once: let the phone through the firewall

In a PowerShell **as administrator**:

```bash
New-NetFirewallRule -DisplayName "Rekab preview" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4000,3001 -Profile Private
```

The rule counts only in networks that Windows calls private. If this prints `Public` for your Wi-Fi:

```bash
Get-NetConnectionProfile
```

change it in Settings → Network & internet → Wi-Fi → the properties of your network → Private.

If Windows asks whether Node.js may use the network, allow it for private networks. «Cancel» there makes a rule that blocks, and that one wins over the rule above.

To take the rule away again: `Remove-NetFirewallRule -DisplayName "Rekab preview"`.

## 4. Each time: start the server

```bash
pnpm preview:serve
```

It starts the database, loads the maps of Gilan and the sample data (17 MB from GitHub, only the first time), and then the API (port 4000) and the web (port 3001). At the end it prints the address for the field «آدرس سرور», for example `192.168.1.5`. Leave the window open; Ctrl+C stops it.

The same address by hand: the line «IPv4 Address» under your Wi-Fi in

```bash
ipconfig
```

**First test it in the browser of the phone:** `http://192.168.1.5:4000/health` with your address must show a line that begins with `{"status":"ok"`.

| It doesn't? | |
|---|---|
| The phone has a VPN on | Turn it off; most of them hide the home network |
| The phone uses mobile data, or a guest Wi-Fi | Same Wi-Fi as the computer; guest networks often keep devices apart |
| It works in the browser of the computer only | The firewall, step 3 |
| The script printed more than one address | Try the others |
| Docker can't download its images | Docker Hub is blocked in some networks; a VPN on the computer helps, for this step only |
| `port 4000 is taken` | `pnpm dev` is running in another window |

**Only in your home network.** The server shows the sign-in code to whoever asks for it, so anybody in the same network can sign in as anybody.

## 5. On the phone

Download the `.apk` from the [releases page](https://github.com/amirhosseintowfighi/ride/releases) and open it, type the address into «آدرس سرور», and follow [the checklist](manual-tests/M9.md).

- A newer test build installs over the older one and keeps your data. The build for the store will have another signature: uninstall this one first.
- The address of the computer changed? The same field is in the profile, so there is no need to sign out. **Signing out deletes the rides on the phone.**
- Away from home the app works offline: map, search in Gilan, saved trips, navigation, recording, SOS.

## 6. What is in it

- Demo account `09000000000`: a bike and two planned trips. The code is shown in the app. Any other Iranian mobile number works too, and nothing is sent to it.
- The real offline maps of Gilan and its surroundings, 85 real places from OpenStreetMap and 10 real routes.
- One invented place, «کافه‌ی نمایشی رکاب» between Fuman and Masuleh, to show the mark «سپانسری».
- The line, the heights and the weather of a planned trip are made up until the Neshan key is there. **Never ride along such a line.**

After `git pull` and `pnpm install`, start it again; your data stays. To start over from nothing:

```bash
pnpm preview:reset
```

## 7. Publishing a new test build

A tag starts [the workflow](../.github/workflows/preview-release.yml), which builds the APK, tries it on an emulator and then publishes it:

```bash
git tag v0.1.0-preview.2
```

```bash
git push origin v0.1.0-preview.2
```

The button «Run workflow» on GitHub appears once `main` is the default branch.
