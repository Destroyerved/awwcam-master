export const REPO = 'https://github.com/Destroyerved/awwcam-master';
export const SITE = 'https://destroyerved.github.io/awwcam-master/';
export const LINKS = {
  android: `${REPO}/releases/latest/download/Awwcam-Android.apk`,
  app: `${SITE}app/`,
  demo: `${SITE}app/?demo=1`,
  guide: `${SITE}guide.html`,
  releases: `${REPO}/releases`,
};

/** The newest version on GitHub, looked up at most once an hour. Without an answer the page just doesn't name one. */
export async function latestVersion(): Promise<string | null> {
  try {
    const answer = await fetch('https://api.github.com/repos/Destroyerved/awwcam-master/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!answer.ok) return null;
    const { tag_name: tag } = (await answer.json()) as { tag_name?: string };
    return tag?.replace(/^v/, '') ?? null;
  } catch {
    return null;
  }
}
