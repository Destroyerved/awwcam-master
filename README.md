<img src="apps/web/public/icon.svg" width="84" height="84" alt="Awwcam's logo: a camera lens with lashes and a sparkle, on hot pink">

# Awwcam

Take photos that look like they came from a 2005 digicam or an old roll of film. You pick one of 18 looks, or a whole camera on Android, see it live, and shoot. It's free, for Android, iPhone and the web, and your photos never leave your device.

**[Try the demo](https://destroyerved.github.io/awwcam-master/app/?demo=1)** · **[Download](https://github.com/Destroyerved/awwcam-master/releases/latest)** · [Website](https://destroyerved.github.io/awwcam-master/) · [3D website](https://awwcam.vercel.app) · [Guide](https://destroyerved.github.io/awwcam-master/guide.html)

[![The Android app: swiping through the looks, taking a photo, giving it another look afterwards, and the gallery.](docs/images/demo.webp)](https://destroyerved.github.io/awwcam-master/app/?demo=1)

The demo opens in your browser and doesn't ask for your camera. It has two scenes to photograph, and it's the real app.

## What you can do with it

- **Swipe for a look.** 18 digicams and films, each with its own color, grain, glow and flash. What you see is what you get.
- **Pick your camera.** On Android there are 30 of them, from a box camera of 1925 to digicams, DSLRs, instant cameras, camcorders and a flip phone. Each one has its own colors, sharpness, noise, photo shape and paper, the way it was back then.
- **Record video** with the look on it, with sound.
- **Change your mind later.** Another look, softer light, more grain, a date stamp. The original is always kept.
- **Use all of your phone's camera.** Ultrawide, telephoto and front camera, zoom, flash, timer, Night, HDR and RAW, as far as your phone has them.
- **Set it by hand.** Pro mode has ISO, shutter time, focus and white balance.
- **Pick any shape.** 4:3, square, 9:16 for stories, and movie formats up to very wide.
- **Edit on a big screen.** On a computer, the web app has a studio for many photos at once.

![All 18 looks, each on a picture: Cool CCD, Direct Flash, Pocket Color, Low Light, Sunny Compact, Snap JPEG, Sunday 200, Party Flash, Milky Instant, Neon Night 800, Vivid Slide, Lost Roll, Tri-Mono 400, Silver Nocturne, Daylight Natural, Golden 70s, Anamorphic Teal and Prism Shift](docs/images/looks.webp)

![The 30 cameras of the Android app, each as a small 3D model: Steel Shot, Bubblegum Slim, Weekend Zoom, Twist Cam, Disk Cam, Long Zoom, Splash Cam, Campus DSLR, Studio DSLR, Cream Mirrorless, Sunset Instant, Leather Fold, Mini Instant, Party Disposable, Night Compact, Classic SLR, Half Frame, Plastic Toy, Pocket 110, Box Camera, Bellows, Press Flash, Street Rangefinder, Twin Lens, Super 8, Tape Cam, Handy DV, Flip Phone, Desk Webcam and Big Screen 70](docs/images/cameras.webp)

The Android app also has eight looks of its own: Chrome Blue, Mall Flash, Purple Fringe, Blog 2005, Club Night, Summer 06, Photo Booth and Yearbook.

## Download

| | Get it | Good to know |
| :--- | :--- | :--- |
| **Android** 8 and newer | [Awwcam-Android.apk](https://github.com/Destroyerved/awwcam-master/releases/latest/download/Awwcam-Android.apk) | Open the file on your phone. Newer versions install over it |
| **iPhone, iPad** | [the web app](https://destroyerved.github.io/awwcam-master/app/), in Safari | Share, then **Add to Home Screen**. Do it before your first photos |
| **Computer** | [the web app](https://destroyerved.github.io/awwcam-master/app/), in any browser | Uses your webcam, or photos you already have |

Android asks whether your browser may install apps, because the file doesn't come from a store. Every release lists a checksum for each file, and [the changelog](CHANGELOG.md) says what is new.

Did you have version 2.2.0 or older? Those were test builds, and they stay on the phone as a second app. You can remove it; the photos in your phone's gallery stay.

## On your phone

<img src="website/images/app/edit.webp" width="215" align="right" hspace="8" alt="Editing a photo: the row of looks, a strength slider and the date stamp switch">
<img src="website/images/app/camera.webp" width="215" align="right" hspace="8" alt="The camera: the picture, the row of looks, the modes and a pink shutter button">

- **Swipe the picture**, or tap a look in the row above the shutter.
- **Tap the look you're using** to make it stronger or softer.
- **Tap the picture** to focus there, and pinch to zoom.
- **Tap the camera** in front of the looks, on Android, to shoot with another one.
- **Hold the shutter** on Android to take four in a row.
- **The heart** keeps your favorite looks in front.

The top bar has the flash, the timer and the shape of the photo. Its last button opens everything else: date stamp, grid, level, mirrored selfies and the tools to set the camera by hand.

Photos are saved in Awwcam and in your phone's own gallery. [The guide](https://destroyerved.github.io/awwcam-master/guide.html) shows the rest.

<br clear="right">

## On a computer

![The studio in a browser: photos on the left, one photo before and after in the middle, the looks on the right](website/images/studio.webp)

In a wide window the web app has three parts: **Camera**, **Studio** and **Gallery**. In the studio you drop photos in, compare before and after, crop, straighten, give many photos the same look, and export them as JPEG, PNG or WebP. Press `?` for the keyboard shortcuts.

## Your photos are yours

Awwcam develops your photos on your own device. It has no ads, no statistics and no account, and it doesn't load anything from other websites.

The place where you took a photo is only saved if you turn that on, and is taken out when you export from the studio.

If you'd like a backup, you can [run your own server](docs/SERVER.md) and connect the apps to it. Nobody else can see what's on it, except whoever runs that computer. [How the security works](docs/SECURITY.md) has the details.

## What it can't do yet

- Be found in the Play Store or the App Store. You install it from here.
- Show videos in its own gallery. They're in your phone's gallery, in the album Awwcam.
- Move photos between your devices without your own server.
- Record video in the web app on some older iPhones.
- Use what a phone keeps for its own camera app, such as the full resolution of some sensors.

## How it works

```mermaid
flowchart LR
  films["18 looks<br/>one JSON file"]
  android["Android app<br/>Kotlin, CameraX, OpenGL"]
  web["Web app<br/>React, WebGL"]
  server["Your own server<br/>optional"]
  films --> android
  films --> web
  android -. "backup" .-> server
  web -. "backup" .-> server
```

A look is a set of numbers: colors, a tone curve, grain, glow, vignette and a few flaws. Both apps read the same file and do the same steps on the graphics chip, for the live picture and for the saved photo. That's why a look is the same everywhere, and why the photo matches the viewfinder.

```text
apps/android-native/    the Android app (Kotlin, Jetpack Compose, CameraX, OpenGL ES 3)
apps/web/               the web app and the studio (React, WebGL 2)
apps/backend/           the optional server (Express, SQLite)
apps/showcase/          the interactive website, for Vercel (Next.js, three.js)
packages/film-profiles/ the 18 looks, the cameras of the Android app, and their pictures
packages/design-tokens/ colors, sizes and fonts for both apps
packages/               types, the client for the server, and reference pictures for the tests
website/                the website, with its pictures and its tests
tests/                  tests that span the apps, the server and the documentation
scripts/                the website, versions, signing and release checks
```

More in the docs: [the architecture](docs/ARCHITECTURE.md), [the Android camera](docs/ANDROID_CAMERA.md), the web app [on iPhone](docs/IOS_PWA.md) and [on a computer](docs/DESKTOP_PWA.md), [permissions](docs/PERMISSIONS.md), [phones and browsers](docs/DEVICE_COMPATIBILITY.md) and [the server's API](docs/API.md).

## Build it yourself

You need [Node.js](https://nodejs.org) 22.13 or newer. For the Android app you also need JDK 21 and the Android SDK.

```bash
git clone https://github.com/Destroyerved/awwcam-master.git
cd awwcam-master
npm install
npm run dev:web
```

| Command | What it does |
| :--- | :--- |
| `npm run dev:web` | starts the web app at `http://localhost:5173`. Add `?demo=1` to use the demo camera |
| `npm run android:debug` | builds a test version of the Android app |
| `npm run dev:backend` | starts the server at `http://localhost:3000` |
| `npm run build:site` | builds the website with the web app inside, in `website/dist` |
| `npm test` | runs the tests of the web app, the packages and the server |
| `npm run android:test` | runs the tests of the Android app |
| `npm run typecheck`, `npm run lint` | check the types and the style of the code |

The [interactive website](https://awwcam.vercel.app) is a project of its own, a 3D camera that you scroll through: [apps/showcase](apps/showcase/README.md) says how to start it and put it on Vercel.

GitHub runs all of this [on every push](.github/workflows/ci.yml), and puts the website online when it passes.

### Making a release

1. In [CHANGELOG.md](CHANGELOG.md), describe what's new under `## Next version`.
2. Set the version. This also gives that section its number and date.

   ```bash
   npm run set-version 2.3.0
   ```

3. Commit it, tag it, and push both:

   ```bash
   git commit -am "Release 2.3.0"
   git tag v2.3.0
   git push origin main v2.3.0
   ```

GitHub then runs the tests, signs the Android app, updates the previous version to it on an emulator, takes a photo with it, and publishes everything with the notes from the changelog. If anything fails, nothing is published.

To try it without publishing, open **Actions**, then **Release**, and press **Run workflow**. [Releases and signing](docs/RELEASE.md) explains the signing key.

## License

[MIT](LICENSE). Made by [Ved Sharma](https://github.com/Destroyerved) and [Harsheell](https://github.com/harsheellhu). The fonts, Unbounded and Figtree, have [their own open license](apps/android-native/app/src/main/assets/licenses).

Found a problem, or have an idea for a look? [Open an issue](https://github.com/Destroyerved/awwcam-master/issues). For a security problem, see [SECURITY.md](SECURITY.md).
