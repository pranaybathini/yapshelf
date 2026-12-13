import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { cx } from './cx';
import { focusableIn, trapTab } from './focus';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Element to focus when the dialog opens. Defaults to the first focusable element. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Close when the backdrop is clicked. Escape always closes. */
  dismissOnBackdrop?: boolean;
  className?: string;
}

/**
 * A modal dialog: focus moves in on open, Tab stays inside, Escape closes, and focus
 * returns to whatever had it before.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  initialFocus,
  dismissOnBackdrop = true,
  className,
}: DialogProps) {
  const titleId = useId();
  const descId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = panel.current;
    if (root) {
      const target = initialFocus?.current ?? focusableIn(root)[0] ?? root;
      target.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (!panel.current) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else {
        trapTab(e, panel.current);
      }
    };
    document.addEventListener('keydown', onKey, true);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
    // initialFocus is read once on open on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="ys-dialog-layer">
      <div className="ys-dialog-scrim" aria-hidden="true" onClick={dismissOnBackdrop ? onClose : undefined} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx('ys-dialog', `ys-dialog--${size}`, className)}
      >
        <h2 id={titleId} className="ys-dialog__title">
          {title}
        </h2>
        {description ? (
          <p id={descId} className="ys-dialog__description">
            {description}
          </p>
        ) : null}
        {children ? <div className="ys-dialog__body">{children}</div> : null}
        {footer ? <div className="ys-dialog__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  /** May return a promise; the dialog shows a busy state until it settles. */
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  /** Extra controls, e.g. a "keep knowledge" checkbox. */
  children?: ReactNode;
  /** When set, the user must type this exact text before confirming. */
  requireText?: string;
}

/** Asks before something that cannot be undone. Focus starts on Cancel for dangerous actions. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  // Mount the body only while open, so typed text and busy state start fresh every time.
  return props.open ? <ConfirmDialogOpen {...props} /> : null;
}

function ConfirmDialogOpen({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
  children,
  requireText,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const inputId = useId();

  const blocked = requireText !== undefined && typed.trim() !== requireText;
  const confirm = async () => {
    if (blocked) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={busy ? () => undefined : onCancel}
      title={title}
      description={message}
      size="sm"
      initialFocus={requireText === undefined && tone === 'danger' ? cancelRef : undefined}
      footer={
        <>
          <Button ref={cancelRef} variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={tone} onClick={confirm} busy={busy} disabled={blocked}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {requireText !== undefined ? (
        <div className="ys-field">
          <label htmlFor={inputId} className="ys-field__label">
            Type <strong>{requireText}</strong> to confirm
          </label>
          <input
            id={inputId}
            className="ys-input"
            value={typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void confirm();
            }}
          />
        </div>
      ) : null}
    </Dialog>
  );
}
