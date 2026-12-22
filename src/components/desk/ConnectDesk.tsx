import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { DESK_APP, installUrl } from '@/lib/github-api';
import { showToast } from '@/lib/toast';
import { EnterCode } from '../sync/ConnectGitHub';
import { GitHubMark, IconTile } from '../sync/parts';
import { Dialog } from '../ui/Dialog';

export const chooseRepos = () => void window.open(installUrl(DESK_APP), '_blank', 'noopener');

/** Signs in to the desk's own GitHub app, which can only read. Ask for github.com first, from the click. */
export function ConnectDesk({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const [login, setLogin] = useState<string>();

  if (login === undefined) {
    return (
      <EnterCode
        app={DESK_APP}
        onDone={(name) => {
          setLogin(name);
          void client.invalidateQueries({ queryKey: ['desk'] });
        }}
        onClose={onClose}
      />
    );
  }
  return (
    <Dialog
      title="Choose repositories"
      detail={`Signed in as ${login}. Pull requests in public repositories show already. For private ones, pick them on GitHub, then come back.`}
      icon={<IconTile><GitHubMark size={24} /></IconTile>}
      width={480}
      action="Choose on GitHub"
      cancel="Done"
      onSave={() => {
        chooseRepos();
        return false;
      }}
      onClose={() => {
        showToast(`Connected as ${login}`);
        void client.invalidateQueries({ queryKey: ['desk'] });
        onClose();
      }}
    >
      <p className="text-secondary text-[13px]/[1.4] font-medium">Helios may read pull requests, checks and statuses there. It cannot change your code.</p>
    </Dialog>
  );
}
