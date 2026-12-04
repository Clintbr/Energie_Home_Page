import { escapeHtml, parseCategories } from './utils';

interface AdminUser {
  id: number;
  email: string;
}

interface NewsItem {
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

function validateStrongPasswordClient(password: string): string | null {
  if (password.length < 12) return 'Mindestens 12 Zeichen erforderlich.';
  if (!/[A-Z]/.test(password)) return 'Mindestens ein Großbuchstabe erforderlich.';
  if (!/[a-z]/.test(password)) return 'Mindestens ein Kleinbuchstabe erforderlich.';
  if (!/[0-9]/.test(password)) return 'Mindestens eine Zahl erforderlich.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Mindestens ein Sonderzeichen erforderlich.';
  return null;
}

function setStatus(el: HTMLElement | null, type: 'error' | 'success' | 'clear', message = ''): void {
  if (!el) return;
  if (type === 'clear') {
    el.className = 'form-status';
    el.textContent = '';
    return;
  }
  el.className = type === 'error' ? 'form-status is-error' : 'form-status is-success';
  el.textContent = message;
}

function formatDateTime(value: string | null): string {
  if (!value) return 'Nicht veröffentlicht';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function initAdminDashboard(): void {
  const loadingView = document.getElementById('admin-loading');
  const setupView = document.getElementById('admin-setup-view');
  const loginView = document.getElementById('admin-login-view');
  const forgotView = document.getElementById('admin-forgot-view');
  const resetView = document.getElementById('admin-reset-view');
  const dashboardView = document.getElementById('admin-dashboard-view');

  const adminEmailLabel = document.getElementById('admin-current-email');
  const statTotal = document.getElementById('stat-total');
  const statPublished = document.getElementById('stat-published');
  const statDrafts = document.getElementById('stat-drafts');
  const newsListEl = document.getElementById('admin-news-list');
  const dashboardFeedback = document.getElementById('dashboard-feedback');

  const setupForm = document.getElementById('setup-form') as HTMLFormElement | null;
  const loginForm = document.getElementById('login-form') as HTMLFormElement | null;
  const forgotForm = document.getElementById('forgot-form') as HTMLFormElement | null;
  const resetForm = document.getElementById('reset-form') as HTMLFormElement | null;

  const editorModal = document.getElementById('article-editor-modal');
  const editorForm = document.getElementById('article-editor-form') as HTMLFormElement | null;
  const editorTitleHeading = document.getElementById('editor-modal-title');
  const editorStatus = document.getElementById('editor-status');

  const passwordModal = document.getElementById('password-modal');
  const changePasswordForm = document.getElementById('change-password-form') as HTMLFormElement | null;
  const changePasswordStatus = document.getElementById('change-password-status');

  let articles: NewsItem[] = [];
  const resetToken = new URLSearchParams(window.location.search).get('reset_token');

  function showOnly(target: HTMLElement | null): void {
    [loadingView, setupView, loginView, forgotView, resetView, dashboardView].forEach((view) => {
      if (view) view.hidden = view !== target;
    });
  }

  async function apiJson<T>(url: string, options?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
    try {
      const res = await fetch(url, {
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(options?.headers || {}),
        },
        ...options,
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          status: res.status,
          data: { error: 'Backend-Funktion (/api) nicht erreichbar. Bitte über Netlify oder "netlify dev" starten.' } as T,
        };
      }
      const data = (await res.json().catch(() => ({}))) as T;
      return { ok: res.ok, status: res.status, data };
    } catch {
      return {
        ok: false,
        status: 0,
        data: { error: 'Verbindung zum Server fehlgeschlagen.' } as T,
      };
    }
  }

  function openEditor(item?: NewsItem): void {
    if (!editorModal || !editorForm) return;
    setStatus(editorStatus, 'clear');

    const idInput = document.getElementById('article-id') as HTMLInputElement;
    const titleInput = document.getElementById('article-title') as HTMLInputElement;
    const slugInput = document.getElementById('article-slug') as HTMLInputElement;
    const categoryInputs = Array.from(
      editorForm.querySelectorAll<HTMLInputElement>('input[name="article-category"]')
    );
    const statusInput = document.getElementById('article-status') as HTMLSelectElement;
    const imageInput = document.getElementById('article-image-url') as HTMLInputElement;
    const excerptInput = document.getElementById('article-excerpt') as HTMLTextAreaElement;
    const contentInput = document.getElementById('article-content') as HTMLTextAreaElement;

    if (item) {
      if (editorTitleHeading) editorTitleHeading.textContent = 'Beitrag bearbeiten';
      idInput.value = String(item.id);
      titleInput.value = item.title;
      slugInput.value = item.slug;
      const selectedCats = parseCategories(item.category);
      categoryInputs.forEach((cb) => {
        cb.checked = selectedCats.includes(cb.value);
      });
      statusInput.value = item.status;
      imageInput.value = item.image_url || '';
      excerptInput.value = item.excerpt || '';
      contentInput.value = item.content;
    } else {
      if (editorTitleHeading) editorTitleHeading.textContent = 'Neuer Wissen-Beitrag';
      editorForm.reset();
      idInput.value = '';
      categoryInputs.forEach((cb) => {
        cb.checked = cb.value === 'Förderung';
      });
      statusInput.value = 'published';
    }

    editorModal.classList.add('active');
    editorModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeEditor(): void {
    if (!editorModal) return;
    editorModal.classList.remove('active');
    editorModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function openPasswordModal(): void {
    if (!passwordModal) return;
    changePasswordForm?.reset();
    setStatus(changePasswordStatus, 'clear');
    passwordModal.classList.add('active');
    passwordModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closePasswordModal(): void {
    if (!passwordModal) return;
    passwordModal.classList.remove('active');
    passwordModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function renderNewsList(): void {
    if (!newsListEl) return;

    const publishedCount = articles.filter((a) => a.status === 'published').length;
    const draftCount = articles.length - publishedCount;
    if (statTotal) statTotal.textContent = String(articles.length);
    if (statPublished) statPublished.textContent = String(publishedCount);
    if (statDrafts) statDrafts.textContent = String(draftCount);

    if (articles.length === 0) {
      newsListEl.innerHTML = `
        <div class="news-empty">
          <h3>Noch keine Wissen-Beiträge vorhanden</h3>
          <p>Klicken Sie auf „+ Neuer Beitrag“, um Ihren ersten Artikel zu erstellen.</p>
        </div>
      `;
      return;
    }

    newsListEl.innerHTML = articles
      .map((item) => {
        const isPub = item.status === 'published';
        const statusBadge = isPub
          ? '<span class="admin-badge admin-badge--published">Veröffentlicht</span>'
          : '<span class="admin-badge admin-badge--draft">Entwurf</span>';

        const categoryBadges = parseCategories(item.category)
          .map((cat) => `<span class="news-category-badge">${escapeHtml(cat)}</span>`)
          .join('');

        return `
          <div class="admin-news-row" data-id="${item.id}">
            <div class="admin-news-info">
              <div class="admin-news-meta">
                ${statusBadge}
                ${categoryBadges}
                <span class="news-date">${escapeHtml(formatDateTime(item.published_at || item.updated_at))}</span>
              </div>
              <h3>${escapeHtml(item.title)}</h3>
              <p class="admin-news-slug">/${escapeHtml(item.slug)}</p>
            </div>
            <div class="admin-news-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-action="toggle" data-id="${item.id}">
                ${isPub ? 'Auf Entwurf' : 'Veröffentlichen'}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${item.id}">Bearbeiten</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${item.id}">Löschen</button>
            </div>
          </div>
        `;
      })
      .join('');

    newsListEl.querySelectorAll<HTMLButtonElement>('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const action = btn.dataset.action;
        const target = articles.find((a) => a.id === id);
        if (!target) return;

        if (action === 'edit') {
          openEditor(target);
          return;
        }

        if (action === 'toggle') {
          const nextStatus = target.status === 'published' ? 'draft' : 'published';
          const res = await apiJson<{ item?: NewsItem; error?: string }>('/api/admin-news', {
            method: 'PUT',
            body: JSON.stringify({
              id: target.id,
              title: target.title,
              slug: target.slug,
              excerpt: target.excerpt,
              content: target.content,
              image_url: target.image_url,
              category: target.category,
              status: nextStatus,
            }),
          });
          if (res.ok) {
            setStatus(dashboardFeedback, 'success', `Status auf „${nextStatus === 'published' ? 'Veröffentlicht' : 'Entwurf'}“ geändert.`);
            await loadAdminNews();
          } else {
            setStatus(dashboardFeedback, 'error', res.data.error || 'Status konnte nicht geändert werden.');
          }
          return;
        }

        if (action === 'delete') {
          const confirmed = window.confirm(`Beitrag „${target.title}“ wirklich endgültig löschen?`);
          if (!confirmed) return;

          const res = await apiJson<{ deleted?: boolean; error?: string }>(`/api/admin-news?id=${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            setStatus(dashboardFeedback, 'success', 'Beitrag gelöscht.');
            await loadAdminNews();
          } else {
            setStatus(dashboardFeedback, 'error', res.data.error || 'Löschen fehlgeschlagen.');
          }
        }
      });
    });
  }

  async function loadAdminNews(): Promise<void> {
    const res = await apiJson<{ items?: NewsItem[]; error?: string }>('/api/admin-news');
    if (res.status === 401) {
      showOnly(loginView);
      return;
    }
    if (!res.ok) {
      setStatus(dashboardFeedback, 'error', res.data.error || 'Beiträge konnten nicht geladen werden.');
      return;
    }
    articles = Array.isArray(res.data.items) ? res.data.items : [];
    renderNewsList();
  }

  async function bootstrap(): Promise<void> {
    if (resetToken) {
      showOnly(resetView);
      return;
    }

    const res = await apiJson<{ authenticated: boolean; hasAdmin: boolean; admin: AdminUser | null; error?: string }>('/api/auth');
    if (!res.ok) {
      showOnly(loginView);
      const loginStatus = document.getElementById('login-status');
      setStatus(loginStatus, 'error', res.data.error || 'Admin-API konnte nicht geladen werden.');
      return;
    }

    if (!res.data.hasAdmin) {
      showOnly(setupView);
      return;
    }

    if (res.data.authenticated && res.data.admin) {
      if (adminEmailLabel) adminEmailLabel.textContent = res.data.admin.email;
      showOnly(dashboardView);
      await loadAdminNews();
    } else {
      showOnly(loginView);
    }
  }

  setupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById('setup-status');
    setStatus(statusEl, 'clear');

    const email = (document.getElementById('setup-email') as HTMLInputElement).value.trim();
    const password = (document.getElementById('setup-password') as HTMLInputElement).value;
    const confirm = (document.getElementById('setup-password-confirm') as HTMLInputElement).value;

    const pwErr = validateStrongPasswordClient(password);
    if (pwErr) {
      setStatus(statusEl, 'error', pwErr);
      return;
    }
    if (password !== confirm) {
      setStatus(statusEl, 'error', 'Die Passwörter stimmen nicht überein.');
      return;
    }

    const res = await apiJson<{ authenticated?: boolean; admin?: AdminUser; error?: string }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'setup', email, password }),
    });

    if (!res.ok || !res.data.admin) {
      setStatus(statusEl, 'error', res.data.error || 'Einrichtung fehlgeschlagen.');
      return;
    }

    if (adminEmailLabel) adminEmailLabel.textContent = res.data.admin.email;
    showOnly(dashboardView);
    await loadAdminNews();
  });

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById('login-status');
    setStatus(statusEl, 'clear');

    const email = (document.getElementById('login-email') as HTMLInputElement).value.trim();
    const password = (document.getElementById('login-password') as HTMLInputElement).value;

    const res = await apiJson<{ authenticated?: boolean; admin?: AdminUser; error?: string }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'login', email, password }),
    });

    if (!res.ok || !res.data.admin) {
      setStatus(statusEl, 'error', res.data.error || 'Anmeldung fehlgeschlagen.');
      return;
    }

    if (adminEmailLabel) adminEmailLabel.textContent = res.data.admin.email;
    loginForm.reset();
    showOnly(dashboardView);
    await loadAdminNews();
  });

  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById('forgot-status');
    setStatus(statusEl, 'clear');

    const email = (document.getElementById('forgot-email') as HTMLInputElement).value.trim();
    const res = await apiJson<{ message?: string; error?: string }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'forgot-password', email }),
    });

    if (!res.ok) {
      setStatus(statusEl, 'error', res.data.error || 'Anfrage fehlgeschlagen.');
      return;
    }
    setStatus(statusEl, 'success', res.data.message || 'Reset-Anfrage gesendet.');
  });

  resetForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById('reset-status');
    setStatus(statusEl, 'clear');

    const newPassword = (document.getElementById('reset-password') as HTMLInputElement).value;
    const confirm = (document.getElementById('reset-password-confirm') as HTMLInputElement).value;

    const pwErr = validateStrongPasswordClient(newPassword);
    if (pwErr) {
      setStatus(statusEl, 'error', pwErr);
      return;
    }
    if (newPassword !== confirm) {
      setStatus(statusEl, 'error', 'Die Passwörter stimmen nicht überein.');
      return;
    }

    const res = await apiJson<{ message?: string; error?: string }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'reset-password', token: resetToken, newPassword }),
    });

    if (!res.ok) {
      setStatus(statusEl, 'error', res.data.error || 'Zurücksetzen fehlgeschlagen.');
      return;
    }

    setStatus(statusEl, 'success', res.data.message || 'Passwort geändert.');
    resetForm.reset();
    history.replaceState(null, '', '/admin');
  });

  editorModal?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!editorModal.classList.contains('active')) return;
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('#btn-editor-cancel, #editor-modal-close')) return;
    e.preventDefault();
    editorForm?.requestSubmit();
  });

  editorForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setStatus(editorStatus, 'clear');

    const selectedCategories = Array.from(
      editorForm.querySelectorAll<HTMLInputElement>('input[name="article-category"]:checked')
    ).map((cb) => cb.value.trim());

    if (selectedCategories.length === 0) {
      setStatus(editorStatus, 'error', 'Bitte mindestens eine Kategorie auswählen.');
      return;
    }

    const idVal = (document.getElementById('article-id') as HTMLInputElement).value.trim();
    const payload = {
      id: idVal ? Number(idVal) : undefined,
      title: (document.getElementById('article-title') as HTMLInputElement).value.trim(),
      slug: (document.getElementById('article-slug') as HTMLInputElement).value.trim(),
      category: selectedCategories.join(', '),
      status: (document.getElementById('article-status') as HTMLSelectElement).value as 'draft' | 'published',
      image_url: (document.getElementById('article-image-url') as HTMLInputElement).value.trim(),
      excerpt: (document.getElementById('article-excerpt') as HTMLTextAreaElement).value.trim(),
      content: (document.getElementById('article-content') as HTMLTextAreaElement).value.trim(),
    };

    if (!payload.title || !payload.content) {
      setStatus(editorStatus, 'error', 'Bitte Titel und Volltext ausfüllen.');
      return;
    }

    const res = await apiJson<{ item?: NewsItem; error?: string }>('/api/admin-news', {
      method: idVal ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      setStatus(editorStatus, 'error', res.data.error || 'Speichern fehlgeschlagen.');
      return;
    }

    closeEditor();
    setStatus(dashboardFeedback, 'success', idVal ? 'Beitrag aktualisiert.' : 'Beitrag erstellt.');
    await loadAdminNews();
  });

  changePasswordForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setStatus(changePasswordStatus, 'clear');

    const currentPassword = (document.getElementById('current-password') as HTMLInputElement).value;
    const newPassword = (document.getElementById('new-password') as HTMLInputElement).value;

    const pwErr = validateStrongPasswordClient(newPassword);
    if (pwErr) {
      setStatus(changePasswordStatus, 'error', pwErr);
      return;
    }

    const res = await apiJson<{ message?: string; error?: string }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'change-password', currentPassword, newPassword }),
    });

    if (!res.ok) {
      setStatus(changePasswordStatus, 'error', res.data.error || 'Passwort konnte nicht geändert werden.');
      return;
    }

    setStatus(changePasswordStatus, 'success', res.data.message || 'Passwort aktualisiert.');
    changePasswordForm.reset();
  });

  document.getElementById('btn-show-forgot')?.addEventListener('click', () => showOnly(forgotView));
  document.getElementById('btn-back-to-login')?.addEventListener('click', () => showOnly(loginView));
  document.getElementById('btn-reset-to-login')?.addEventListener('click', () => {
    history.replaceState(null, '', '/admin');
    showOnly(loginView);
  });

  document.getElementById('btn-new-article')?.addEventListener('click', () => openEditor());
  document.getElementById('editor-modal-close')?.addEventListener('click', closeEditor);
  document.getElementById('btn-editor-cancel')?.addEventListener('click', closeEditor);
  editorModal?.addEventListener('click', (e) => {
    if (e.target === editorModal) closeEditor();
  });

  document.getElementById('btn-open-password-modal')?.addEventListener('click', openPasswordModal);
  document.getElementById('password-modal-close')?.addEventListener('click', closePasswordModal);
  passwordModal?.addEventListener('click', (e) => {
    if (e.target === passwordModal) closePasswordModal();
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await apiJson('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'logout' }),
    });
    showOnly(loginView);
  });

  void bootstrap();
}

document.addEventListener('DOMContentLoaded', initAdminDashboard);
