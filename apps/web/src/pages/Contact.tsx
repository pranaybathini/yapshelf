import { Layout, PageIntro } from '../components/Layout';
import { GITHUB } from '../site/config';

export default function Contact() {
  return (
    <Layout>
      <PageIntro eyebrow="Contact" title="Get in touch">
        <p>YapShelf is developed in the open, so conversations about it happen on GitHub.</p>
      </PageIntro>
      <div className="container narrow prose">
        <dl className="contact-list">
          <div>
            <dt>Report a bug</dt>
            <dd>
              <a href={GITHUB.newIssue}>Open an issue</a> with your browser, the site you were on and the steps that led to the problem.
              Leave out private conversation content.
            </dd>
          </div>
          <div>
            <dt>Ask a question or suggest an idea</dt>
            <dd>
              Search the <a href={GITHUB.issues}>existing issues</a> first; if nothing matches, open a new one.
            </dd>
          </div>
          <div>
            <dt>Report a security problem</dt>
            <dd>
              Please do not use a public issue. Follow <a href={GITHUB.security}>SECURITY.md</a> to reach the maintainer privately.
            </dd>
          </div>
        </dl>
        <p className="muted">
          This site has no contact form and collects no email addresses. Nothing you do here is sent anywhere.
        </p>
      </div>
    </Layout>
  );
}
