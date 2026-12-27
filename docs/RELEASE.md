# Releases and signing

A release is made by GitHub. You push a tag like `v2.3.0`, and the [Release workflow](../.github/workflows/release.yml) tests, builds, signs and publishes everything.

## Make one

1. In [CHANGELOG.md](../CHANGELOG.md), describe what's new under `## Next version`. This text becomes the release notes.
2. Set the version:

   ```bash
   npm run set-version 2.3.0
   ```

   It changes the version of the web app, the server and the Android app, and gives the section in the changelog its number and today's date.
3. Commit it, tag it, and push both:

   ```bash
   git commit -am "Release 2.3.0"
   git tag v2.3.0
   git push origin main v2.3.0
   ```

After a few minutes the release is public, and the download links in the README and on the website lead to it.

## What GitHub checks

| Step | Stops the release when |
| :--- | :--- |
| Version and notes | the tag, the versions and the changelog don't match |
| Tests | any test of the web app, the server, the Android app, the website or the docs fails |
| Signed Android app | the signing key is missing, or isn't the one Awwcam has always used |
| Install it and take a photo | the previous release can't be updated to this one on an emulator, or the new one can't take a photo |
| Publish | an uploaded file differs from its checksum |

The release is a draft until the last step, so nobody sees half of one. If a step fails, fix the cause, and run the failed jobs again from the page of that run. If the fix needs a commit, make a new version instead of moving the tag.

**To try it without publishing**, open **Actions**, then **Release**, and press **Run workflow**. The files are at the bottom of that run's page for a week.

## The files

| File | For |
| :--- | :--- |
| `Awwcam-Android.apk` | phones |
| `Awwcam-Android.aab` | app stores |
| `awwcam-web.zip` | hosting the web app yourself |
| `SHA256SUMS.txt` | the checksum of each file. `sha256sum -c SHA256SUMS.txt` compares them |

They have the same names in every release, so `releases/latest/download/Awwcam-Android.apk` always leads to the newest one.

## The signing key

Android only updates an app when the new version is signed with the same key. So there's one key for all versions, and it's worth keeping safe: **without it, nobody can update the app they have.** Keep a copy of the key file and its password somewhere outside this computer and outside GitHub.

The key is not in the repository. GitHub reads it from four secrets, under **Settings**, **Secrets and variables**, **Actions**:

| Secret | What it is |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | the key file, as Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | its password |
| `ANDROID_KEY_ALIAS` | the name of the key in the file |
| `ANDROID_KEY_PASSWORD` | the password of the key |

This script makes the key and saves the secrets. It needs JDK 21 and the [GitHub CLI](https://cli.github.com). You choose the password, and it isn't shown or saved anywhere else:

```bash
node scripts/setup-android-signing.mjs
```

If the key already exists, the script uses it again. It's in `Documents/Awwcam-signing-key`.

Only one job of the workflow can see the key. It installs no npm packages, uses no caches, and deletes the key before the next step.

**In a fork**, run the script to get your own key, and put its certificate after `CERTIFICATE:` in [release.yml](../.github/workflows/release.yml). A trial run prints it in the error message.

## The website

The [Website workflow](../.github/workflows/website.yml) puts the website and the web app online after every push to `main` that passes the tests. It doesn't wait for a release.

It needs **Settings**, **Pages**, **Source** to be **GitHub Actions**. The site works at any address: in a fork, it uses the name of your repository.

To host it somewhere else, build it and upload `website/dist`. The address needs `https://`, because browsers only give the camera to secure pages:

```bash
npm run build:site
```

If it isn't at the top of the domain, say where: `SITE_BASE=/camera/ npm run build:site`.

The interactive website, https://awwcam.vercel.app, is separate. Vercel builds it from `apps/showcase` after every push to `main`, and [its README](../apps/showcase/README.md) says how to host a copy.
