import { Cover } from '../components/Cover';
import { Layout } from '../components/Layout';
import { PostList } from '../pages/Blog';
import { MAKER } from '../site/config';
import { Article } from './Article';
import { dayInWords, type Post } from './posts';

const TEXTS = import.meta.glob<string>('./content/*.md', { query: '?raw', import: 'default' });

/** The page of one post, with its text. */
export async function loadPost(post: Post) {
  const text = TEXTS[`./content/${post.slug}.md`];
  if (!text) throw new Error(`There is no text for the post ${post.slug}`);
  const source = await text();
  return { default: () => <PostPage post={post} source={source} /> };
}

function PostPage({ post, source }: { post: Post; source: string }) {
  return (
    <Layout>
      <article className="container post">
        <header className="post__head">
          <h1>{post.title}</h1>
          <p>
            By{' '}
            <a href={MAKER.site} rel="author">
              {MAKER.name}
            </a>
            , <time dateTime={post.published}>{dayInWords(post.published)}</time>
            {post.updated && (
              <>
                , updated <time dateTime={post.updated}>{dayInWords(post.updated)}</time>
              </>
            )}
          </p>
        </header>
        <Cover name={post.slug} alt={post.cover} first />
        <div className="prose prose--post">
          <Article source={source} />
        </div>
      </article>
      <section className="section section--tint" aria-labelledby="more-posts">
        <div className="container">
          <h2 id="more-posts">Read next</h2>
          <PostList limit={3} without={post.slug} near={post.topic} level={3} />
          <p className="more">
            <a className="button button--small" href="/blog/">
              All posts
            </a>
          </p>
        </div>
      </section>
    </Layout>
  );
}
