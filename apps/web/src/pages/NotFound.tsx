import { Layout } from '../components/Layout';

export default function NotFound() {
  return (
    <Layout>
      <div className="container narrow not-found">
        <p className="eyebrow">404</p>
        <h1>This page is not on the shelf</h1>
        <p className="lede">The address may be mistyped, or the page may have moved.</p>
        <ul className="plain-list">
          <li>
            <a href="/">Go to the home page</a>
          </li>
          <li>
            <a href="/docs/">Browse the documentation</a>
          </li>
          <li>
            <a href="/app/">Open the web workspace</a>
          </li>
        </ul>
      </div>
    </Layout>
  );
}
