import { Braces } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { deskOptions, snippetList } from '@/lib/desk';
import { SnippetDialog } from '../lists/SnippetDialog';
import { SettingRow } from '../ui/controls';
import { ListPage, Note } from './ListPage';

export function SnippetsPage() {
  const { snippets } = deskOptions.use();
  return (
    <ListPage
      title="Snippets"
      add="Add snippet"
      list={snippetList}
      row={({ title, code }) => ({ name: title, title, detail: code.split('\n')[0]!, mark: <Braces size={22} className="shrink-0" /> })}
      empty={{ icon: Braces, title: 'No snippets yet', detail: 'Keep the commands you paste every week. Press one on the desk to copy it.', action: 'Add your first snippet' }}
      dialog={({ items: _, ...props }) => <SnippetDialog {...props} />}
      note={<Note>Press a snippet on the <Link to="/desk" className="underline">developer desk</Link> to copy it. The quick tools can save their result here too.</Note>}
      options={<SettingRow title="Show on the desk" detail="The first six" checked={snippets} onChange={(on) => deskOptions.set({ snippets: on })} />}
    />
  );
}
