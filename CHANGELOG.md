# Changes

## 2.5.0, 2 January 2027

- **New (iPhone, web):** the 30 cameras of the Android app, from a cardboard box camera of 1925 to digicams, DSLRs, instant cameras, camcorders and a flip phone. Tap the camera in front of the looks to pick one. Each has a picture of the model and a photo it took, and brings its own colors, sharpness, noise, photo shape and print.
- **New (iPhone, web):** eight more looks: Chrome Blue, Mall Flash, Purple Fringe, Blog 2005, Club Night, Summer 06, Photo Booth and Yearbook.
- **New (iPhone, web):** white prints for instant cameras and some old film cameras. You see the paper while you shoot, and can take a photo off it before you save.
- **New (web):** the studio has the cameras too, and keeps the paper and the date of a photo when you change its look.
- **Changed (iPhone, web):** the glowing date in the viewfinder is now on the photo and the video as well. Before, it was only in the viewfinder. If you switch it off in the settings, it stays off.
- **Changed (iPhone, web):** on a phone held sideways, the photo you just took fills the height of the screen, with the buttons beside it.
- **Fixed (iPhone, web):** when the phone took the graphics chip away from the app, for example because memory ran out, the picture stayed black, and so did every photo after that. The app now starts the picture again and develops the photo once more.
- **Fixed (iPhone, web):** photo quality and the grid went back to their defaults every time the app opened.
- **Fixed (iPhone, web):** the look disappeared while you edited a photo, and a frame you removed stayed on the screen.
- **Fixed (web):** the studio stretched photos that have a frame, and lost the frame.

## 2.4.0, 1 January 2027

- **New (Android):** pick a camera, not only a look. There are 30 of them, from a cardboard box camera of 1925 to digicams, DSLRs, instant cameras, camcorders and a flip phone. Each one has a picture of the model and a photo it took, and brings its own colors, sharpness, noise, photo shape and print.
- **New (Android):** eight more looks: Chrome Blue, Mall Flash, Purple Fringe, Blog 2005, Club Night, Summer 06, Photo Booth and Yearbook.
- **New (Android):** photos get what makes an old picture look old: few real pixels, colored noise, colors that run, light streaks below lamps, scan lines and flicker. Before, every look started from a perfect phone photo.
- **New (Android):** white prints with a wide bottom, and a glowing date like on an old digicam. Both show in the viewfinder already, and the editor can add or remove them later.
- **New (Android):** selfies have a flash. The screen lights up for a moment.
- **Changed (Android):** photos with a look are saved with about as many pixels as such a camera had, so they are smaller than before. "No look" and Daylight Natural keep every pixel of your phone.
- **Changed (Android):** holding the shutter saves four photos in a row. Before, it merged them into one.
- **Fixed (Android):** one tap on IMAX changes the shape of the photo. Before, it only opened another row. All shapes are in one list now, drawn the way the photo will look.
- **Fixed (Android):** the timer also works for videos, and the shutter button cancels the countdown.
- **Fixed (Android):** a video starts by itself after you allow the microphone, and the button answers at once.
- **Fixed (Android):** on phones with a simple camera, the viewfinder could stay black in Video, even after you opened the app again. It now films there without measuring the light.
- **Fixed (Android):** Look, Burst and Video in the list of tools do something. Tools that only work for photos say so in Video instead of staying on without any effect, and HDR and Low light turn each other off.
- **Fixed (Android):** "Auto" for ISO also gives back the shutter time, "Move up" and "Move down" move a tool by one place on the screen, and the mirror setting counts for videos.
- **Fixed (Android):** a card at the bottom of the settings opened below the edge of the screen, as if nothing had happened. It now scrolls into view.
- **Fixed (Android):** the live picture showed light leaks upside down.
- **New:** a second, interactive website. It's a 3D digital camera that you scroll into, dress up with stickers and charms, and take pictures with, and it has a photobooth. The whole page runs on the app's own looks: https://awwcam.vercel.app
- **Fixed:** on Android phones, the interactive website stayed an empty pink page, without its 3D camera.
- **Changed:** the interactive website scrolls more smoothly, starts faster, and keeps up on slower phones.

## 2.3.0, 27 December 2026

- **New:** both apps have a new design and a new logo. Every look has a picture, they all sit in one row above the shutter, and a swipe over the viewfinder changes the look.
- **New:** a website, with every look shown on real pictures, a guide, and the downloads: https://destroyerved.github.io/awwcam-master/
- **New:** a demo that opens in the browser without asking for your camera. It has two scenes to photograph, and the flip button changes the scene.
- **New (Android):** the editor shows every change on the photo at once.
- **New (web):** the studio shows your photo next to the original. A link can open the camera with a look, such as `?look=film-08`.
- **New (web):** on an iPhone, the app says how to put it on the home screen before you take your first photos.
- **New:** the code has an open license, MIT.
- **Changed:** the web app moved to https://destroyerved.github.io/awwcam-master/app/. An installed app and its photos keep working, and the old link brings you to the new place.
- **Changed:** the files of a release always have the same names, such as `Awwcam-Android.apk`, so a link to the newest one never breaks.
- **Changed (Android):** the Portrait mode is gone, because it did the same as Photo. Only file formats that really work are offered.
- **Fixed (Android):** a mistyped address of a backup server closed the app. It now says that something is wrong with it.
- **Fixed (Android):** screen readers such as TalkBack can find and press the shutter button.
- **Fixed (web):** the studio stayed empty for every photo.
- **Fixed (web):** the app remembers every picture format, not only four of them.
- **Security:** a release is only published when the Android app is signed with Awwcam's own key and installs over the version before it. Until now, a missing key quietly led to a test build.
- **Security:** the web app loads nothing from other websites. Its fonts came from Google before.
- **Security:** one oversized request could make the optional server run out of memory.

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
