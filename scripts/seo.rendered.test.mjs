import assert from 'node:assert/strict';
import test from 'node:test';

const origin = process.env.SEO_TEST_ORIGIN || 'http://127.0.0.1:4317';
const paths = ['/', '/eips', '/ercs', '/rips', '/caips', '/graph', '/eip/4337', '/eip/7702', '/rip/7212', '/caip/2'];
for (const [number, state, source, text, label] of [
  ['8287', 'closed', 'https://raw.githubusercontent.com/ethereum/ERCs/3347f7f48fe921a7bff9826e40fe7f81a25da3cb/ERCS/erc-8287.md', 'A privacy-native fungible token interface', 'PR closed (unmerged)'],
  ['7956', undefined, 'https://raw.githubusercontent.com/ethereum/EIPs/master/EIPS/eip-7956.md', 'Proposers and builders can currently permute', 'Stagnant'],
]) {
  test(`/eip/${number} serves verified PR content and lifecycle in initial HTML and API`, async () => {
    const response = await fetch(`${origin}/eip/${number}`);
    assert.equal(response.status, 200);
    const body = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    assert.match(body, /<article\b/);
    assert.ok(body.includes(text), 'real proposal body missing');
    assert.ok(body.includes(label), 'PR lifecycle missing before hydration');
    assert.ok(body.includes(`href="${source}"`), 'evidenced Markdown source link missing');

    const api = await fetch(`${origin}/api/proposals/eip/${number}`);
    assert.equal(api.status, 200);
    const data = await api.json();
    assert.equal(data.prState, state);
    assert.equal(data.markdownPath, source);
    assert.ok(data.markdown.includes(text));
  });
}

test('old numeric route never serves the renumbered proposal', async () => {
  const html = await (await fetch(`${origin}/eip/7944`)).text();
  const body = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  assert.ok(!body.includes('Proposers and builders can currently permute'));
  assert.ok(!body.includes('Renumbered to'));
  const api = await fetch(`${origin}/api/proposals/eip/7944`);
  assert.equal(api.status, 404);
});

test('proposal Markdown is present in the initial HTML, not just the client fetch', async () => {
  const html = await (await fetch(`${origin}/eip/4337`)).text();
  const body = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  assert.ok(/<h2[^>]*[\s\S]*?Abstract/.test(body), 'server-rendered Abstract missing');
  assert.ok(body.includes('This document is an account abstraction proposal'), 'server-rendered proposal text missing');
});

for (const [path, text] of [['/rip/7212', 'This proposal creates a precompiled contract'], ['/caip/2', 'CAIP-2 defines a way to identify a blockchain']]) {
  test(`${path} includes actual proposal text before hydration`, async () => {
    const html = await (await fetch(`${origin}${path}`)).text();
    const body = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
    assert.ok(body.includes(text), `${path}: server proposal text missing`);
  });
}

for (const path of paths) {
  test(`${path} has one visible server-rendered primary heading and complete metadata`, async () => {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)];
    assert.equal(headings.length, 1, `${path}: expected one H1 in initial HTML`);
    assert.ok(headings[0][1].replace(/<[^>]*>/g, '').trim());
    assert.doesNotMatch(headings[0][0], /hidden|display:\s*none|visibility:\s*hidden/);
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
    assert.ok(canonical, `${path}: canonical missing`);
    assert.equal(new URL(canonical[1]).href, new URL(path, 'https://eip.tools').href);
    for (const name of ['og:title', 'og:description', 'og:url', 'og:site_name', 'og:image']) {
      assert.match(html, new RegExp(`<meta property="${name}" content="[^\"]+"`), `${path}: ${name}`);
    }
    assert.match(html, /<meta name="description" content="[^\"]+"/);
    assert.doesNotMatch(html, /(?:content|href)="undefined\//);
  });
}

test('/graph advertises an HTML player that X can frame', async () => {
  const response = await fetch(`${origin}/graph`, { headers: { 'User-Agent': 'Twitterbot/1.0' } });
  const head = (await response.text()).split('</head>')[0];
  const tags = [...head.matchAll(/<meta name="twitter:([^"]+)" content="([^"]+)"/g)];
  const values = name => tags.filter(tag => tag[1] === name).map(tag => tag[2]);
  assert.deepEqual(values('card'), ['player']);
  assert.deepEqual(values('player'), ['https://eip.tools/embed/graph']);
  assert.deepEqual(values('player:width'), ['800']);
  assert.deepEqual(values('player:height'), ['450']);
  assert.deepEqual(values('image'), ['https://eip.tools/og/graph.png']);
  assert.deepEqual(values('player:stream'), []);

  const player = await fetch(`${origin}/embed/graph`);
  assert.equal(player.status, 200);
  assert.equal(player.headers.get('x-frame-options'), null);
  const policy = player.headers.get('content-security-policy');
  assert.match(policy, /frame-ancestors [^;]*https:\/\/x\.com\b/);
  assert.match(policy, /frame-ancestors [^;]*https:\/\/twitter\.com\b/);
  assert.match(await player.text(), /<meta name="robots" content="noindex/);
});
