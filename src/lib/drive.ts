import { type Head, readFile, readHead, signOut, writeFiles } from './drive-api';
import { createSync } from './sync';

/** The folder's name is the place, and its Drive id the place's id. */
const root = (): string => drive.info.get().placeId;

export const drive = createSync<Head>('drive', {
  name: 'Google Drive',
  readHead: (known) => readHead(root(), known),
  read: readFile,
  write: (head, changes, _message, onDone) => writeFiles(root(), head, changes, onDone),
  signOut,
});
