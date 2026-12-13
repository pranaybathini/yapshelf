type Status = 'available' | 'development' | 'planned';

const LABELS: Record<Status, string> = {
  available: 'Available',
  development: 'In development',
  planned: 'Planned',
};

export const PRODUCT_STATUS: { feature: string; status: Status; note: string }[] = [
  { feature: 'Save the open ChatGPT or Claude conversation', status: 'available', note: 'Extension, installed from source' },
  { feature: 'Import official ChatGPT and Claude exports', status: 'available', note: '.zip or conversations.json' },
  { feature: 'Full-text search and Markdown export', status: 'available', note: 'One chat, or everything as a .zip' },
  { feature: 'Projects, highlights, decisions and knowledge', status: 'development', note: 'Version 0.2.0' },
  { feature: 'Web workspace with demo data and file import', status: 'development', note: 'Runs in this browser only' },
  { feature: 'Local MCP server (stdio)', status: 'development', note: 'Reads a folder you choose' },
  { feature: 'Gemini capture', status: 'planned', note: 'Not supported yet' },
  { feature: 'Optional sync between devices', status: 'planned', note: 'On the roadmap; not built' },
  { feature: 'Chrome Web Store listing', status: 'planned', note: 'Coming soon' },
];

/** An honest list of what exists, what is being built and what is only planned. */
export function StatusTable() {
  return (
    <div className="table-wrap">
      <table className="status-table">
        <caption className="visually-hidden">What YapShelf can do today</caption>
        <thead>
          <tr>
            <th scope="col">Feature</th>
            <th scope="col">Status</th>
            <th scope="col">Notes</th>
          </tr>
        </thead>
        <tbody>
          {PRODUCT_STATUS.map((row) => (
            <tr key={row.feature}>
              <th scope="row">{row.feature}</th>
              <td>
                <span className={`status status--${row.status}`}>{LABELS[row.status]}</span>
              </td>
              <td>{row.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
