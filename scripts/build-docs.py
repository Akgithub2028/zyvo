#!/usr/bin/env python3
"""Generate the static Zyvo documentation website from the repository guides."""

from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit

from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'docs'
OUTPUT = ROOT / 'landing' / 'docs'
REPOSITORY = 'https://github.com/Akgithub2028/zyvo'

GROUPS = [
    ('Getting started', [
        ('index.md', 'Overview'),
        ('compose.md', 'Installation'),
        ('start/lan.md', 'Local network'),
        ('start/vps.md', 'VPS with a domain'),
        ('host-install.md', 'Native host install'),
        ('start/share.md', 'Temporary public links'),
        ('start/cloudflare.md', 'Cloudflare Tunnel'),
        ('start/funnel.md', 'Tailscale Funnel'),
        ('start/ssh.md', 'Multiple servers'),
    ]),
    ('Deploy', [
        ('deploy/github.md', 'GitHub integration'),
        ('deploy/cli.md', 'Deploy with the CLI'),
        ('deploy/node.md', 'Node.js and Next.js'),
        ('deploy/python.md', 'Python'),
        ('deploy/static.md', 'Static sites'),
        ('deploy/compose.md', 'Docker Compose apps'),
        ('deploy/monorepo.md', 'Monorepos'),
        ('deploy/builds.md', 'Builds and rollbacks'),
    ]),
    ('Manage', [
        ('domains.md', 'Custom domains'),
        ('databases.md', 'Databases and backups'),
        ('accounts.md', 'Accounts and teams'),
        ('logs.md', 'Logs and metrics'),
        ('troubleshooting.md', 'Troubleshooting'),
    ]),
    ('Understand', [
        ('concepts.md', 'Concepts'),
        ('architecture.md', 'Architecture'),
    ]),
    ('Develop', [
        ('development.md', 'Local development'),
        ('roadmap/README.md', 'Roadmap'),
        ('roadmap/v4.md', 'Version 4'),
        ('roadmap/v5.md', 'Version 5'),
    ]),
]


class Page:
    def __init__(self, source, label, group):
        self.source = source
        self.label = label
        self.group = group
        if source == 'index.md':
            self.slug = ''
        elif source.endswith('/README.md'):
            self.slug = source.removesuffix('/README.md')
        else:
            self.slug = source.removesuffix('.md')
        self.url = '/docs/' + (self.slug + '/' if self.slug else '')
        self.file = OUTPUT / self.slug / 'index.html'
        self.title = ''
        self.headings = []
        self.description = ''
        self.body = ''
        self.search_sections = []
        self.has_diagrams = False


PAGES = [Page(source, label, group) for group, items in GROUPS for source, label in items]
BY_SOURCE = {page.source: page for page in PAGES}
MARKDOWN = MarkdownIt('commonmark', {'html': False}).enable(['table', 'strikethrough'])


def plain(token):
    if token.children:
        return ''.join(plain(child) for child in token.children)
    if token.type in ('softbreak', 'hardbreak'):
        return ' '
    return token.content if token.type in ('text', 'code_inline', 'inline', 'fence') else ''


def slugify(value):
    value = re.sub(r'[^\w\- ]', '', value.casefold(), flags=re.UNICODE)
    return value.replace(' ', '-') or 'section'


def resolve_link(href, page):
    parts = urlsplit(href)
    if parts.scheme or parts.netloc or not parts.path or parts.path.startswith('/'):
        return href
    destination = (SOURCE / page.source).parent.joinpath(parts.path).resolve()
    if destination == ROOT / 'README.md':
        return '/docs/' + ('#' + parts.fragment if parts.fragment else '')
    if destination.is_relative_to(SOURCE):
        source_name = destination.relative_to(SOURCE).as_posix()
        if source_name in BY_SOURCE:
            return urlunsplit(('', '', BY_SOURCE[source_name].url, parts.query, parts.fragment))
    if destination.is_relative_to(ROOT) and destination.is_file():
        return REPOSITORY + '/blob/main/' + destination.relative_to(ROOT).as_posix() + ('#' + parts.fragment if parts.fragment else '')
    return href


def render_fence(tokens, index, options, env):
    token = tokens[index]
    language = token.info.strip().split(' ', 1)[0]
    source = escape(token.content)
    if language == 'mermaid':
        return f'<div class="diagram-block" data-diagram><pre><code>{source}</code></pre></div>\n'
    label = escape(language or 'text')
    return (
        '<div class="code-block"><div class="code-toolbar">'
        f'<span>{label}</span><button type="button" class="copy-code">Copy</button></div>'
        f'<pre><code>{source}</code></pre></div>\n'
    )


MARKDOWN.renderer.rules['fence'] = render_fence
MARKDOWN.renderer.rules['table_open'] = lambda tokens, index, options, env: '<div class="table-scroll"><table>\n'
MARKDOWN.renderer.rules['table_close'] = lambda tokens, index, options, env: '</table></div>\n'


def prepare(page):
    source = (SOURCE / page.source).read_text(encoding='utf-8')
    tokens = MARKDOWN.parse(source)
    slug_counts = {}
    current = None
    for index, token in enumerate(tokens):
        if token.type == 'heading_open':
            name = plain(tokens[index + 1])
            base = slugify(name)
            count = slug_counts.get(base, 0)
            slug_counts[base] = count + 1
            anchor = base if count == 0 else f'{base}-{count}'
            token.attrSet('id', anchor)
            if token.tag == 'h1' and not page.title:
                page.title = name
            else:
                page.headings.append((token.tag, name, anchor))
            current = {'title': name, 'url': page.url + ('#' + anchor if token.tag != 'h1' else ''), 'text': ''}
            page.search_sections.append(current)
        elif token.type == 'inline':
            for child in token.children or []:
                if child.type == 'link_open':
                    child.attrSet('href', resolve_link(child.attrGet('href'), page))
            text = plain(token)
            if index > 0 and tokens[index - 1].type == 'heading_open':
                continue
            if not page.description and text and index > 0 and tokens[index - 1].type == 'paragraph_open':
                page.description = text[:160]
            if current:
                current['text'] += text + ' '
        elif token.type == 'fence':
            page.has_diagrams |= token.info.strip() == 'mermaid'
            if current:
                current['text'] += token.content + ' '
    page.body = MARKDOWN.renderer.render(tokens, MARKDOWN.options, {})


def nav_markup(page):
    groups = []
    for group, items in GROUPS:
        links = []
        for source, label in items:
            item = BY_SOURCE[source]
            selected = ' aria-current="page"' if item is page else ''
            links.append(f'<li><a href="{item.url}"{selected}>{escape(label)}</a></li>')
        groups.append(f'<div class="nav-group"><h2>{escape(group)}</h2><ul>{"".join(links)}</ul></div>')
    return ''.join(groups)


def quick_links():
    links = [
        ('compose.md', 'Install Zyvo', 'Set up your instance on a laptop, server or VPS.'),
        ('deploy/github.md', 'Deploy from GitHub', 'Connect a repository and ship on every push.'),
        ('deploy/cli.md', 'Deploy with the CLI', 'Bring your local projects online from the terminal.'),
        ('architecture.md', 'Understand Zyvo', 'Explore the release lifecycle, routing and infrastructure.'),
    ]
    return '<div class="doc-cards">' + ''.join(
        f'<a class="doc-card" href="{BY_SOURCE[source].url}"><strong>{escape(title)} <span>↗</span></strong><p>{escape(description)}</p></a>'
        for source, title, description in links
    ) + '</div>'


def pagination(page):
    index = PAGES.index(page)
    links = []
    for offset, direction, arrow in [(-1, 'Previous', '←'), (1, 'Next', '→')]:
        if 0 <= index + offset < len(PAGES):
            item = PAGES[index + offset]
            links.append(f'<a class="page-{direction.lower()}" href="{item.url}"><span>{arrow} {direction}</span><strong>{escape(item.label)}</strong></a>')
    return '<nav class="page-pagination" aria-label="Adjacent documentation pages">' + ''.join(links) + '</nav>'


def render_page(page):
    toc = ''.join(f'<li class="toc-{tag}"><a href="#{anchor}">{escape(name)}</a></li>' for tag, name, anchor in page.headings)
    toc_html = f'<aside class="doc-toc"><h2>On this page</h2><ul>{toc}</ul><a class="back-top" href="#main">↑ Back to top</a></aside>' if toc else '<aside></aside>'
    body = page.body
    if page.source == 'index.md':
        # Place the navigation cards immediately after the opening paragraph.
        paragraph_end = body.index('</p>') + len('</p>')
        body = body[:paragraph_end] + quick_links() + body[paragraph_end:]
    diagrams = ' data-diagrams="true"' if page.has_diagrams else ''
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#faf9f6">
  <title>{escape(page.title)} | Zyvo Docs</title>
  <meta name="description" content="{escape(page.description, quote=True)}">
  <meta property="og:title" content="{escape(page.title, quote=True)} | Zyvo Docs">
  <meta property="og:description" content="{escape(page.description, quote=True)}">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&amp;family=Geist:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/docs/docs.css">
  <script src="/docs/docs.js" defer></script>
</head>
<body class="docs-body"{diagrams}>
  <a class="skip" href="#main">Skip to content</a>
  <header class="docs-header">
    <div class="docs-header-inner">
      <a class="logo" href="/" aria-label="Zyvo home"><img src="/favicon.svg" alt="" width="32" height="32">zyvo<span>.</span></a>
      <a class="docs-brand-label" href="/docs/">Documentation</a>
      <button type="button" class="docs-search-trigger" id="search-trigger" aria-label="Search documentation" aria-haspopup="dialog"><span aria-hidden="true" class="search-icon"></span><span>Search docs</span><kbd>Ctrl K</kbd></button>
      <a class="docs-github" href="{REPOSITORY}">GitHub ↗</a>
      <button type="button" class="docs-menu-button" aria-expanded="false" aria-controls="doc-nav">Menu <span aria-hidden="true">☰</span></button>
    </div>
  </header>
  <div class="docs-layout">
    <aside class="docs-sidebar" id="doc-nav"><nav aria-label="Documentation">{nav_markup(page)}</nav></aside>
    <main id="main" class="docs-main">
      <div class="breadcrumb"><a href="/docs/">Docs</a><span aria-hidden="true">/</span><span>{escape(page.group)}</span><span aria-hidden="true">/</span><span>{escape(page.label)}</span></div>
      <article class="doc-content">{body}</article>
      {pagination(page)}
      <footer class="doc-footer"><a href="/">Zyvo home</a><a href="{REPOSITORY}/blob/main/LICENSE">Educational license ↗</a><a href="{REPOSITORY}/blob/main/docs/{page.source}">View source ↗</a></footer>
    </main>
    {toc_html}
  </div>
  <dialog class="search-dialog" id="search-dialog" aria-labelledby="search-title">
    <div class="search-heading"><label id="search-title" for="docs-search">Search documentation</label><button class="search-close" type="button" aria-label="Close search">Esc</button></div>
    <input id="docs-search" type="search" placeholder="Try Docker, deploy, domains…" autocomplete="off">
    <div id="search-results" class="search-results" aria-live="polite"></div>
  </dialog>
</body>
</html>
'''


def main():
    source_files = {path.relative_to(SOURCE).as_posix() for path in SOURCE.rglob('*.md')}
    if source_files != set(BY_SOURCE):
        raise SystemExit(f'Update navigation to match the guides: {source_files ^ set(BY_SOURCE)}')
    for page in PAGES:
        prepare(page)
        page.file.parent.mkdir(parents=True, exist_ok=True)
        page.file.write_text(render_page(page), encoding='utf-8')
    search = [dict(section, page=page.title, group=page.group) for page in PAGES for section in page.search_sections]
    (OUTPUT / 'search-index.json').write_text(json.dumps(search, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'Generated {len(PAGES)} documentation pages and {len(search)} searchable sections.')


if __name__ == '__main__':
    main()
