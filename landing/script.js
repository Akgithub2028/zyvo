const menu = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('#nav-links');
menu.addEventListener('click', () => {
  const expanded = menu.getAttribute('aria-expanded') === 'true';
  menu.setAttribute('aria-expanded', String(!expanded));
  navLinks.classList.toggle('open', !expanded);
});
navLinks.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    menu.setAttribute('aria-expanded', 'false');
    navLinks.classList.remove('open');
  }
});

const commands = {
  unix: 'git clone https://github.com/Akgithub2028/zyvo.git\ncd zyvo\nsh install.sh --build',
  windows: 'git clone https://github.com/Akgithub2028/zyvo.git\ncd zyvo\n.\\install.ps1 -Build'
};
const tabs = [...document.querySelectorAll('[role="tab"]')];
const code = document.querySelector('#install-code');
const panel = document.querySelector('#install-panel');
const copy = document.querySelector('#copy-command');
const status = document.querySelector('#copy-status');
let resetTimer;
function selectTab(tab) {
  for (const item of tabs) {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  }
  code.textContent = commands[tab.dataset.os];
  panel.setAttribute('aria-labelledby', tab.id);
  copy.textContent = 'Copy ▢';
  status.textContent = '';
}
for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[index]);
    tabs[index].focus();
  });
}
copy.addEventListener('click', async () => {
  clearTimeout(resetTimer);
  try {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = 'Copied ✓';
    status.textContent = 'Install commands copied.';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    copy.textContent = 'Selected';
    status.textContent = 'Commands selected. Press Control+C or Command+C to copy.';
  }
  resetTimer = setTimeout(() => { copy.textContent = 'Copy ▢'; }, 2400);
});
