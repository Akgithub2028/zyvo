const menuButton = document.querySelector('.docs-menu-button');
const sidebar = document.querySelector('.docs-sidebar');

function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  sidebar.classList.remove('open');
}

menuButton.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!isOpen));
  sidebar.classList.toggle('open', !isOpen);
});
sidebar.addEventListener('click', (event) => {
  if (event.target.closest('a')) closeMenu();
});

for (const button of document.querySelectorAll('.copy-code')) {
  let timer;
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    const code = button.closest('.code-block').querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied ✓';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = 'Selected';
    }
    timer = setTimeout(() => { button.textContent = 'Copy'; }, 2200);
  });
}

const dialog = document.querySelector('#search-dialog');
const searchTrigger = document.querySelector('#search-trigger');
const searchInput = document.querySelector('#docs-search');
const searchResults = document.querySelector('#search-results');
let indexPromise;
let searchGeneration = 0;

function showSearchMessage(text) {
  const message = document.createElement('p');
  message.textContent = text;
  searchResults.replaceChildren(message);
}

function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch('/docs/search-index.json').then(response => {
      if (!response.ok) throw new Error('Could not load docs search');
      return response.json();
    }).catch(error => {
      indexPromise = undefined;
      throw error;
    });
  }
  return indexPromise;
}

function createResult(entry) {
  const link = document.createElement('a');
  link.className = 'search-result';
  link.href = entry.url;
  const context = document.createElement('small');
  context.textContent = entry.group + (entry.title === entry.page ? '' : ' / ' + entry.page);
  const title = document.createElement('strong');
  title.textContent = entry.title;
  const excerpt = document.createElement('span');
  const text = entry.text.replace(/\s+/g, ' ').trim();
  excerpt.textContent = text.slice(0, 150) + (text.length > 150 ? '…' : '');
  link.append(context, title, excerpt);
  return link;
}

async function search() {
  const generation = ++searchGeneration;
  const query = searchInput.value.trim().toLowerCase();
  if (!query) {
    showSearchMessage('Type to find guides, headings and commands.');
    return;
  }
  showSearchMessage('Searching…');
  try {
    const index = await loadIndex();
    if (generation !== searchGeneration) return;
    const terms = query.split(/\s+/);
    const ranked = index.map(entry => {
      const title = entry.title.toLowerCase();
      const page = entry.page.toLowerCase();
      const text = entry.text.toLowerCase();
      const haystack = `${title} ${page} ${entry.group.toLowerCase()} ${text}`;
      const matches = terms.every(term => haystack.includes(term));
      const score = matches ? terms.reduce((total, term) => total + (title.includes(term) ? 6 : 0) + (page.includes(term) ? 3 : 0) + (text.includes(term) ? 1 : 0), 0) + (title.includes(query) ? 6 : 0) : 0;
      return { entry, score };
    }).filter(result => result.score).sort((a, b) => b.score - a.score).slice(0, 10);
    if (ranked.length) searchResults.replaceChildren(...ranked.map(result => createResult(result.entry)));
    else showSearchMessage('No matching guides. Try a different search.');
  } catch {
    if (generation === searchGeneration) showSearchMessage('Search is unavailable. You can still browse the documentation menu.');
  }
}

function openSearch() {
  if (!dialog.open) dialog.showModal();
  searchInput.focus();
  search();
}

searchTrigger.addEventListener('click', openSearch);
dialog.querySelector('.search-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener('close', () => searchTrigger.focus());
searchInput.addEventListener('input', search);
searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    const first = searchResults.querySelector('a');
    if (first) { event.preventDefault(); first.focus(); }
  }
});
searchResults.addEventListener('keydown', (event) => {
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  const links = [...searchResults.querySelectorAll('a')];
  const index = links.indexOf(document.activeElement);
  if (index < 0) return;
  event.preventDefault();
  const target = event.key === 'ArrowDown' ? links[index + 1] : links[index - 1] || searchInput;
  target?.focus();
});
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (dialog.open) dialog.close();
    else openSearch();
  } else if (event.key === 'Escape') closeMenu();
});

const tocLinks = new Map([...document.querySelectorAll('.doc-toc a[href^="#"]:not(.back-top)')].map(link => [link.hash.slice(1), link]));
if (tocLinks.size && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    const visible = entries.find(entry => entry.isIntersecting);
    if (!visible) return;
    for (const link of tocLinks.values()) link.removeAttribute('aria-current');
    tocLinks.get(visible.target.id)?.setAttribute('aria-current', 'location');
  }, { rootMargin: '-105px 0px -65% 0px' });
  for (const id of tocLinks.keys()) {
    const heading = document.getElementById(id);
    if (heading) observer.observe(heading);
  }
}

// Render the original Mermaid diagrams when the browser can load the renderer.
// Their plain-text source remains available if the renderer cannot be reached.
if (document.body.dataset.diagrams === 'true') {
  import('https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs').then(async ({ default: mermaid }) => {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' });
    const diagrams = document.querySelectorAll('[data-diagram]');
    for (const [index, diagram] of [...diagrams].entries()) {
      const source = diagram.querySelector('code').textContent;
      try {
        const rendered = await mermaid.render(`zyvo-diagram-${index}`, source);
        diagram.innerHTML = rendered.svg;
      } catch {
        // Keep the readable diagram source when a diagram cannot be rendered.
      }
    }
  }).catch(() => {});
}
