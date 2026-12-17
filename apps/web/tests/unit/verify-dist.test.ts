import { cssProblems, htmlProblems, jsProblems } from '../../scripts/verify-dist.mjs';

const CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'" />';

describe('verify-dist', () => {
  it('accepts own assets and plain links to GitHub', () => {
    const html = `${CSP}<script type="module" src="/assets/a.js"></script><a href="https://github.com/x/y">GitHub</a>`;
    expect(htmlProblems(html, 'site.test')).toEqual([]);
  });

  it('rejects third-party scripts, styles, images and links', () => {
    const html = `${CSP}<script src="https://cdn.example.com/x.js"></script><link rel="stylesheet" href="//fonts.example.com/a.css"><img src="https://img.example.com/p.png"><a href="https://tracker.example.com">x</a>`;
    expect(htmlProblems(html, 'site.test')).toHaveLength(4);
  });

  it('rejects inline code and a missing CSP', () => {
    expect(htmlProblems('<script>alert(1)</script>', 'site.test')).toEqual(
      expect.arrayContaining(['inline <script> found', 'no Content-Security-Policy']),
    );
    expect(htmlProblems(`${CSP}<p style="color:red">x</p>`, 'site.test')).toContain('inline style attribute found');
  });

  it('rejects remote fonts in CSS and unknown hosts in JavaScript', () => {
    expect(cssProblems("@font-face{src:url('https://fonts.example.com/a.woff2')}")).toHaveLength(1);
    expect(cssProblems("@font-face{src:url('/assets/a.woff2')}")).toEqual([]);
    expect(jsProblems('fetch("https://api.example.com/collect")', 'site.test')).toEqual(['mentions api.example.com']);
    expect(jsProblems('const ns="http://www.w3.org/2000/svg"', 'site.test')).toEqual([]);
  });
});

it('allows reserved local picture identifiers in JS while rejecting remote image loads in HTML',()=>{
 expect(jsProblems('const key="https://local.yapshelf.invalid/image"', 'site.test')).toEqual([]);
 expect(htmlProblems(CSP+'<img src="https://local.yapshelf.invalid/image">','site.test')).toHaveLength(1);
});
