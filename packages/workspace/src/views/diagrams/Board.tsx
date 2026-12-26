import { Excalidraw, exportToCanvas, getSceneVersion, MainMenu, serializeAsJSON } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { NonDeleted } from '@excalidraw/excalidraw/element/types';
import type { AppState, BinaryFiles, ExcalidrawImperativeAPI, ExcalidrawInitialDataState, ExcalidrawProps } from '@excalidraw/excalidraw/types';
import { openScene, SKETCH_LIMITS } from '@yapshelf/core/sketches';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { libraryHref } from '../../router';
import type { Drawing } from './useSaved';

export interface BoardHandle {
  /** The text of the diagram as it is now. */
  scene: () => string;
  exportPicture: () => void;
}

const THUMB_SIZE = 480;

type Elements = Parameters<NonNullable<ExcalidrawProps['onChange']>>[0];

/**
 * Reads what the board reported last, not the board: it empties itself when it leaves the page, and
 * what you drew just before that has to be saved after it.
 */
function drawingOf(elements: Elements, appState: AppState, files: BinaryFiles): Drawing {
  return {
    scene: () => serializeAsJSON(elements, appState, files, 'local'),
    picture: async () => {
      const shown = elements.filter((e) => !e.isDeleted) as NonDeleted<Elements[number]>[];
      if (!shown.length) return undefined;
      const canvas = await exportToCanvas({
        elements: shown,
        files,
        appState: { exportBackground: true, viewBackgroundColor: appState.viewBackgroundColor },
        maxWidthOrHeight: THUMB_SIZE,
        exportPadding: 16,
      });
      const picture = canvas.toDataURL('image/webp', 0.8);
      return picture.length <= SKETCH_LIMITS.thumb ? picture : undefined;
    },
  };
}

const sceneOf = (api: ExcalidrawImperativeAPI) => serializeAsJSON(api.getSceneElements(), api.getAppState(), api.getFiles(), 'local');

/** Excalidraw without the parts that need its servers: no account, no shared library, no pages of other sites. */
export function Board({
  scene,
  name,
  dark,
  onChange,
  onOpenLink,
  ref,
}: {
  scene: string;
  name: string;
  dark: boolean;
  /** Something was drawn. */
  onChange: (drawing: Drawing) => void;
  onOpenLink: (address: string) => void;
  ref?: Ref<BoardHandle>;
}) {
  const api = useRef<ExcalidrawImperativeAPI>(null);
  const seen = useRef<string>(undefined);
  const wrapper = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    const { elements, background, files } = openScene(scene);
    // The package checks and completes what it is given when it opens it.
    return { elements, files, appState: { viewBackgroundColor: background ?? '#ffffff' }, scrollToContent: true } as unknown as ExcalidrawInitialDataState;
  });
  useImperativeHandle(ref, () => ({
    scene: () => (api.current ? sceneOf(api.current) : scene),
    exportPicture: () => api.current?.updateScene({ appState: { name, openDialog: { name: 'imageExport' } } }),
  }));

  return (
    // The keys of the board are its own: “g d” draws, it does not leave the page.
    <div ref={wrapper} className="ys-diagram__board" onKeyDown={(e) => e.stopPropagation()}>
      <Excalidraw
        excalidrawAPI={(given) => {
          api.current = given;
        }}
        initialData={start}
        name={name}
        theme={dark ? 'dark' : 'light'}
        langCode="en"
        aiEnabled={false}
        validateEmbeddable={false}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false } }}
        onChange={(elements, appState, files) => {
          if (appState.isLoading) return;
          const now = `${getSceneVersion(elements)} ${appState.viewBackgroundColor} ${Object.keys(files).length}`;
          const first = seen.current === undefined;
          if (now === seen.current) return;
          seen.current = now;
          if (!first) return onChange(drawingOf(elements, appState, files));
          // The keys work at once, without a click on the board first.
          wrapper.current?.querySelector<HTMLElement>('.excalidraw')?.focus();
          // A drawing that is larger than the board is shown whole.
          if (elements.length) api.current?.scrollToContent(elements, { fitToContent: true });
        }}
        onLinkOpen={(element, event) => {
          const place = element.link && libraryHref(element.link);
          if (!place) return;
          event.preventDefault();
          onOpenLink(place);
        }}
      >
        <MainMenu>
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
