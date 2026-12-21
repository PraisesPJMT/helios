import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

export function CodeBlockView({ node, updateAttributes }: ReactNodeViewProps) {
  const [copied, setCopied] = useState(false);
  return (
    <NodeViewWrapper className="bg-inset border-subtle rounded-control flex flex-col gap-2 border px-[18px] py-3.5">
      <div contentEditable={false} className="flex items-center justify-between gap-3">
        <input
          aria-label="Language"
          placeholder="language"
          spellCheck={false}
          value={node.attrs.language ?? ''}
          onChange={(e) => updateAttributes({ language: e.target.value.replace(/[\s`]/g, '') || null })}
          className="text-tertiary placeholder:text-tertiary min-w-0 flex-1 rounded-[4px] bg-transparent font-mono text-xs/[1.5]"
        />
        <button
          type="button"
          aria-label={copied ? 'Copied' : 'Copy the code'}
          title={copied ? 'Copied' : 'Copy'}
          onClick={async () => {
            await navigator.clipboard.writeText(node.textContent);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="text-secondary hover:text-primary shrink-0 cursor-pointer"
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <pre className="overflow-x-auto font-mono text-[13px]/[1.55]"><NodeViewContent<'code'> as="code" /></pre>
    </NodeViewWrapper>
  );
}
