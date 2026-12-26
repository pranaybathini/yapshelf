import { dayInWords, postPath, POSTS } from '../blog/posts';
import { Cover } from '../components/Cover';
import { Layout, PageIntro } from '../components/Layout';

export default function Blog() {
  return (
    <Layout>
      <PageIntro title="Blog">
        <p>Guides to keeping, connecting and reusing what you work out with AI.</p>
      </PageIntro>
      <div className="blog-list container">
        <PostList />
        <p className="blog-feed">
          New posts are also in the <a href="/blog/feed.xml">RSS feed</a>.
        </p>
      </div>
    </Layout>
  );
}

/** Posts as cards. `limit` keeps only the newest, `without` leaves out the one being read. */
export function PostList({ limit, without, level = 2 }: { limit?: number; without?: string; level?: 2 | 3 }) {
  const Title = level === 2 ? 'h2' : 'h3';
  return (
    <ul className="cards">
      {POSTS.filter((p) => p.slug !== without)
        .slice(0, limit)
        .map((p) => (
          <li key={p.slug}>
            <a href={postPath(p.slug)}>
              <Cover name={p.slug} />
              <Title>{p.title}</Title>
              <p>{p.summary}</p>
              <time dateTime={p.published}>{dayInWords(p.published)}</time>
            </a>
          </li>
        ))}
    </ul>
  );
}
