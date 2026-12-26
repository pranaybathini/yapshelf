import { TextPage } from '../components/Layout';

export default function NotFound() {
  return (
    <TextPage title="This page is not on the shelf" intro={<p>The address may be mistyped or the page may have moved.</p>}>
      <ul>
        <li>
          <a href="/">Go to the home page</a>
        </li>
        <li>
          <a href="/docs/">Browse the documentation</a>
        </li>
        <li>
          <a href="/blog/">Read the blog</a>
        </li>
        <li>
          <a href="/app/">Open the web workspace</a>
        </li>
      </ul>
    </TextPage>
  );
}
