import { AppShell, Button, EmptyState, IconButton, isTypingTarget, Kbd, Sidebar, Skeleton, ToastProvider } from '@yapshelf/ui';
import { BarChart3, BookOpen, Network, NotebookPen, Download, FolderKanban, Highlighter, Home, Monitor, Moon, Palette, PanelLeftClose, PanelLeftOpen, Plug, Search, Settings, Sun } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import type { WorkspaceBackend } from './backend';
import { useLibrary, WorkspaceProvider } from './context';
import { useMoveLegacyFavorites } from './data/kept';
import { href, navigate, useRoute, type Route } from './router';
import { THEMES, THEME_LABELS, useAppearance, type ThemeChoice } from './theme';
import { ConnectionsView } from './views/Connections';
import { ConversationsView } from './views/Conversations';
import { ExportCenter } from './views/ExportCenter';
import { HomeView } from './views/Home';
import { GraphView } from './views/Graph';
import { InsightsView } from './views/Insights';
import { ContextPage } from './views/ContextPage';
import { PromptsView } from './views/Prompts';
import { KnowledgeView } from './views/Knowledge';
import { ProjectPage } from './views/ProjectPage';
import { ProjectsView } from './views/Projects';
import { SearchView } from './views/Search';
import { SettingsView } from './views/Settings';
import './workspace.css';
import './editorial.css';

export interface WorkspaceAppProps {
  backend: WorkspaceBackend;
}

/** The whole local-first workspace. Everything it shows comes from `backend.repo`. */
export function WorkspaceApp({ backend }: WorkspaceAppProps) {
  return (
    <div className="ys-root ys-workspace">
      <ToastProvider>
        <WorkspaceProvider backend={backend}>
          <Shell />
        </WorkspaceProvider>
      </ToastProvider>
    </div>
  );
}

/** `g` then a letter, as in Linear and GitHub: g h goes Home, g c Conversations, and so on. */
const GO_KEYS: Record<string, Route> = {
  h: { name: 'home' },
  c: { name: 'conversations' },
  p: { name: 'projects' },
  k: { name: 'knowledge' },
  s: { name: 'search', q: '' },
  g: { name: 'graph' },
  r: { name: 'prompts' },
  i: { name: 'insights' },
  e: { name: 'export' },
  n: { name: 'connections' },
  ',': { name: 'settings' },
};
const CHORD_WINDOW_MS = 1200;

function ThemeIcon({ theme }: { theme: ThemeChoice }) {
  return theme === 'midnight' ? <Moon /> : theme === 'system' ? <Monitor /> : <Sun />;
}

function Shell() {
  useMoveLegacyFavorites();
  const route = useRoute();
  const library = useLibrary();
  const [appearance, setAppearance] = useAppearance();
  const collapsed = appearance.sidebarCollapsed;
  const review = useMemo(() => library.items.filter((i) => i.review === 'suggested').length, [library.items]);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const toggleSidebar = useCallback(() => setAppearance({ sidebarCollapsed: !collapsed }), [collapsed, setAppearance]);
  const chordAt = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (k === 'k' && mod) {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (k === 'b' && mod && !e.altKey) {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === '/' && !isTypingTarget(e.target) && !mod && !e.altKey) {
        e.preventDefault();
        if (route.name === 'search') document.getElementById('ys-search-input')?.focus();
        else navigate({ name: 'search', q: '' });
      } else if (!mod && !e.altKey && !isTypingTarget(e.target) && !document.querySelector('[role="dialog"]')) {
        const target = GO_KEYS[k];
        if (target && chordAt.current && Date.now() - chordAt.current < CHORD_WINDOW_MS) {
          e.preventDefault();
          chordAt.current = 0;
          navigate(target);
        } else {
          chordAt.current = k === 'g' ? Date.now() : 0;
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [route.name, toggleSidebar]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const go = (label: string, r: Route, icon: ReactNode, hint?: string): PaletteCommand => ({ id: `go:${label}`, group: 'Go to', label, icon, hint, run: () => navigate(r) });
    return [
      go('Home', { name: 'home' }, <Home />, 'G H'),
      go('All conversations', { name: 'conversations' }, <BookOpen />, 'G C'),
      go('Projects', { name: 'projects' }, <FolderKanban />, 'G P'),
      go('Highlights and knowledge', { name: 'knowledge' }, <Highlighter />, 'G K'),
      go('Search', { name: 'search', q: '' }, <Search />, '/'),
      go('Graph', { name: 'graph' }, <Network />, 'G G'),
      go('Prompts', { name: 'prompts' }, <NotebookPen />, 'G R'),
      go('Insights', { name: 'insights' }, <BarChart3 />, 'G I'),
      go('Export Center', { name: 'export' }, <Download />, 'G E'),
      go('Connections', { name: 'connections' }, <Plug />, 'G N'),
      go('Settings and appearance', { name: 'settings' }, <Settings />, 'G ,'),
      { id: 'cmd:sidebar', group: 'Actions', label: collapsed ? 'Expand sidebar' : 'Collapse sidebar', hint: 'Ctrl/⌘ B', icon: collapsed ? <PanelLeftOpen /> : <PanelLeftClose />, run: toggleSidebar },
      { id: 'cmd:appearance', group: 'Actions', label: 'Open appearance settings', icon: <Palette />, run: () => navigate({ name: 'settings' }) },
      ...THEMES.filter((t) => t !== appearance.theme).map<PaletteCommand>((t) => ({
        id: `theme:${t}`,
        group: 'Theme',
        label: `Use ${THEME_LABELS[t]}`,
        icon: <ThemeIcon theme={t} />,
        run: () => setAppearance({ theme: t }),
      })),
    ];
  }, [collapsed, appearance.theme, setAppearance, toggleSidebar]);

  const section = sectionOf(route);
  const nav = [
    { href: href({ name: 'home' }), label: 'Home', icon: <Home />, active: section === 'home', shortcut: 'G H' },
    { href: href({ name: 'conversations' }), label: 'All conversations', icon: <BookOpen />, active: section === 'conversations', shortcut: 'G C' },
    { href: href({ name: 'projects' }), label: 'Projects', icon: <FolderKanban />, active: section === 'projects', shortcut: 'G P' },
    { href: href({ name: 'knowledge' }), label: 'Highlights', icon: <Highlighter />, active: section === 'knowledge', count: review, countLabel: 'waiting for review', shortcut: 'G K' },
    { href: href({ name: 'search', q: '' }), label: 'Search', icon: <Search />, active: section === 'search', shortcut: '/' },
    { href: href({ name: 'prompts' }), label: 'Prompts', icon: <NotebookPen />, active: section === 'prompts', shortcut: 'G R' },
    { href: href({ name: 'graph' }), label: 'Graph', icon: <Network />, active: section === 'graph', shortcut: 'G G' },
    { href: href({ name: 'insights' }), label: 'Insights', icon: <BarChart3 />, active: section === 'insights', shortcut: 'G I' },
    { href: href({ name: 'export' }), label: 'Export Center', icon: <Download />, active: section === 'export', shortcut: 'G E' },
  ];
  const secondary = [
    { href: href({ name: 'connections' }), label: 'Connections', icon: <Plug />, active: section === 'connections', shortcut: 'G N' },
    { href: href({ name: 'settings' }), label: 'Settings', icon: <Settings />, active: section === 'settings', shortcut: 'G ,' },
  ];

  return (
    <AppShell
      className={collapsed ? 'is-collapsed' : undefined}
      sidebar={
        <Sidebar
          label="Workspace"
          collapsed={collapsed}
          header={
            <>
              <div className="ys-brand-row">
                <a href={href({ name: 'home' })} className="ys-brand" aria-label="YapShelf home">
                  <svg className="ys-brand__mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <rect x="3" y="5" width="4.5" height="15" rx="1" />
                    <rect x="9.75" y="3" width="4.5" height="17" rx="1" />
                    <path d="M17.2 6.2 21 7.3l-3.4 12.4-3.8-1.1z" />
                  </svg>
                  <span className="ys-brand__name">YapShelf</span>
                </a>
                <IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} icon={collapsed ? <PanelLeftOpen /> : <PanelLeftClose />} variant="ghost" size="sm" onClick={toggleSidebar} />
              </div>
              <button type="button" className="ys-search-launch" onClick={() => setPaletteOpen(true)} aria-label="Open command palette" aria-keyshortcuts="Control+K Meta+K">
                <Search aria-hidden="true" />
                <span>Search or jump to…</span>
                <Kbd>⌘K</Kbd>
              </button>
            </>
          }
          items={nav}
          secondaryItems={secondary}
        />
      }
    >
      <View route={route} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
    </AppShell>
  );
}

function sectionOf(route: Route): string {
  if (route.name === 'project') return 'projects';
  return route.name;
}

function View({ route }: { route: Route }): ReactNode {
  const library = useLibrary();
  if (library.status === 'loading') {
    return (
      <div className="ys-page">
        <Skeleton lines={6} label="Loading your library" />
      </div>
    );
  }
  if (library.status === 'error') {
    return (
      <div className="ys-page">
        <EmptyState
          title="Your library could not be opened"
          description={`${library.error ?? 'The browser refused to open the database.'} Your data has not been changed. Reload the page to try again.`}
          action={<Button onClick={() => location.reload()}>Reload</Button>}
        />
      </div>
    );
  }
  switch (route.name) {
    case 'home':
      return <HomeView />;
    case 'conversations':
      return <ConversationsView selectedId={route.id} messageId={route.messageId} tag={route.tag} folder={route.folder} />;
    case 'projects':
      return <ProjectsView />;
    case 'project':
      return <ProjectPage id={route.id} tab={route.tab} />;
    case 'knowledge':
      return <KnowledgeView selectedId={route.id} queue={route.queue ?? false} />;
    case 'search':
      return <SearchView query={route.q} />;
    case 'settings':
      return <SettingsView />;
    case 'prompts':
      return <PromptsView selectedId={route.id} />;
    case 'insights':
      return <InsightsView />;
    case 'graph':
      return <GraphView />;
    case 'context':
      return <ContextPage ids={route.ids} />;
    case 'export':
      return <ExportCenter ids={route.ids} projectId={route.project} />;
    case 'connections':
      return <ConnectionsView />;
    case 'notFound':
      return (
        <div className="ys-page">
          <EmptyState title="Nothing here" description="That address does not match a page in your workspace." action={<a href="#/">Go home</a>} />
        </div>
      );
  }
}
