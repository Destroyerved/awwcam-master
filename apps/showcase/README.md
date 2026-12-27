# The interactive website

![A glossy pink digital camera with a star charm, next to the words: Your phone, but it's 2005](app/opengraph-image.jpg)

**Live at [awwcam.vercel.app](https://awwcam.vercel.app)**

The whole page is a camera. You scroll into its screen, see the looks full size, put stickers on it, step into a photobooth, and take pictures of the page with the pink button. Everything 3D goes through the film shader of the apps, so changing the look changes the whole site.

It's a second website, next to [the one on GitHub Pages](https://destroyerved.github.io/awwcam-master/). Both can be online at the same time.

## Put it on Vercel

There are two ways. Use one of them: a project that follows GitHub expects the whole repository, and the command sends only this folder.

### From your computer

```bash
npx vercel login
cd apps/showcase
npm run deploy
```

The first line signs you in, and is only needed once. The last one sends the site to Vercel, builds it there, and prints the address. Run it again whenever something has changed.

It uses the Vercel project `awwcam`. For another name, change it in `package.json`. If that project doesn't exist yet, Vercel asks whether to create it.

### From GitHub, after every push

1. Sign in at [vercel.com](https://vercel.com) with your GitHub account.
2. Press **Add New**, then **Project**, and import `awwcam-master`. If it isn't in the list, let Vercel see the repository first.
3. At **Root Directory**, press **Edit** and pick `apps/showcase`. This is the only setting to change: Vercel then finds Next.js by itself.
4. Press **Deploy**.

After about a minute Vercel shows the address. From then on it updates the site after every push to `main`, and gives every pull request a preview of its own. There are no keys or variables to set.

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
| `npm run deploy` | puts the site on Vercel |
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
- **Slow computers:** the site lowers the sharpness of the 3D scene until it runs smoothly, and stops drawing while you can't see it.
- **Without 3D graphics:** it's a normal page with pictures. If someone has asked their device for less motion, the camera stands still.
- **The version number** at the download button comes from the newest release on GitHub, and is looked up once an hour.
