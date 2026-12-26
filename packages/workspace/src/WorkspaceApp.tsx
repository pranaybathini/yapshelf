import { PairProvider } from './components/EncryptedCopies';
import { ProjectDot } from './components/common';
import { Studio } from './views/Studio';
import './studio.css';
import { AppShell, Button, EmptyState, IconButton, isTypingTarget, Kbd, Sidebar, Skeleton, ToastProvider } from '@yapshelf/ui';
import { NotebookText, PenTool, SquarePen, PanelsTopLeft, BarChart3, BookOpen, Network, NotebookPen, Download, FolderKanban, Highlighter, Home, Palette, PanelLeftClose, PanelLeftOpen, Plug, Search, Settings } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import type { WorkspaceBackend } from './backend';
import { useLibrary, WorkspaceProvider } from './context';
import { useMoveLegacyFavorites } from './data/kept';
import { tools as studioTools, href, navigate, useRoute, type Route } from './router';
import { useScrollMemory } from './scroll-memory';
import { themeIcons } from './theme-icons';
import { THEMES, THEME_LABELS, useAppearance, type ThemeChoice } from './theme';
import { ConnectionsView } from './views/Connections';
import { ConversationsView } from './views/Conversations';
import { ExportCenter } from './views/ExportCenter';
import { HomeView } from './views/Home';
import { GraphView } from './views/Graph';
import { InsightsView } from './views/Insights';
import { ContextPage } from './views/ContextPage';
import { PromptsView } from './views/Prompts';
import { Tour } from './components/Tour';
import { startTour, tourSeen, useTourRunning } from './data/tour';
import { KnowledgeView } from './views/Knowledge';
import { NotesView } from './views/notes/Notes';
import { DiagramsView } from './views/diagrams/Diagrams';
import { ProjectPage } from './views/ProjectPage';
import { ProjectsView } from './views/Projects';
import { SearchView } from './views/Search';
import { HelpLinks } from './components/HelpLinks';
import { SettingsView } from './views/Settings';
import './workspace.css';
import './editorial.css';
import './shelf.css';
import './desk.css';
import './prompts.css';
import { BriefProvider, BriefTray } from './components/PassageBrief';

export interface WorkspaceAppProps {
  backend: WorkspaceBackend;
}

/** The whole local-first workspace. Everything it shows comes from `backend.repo`. */
export function WorkspaceApp({ backend }: WorkspaceAppProps) {
  return (
    <div className="ys-root ys-workspace">
      <ToastProvider>
        <WorkspaceProvider backend={backend}>
          <PairProvider><BriefProvider><Shell /></BriefProvider></PairProvider>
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
  t: {name:'studio',tool:'Timeline'},
  e: { name: 'export' },
  o: { name: 'notes' },
  d: { name: 'diagrams' },
  n: { name: 'connections' },
  ',': { name: 'settings' },
};
const CHORD_WINDOW_MS = 1200;

/** True while the viewport is phone-sized (the navigation becomes a top bar and a sheet). */
const PHONE_QUERY = '(max-width: 860px)';
function usePhone(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(PHONE_QUERY);
      mq.addEventListener('change', notify);
      return () => mq.removeEventListener('change', notify);
    },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

function ThemeIcon({ theme }: { theme: ThemeChoice }) {
  const Icon = themeIcons[theme];
  return <Icon aria-hidden="true" />;
}

function Shell() {
  useMoveLegacyFavorites();
  const route = useRoute();
  const content = useScrollMemory(route);
  const library = useLibrary();
  const [appearance, setAppearance] = useAppearance();
  const reading = route.name === 'conversations' && Boolean(route.id);
  const phone = usePhone();
  const hidden = !phone && appearance.sidebarCollapsed;
  const collapsed = !phone && (hidden || (reading && !appearance.readerSidebarExpanded));
  // The phone menu is open for the page it was opened on, and closes by itself when you go anywhere.
  const routeKey = JSON.stringify(route);
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === routeKey;
  const review = useMemo(() => library.items.filter((i) => i.review === 'suggested').length, [library.items]);

  // A walk through the app the first time it is opened, unless a certain page was asked for.
  const touring = useTourRunning();
  const newcomer = library.status === 'ready' && route.name === 'home' && !tourSeen();
  useEffect(() => {
    if (newcomer) startTour();
  }, [newcomer]);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const toggleSidebar = useCallback(() => {
    if (phone) {
      setMenuOpenOn(menuOpen ? null : routeKey);
      return;
    }
    setAppearance(reading
      ? { sidebarCollapsed: !collapsed, readerSidebarExpanded: collapsed }
      : { sidebarCollapsed: !collapsed });
  }, [reading, collapsed, phone, menuOpen, routeKey, setAppearance]);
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
      } else if (e.key === '/' && !isTypingTarget(e.target) && !mod && !e.altKey && !document.querySelector('[role="dialog"]')) {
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
      go('Library', { name: 'conversations' }, <BookOpen />, 'G C'),
      go('Projects', { name: 'projects' }, <FolderKanban />, 'G P'),
      go('Notes', { name: 'notes' }, <NotebookText />, 'G O'),
      go('New note', { name: 'notes', id: 'new' }, <SquarePen />),
      go('Diagrams', { name: 'diagrams' }, <PenTool />, 'G D'),
      go('Knowledge', { name: 'knowledge' }, <Highlighter />, 'G K'),
      go('Search', { name: 'search', q: '' }, <Search />, '/'),
      go('Graph', { name: 'graph' }, <Network />, 'G G'),
      go('Prompts', { name: 'prompts' }, <NotebookPen />, 'G R'),
      ...studioTools.map(tool => go(tool, {name:'studio', tool}, <PanelsTopLeft />, tool === 'Timeline' ? 'G T' : undefined)),
      go('Insights', { name: 'insights' }, <BarChart3 />, 'G I'),
      go('Export', { name: 'export' }, <Download />, 'G E'),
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
  const link = (name: Route['name'], r: Route, label: string, icon: ReactNode, shortcut: string, extra: object = {}) => ({
    href: href(r),
    label,
    icon,
    active: section === name,
    shortcut,
    ...extra,
  });
  // Grouped by what you are doing, not by what the app is made of. Search is the launcher above.
  const groups = [
    {
      items: [
        link('home', { name: 'home' }, 'Home', <Home />, 'G H'),
        link('conversations', { name: 'conversations' }, 'Library', <BookOpen />, 'G C'),
        link('projects', { name: 'projects' }, 'Projects', <FolderKanban />, 'G P'),
        link('notes', { name: 'notes' }, 'Notes', <NotebookText />, 'G O'),
      ],
    },
    {
      label: 'Explore',
      items: [
        link('knowledge', { name: 'knowledge' }, 'Knowledge', <Highlighter />, 'G K', { count: review, countLabel: 'waiting for review' }),
        link('graph', { name: 'graph' }, 'Graph', <Network />, 'G G'),
        link('insights', { name: 'insights' }, 'Insights', <BarChart3 />, 'G I'),
      ],
    },
    {
      label: 'Tools',
      items: [
        link('prompts', { name: 'prompts' }, 'Prompts', <NotebookPen />, 'G R'),
        link('studio',{name:'studio',tool:'Timeline'},'Studio',<PanelsTopLeft />,'G T'),
        link('diagrams', { name: 'diagrams' }, 'Diagrams', <PenTool />, 'G D'),
        link('export', { name: 'export' }, 'Export', <Download />, 'G E'),
      ],
    },
  ];
  const recentProjects = library.projects.filter(p => !p.archivedAt).slice(0, 3);
  const secondary = [
    { href: href({ name: 'connections' }), label: 'Connections', icon: <Plug />, active: section === 'connections', shortcut: 'G N' },
    { href: href({ name: 'settings' }), label: 'Settings', icon: <Settings />, active: section === 'settings', shortcut: 'G ,' },
  ];

  const brand = (
    <a href={href({ name: 'home' })} className="ys-brand" aria-label="YapShelf home">
      <svg className="ys-brand__mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect x="3" y="5" width="4.5" height="15" rx="1" />
        <rect x="9.75" y="3" width="4.5" height="17" rx="1" />
        <path d="M17.2 6.2 21 7.3l-3.4 12.4-3.8-1.1z" />
      </svg>
      <span className="ys-brand__name">YapShelf</span>
    </a>
  );
  const tools = (
    <div className="ys-top-tools">
      <div className="ys-theme-options" role="group" aria-label="Appearance">
        {THEMES.map(theme=><button key={theme} type="button" aria-pressed={theme===appearance.theme} aria-label={THEME_LABELS[theme]+' theme'} title={THEME_LABELS[theme]} onClick={()=>setAppearance({theme})}><ThemeIcon theme={theme}/></button>)}
      </div>
      {/* Phones have no room for five buttons: one button steps through the themes. */}
      <button type="button" className="ys-theme-cycle" aria-label={'Change theme, now ' + THEME_LABELS[appearance.theme]} title={'Theme: ' + THEME_LABELS[appearance.theme]} onClick={()=>setAppearance({theme:THEMES[(THEMES.indexOf(appearance.theme)+1)%THEMES.length]!})}>
        <ThemeIcon theme={appearance.theme} />
      </button>
      <BriefTray />
    </div>
  );
  const launcher = (
    <button type="button" className="ys-search-launch" onClick={() => { setMenuOpenOn(null); setPaletteOpen(true); }} aria-keyshortcuts="Control+K Meta+K">
      <Search aria-hidden="true" />
      <span>Search everything</span>
      <Kbd>⌘K</Kbd>
    </button>
  );
  const currentPage = [...groups.flatMap((group) => group.items), ...secondary].find((item) => item.active)?.label
    ?? (route.name === 'search' ? 'Search' : 'Context');

  return (
    <AppShell
      className={hidden ? 'is-hidden-sidebar' : collapsed ? 'is-collapsed' : undefined}
      sidebar={
        <Sidebar
          label="Workspace"
          collapsed={collapsed}
          menu={{ open: menuOpen, onToggle: () => setMenuOpenOn(menuOpen ? null : routeKey) }}
          header={
            <>
              <div className="ys-brand-row">
                {brand}
                <IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} icon={collapsed ? <PanelLeftOpen /> : <PanelLeftClose />} variant="ghost" size="sm" onClick={toggleSidebar} />
              </div>
              {phone ? tools : launcher}
            </>
          }
          items={[]}
          groups={groups}
          secondaryItems={secondary}
          footer={collapsed ? undefined : <HelpLinks />}
        >
          {phone && launcher}
          {!phone && !collapsed && recentProjects.length > 0 && (
            <div className="ys-project-jumps">
              <p className="ys-sidebar__group-label">Recent projects</p>
              {recentProjects.map(p => (
                <a key={p.id} href={href({ name: 'project', id: p.id, tab: 'overview' })} aria-label={`Open project ${p.name}`}>
                  <ProjectDot color={p.color} /><span>{p.name}</span>
                </a>
              ))}
            </div>
          )}
        </Sidebar>
      }
    >
      {!phone && (
        <header className="ys-desk-bar">
          <div className="ys-page-identity">
            {hidden && <IconButton size="sm" label="Show sidebar" icon={<PanelLeftOpen />} onClick={toggleSidebar} />}
            {!hidden && collapsed && <IconButton size="sm" label="Hide sidebar" icon={<PanelLeftClose />} onClick={() => setAppearance({ sidebarCollapsed: true })} />}
            {hidden ? brand : <><span className="ys-location">Workspace</span><span className="ys-location" aria-hidden="true">/</span><strong>{currentPage}</strong></>}
          </div>
          {tools}
        </header>
      )}
      <div className="ys-desk-content" ref={content}><View route={route} /></div>
      <nav className="ys-dock" aria-label="Quick access"
        onPointerMove={(event) => {
          if (event.pointerType === 'touch') return;
          const dock = event.currentTarget;
          const items = dock.querySelectorAll('a');
          const first = items[0]?.getBoundingClientRect();
          if (!first?.width) return;
          const position = (event.clientX - first.left) / first.width - 0.5;
          for (const [index, item] of items.entries()) {
            const weight = Math.max(0, 1 - Math.abs(position - index) / 2);
            item.style.setProperty('--lift', String(weight * weight));
          }
        }}
        onPointerLeave={(event) => {
          for (const item of event.currentTarget.querySelectorAll('a')) item.style.removeProperty('--lift');
        }}
      >
        {[
          link('home', { name: 'home' }, 'Home', <Home />, 'G H'),
          link('conversations', { name: 'conversations' }, 'Library', <BookOpen />, 'G C'),
          link('notes', { name: 'notes' }, 'Notes', <NotebookText />, 'G O'),
          link('search', { name: 'search', q: '' }, 'Search', <Search />, '/'),
          link('graph', { name: 'graph' }, 'Graph', <Network />, 'G G'),
          link('prompts', { name: 'prompts' }, 'Prompts', <NotebookPen />, 'G R'),
          link('studio', { name: 'studio', tool: 'Timeline' }, 'Studio', <PanelsTopLeft />, 'G T'),
          link('settings', { name: 'settings' }, 'Settings', <Settings />, 'G ,'),
        ].map((item) => (
          <a key={item.href} href={item.href} aria-label={`Go to ${item.label}`} aria-current={item.active ? 'page' : undefined} aria-keyshortcuts={item.shortcut}>
            <span className="ys-dock-icon">{item.icon}</span><span className="ys-dock-label" aria-hidden="true">{item.label}</span>
          </a>
        ))}
      </nav>
      {touring && <Tour />}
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
    case 'studio':
      return <Studio key={href(route)} route={route}/>;
    case 'home':
      return <HomeView />;
    case 'conversations':
      return <ConversationsView selectedId={route.id} messageId={route.messageId} tag={route.tag} folder={route.folder} />;
    case 'projects':
      return <ProjectsView />;
    case 'project':
      return <ProjectPage id={route.id} tab={route.tab} />;
    case 'notes':
      return <NotesView selectedId={route.id} chat={route.chat} />;
    case 'diagrams':
      return <DiagramsView selectedId={route.id} />;
    case 'knowledge':
      return <KnowledgeView selectedId={route.id} queue={route.queue ?? false} />;
    case 'search':
      return <SearchView query={route.q} />;
    case 'settings':
      return <SettingsView />;
    case 'prompts':
      return <PromptsView selectedId={route.id} />;
    case 'insights':
      return <InsightsView tab={route.tab} word={route.word} />;
    case 'graph':
      return <GraphView key={route.node} initialNode={route.node} />;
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
