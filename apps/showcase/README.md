# The interactive website

![A glossy pink digital camera with a star charm, next to the words: Your phone, but it's 2005](app/opengraph-image.jpg)

**Live at [awwcam.vercel.app](https://awwcam.vercel.app)**

The whole page is a camera. You scroll into its screen, see the looks full size, put stickers on it, step into a photobooth, and take pictures of the page with the pink button. Everything 3D goes through the film shader of the apps, so changing the look changes the whole site.

It's a second website, next to [the one on GitHub Pages](https://destroyerved.github.io/awwcam-master/). Both can be online at the same time.

## How it gets online

Vercel is connected to this repository. Every push to `main` puts the newest version online after about a minute, and every pull request gets a preview at an address of its own. There's nothing to run, and there are no keys or variables to set.

To host a copy of your own, for example from a fork:

1. Sign in at [vercel.com](https://vercel.com) with your GitHub account.
2. Press **Add New**, then **Project**, and import the repository. If it isn't in the list, let Vercel see it first.
3. At **Root Directory**, press **Edit** and pick `apps/showcase`. This is the only setting to change: Vercel then finds Next.js by itself.
4. Press **Deploy**.

To use your own domain, open the project, then **Settings**, **Domains**.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
cd apps/showcase
npm install
npm run dev
```

Then open `http://localhost:3210`.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | starts the site, and shows changes at once |
| `npm run build`, `npm start` | builds the site the way Vercel does, and starts it |
| `npm run typecheck` | checks the types |
| `npm run sync` | copies the looks, the shader, the pictures and the fonts from the apps again |

Run `npm run sync` after a look, the shader or a picture has changed. A test fails if you forget.

## Where things are

```text
app/            the page, its styles, and the picture for shared links
components/     the parts of the page: controls, photobooth, contact sheet
lib/stage/      the 3D scene: camera, strap, phone, and the film shader on top
lib/film/       the looks and the shader, copied from the apps
public/         pictures, copied from the apps
scripts/        the copying
```

## Good to know

- **Privacy:** the photobooth works in the browser. Pictures aren't uploaded, and the camera switches off when you close the curtain. There's no tracking and there are no cookies.
- **Slow phones and computers:** the site lowers the sharpness of the 3D scene until it runs smoothly, and stops drawing while you can't see it. If a phone takes the graphics memory away, the camera comes back by itself.
- **Scrolling:** on computers the page glides, with [Lenis](https://github.com/darkroomengineering/lenis). Phones scroll the way they always do.
- **Without 3D graphics:** it's a normal page with pictures. If someone has asked their device for less motion, the camera stands still.
- **The version number** at the download button comes from the newest release on GitHub, and is looked up once an hour.
