# Changes

## Next version

- **New:** a new logo and a new look for both apps: big pictures of every look, one row to pick from, and a glossy pink shutter.
- **New (Android):** swipe the picture to change the look. The editor shows every change at once.
- **New (web):** a studio that shows your photo next to the original, and links that open the camera with a look, such as `?demo=1&look=film-08`.
- **Changed (Android):** the Portrait mode is gone, because it did the same as Photo. Only file formats that really work are offered.
- **Changed (Android):** the backup settings no longer start with a made-up address, and accept an address however you type it.
- **Fixed (web):** the studio stayed empty for every photo, and only four of the picture formats were remembered.
- **Security:** one oversized request could make the optional server run out of memory.
- **New:** the app has a website, with every film shown on a real picture, a guide, and the downloads: https://destroyerved.github.io/awwcam-master/
- **New:** a proper demo. It opens in the browser without asking for your camera, and shows two scenes you can photograph with every film. The camera flip button changes the scene.
- **Changed:** the web app moved to https://destroyerved.github.io/awwcam-master/app/. An installed app and its photos keep working, and the old link brings you to the new place.
- **Changed:** the files of a release always have the same names, such as `Awwcam-Android.apk`, so a link to the newest one never breaks.
- **Security:** a release is only published when the Android app is signed with Awwcam's own key and installs over the version before it. Until now, a missing key quietly led to a test build.
- **Security:** the web app no longer loads its fonts from Google. It loads nothing from other websites now.
- **Fixed (Android):** screen readers such as TalkBack can find and press the shutter button.
- **Fixed (web):** the icon was missing from the install message.

## 2.2.1, 27 December 2026

- **New (Android):** pick the picture format from the top bar. The viewfinder shows the whole picture in that shape, for photos and for videos.
- **New (Android):** releases are signed with Awwcam's own key, so from now on a new version installs over the old one. Versions up to 2.2.0 were test builds and stay on the phone as a second app, which you can remove. The photos you saved stay in the gallery.
- **Fixed (Android):** a video recorded after changing the format had sound but no picture.
- **Fixed (web):** the frame around the viewfinder has the shape of the photo you will get.

## 2.2.0, 24 December 2026

- **New (Android):** videos are recorded with the film look you picked.
- **Fixed (Android):** photos look like the viewfinder, on every lens.
- **Fixed (Android):** Night and HDR photos no longer run out of memory on phones with large sensors.
- **Fixed (Android):** the icons in the status bar are readable in light mode.

## 2.1.6, 19 December 2026

- **Changed (Android):** taking photos, the live preview and the gallery are faster.

## 2.1.5, 17 December 2026

- **New (Android):** choose the lens yourself, such as ultrawide or telephoto.

## 2.1.4, 17 December 2026

- **New (Android):** cinema formats, up to very wide ones.

## 2.1.3, 16 December 2026

- **Fixed (Android):** the sync server can be changed while you are signed in.

## 2.1.2, 16 December 2026

- **Changed (Android):** a calmer camera screen and gallery.
- **Fixed (Android):** several problems with permissions, sync and coming back to the app.

## 2.1.1, 14 December 2026

- **Fixed (web):** some photo modes saved the picture upside down.

## 2.1.0, 13 December 2026

- **New (web):** video with the film look, zoom, a lens picker, tap to focus, and a settings sheet.
- **Fixed (web):** the camera no longer asks for permission at every start.

## 2.0.0, 13 December 2026

- **New:** a native Android camera app, a photo studio for the desktop browser, 18 films shared by all of them, and an optional sync server.
