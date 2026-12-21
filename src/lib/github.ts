import { commit, type Head, readBlob, readHead, type Repo, signOut } from './github-api';
import { createSync } from './sync';

/** The repository is the place, and its branch the place's id. */
const repo = (): Repo => ({ name: github.info.get().place, branch: github.info.get().placeId });

export const github = createSync<Head>('github', {
  name: 'GitHub',
  readHead: (known) => readHead(repo(), known),
  read: (head, path) => readBlob(repo(), head.files[path]!),
  write: (head, changes, message, onDone) => commit(repo(), head, changes, message, onDone),
  signOut,
});
