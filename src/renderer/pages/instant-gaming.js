const STORE_DEALS = [
  { title: 'Instant Gaming Storefront', category: 'Store', url: 'https://www.instant-gaming.com/' },
  { title: 'PC Top Sellers', category: 'PC', url: 'https://www.instant-gaming.com/en/pc/' },
  { title: 'Steam Keys', category: 'Steam', url: 'https://www.instant-gaming.com/en/steam/' }
];

let igSearch = '';

export function renderInstantGamingPage(container) {
  const filtered = STORE_DEALS.filter(
    (d) =>
      !igSearch.trim() ||
      d.title.toLowerCase().includes(igSearch.toLowerCase()) ||
      d.category.toLowerCase().includes(igSearch.toLowerCase())
  );

  container.innerHTML = '';
  const card = document.createElement('section');
  card.className = 'page-card';

  const header = document.createElement('div');
  header.className = 'page-header';
  const title = document.createElement('h1');
  title.className = 'page-title';
  title.textContent = 'Instant Gaming';
  const badge = document.createElement('span');
  badge.className = 'page-badge';
  badge.textContent = 'External Deals';
  header.append(title, badge);

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'settings-input';
  searchInput.style.width = '100%';
  searchInput.style.marginBottom = '16px';
  searchInput.placeholder = 'Filter storefront sections...';
  searchInput.value = igSearch;
  searchInput.addEventListener('input', () => {
    igSearch = searchInput.value;
    renderInstantGamingPage(container);
  });

  const grid = document.createElement('div');
  grid.className = 'games-grid';

  for (const deal of filtered) {
    const tile = document.createElement('article');
    tile.className = 'game-card';
    const h3 = document.createElement('h3');
    h3.className = 'game-title';
    h3.textContent = deal.title;
    const meta = document.createElement('p');
    meta.className = 'game-meta';
    meta.textContent = deal.category;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-primary btn-sm';
    btn.textContent = 'Open in Browser';
    btn.addEventListener('click', () => window.api.ejecutar('abrirLink', deal.url));
    tile.append(h3, meta, btn);
    grid.appendChild(tile);
  }

  card.append(header, searchInput, grid);
  container.appendChild(card);
}
