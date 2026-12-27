# Run your own server

Awwcam works without a server. You only need one to back up your photos, or to have them on several devices. It's a small program that keeps the photos in a folder, and accounts and albums in a SQLite file next to it.

You need a computer that stays on, with [Node.js](https://nodejs.org) 22.13 or newer, and a way to reach it over `https://`.

## 1. Set it up

```bash
git clone https://github.com/Destroyerved/awwcam-master.git
cd awwcam-master
npm ci
npm run build:backend
cp apps/backend/.env.example apps/backend/.env
```

Open `apps/backend/.env` and change these lines:

| Line | Set it to |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | a long random text, 32 characters or more. It protects the sign-ins. This prints one: `node -p "crypto.randomBytes(32).toString('hex')"` |
| `CORS_ORIGIN` | the address of your copy of the web app, if you have one |
| `MAX_PHOTOS_PER_CLIENT`, `MAX_STORAGE_MB_PER_CLIENT` | how much each account may store. The default is 500 photos and 250 MB, which is little for a real backup |

## 2. Start it

```bash
npm --workspace @awwcam/backend start
```

It listens on port 3000. `http://localhost:3000/api/health` says whether it's fine. To keep it running after you close the terminal or restart the computer, use what your system has for that, such as systemd on Linux.

## 3. Give it an https address

The apps refuse to send your password and photos over an unprotected connection. Two easy ways:

- **With your own domain:** [Caddy](https://caddyserver.com) gets the certificate for you. This is its whole configuration:

  ```text
  photos.example.com {
      reverse_proxy localhost:3000
  }
  ```

- **Only for your own devices:** with [Tailscale](https://tailscale.com) on the computer and on your phone, `tailscale serve 3000` gives it a private https address.

## 4. Connect your devices

**Android:** in Awwcam, open **Settings**, then **Backup to your own server**. Enter the address, such as `photos.example.com`, press **Save address**, and create an account.

**Web app:** the public web app can't connect to your server, so host your own copy. Build it with the address, and put the folder `apps/web/dist` on your web server:

```bash
VITE_API_URL=https://photos.example.com/api npm run build:web
```

Anyone who can reach the server can create an account on it. If that's a problem, use the way that's only for your own devices.

## Keep it safe

- **Back up `apps/backend/data`.** It has the photos and the database. Stop the server while you copy it.
- **Update it** with `git pull`, `npm ci`, `npm run build:backend`, and a restart.
- Whoever runs the server can see the photos on it. They aren't encrypted there.

The photos can also go to S3 or something compatible, with `STORAGE_PROVIDER=s3` and the lines below it. [The API](API.md) and [the security](SECURITY.md) have their own pages.
