#!/usr/bin/env node
// Writes the text of a release: its section in CHANGELOG.md, then what every release says.
//   node scripts/release-notes.mjs [tag]
// Fails if the changelog has no section for this version, or if the tag is for another one.
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

/** What the changelog says about a version, or '' if it says nothing. */
export function changelogSection(changelog, version) {
  const parts = changelog.replaceAll('\r\n', '\n').split(/^## /m).slice(1);
  const part = parts.find((text) => text.split(/[,\n]/, 1)[0].trim() === version);
  return part ? part.slice(part.indexOf('\n') + 1).trim() : '';
}

export function releaseNotes({ version, changelog, footer, tag }) {
  if (tag && tag !== `v${version}`) {
    throw new Error(`The tag is ${tag}, but package.json says ${version}. Run "node scripts/bump-version.mjs" first, and tag that commit.`);
  }
  const changes = changelogSection(changelog, version);
  if (!changes) throw new Error(`CHANGELOG.md has no section for ${version}.`);
  return `${changes}\n\n${footer.replaceAll('\r\n', '\n').trim()}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (file) => fs.readFileSync(path.resolve(import.meta.dirname, '..', file), 'utf8');
  try {
    process.stdout.write(
      releaseNotes({
        version: JSON.parse(read('package.json')).version,
        changelog: read('CHANGELOG.md'),
        footer: read('.github/release-footer.md'),
        tag: process.argv[2],
      })
    );
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
