import fs from 'node:fs/promises';
import path from 'node:path';
import { IMAGE_RE } from './archive.mjs';

function safeName(value, fallback) {
  const name = String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '');
  return !name || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ? `${fallback}${path.extname(name)}` : name;
}

function fitName(stem, ending = '') {
  let name = '', bytes = Buffer.byteLength(ending);
  // Keep the extension and collision suffix within the filesystem's byte limit.
  for (const character of stem) {
    bytes += Buffer.byteLength(character);
    if (bytes > 255 || name.length + character.length > 180) break;
    name += character;
  }
  return name.replace(/[. ]+$/g, '') + ending;
}

// Export the archive entry itself, without decoding, rotating, or recompressing it.
export async function saveOriginalPage({ folder, title, name, bytes }) {
  if (typeof folder !== 'string' || !path.isAbsolute(folder)) throw new Error('Choose a saved pages folder in Preferences first.');
  if (!(await fs.stat(folder)).isDirectory()) throw new Error('The saved pages folder is not a directory.');
  const directory = path.join(folder, safeName(fitName(safeName(title, 'Comic')), 'Comic'));
  await fs.mkdir(directory, { recursive: true });
  const original = safeName(String(name).split(/[\\/]/).at(-1), 'Page');
  const extension = original.match(IMAGE_RE)?.[0] ?? '';
  const stem = original.slice(0, original.length - extension.length);
  const content = Buffer.from(bytes);
  for (let number = 1; number <= 10000; number++) {
    const ending = number === 1 ? extension : ` (${number})${extension}`;
    const target = path.join(directory, safeName(fitName(stem, ending), 'Page'));
    let handle;
    try { handle = await fs.open(target, 'wx'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const existing = await fs.stat(target);
      if (existing.isFile() && existing.size === content.length && (await fs.readFile(target)).equals(content)) return { path: target, alreadySaved: true };
      continue;
    }
    try { await handle.writeFile(content); await handle.close(); }
    catch (error) { await handle.close().catch(() => {}); await fs.unlink(target).catch(() => {}); throw error; }
    return { path: target, alreadySaved: false };
  }
  throw new Error('Too many files with the same page name in the saved pages folder.');
}
