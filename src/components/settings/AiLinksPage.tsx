import { MessageSquareText } from 'lucide-react';
import { aiList, aiOptions } from '@/lib/lists';
import { shortUrl } from '@/lib/links';
import { AiLinkDialog } from '../lists/AiLinkDialog';
import { SettingRow } from '../ui/controls';
import { SiteIcon } from '../ui/SiteIcon';
import { ListPage } from './ListPage';

export function AiLinksPage() {
  const options = aiOptions.use();
  const { set } = aiOptions;
  return (
    <ListPage
      title="AI links"
      add="Add AI link"
      list={aiList}
      row={({ name, url }) => ({ name, title: name, detail: shortUrl(url), mark: <SiteIcon url={url} size={22} /> })}
      empty={{
        icon: MessageSquareText,
        title: 'No AI links yet',
        detail: 'Add the assistants you use, or a model on your own computer.',
        action: 'Add your first AI link',
      }}
      dialog={(props) => <AiLinkDialog {...props} />}
      options={
        <>
          <SettingRow title="Show on Home" detail="Top left" checked={options.onHome} onChange={(onHome) => set({ onHome })} />
          <SettingRow title="Show names on hover" detail="Small label under the icon" checked={options.names} onChange={(names) => set({ names })} />
          <SettingRow title="Ask from search" detail="Type “ai” and a question" checked={options.ask} onChange={(ask) => set({ ask })} />
          <SettingRow title="Open in a new tab" detail="Keeps Helios open" checked={options.newTab} onChange={(newTab) => set({ newTab })} />
        </>
      }
    />
  );
}
