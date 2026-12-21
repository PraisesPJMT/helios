import { Bookmark } from 'lucide-react';
import { useState } from 'react';
import { type Found, readBrowserBookmarks } from '@/lib/browser-bookmarks';
import { bookmarkList, bookmarkOptions } from '@/lib/lists';
import { shortUrl } from '@/lib/links';
import { showToast } from '@/lib/toast';
import { BookmarkDialog } from '../lists/BookmarkDialog';
import { ImportDialog } from '../lists/ImportDialog';
import { Button, SettingRow } from '../ui/controls';
import { SiteIcon } from '../ui/SiteIcon';
import { ListPage } from './ListPage';

export function BookmarksPage() {
  const options = bookmarkOptions.use();
  const { items = [] } = bookmarkList.use();
  const { set } = bookmarkOptions;
  const [found, setFound] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState('');

  const importThem = async () => {
    setProblem('');
    try {
      const pages = await readBrowserBookmarks(items);
      if (!pages) setProblem('Helios may not read your browser’s bookmarks. Nothing has changed. Press Import again to be asked once more.');
      else if (pages.length === 0) showToast('No new bookmarks to import');
      else setFound(pages);
    } catch {
      setProblem('The browser did not share its bookmarks. Nothing has changed. Press Import to try again.');
    }
  };

  return (
    <>
      <ListPage
        title="Bookmarks"
        add="Add bookmark"
        list={bookmarkList}
        row={({ name, url, icon }) => ({ name, title: name, detail: shortUrl(url), mark: <SiteIcon url={url} icon={icon} size={22} /> })}
        empty={{
          icon: Bookmark,
          title: 'No bookmarks yet',
          detail: 'Add the sites you open every day, or bring them from your browser.',
          action: 'Add your first bookmark',
        }}
        dialog={({ items: _, ...props }) => <BookmarkDialog {...props} />}
        options={
          <>
            <SettingRow title="Show on Home" detail="Bottom left" checked={options.onHome} onChange={(onHome) => set({ onHome })} />
            <SettingRow title="Show names" detail="Under each icon" checked={options.names} onChange={(names) => set({ names })} />
            <SettingRow title="Open in a new tab" detail="Keeps Helios open" checked={options.newTab} onChange={(newTab) => set({ newTab })} />
            <div>
              <Button onClick={importThem}>Import from browser</Button>
            </div>
            {problem && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{problem}</p>}
          </>
        }
      />
      {found && <ImportDialog found={found} onClose={() => setFound(null)} />}
    </>
  );
}
