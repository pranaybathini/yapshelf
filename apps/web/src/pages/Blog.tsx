import { postPath, POSTS, TOPICS } from '../blog/posts';
import { Cover } from '../components/Cover';
import { Layout, PageIntro } from '../components/Layout';

export default function Blog() {
  return (
    <Layout>
      <PageIntro title="Blog">
        <p>Guides to keeping, connecting and reusing what you work out with AI.</p>
      </PageIntro>
      <div className="blog-list container">
        {TOPICS.map(({ id, name }) => (
          <section key={id} aria-labelledby={`topic-${id}`}>
            <h2 id={`topic-${id}`}>{name}</h2>
            <PostList topic={id} level={3} />
          </section>
        ))}
        <p className="blog-feed">
          New posts are also in the <a href="/blog/feed.xml">RSS feed</a>.
        </p>
      </div>
    </Layout>
  );
}

/** Posts as cards. `limit` keeps only the first, `without` leaves out the one being read and `near` puts the ones of its topic first. */
export function PostList({ limit, without, topic, near, level = 2 }: { limit?: number; without?: string; topic?: string; near?: string; level?: 2 | 3 }) {
  const Title = level === 2 ? 'h2' : 'h3';
  return (
    <ul className="cards">
      {POSTS.filter((p) => p.slug !== without && (!topic || p.topic === topic))
        .sort((a, b) => Number(b.topic === near) - Number(a.topic === near))
        .slice(0, limit)
        .map((p) => (
          <li key={p.slug}>
            <a href={postPath(p.slug)}>
              <Cover name={p.slug} />
              <Title>{p.title}</Title>
              <p>{p.summary}</p>
            </a>
          </li>
        ))}
    </ul>
  );
}
