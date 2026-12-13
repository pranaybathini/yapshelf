export function EmptyState({ onImport }: { onImport: () => void }) {
  return (
    <div className="empty" data-testid="empty-state">
      <h1>Your AI conversations, in one place</h1>
      <p className="muted">Two ways to fill your library. Everything stays in this browser.</p>
      <div className="empty-grid">
        <div className="card">
          <h2>Save chats as you go</h2>
          <p className="muted">
            Open a conversation on ChatGPT or Claude, then click the YapShelf button in the toolbar, or press{' '}
            <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. To keep a decision, idea, question or note, select it,
            right-click and choose Save to YapShelf as.
          </p>
        </div>
        <div className="card">
          <h2>Import your whole history</h2>
          <ol className="muted">
            <li>
              ChatGPT: Settings, Data controls, Export data. Download the .zip from the email.
            </li>
            <li>
              Claude: Settings, Privacy, Export data. Download the .zip from the email.
            </li>
            <li>Choose the .zip here. You do not need to unzip it.</li>
          </ol>
          <button type="button" className="btn btn-primary" onClick={onImport}>
            Import export file
          </button>
        </div>
      </div>
    </div>
  );
}
