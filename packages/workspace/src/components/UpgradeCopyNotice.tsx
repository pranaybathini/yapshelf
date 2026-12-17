import { Button } from '@yapshelf/ui';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBackend } from '../context';
import { BACKUP_FILE_NAME } from '@yapshelf/core/import/files';
import { formatDateTime } from '../format';

type Copy = { createdAt: number; fromVersion: number; conversations: number; json: string };

/**
 * Shown on Home after YapShelf upgraded its storage. The upgrade cannot be undone, so the library
 * as it was before is offered as a backup file; going back to an older build means importing it.
 */
export function UpgradeCopyNotice() {
  const backend = useBackend();
  const [copy, setCopy] = useState<Copy | null>(null);
  useEffect(() => {
    let alive = true;
    void backend.getSafetyCopy?.().then((c) => alive && setCopy(c), () => undefined);
    return () => {
      alive = false;
    };
  }, [backend]);
  if (!copy) return null;
  const discard = () => void backend.discardSafetyCopy?.().then(() => setCopy(null), () => undefined);
  return (
    <section className="ys-reminder" aria-label="Copy from before the upgrade">
      <ShieldCheck aria-hidden="true" />
      <div className="ys-reminder__text">
        <strong>YapShelf upgraded how it stores your library.</strong>
        <span>
          This cannot be undone, so a copy of {copy.conversations} {copy.conversations === 1 ? 'conversation' : 'conversations'} as they were on {formatDateTime(copy.createdAt)} was set aside on this device. Download it if you
          might go back to an older version.
        </span>
      </div>
      <div className="ys-reminder__actions">
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            backend.download(copy.json, BACKUP_FILE_NAME.replace('.json', `-before-upgrade-${new Date(copy.createdAt).toISOString().slice(0, 10)}.json`), 'application/json');
            discard();
          }}
        >
          Download the copy
        </Button>
        <Button size="sm" variant="ghost" onClick={discard}>
          I do not need it
        </Button>
      </div>
    </section>
  );
}
