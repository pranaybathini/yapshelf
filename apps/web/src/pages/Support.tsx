import { Layout, PageIntro } from '../components/Layout';
import { GITHUB, MAKER, SUPPORT } from '../site/config';

export default function Support() {
  return (
    <Layout>
      <PageIntro title="Support YapShelf">
        <p>
          YapShelf is a personal project by <a href={MAKER.site}>pranaybathini.com</a>. It is completely free, with no ads and no accounts. I build and
          maintain it in my spare time. If it saves you from explaining everything to an AI again, a donation helps me keep it going. Nothing is locked
          either way.
        </p>
      </PageIntro>

      <div className="container support">
        <section aria-label="Ways to give">
          <div className="actions">
            <a className="button button--primary button--large" href={SUPPORT.sponsor}>
              Sponsor on GitHub
            </a>
            <a className="button button--large" href={SUPPORT.koFi}>
              Tip on Ko-fi
            </a>
            <a className="button button--large" href={SUPPORT.coffee}>
              Buy me a coffee
            </a>
          </div>
          <p className="muted">Payments happen on those services, under their own privacy policies. YapShelf never sees them.</p>
        </section>

        <section className="support__upi" aria-labelledby="upi">
          <img src="/support/upi-qr.svg" alt={`UPI QR code to pay ${MAKER.name}`} width="184" height="184" />
          <div>
            <h2 id="upi">Supporting from India</h2>
            <p>Scan this code with any UPI app or use the button if you are on your phone.</p>
            <p>
              <a className="button button--small" href={SUPPORT.upi}>
                Pay with a UPI app
              </a>
            </p>
          </div>
        </section>

        <section aria-labelledby="help">
          <h2 id="help">Get help</h2>
          <dl className="contact-list">
            <div>
              <dt>Something does not work</dt>
              <dd>
                <a href={GITHUB.newIssue}>Open an issue</a> with your browser, the site you were on and the steps that led to it. Leave out anything private
                from your chats.
              </dd>
            </div>
            <div>
              <dt>You have a question or miss a feature</dt>
              <dd>
                Look through the <a href={GITHUB.issues}>existing issues</a> or{' '}
                <a href={`mailto:${SUPPORT.email}?subject=YapShelf%20feature%20request`}>email the developer</a> at {SUPPORT.email}.
              </dd>
            </div>
            <div>
              <dt>You found a security problem</dt>
              <dd>
                Please do not use a public issue. Follow <a href={GITHUB.security}>SECURITY.md</a> to report it privately.
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </Layout>
  );
}
