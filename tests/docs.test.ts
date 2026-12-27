import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((file) => file && fs.existsSync(path.join(root, file)));
const names = new Set(tracked.map((file) => path.basename(file)));
// docs/history is a record of how Awwcam was built, so it may name files that are gone.
const documents = tracked.filter((file) => file.endsWith('.md') && !file.startsWith('docs/history/'));

/** The ids that GitHub gives to the headings of a document. */
const anchorsOf = (file: string) =>
  [...fs.readFileSync(file, 'utf8').matchAll(/^#+ (.+?)\s*$/gm)].map(([, heading]) =>
    heading!.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-'),
  );

describe('documentation', () => {
  it.each(documents)('%s links to files and headings that exist', (document) => {
    const text = fs.readFileSync(path.join(root, document), 'utf8');
    const links = [...text.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map((match) => match[1] ?? match[2]!);
    const broken = links.filter((link) => {
      if (/^(https?:|mailto:)/.test(link)) return false;
      const [file = '', anchor] = link.split('#');
      const target = file ? path.resolve(root, path.dirname(document), decodeURI(file)) : path.join(root, document);
      return !fs.existsSync(target) || (anchor !== undefined && !anchorsOf(target).includes(anchor));
    });
    expect(broken).toEqual([]);
  });

  it.each(documents)('%s names source files that exist', (document) => {
    const text = fs.readFileSync(path.join(root, document), 'utf8');
    const mentioned = [...text.matchAll(/`([\w./-]+\.(?:kt|kts|tsx?|mjs|yml|xml|css|html))`/g)].map((match) => match[1]!);
    expect(mentioned.filter((file) => !names.has(path.basename(file)))).toEqual([]);
  });
});
