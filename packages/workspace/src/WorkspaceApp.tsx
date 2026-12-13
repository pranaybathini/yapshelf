import { AppShell, Button, EmptyState, isTypingTarget, Kbd, Sidebar, Skeleton, ToastProvider } from '@yapshelf/ui';
import { BookOpen, FolderKanban, Home, Library, Plug, Search, Settings } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { WorkspaceBackend } from './backend';
import { useLibrary, WorkspaceProvider } from './context';
import { href, navigate, useRoute, type Route } from './router';
import { useTheme, type ThemeChoice } from './theme';
import { ConnectionsView } from './views/Connections';
import { ConversationsView } from './views/Conversations';
import { HomeView } from './views/Home';
import { KnowledgeView } from './views/Knowledge';
import { ProjectPage } from './views/ProjectPage';
import { ProjectsView } from './views/Projects';
import { SearchView } from './views/Search';
import { SettingsView } from './views/Settings';
import './workspace.css';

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

function Shell() {
  const route = useRoute();
  const library = useLibrary();
  const [theme, setTheme] = useTheme();
  const review = useMemo(() => library.items.filter((i) => i.review === 'suggested').length, [library.items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !isTypingTarget(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey)) {
        e.preventDefault();
        if (route.name === 'search') document.getElementById('ys-search-input')?.focus();
        else navigate({ name: 'search', q: '' });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [route.name]);

  const section = sectionOf(route);
  const nav = [
    { href: href({ name: 'home' }), label: 'Home', icon: <Home />, active: section === 'home' },
    { href: href({ name: 'conversations' }), label: 'Conversations', icon: <BookOpen />, active: section === 'conversations' },
    { href: href({ name: 'projects' }), label: 'Projects', icon: <FolderKanban />, active: section === 'projects' },
    { href: href({ name: 'knowledge' }), label: 'Knowledge', icon: <Library />, active: section === 'knowledge', count: review, countLabel: 'waiting for review' },
    { href: href({ name: 'search', q: '' }), label: 'Search', icon: <Search />, active: section === 'search' },
    { href: href({ name: 'connections' }), label: 'Connections', icon: <Plug />, active: section === 'connections' },
    { href: href({ name: 'settings' }), label: 'Settings', icon: <Settings />, active: section === 'settings' },
  ];

  return (
    <AppShell
      sidebar={
        <Sidebar
          label="Workspace"
          header={
            <a href={href({ name: 'home' })} className="ys-brand">
              YapShelf
            </a>
          }
          items={nav}
          footer={
            <p className="ys-shortcut-hint">
              <Kbd>/</Kbd> or <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> to search
            </p>
          }
        />
      }
    >
      <View route={route} theme={theme} setTheme={setTheme} />
    </AppShell>
  );
}

function sectionOf(route: Route): string {
  if (route.name === 'project') return 'projects';
  return route.name;
}

function View({ route, theme, setTheme }: { route: Route; theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }): ReactNode {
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
      return <ConversationsView selectedId={route.id} messageId={route.messageId} />;
    case 'projects':
      return <ProjectsView />;
    case 'project':
      return <ProjectPage id={route.id} tab={route.tab} />;
    case 'knowledge':
      return <KnowledgeView selectedId={route.id} queue={route.queue ?? false} />;
    case 'search':
      return <SearchView query={route.q} />;
    case 'settings':
      return <SettingsView theme={theme} setTheme={setTheme} />;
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
