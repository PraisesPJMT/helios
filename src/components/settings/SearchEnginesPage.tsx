import { Search } from 'lucide-react';
import { useState } from 'react';
import { engineList, searchOptions } from '@/lib/lists';
import { shortUrl } from '@/lib/links';
import { allowSuggestions, forgetSuggestions } from '@/lib/suggest';
import { EngineDialog } from '../lists/EngineDialog';
import { SettingRow } from '../ui/controls';
import { SiteIcon } from '../ui/SiteIcon';
import { ListPage, Note } from './ListPage';

export function SearchEnginesPage() {
  const options = searchOptions.use();
  const { set } = searchOptions;
  const [refused, setRefused] = useState(false);

  const setSuggestions = async (on: boolean) => {
    if (on) {
      const allowed = await allowSuggestions().catch(() => false);
      setRefused(!allowed);
      set({ suggestions: allowed });
    } else {
      set({ suggestions: false });
      await forgetSuggestions().catch(() => false);
    }
  };

  return (
    <ListPage
      title="Search engines"
      add="Add engine"
      list={engineList}
      row={({ name, url, code }, i) => ({
        name,
        title: i === 0 ? `${name}, default` : name,
        detail: `${code.padEnd(3)}  ${shortUrl(url)}`,
        mark: <SiteIcon url={url} size={22} />,
      })}
      empty={{
        icon: Search,
        title: 'No search engines yet',
        detail: 'Add one to bring the search bar back to Home.',
        action: 'Add your first engine',
      }}
      dialog={(props) => <EngineDialog {...props} />}
      note={<Note>The top engine is the default. Type its short code and a space to use another, for example “gh react”.</Note>}
      options={
        <>
          <SettingRow
            title="Show suggestions"
            detail="Sends what you type to the engine"
            checked={options.suggestions}
            onChange={setSuggestions}
          />
          {refused && (
            <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">
              The browser did not allow suggestions, so they stay off. Search still works. Turn them on again to be asked once more.
            </p>
          )}
          <SettingRow title="Search your notes too" detail="Notes and tasks appear first" checked={options.mine} onChange={(mine) => set({ mine })} />
          <SettingRow title="Open in a new tab" detail="Keeps Helios open" checked={options.newTab} onChange={(newTab) => set({ newTab })} />
        </>
      }
    />
  );
}
