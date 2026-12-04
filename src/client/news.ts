import { escapeHtml, parseCategories } from './utils';

interface NewsArticle {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  image_url: string | null;
  category: string | null;
  status: 'draft' | 'published';
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'Aktuell';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Aktuell';
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatContentParagraphs(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function initNewsPage(): void {
  const grid = document.getElementById('news-grid');
  const filterContainer = document.getElementById('news-category-filters');
  const searchInput = document.getElementById('news-search-input') as HTMLInputElement | null;
  const modal = document.getElementById('news-modal');
  const modalClose = document.getElementById('news-modal-close');
  const modalBody = document.getElementById('news-modal-body');

  if (!grid || !filterContainer || !modal || !modalBody) return;

  let allArticles: NewsArticle[] = [];
  let activeCategory = 'all';
  let searchQuery = '';

  function openArticleModal(article: NewsArticle): void {
    const imgMarkup = article.image_url
      ? `<div class="news-modal-image"><img src="${escapeHtml(article.image_url)}" alt="${escapeHtml(article.title)}"></div>`
      : '';
    const categoryBadges = parseCategories(article.category)
      .map((cat) => `<span class="news-category-badge">${escapeHtml(cat)}</span>`)
      .join('');
    const dateLabel = formatDate(article.published_at || article.created_at);

    modalBody!.innerHTML = `
      ${imgMarkup}
      <div class="news-modal-meta">
        ${categoryBadges}
        <span class="news-date">${escapeHtml(dateLabel)}</span>
      </div>
      <h2 id="news-modal-title" class="news-modal-title">${escapeHtml(article.title)}</h2>
      <div class="news-modal-text">${formatContentParagraphs(article.content)}</div>
      <div class="news-modal-cta">
        <a href="/kontakt" class="btn btn-primary btn-sm">Beratung zu diesem Thema anfragen</a>
      </div>
    `;

    modal!.classList.add('active');
    modal!.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    const url = new URL(window.location.href);
    url.searchParams.set('slug', article.slug);
    history.replaceState(null, '', url.toString());
  }

  function closeArticleModal(): void {
    modal!.classList.remove('active');
    modal!.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';

    const url = new URL(window.location.href);
    if (url.searchParams.has('slug')) {
      url.searchParams.delete('slug');
      history.replaceState(null, '', url.toString());
    }
  }

  modalClose?.addEventListener('click', closeArticleModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeArticleModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeArticleModal();
    }
  });

  function renderCategoryButtons(): void {
    const categories = Array.from(
      new Set(allArticles.flatMap((a) => parseCategories(a.category)))
    );

    filterContainer!.innerHTML = `
      <button type="button" class="filter-btn ${activeCategory === 'all' ? 'is-active' : ''}" data-news-filter="all">Alle Beiträge</button>
      ${categories
        .map(
          (cat) =>
            `<button type="button" class="filter-btn ${activeCategory === cat ? 'is-active' : ''}" data-news-filter="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        )
        .join('')}
    `;

    filterContainer!.querySelectorAll<HTMLButtonElement>('[data-news-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.newsFilter || 'all';
        renderCategoryButtons();
        renderCards();
      });
    });
  }

  function renderCards(): void {
    const filtered = allArticles.filter((article) => {
      const cats = parseCategories(article.category);
      const matchesCat = activeCategory === 'all' || cats.includes(activeCategory);
      const q = searchQuery.toLowerCase();
      const matchesQuery =
        !q ||
        article.title.toLowerCase().includes(q) ||
        (article.excerpt || '').toLowerCase().includes(q) ||
        article.content.toLowerCase().includes(q) ||
        cats.some((cat) => cat.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });

    if (filtered.length === 0) {
      grid!.innerHTML = `
        <div class="news-empty">
          <h3>Noch keine passenden Beiträge</h3>
          <p>Aktuell liegen für diese Auswahl keine veröffentlichten Beiträge vor.</p>
        </div>
      `;
      return;
    }

    grid!.innerHTML = filtered
      .map((article) => {
        const categoryBadges = parseCategories(article.category)
          .map((cat) => `<span class="news-category-badge">${escapeHtml(cat)}</span>`)
          .join('');
        const dateLabel = escapeHtml(formatDate(article.published_at || article.created_at));
        const excerptText =
          article.excerpt?.trim() ||
          `${article.content.slice(0, 150).trim()}${article.content.length > 150 ? '...' : ''}`;

        const media = article.image_url
          ? `<div class="news-card-media"><img src="${escapeHtml(article.image_url)}" alt="${escapeHtml(article.title)}" loading="lazy"></div>`
          : `<div class="news-card-media news-card-media--placeholder"><span>PROENERGIE360</span></div>`;

        return `
          <article class="news-card" data-slug="${escapeHtml(article.slug)}">
            ${media}
            <div class="news-card-body">
              <div class="news-card-meta">
                ${categoryBadges}
                <span class="news-date">${dateLabel}</span>
              </div>
              <h2 class="news-card-title">${escapeHtml(article.title)}</h2>
              <p class="news-card-excerpt">${escapeHtml(excerptText)}</p>
              <button type="button" class="card-link news-read-btn" data-open-slug="${escapeHtml(article.slug)}">Weiterlesen →</button>
            </div>
          </article>
        `;
      })
      .join('');

    grid!.querySelectorAll<HTMLElement>('[data-open-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.openSlug;
        const found = allArticles.find((a) => a.slug === slug);
        if (found) openArticleModal(found);
      });
    });

    grid!.querySelectorAll<HTMLElement>('.news-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        const slug = card.dataset.slug;
        const found = allArticles.find((a) => a.slug === slug);
        if (found) openArticleModal(found);
      });
    });
  }

  searchInput?.addEventListener('input', () => {
    searchQuery = searchInput.value.trim();
    renderCards();
  });

  async function loadNews(): Promise<void> {
    try {
      const res = await fetch('/api/news');
      if (!res.ok) throw new Error('API-Fehler');
      const data = (await res.json()) as { items?: NewsArticle[] };
      allArticles = Array.isArray(data.items) ? data.items : [];
      renderCategoryButtons();
      renderCards();

      const slugParam = new URLSearchParams(window.location.search).get('slug');
      if (slugParam) {
        const target = allArticles.find((a) => a.slug === slugParam);
        if (target) openArticleModal(target);
      }
    } catch (error) {
      console.error('[News] Laden fehlgeschlagen:', error);
      grid!.innerHTML = `
        <div class="news-empty">
          <h3>Beiträge konnten nicht geladen werden</h3>
          <p>Bitte versuchen Sie es später erneut.</p>
        </div>
      `;
    }
  }

  void loadNews();
}

document.addEventListener('DOMContentLoaded', initNewsPage);
