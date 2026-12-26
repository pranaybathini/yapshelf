import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from '../components/CodeBlock';
import { DecisionHistory, Route } from '../components/diagrams';
import { ChangeSorter } from '../components/flows/ChangeSorter';
import { LibraryFlow } from '../components/flows/LibraryFlow';
import { McpPlayer } from '../components/flows/McpPlayer';
import { SearchOrFollow } from '../components/flows/SearchOrFollow';
import { StaysHere } from '../components/flows/StaysHere';
import { LiveGraph } from '../components/graph/LiveGraph';
import { NotesDemo } from '../components/notes/NotesDemo';
import { isShot, Shot } from '../components/Shot';

/** `![what it shows](shot:graph)` puts a picture of the app in a post, in the colours of the theme. */
const SHOT = 'shot:';
/** `![](drawing:chat-route)` puts one of these drawings in a post. */
const DRAWINGS: Record<string, ReactNode> = {
  'drawing:library': <LibraryFlow />,
  'drawing:live-graph': <LiveGraph />,
  'drawing:notes': <NotesDemo />,
  'drawing:questions': <McpPlayer />,
  'drawing:search-or-follow': <SearchOrFollow />,
  'drawing:stays-here': <StaysHere first="ai" />,
  'drawing:two-computers': <StaysHere first="two" />,
  'drawing:decisions': <DecisionHistory />,
  'drawing:sorter': <ChangeSorter />,
  'drawing:chat-route': (
    <Route
      label="How a chat travels"
      stops={[
        { name: 'The chat you have open', text: 'Only this one is read', then: 'you save' },
        { name: 'YapShelf in your browser', text: 'Checks it and keeps it', then: 'copies to' },
        { name: 'A folder you choose', text: 'A plain copy of your library', then: 'is read by' },
        { name: 'The MCP connector', text: 'Started by your AI app' },
      ]}
    />
  ),
};

const textOf = (node: ReactNode): string =>
  typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join('') : isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : '';

const COMPONENTS: Components = {
  // A picture is a block of its own, which cannot be inside a paragraph.
  p: ({ children, node }) => (node?.children.length === 1 && node.children[0]?.type === 'element' && node.children[0].tagName === 'img' ? children : <p>{children}</p>),
  img: ({ src, alt }) => {
    if (typeof src === 'string' && Object.hasOwn(DRAWINGS, src)) return DRAWINGS[src];
    const name = typeof src === 'string' && src.startsWith(SHOT) ? src.slice(SHOT.length) : '';
    if (!isShot(name)) throw new Error(`A post shows an unknown picture: ${String(src)}`);
    return <Shot name={name} alt={alt ?? ''} />;
  },
  pre: ({ children }) => {
    const language = isValidElement<{ className?: string }>(children) ? children.props.className?.replace('language-', '') : undefined;
    return <CodeBlock code={textOf(children).replace(/\n$/, '')} label={language === 'sh' ? 'Terminal' : language === 'md' ? 'Markdown' : (language ?? 'Text')} />;
  },
  table: ({ children }) => (
    <div className="table-wrap">
      <table>{children}</table>
    </div>
  ),
};

/** The text of a post. Posts are written by us, but no HTML in one is ever used. */
export function Article({ source }: { source: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS} urlTransform={(url) => url} skipHtml>
      {source}
    </ReactMarkdown>
  );
}
