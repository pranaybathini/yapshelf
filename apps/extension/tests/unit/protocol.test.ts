import { classifySender, parseRequest, pageRequestSchema } from '../../src/core/protocol';

const RUNTIME = 'abcdefghijklmnopabcdefghijklmnop';
const ORIGIN = `chrome-extension://${RUNTIME}/`;
const pageSender = { id: RUNTIME, url: `${ORIGIN}popup.html` };
const contentSender = { id: RUNTIME, url: 'https://claude.ai/chat/3c3c3c3c-4b5a-4968-8778-695a4b3c2d1e', frameId: 0, tab: { id: 7 } };
const PROJECT = '0e2b9c7e-1111-4222-8333-944444444444';

const target = { index: 1, role: 'assistant', text: 'Add an index', quote: 'Add an index' };

describe('who may send what', () => {
  it('recognises extension pages and content scripts on supported sites only', () => {
    expect(classifySender(pageSender, RUNTIME, ORIGIN)).toBe('extension-page');
    expect(classifySender({ ...pageSender, tab: { id: 3 } }, RUNTIME, ORIGIN)).toBe('extension-page');
    expect(classifySender(contentSender, RUNTIME, ORIGIN)).toBe('content-script');
    expect(classifySender({ ...contentSender, url: 'https://chatgpt.com/c/abc' }, RUNTIME, ORIGIN)).toBe('content-script');
  });

  it('refuses other extensions, other sites, frames and senders without a tab', () => {
    expect(classifySender({ ...pageSender, id: 'someone-else' }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ ...contentSender, url: 'https://example.com/' }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ ...contentSender, url: 'http://claude.ai/chat/x' }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ ...contentSender, url: 'https://claude.ai.evil.com/' }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ ...contentSender, frameId: 2 }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ ...contentSender, tab: undefined }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ id: RUNTIME }, RUNTIME, ORIGIN)).toBeNull();
    expect(classifySender({ ...contentSender, url: 'not a url' }, RUNTIME, ORIGIN)).toBeNull();
  });

  it('lets a content script save a highlight from its own tab, and nothing else', () => {
    const highlight = { type: 'ys:highlight-from-page', highlightType: 'decision', target };
    expect(parseRequest(highlight, contentSender, RUNTIME, ORIGIN)).toEqual({ kind: 'content-script', tabId: 7, request: highlight });
    expect(parseRequest({ type: 'ys:project-delete', projectId: PROJECT, keepKnowledge: false }, contentSender, RUNTIME, ORIGIN)).toBeNull();
    expect(parseRequest({ type: 'tk:save-tab', tabId: 1 }, contentSender, RUNTIME, ORIGIN)).toBeNull();
    // Extension pages cannot use the content-only request either.
    expect(parseRequest(highlight, pageSender, RUNTIME, ORIGIN)).toBeNull();
  });

  it('validates every page request', () => {
    expect(parseRequest({ type: 'ys:projects-list' }, pageSender, RUNTIME, ORIGIN)).not.toBeNull();
    expect(parseRequest({ type: 'ys:project-create', name: '  Launch  ' }, pageSender, RUNTIME, ORIGIN)?.request).toEqual({
      type: 'ys:project-create',
      name: 'Launch',
    });
    const bad = [
      { type: 'ys:project-create', name: '   ' },
      { type: 'ys:project-create', name: 'x'.repeat(121) },
      { type: 'ys:project-delete', projectId: PROJECT },
      { type: 'ys:project-assign', projectId: PROJECT, conversationIds: [] },
      { type: 'ys:project-rename', projectId: '../../etc', name: 'x' },
      { type: 'ys:highlight-create', conversationId: 'claude:x', messageId: 'm1', highlightType: 'task' },
      { type: 'ys:item-update', itemId: PROJECT, patch: {} },
      { type: 'ys:item-update', itemId: PROJECT, patch: { origin: 'user' } },
      { type: 'ys:item-update', itemId: PROJECT, patch: { review: 'approved' } },
      { type: 'ys:memory-set', projectId: PROJECT, content: 'x'.repeat(100_001) },
      { type: 'tk:save-tab', tabId: -1 },
      { type: 'ys:unknown' },
      'ys:projects-list',
      null,
    ];
    for (const message of bad) expect(parseRequest(message, pageSender, RUNTIME, ORIGIN), JSON.stringify(message)?.slice(0, 80)).toBeNull();
  });

  it('accepts item patches that detach a project or clear a comment', () => {
    const r = pageRequestSchema.safeParse({ type: 'ys:item-update', itemId: PROJECT, patch: { projectId: null, comment: '' } });
    expect(r.success).toBe(true);
  });

  it('bounds what a page target may carry', () => {
    const tooLong = { type: 'ys:highlight-from-page', highlightType: 'idea', target: { ...target, text: 'x'.repeat(4_001) } };
    expect(parseRequest(tooLong, contentSender, RUNTIME, ORIGIN)).toBeNull();
    const badRole = { type: 'ys:highlight-from-page', highlightType: 'idea', target: { ...target, role: 'system' } };
    expect(parseRequest(badRole, contentSender, RUNTIME, ORIGIN)).toBeNull();
  });
});

it('restricts launcher requests to supported top frame content scripts',()=>{
 const request={type:'ys:prompt-menu'};
 expect(parseRequest(request,contentSender,RUNTIME,ORIGIN)?.kind).toBe('launcher');
 for(const sender of [pageSender,{...contentSender,frameId:1},{...contentSender,url:'https://example.org/'}]){
   expect(parseRequest(request,sender,RUNTIME,ORIGIN)).toBeNull();
 }
 expect(parseRequest({...request,tabId:20},contentSender,RUNTIME,ORIGIN)).toBeNull();
});
