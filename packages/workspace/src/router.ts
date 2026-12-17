import { useSyncExternalStore } from 'react';

export const PROJECT_TABS = ['overview', 'conversations', 'knowledge', 'decisions', 'memory', 'context'] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

export const tools = ['Timeline','Compare','Branches','Collections','Duplicates'] as const;
export type Tool = typeof tools[number];
export type Route =
  | {name:'studio'; tool:Tool; chat?:string; message?:string; other?:string; id?:string}
  | { name: 'home' }
  | { name: 'conversations'; id?: string; messageId?: string; tag?: string; folder?: string }
  | { name: 'projects' }
  | { name: 'project'; id: string; tab: ProjectTab }
  | { name: 'knowledge'; id?: string; queue?: boolean }
  | { name: 'search'; q: string }
  | { name: 'prompts'; id?: string }
  | { name: 'insights' }
  | { name: 'graph'; node?: string }
  | { name: 'export'; ids?: string[]; project?: string }
  | { name: 'context'; ids: string[] }
  | { name: 'settings' }
  | { name: 'connections' }
  | { name: 'notFound' };

const enc = encodeURIComponent;

function dec(part: string | undefined): string | undefined {
  if (part === undefined || part === '') return undefined;
  try {
    return decodeURIComponent(part);
  } catch {
    return undefined;
  }
}

/** Parses `#/section/id?query` into a route. Unknown paths become notFound, never an error. */
export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const [path = '', query = ''] = raw.split('?', 2);
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean);
  const [section, id, sub] = parts;
  switch (section) {
    case undefined:
      return { name: 'home' };
    case 'conversations':
      return { name: 'conversations', id: dec(id), messageId: params.get('m') ?? undefined, tag: params.get('tag') ?? undefined, folder: params.get('folder') ?? undefined };
    case 'projects': {
      const projectId = dec(id);
      if (!projectId) return { name: 'projects' };
      const tab = (PROJECT_TABS as readonly string[]).includes(sub ?? '') ? (sub as ProjectTab) : 'overview';
      return { name: 'project', id: projectId, tab };
    }
    case 'knowledge':
      if (id === 'review') return { name: 'knowledge', queue: true, id: dec(sub) };
      return { name: 'knowledge', id: dec(id) };
    case 'search':
      return { name: 'search', q: params.get('q') ?? '' };
    case 'context':
      return { name: 'context', ids: (params.get('c') ?? '').split(',').map(dec).filter((x): x is string => !!x) };
    case 'export': {
      const ids = (params.get('c') ?? '').split(',').map(dec).filter((x): x is string => !!x);
      return { name: 'export', ids: ids.length ? ids : undefined, project: params.get('p') ?? undefined };
    }
    case 'prompts':
      return { name: 'prompts', id: dec(id) };
    case 'studio':
      return {name:'studio',tool:tools.find(t=>t.toLowerCase()===id)??'Timeline', chat:params.get('chat')??undefined,message:params.get('message')??undefined,other:params.get('other')??undefined,id:params.get('id')??undefined};
    case 'insights':
      return { name: 'insights' };
    case 'graph':
      return { name: 'graph', node: dec(id) };
    case 'settings':
      return { name: 'settings' };
    case 'connections':
      return { name: 'connections' };
    default:
      return { name: 'notFound' };
  }
}

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'conversations': {
      const q = new URLSearchParams();
      if (route.messageId) q.set('m', route.messageId);
      if (route.tag) q.set('tag', route.tag);
      if (route.folder) q.set('folder', route.folder);
      const query = q.toString();
      return `#/conversations${route.id ? `/${enc(route.id)}` : ''}${query ? `?${query}` : ''}`;
    }
    case 'projects':
      return '#/projects';
    case 'project':
      return `#/projects/${enc(route.id)}${route.tab === 'overview' ? '' : `/${route.tab}`}`;
    case 'knowledge':
      return route.queue ? `#/knowledge/review${route.id ? `/${enc(route.id)}` : ''}` : `#/knowledge${route.id ? `/${enc(route.id)}` : ''}`;
    case 'search':
      return `#/search${route.q ? `?q=${enc(route.q)}` : ''}`;
    case 'context':
      return `#/context?c=${route.ids.map(enc).join(',')}`;
    case 'export': {
      const q = [route.ids?.length ? `c=${route.ids.map(enc).join(',')}` : '', route.project ? `p=${enc(route.project)}` : ''].filter(Boolean).join('&');
      return `#/export${q ? `?${q}` : ''}`;
    }
    case 'prompts':
      return `#/prompts${route.id ? `/${enc(route.id)}` : ''}`;
    case 'studio': {
      const q=new URLSearchParams();
      for(const k of ['id','chat','message','other'] as const)if(route[k])q.set(k,route[k]);
      return '#/studio/'+route.tool.toLowerCase()+(q.size?'?'+q:'');
    }
    case 'insights':
      return '#/insights';
    case 'graph':
      return route.node ? `#/graph/${enc(route.node)}` : '#/graph';
    case 'settings':
      return '#/settings';
    case 'connections':
      return '#/connections';
    case 'notFound':
      return '#/';
  }
}

export function navigate(route: Route, opts: { replace?: boolean } = {}): void {
  const target = href(route);
  if (opts.replace) {
    history.replaceState(null, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else if (location.hash !== target) {
    location.hash = target;
  }
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

const getHash = () => location.hash;

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, () => '');
  return parseHash(hash);
}
