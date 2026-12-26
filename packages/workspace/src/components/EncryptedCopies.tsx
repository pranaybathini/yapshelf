import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Input, Panel, Select } from '@yapshelf/ui';
import { Download, FileLock2, FolderSync } from 'lucide-react';
import { mergeBackup } from '@yapshelf/core/restore';
import { portableBackup, sealBackup } from '@yapshelf/core/sealed';
import { useBackend, useLibrary } from '../context';
import { noteBackup } from '../data/actions';
import { formatTime, plural } from '../format';
import { pairPicker, pairSession, readSealed, type PairMode } from '../sync/paired';
import { ChoiceGroup } from './ChoiceGroup';

function useSession() {
  const backend = useBackend();
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState('');
  const cleanup = useRef<() => void>(() => {});
  useEffect(() => () => cleanup.current(), []);
  const stop = () => {
    cleanup.current();
    setActive(false);
    setStatus('Stopped. The files stay in the folder.');
  };
  const start = async (mode: PairMode, password: string) => {
    const folder = await pairPicker();
    if (!folder) throw new Error('Folder access is unavailable.');
    const session = pairSession(backend.repo, folder, mode, password);
    let cancelled = false;
    setActive(true);
    setStatus('Making the first copy…');
    const tick = async () => {
      try {
        const message = await session.run();
        if (message && !cancelled) {
          noteBackup(Date.now(), backend);
          setStatus(`${message} Folder “${folder.name}”, ${formatTime(Date.now())}.`);
        }
      } catch (error) {
        if (cancelled) return;
        stop();
        setStatus(error instanceof Error ? error.message : 'Could not update this folder.');
      }
    };
    const interval = setInterval(() => void tick(), 60000);
    cleanup.current = () => {
      cancelled = true;
      clearInterval(interval);
      session.stop();
      cleanup.current = () => {};
    };
    await tick();
  };
  return { active, status, start, stop };
}
const PairContext = createContext<ReturnType<typeof useSession> | null>(null);
export const usePair = () => useContext(PairContext)!;
export function PairProvider({ children }: { children: ReactNode }) {
  const value = useSession();
  return <PairContext.Provider value={value}>{children}</PairContext.Provider>;
}

const MIN_PASSPHRASE = 12;

export function EncryptedCopies() {
  const backend = useBackend();
  const library = useLibrary();
  const pair = usePair();
  const [password, setPassword] = useState('');
  const [project, setProject] = useState('');
  const [mode, setMode] = useState<PairMode>('daily');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const disabled = busy || password.trim().length < MIN_PASSPHRASE;
  async function perform(action: () => Promise<string>) {
    setBusy(true);
    setMessage('');
    try {
      setMessage(await action());
      setPassword('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'That file could not be read or written.');
    } finally {
      setBusy(false);
    }
  }
  const download = async () => {
    const data = await sealBackup(await portableBackup(backend.repo, project || undefined), password);
    backend.download(data, project ? 'project.ysafe' : 'library.ysafe', 'application/octet-stream');
    if (!project) noteBackup(Date.now(), backend);
    return 'The encrypted file is in your downloads.';
  };
  const open = async (file: File) => {
    const { added, updated, review } = await mergeBackup(backend.repo, await readSealed(file, password));
    const differ = review ? ` ${plural(review, 'chat')} to compare in Library → Recovery.` : '';
    return `Opened. ${plural(added, 'new chat')}, ${updated} updated.${differ}`;
  };
  return (
    <Panel title="Encrypted copies">
      <div className="ys-stack-lg">
        <div className="ys-stack">
          <p>Lock a copy with a passphrase so nobody can read the file without it.</p>
          <Input
            label="Passphrase"
            hint={`At least ${MIN_PASSPHRASE} characters. Write it down somewhere safe: nobody can recover it for you.`}
            type="password"
            autoComplete="new-password"
            value={password}
            disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <section className="ys-stack" aria-labelledby="ys-one-file">
          <h3 id="ys-one-file" className="ys-settings__subhead">
            One file
          </h3>
          <Select
            label="What to put in it"
            hint={
              project
                ? 'Only the project’s name, description and memory. Its chats, notes and history stay with you.'
                : 'Everything except your pictures.'
            }
            value={project}
            onChange={(e) => setProject(e.target.value)}
            options={[{ value: '', label: 'My whole library' }, ...library.projects.map((p) => ({ value: p.id, label: `Only the brief of ${p.name}` }))]}
          />
          <div className="ys-button-row">
            <Button icon={<Download />} disabled={disabled} onClick={() => void perform(download)}>
              Download encrypted file
            </Button>
            <Button icon={<FileLock2 />} disabled={disabled || pair.active} onClick={() => input.current?.click()}>
              Open an encrypted file…
            </Button>
            <input
              type="file"
              hidden
              ref={input}
              accept=".ysafe"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void perform(() => open(file));
              }}
            />
          </div>
          <p className="ys-small ys-muted">Opening a file adds what is in it to your library. Nothing you have is deleted.</p>
          {message && <p role="status">{message}</p>}
        </section>

        {'showDirectoryPicker' in window && (
          <section className="ys-stack" aria-labelledby="ys-kept-folder">
            <h3 id="ys-kept-folder" className="ys-settings__subhead">
              A folder, kept up to date
            </h3>
            <ChoiceGroup<'daily' | 'shared'>
              legend="What it is for"
              variant="cards"
              disabled={pair.active}
              value={mode === 'daily' ? 'daily' : 'shared'}
              onChange={(v) => setMode(v === 'daily' ? 'daily' : 'A')}
              options={[
                { value: 'daily', label: 'A backup every day', hint: 'One new file a day. Older ones stay.' },
                { value: 'shared', label: 'Share with another computer', hint: 'Both add their changes, about once a minute.' },
              ]}
            />
            {mode !== 'daily' && (
              <>
                <ChoiceGroup<'A' | 'B'>
                  legend="This computer is"
                  description="Pick the other one on the other computer, with the same folder and passphrase."
                  disabled={pair.active}
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'A', label: 'The first one' },
                    { value: 'B', label: 'The second one' },
                  ]}
                />
                <p className="ys-small ys-muted">
                  Use a folder that a service such as iCloud Drive, Dropbox or Google Drive copies between them. Something you delete on one
                  computer can come back from the other.
                </p>
              </>
            )}
            <p className="ys-small ys-muted">Works while YapShelf is open in this tab. Start it again after you close it. Use an empty folder, not your backup folder.</p>
            <div>
              {pair.active ? (
                <Button onClick={pair.stop}>Stop</Button>
              ) : (
                <Button
                  icon={<FolderSync />}
                  disabled={disabled}
                  onClick={() =>
                    void perform(async () => {
                      await pair.start(mode, password);
                      return '';
                    })
                  }
                >
                  Choose a folder and start
                </Button>
              )}
            </div>
            {pair.status && <p role="status">{pair.status}</p>}
          </section>
        )}

        <p className="ys-small ys-muted">Only these files are locked. The library in this browser and the backup folder can be read without the passphrase.</p>
      </div>
    </Panel>
  );
}
