import { Button, trapTab } from '@yapshelf/ui';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackend } from '../context';
import { endTour } from '../data/tour';
import { href, navigate, type Route } from '../router';
import { FolderLink } from './FolderPlace';
import { ImportButton } from './ImportButton';
import { SiteLinks } from './SiteLinks';
import { useFolderSync } from './SyncStatus';
import './tour.css';

interface Step {
  title: string;
  body: ReactNode;
  /** The page behind the step. Its entry in the sidebar is lit. */
  route?: Route;
}

/** The way through the app for someone who opens it for the first time. */
export function Tour() {
  const steps = useSteps();
  const [at, setAt] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const title = useId();
  const step = steps[at]!;
  const last = at === steps.length - 1;
  const route = step.route ? href(step.route) : undefined;

  const go = (to: number) => {
    const target = steps[to];
    if (!target) return;
    setAt(to);
    navigate(target.route ?? { name: 'home' }, { replace: true });
  };
  const leave = () => {
    endTour();
    navigate({ name: 'home' }, { replace: true });
  };

  // Nothing behind the tour takes keys or clicks while it is on. Afterwards the focus goes back to the page.
  useEffect(() => {
    const app = document.querySelector<HTMLElement>('.ys-shell');
    app?.setAttribute('inert', '');
    return () => {
      app?.removeAttribute('inert');
      document.getElementById('ys-main')?.focus();
    };
  }, []);
  useEffect(() => next.current?.focus({ preventScroll: true }), [at]);

  // On the document: a button that did its work and left the card leaves no focus in it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
      else if (e.key === 'ArrowRight') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
      else if (e.key === 'Tab' && card.current) {
        if (!card.current.contains(document.activeElement)) next.current?.focus();
        else return void trapTab(e, card.current);
      } else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const spot = useSpot(route, card, at);

  return createPortal(
    <div className="ys-root ys-tour">
      <div className="ys-tour__light" data-on={!!spot} style={spot && { translate: `${spot.left}px ${spot.top}px`, width: spot.width, height: spot.height }} aria-hidden="true" />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title}
        className="ys-tour__card"
        data-beside={!!spot}
        style={spot && { translate: `${spot.left + spot.width + 18}px ${spot.card}px` }}
      >
        <div aria-live="polite" className="ys-tour__text" key={at}>
          <h2 id={title}>{step.title}</h2>
          {step.body}
        </div>
        <footer>
          <progress aria-label={`Step ${at + 1} of ${steps.length}`} max={steps.length} value={at + 1} />
          {!last && (
            <Button size="sm" variant="ghost" onClick={leave}>
              Skip
            </Button>
          )}
          {at > 0 && (
            <Button size="sm" aria-label="Back" onClick={() => go(at - 1)}>
              <ArrowLeft aria-hidden="true" />
            </Button>
          )}
          <Button ref={next} size="sm" variant="primary" onClick={() => (last ? leave() : go(at + 1))}>
            {last ? 'Done' : at === 0 ? 'Start' : 'Next'}
            {!last && <ArrowRight aria-hidden="true" />}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

interface Spot {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Where the card starts, so that it stays on the screen. */
  card: number;
}

/** Where the entry of the sidebar is that a step is about. None on a phone, where there is no sidebar. */
function useSpot(route: string | undefined, card: React.RefObject<HTMLElement | null>, at: number): Spot | undefined {
  const [spot, setSpot] = useState<Spot>();
  useLayoutEffect(() => {
    const measure = () => {
      const link = route ? document.querySelector<HTMLElement>(`.ys-sidebar a[href="${route}"]`) : null;
      link?.scrollIntoView?.({ block: 'nearest' });
      const box = link?.getBoundingClientRect();
      const height = card.current?.offsetHeight ?? 0;
      if (!box?.width || box.right > innerWidth * 0.5) return setSpot(undefined);
      setSpot({ left: box.left, top: box.top, width: box.width, height: box.height, card: Math.max(12, Math.min(box.top - 14, innerHeight - height - 12)) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [route, card, at]);
  return spot;
}

function useSteps(): Step[] {
  const backend = useBackend();
  const extension = backend.platform === 'extension';
  return [
    {
      title: 'Welcome to YapShelf',
      body: (
        <>
          <p>A place for the chats with AI that are worth keeping: read them again, find what was said and build on it.</p>
          <p>Everything stays on this device. There is no account and nothing is uploaded. This walk takes about a minute.</p>
        </>
      ),
    },
    { title: 'First, a backup folder', body: <FolderStep /> },
    {
      title: extension ? 'Save a chat' : 'Bring your chats in',
      body: (
        <>
          <p>
            {extension
              ? 'Open a chat on any of these sites and press the YapShelf button in the toolbar of your browser. Chats can also save by themselves: turn that on in the same small window, under Chat preferences.'
              : 'The YapShelf extension saves chats from these sites. Here you can import a file.'}
          </p>
          <SiteLinks />
          <p>Years of chats already? ChatGPT and Claude can send you an export file. Import it here, all at once.</p>
          <ImportButton variant="secondary">Import a file</ImportButton>
        </>
      ),
    },
    {
      route: { name: 'conversations' },
      title: 'Library: everything you saved',
      body: (
        <p>
          Read a chat in peace, put chats in folders, add tags and star the best ones. Press <kbd>/</kbd> anywhere to search every message.
        </p>
      ),
    },
    {
      route: { name: 'knowledge' },
      title: 'Knowledge: what you took from them',
      body: <p>Select a passage in a chat to highlight it or keep it as a decision, a task or a fact. It always links back to where it was said.</p>,
    },
    {
      route: { name: 'notes' },
      title: 'Notes: your own words',
      body: (
        <p>
          A full page to write in, saved as you type. A note needs no chat. When a link helps, type <kbd>[[</kbd> and pick a chat, another note
          or a diagram.
        </p>
      ),
    },
    {
      route: { name: 'diagrams' },
      title: 'Diagrams: draw it',
      body: <p>A board for boxes, arrows and handwriting, for anything you like. It also turns a Mermaid diagram from a chat into shapes you can move.</p>,
    },
    {
      route: { name: 'graph' },
      title: 'Graph: how it connects',
      body: <p>See which chats belong together and what they share. Link and group them yourself: your AI apps can follow those links too.</p>,
    },
    {
      route: { name: 'insights' },
      title: 'Insights: what you talk about',
      body: <p>Your words as a cloud, a graph and a timeline and when you chat the most. It is all counted on this device.</p>,
    },
    {
      route: { name: 'prompts' },
      title: 'Prompts: ask it again',
      body: (
        <p>
          Keep the prompts that work, with <kbd>{'{{fields}}'}</kbd> for what changes. {extension && 'Type / in an empty message on any of the chat sites to insert one.'}
        </p>
      ),
    },
    {
      route: { name: 'connections' },
      title: 'Let your AI apps read it',
      body: (
        <p>
          Claude Code, Codex and other apps on this computer can search your library through MCP. What they suggest waits for your review. You can take this walk again from Settings.
        </p>
      ),
    },
  ];
}

function FolderStep() {
  const { platform } = useBackend();
  const { sync, status, busy, act, fail } = useFolderSync();
  const loses = platform === 'extension' ? 'Updating YapShelf keeps it. Removing YapShelf deletes it.' : 'Clearing the data of this site deletes it.';
  if (!sync) {
    return (
      <p>
        Your library lives inside this browser. {loses} This browser cannot write to a folder so save a backup file from Settings now and then. YapShelf reminds you.
      </p>
    );
  }
  return (
    <>
      <p>
        Your library lives inside this browser. {loses} Choose a folder once and a copy of your chats, notes, highlights and pictures is always there. After a new install, choose it again and
        everything is back.
      </p>
      {status?.connected && status.folderName ? (
        <p className="ys-tour__folder" role="status">
          <Check aria-hidden="true" />
          <span>
            Copied to <FolderLink name={status.folderName} sync={sync} onError={fail} />
          </span>
        </p>
      ) : (
        <Button busy={busy} variant="secondary" onClick={() => void act(() => sync.choose())}>
          Choose a folder
        </Button>
      )}
      {status?.error && (
        <p className="ys-error" role="alert">
          {status.error}
        </p>
      )}
    </>
  );
}
