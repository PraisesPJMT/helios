import { Extension, InputRule, mergeAttributes, Node } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import { access } from '@/lib/list-store';
import { type NoteImage, noteImages } from '@/lib/notes';
import { CodeBlockView } from './CodeBlockView';
import type { MenuItem } from './SuggestMenu';

/** A link to another note, written [[Its title]]. */
export const NoteLink = Node.create({
  name: 'noteLink',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ title: { default: '' } }),
  parseHTML: () => [{ tag: 'a[data-note]', getAttrs: (el) => ({ title: el.getAttribute('data-note') }) }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const title = String(node.attrs.title);
    return ['a', mergeAttributes({ 'data-note': title, role: 'link', class: 'note-link' }, HTMLAttributes, { title: null }), title];
  },
  renderText: ({ node }) => String(node.attrs.title),
  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^[\]]+)\]\]$/,
        handler: ({ state, range, match }) => void state.tr.replaceWith(range.from, range.to, this.type.create({ title: match[1]!.trim() })),
      }),
    ];
  },
  markdownTokenizer: {
    name: 'noteLink',
    level: 'inline',
    start: '[[',
    tokenize: (src) => {
      const match = /^\[\[([^[\]\n]+)\]\]/.exec(src);
      return match ? { type: 'noteLink', raw: match[0], text: match[1] } : undefined;
    },
  },
  parseMarkdown: (token, helpers) => helpers.createNode('noteLink', { title: token.text?.trim() }),
  renderMarkdown: (node) => `[[${node.attrs?.title}]]`,
});

/** A picture. One from the note's own folder is kept in the browser, so its address has to be made here. */
const NoteImageNode = Image.extend({
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('img');
      const src = String(node.attrs.src ?? '');
      dom.alt = node.attrs.alt ?? '';
      if (node.attrs.title) dom.title = node.attrs.title;
      let made: string | undefined;
      const own = /^images\/(.+)$/.exec(src)?.[1];
      if (own) {
        void (async () => {
          const find = (all: NoteImage[] = []) => all.find((i) => i.id === own)?.data;
          const data = find(noteImages.get()) ?? find(await access<NoteImage>('note-images'));
          if (data) dom.src = made = URL.createObjectURL(data);
          else dom.alt = `${dom.alt || own}, not found`;
        })();
      } else if (/^https?:/i.test(src)) {
        dom.src = src;
      }
      return { dom, destroy: () => made && URL.revokeObjectURL(made) };
    };
  },
});

/** "- " already makes a list, so "[ ] " after it has to turn that list into a checklist. */
const Checklist = TaskList.extend({
  addInputRules() {
    return [
      new InputRule({
        find: /^\[([ xX]?)\]\s$/,
        handler: ({ range, match, chain }) => {
          if (!this.editor.isActive('bulletList')) return null;
          const done = match[1]!.toLowerCase() === 'x';
          chain().deleteRange(range).toggleTaskList().updateAttributes('taskItem', { checked: done }).run();
        },
      }),
    ];
  },
});

/** The menus that open while typing, drawn by React. */
export interface MenuBridge {
  show: (menu: SuggestionProps<MenuItem, MenuItem> | null, title: string) => void;
  onKey: (event: KeyboardEvent) => boolean;
  /** What each sign offers for the words typed after it. */
  items: Record<'/' | '[[' | '@', (query: string) => MenuItem[]>;
}

const TITLES = { '/': 'Insert', '[[': 'Link a note', '@': 'Make a task' };

const Menus = Extension.create<{ bridge: MenuBridge }>({
  name: 'menus',
  addProseMirrorPlugins() {
    const { bridge } = this.options;
    return (Object.keys(TITLES) as (keyof typeof TITLES)[]).map((char) =>
      Suggestion<MenuItem, MenuItem>({
        editor: this.editor,
        char,
        pluginKey: new PluginKey(`menu ${char}`),
        allowSpaces: char === '[[',
        // A link may follow a bracket or any other sign.
        allowedPrefixes: char === '[[' ? null : [' '],
        allow: ({ editor }) => !editor.isActive('codeBlock') && !editor.isActive('code'),
        items: ({ query }) => bridge.items[char](query),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => ({
          onStart: (props) => bridge.show(props, TITLES[char]),
          onUpdate: (props) => bridge.show(props, TITLES[char]),
          onKeyDown: ({ event }) => bridge.onKey(event),
          onExit: () => bridge.show(null, ''),
        }),
      }),
    );
  },
});

export const extensions = (bridge: MenuBridge) => [
  StarterKit.configure({ codeBlock: false, underline: false, link: { openOnClick: false, defaultProtocol: 'https' } }),
  CodeBlock.extend({ addNodeView: () => ReactNodeViewRenderer(CodeBlockView) }),
  Checklist,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: false } }),
  NoteImageNode,
  NoteLink,
  Placeholder.configure({ placeholder: 'Write something' }),
  Menus.configure({ bridge }),
  Markdown,
];
