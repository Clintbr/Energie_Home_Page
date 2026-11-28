import emailjs from '@emailjs/browser';
import { EMAILJS_CONFIG } from './email-config';

function normalizePath(pathname: string): string {
  const cleaned = pathname.replace(/\/+$/, '').replace(/\.html$/, '');
  return cleaned === '' || cleaned === '/index' ? '/' : cleaned;
}

function initNavigation(): void {
  const current = normalizePath(window.location.pathname);

  document.querySelectorAll<HTMLAnchorElement>('.nav-link').forEach((link) => {
    const href = normalizePath(new URL(link.href, window.location.origin).pathname);
    if (href === current || (href.startsWith('/services') && current.startsWith('/services'))) {
      link.classList.add('is-active');
    }
  });

  document.querySelectorAll<HTMLAnchorElement>('.service-nav-link').forEach((link) => {
    const href = normalizePath(new URL(link.href, window.location.origin).pathname);
    if (href === current) {
      link.classList.add('is-active');
    }
  });

  const toggle = document.querySelector<HTMLButtonElement>('[data-nav-toggle]');
  const navLinks = document.querySelector<HTMLElement>('[data-nav-links]');
  if (toggle && navLinks) {
    toggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
  }
}

function initGalleryFilter(): void {
  const filterButtons = document.querySelectorAll<HTMLButtonElement>('[data-filter]');
  const cards = document.querySelectorAll<HTMLElement>('[data-category]');
  if (filterButtons.length === 0 || cards.length === 0) return;

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.filter || 'all';

      filterButtons.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');

      cards.forEach((card) => {
        const category = card.dataset.category || '';
        const show = target === 'all' || category === target;
        card.classList.toggle('is-hidden', !show);
      });
    });
  });
}

function initContactForm(): void {
  const form = document.querySelector<HTMLFormElement>('[data-contact-form]');
  const statusEl = document.querySelector<HTMLElement>('[data-form-status]');
  if (!form || !statusEl) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    statusEl.className = 'form-status';
    statusEl.textContent = '';

    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const phone = String(formData.get('phone') || '').trim();
    const service = String(formData.get('service') || '').trim();
    const message = String(formData.get('message') || '').trim();

    if (!name || !email || !message) {
      statusEl.className = 'form-status is-error';
      statusEl.textContent = 'Bitte füllen Sie Name, E-Mail und Nachricht aus.';
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      statusEl.className = 'form-status is-error';
      statusEl.textContent = 'Bitte geben Sie eine gültige E-Mail-Adresse ein.';
      return;
    }

    const { PUBLIC_KEY, SERVICE_ID, TEMPLATE_ID } = EMAILJS_CONFIG;
    if (!PUBLIC_KEY || !SERVICE_ID || !TEMPLATE_ID) {
      console.warn(
        '[EmailJS] Hinweis: Bitte tragen Sie VITE_EMAILJS_PUBLIC_KEY, VITE_EMAILJS_SERVICE_ID und VITE_EMAILJS_TEMPLATE_ID in .env oder in Netlify ein.'
      );
      statusEl.className = 'form-status is-error';
      statusEl.textContent =
        'E-Mail-Versand ist noch nicht konfiguriert. Bitte schreiben Sie direkt an info@energie360.de.';
      return;
    }

    const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Wird gesendet…';
    }

    try {
      await emailjs.send(
        SERVICE_ID,
        TEMPLATE_ID,
        {
          name,
          from_name: name,
          email,
          reply_to: email,
          phone: phone || 'Nicht angegeben',
          service: service || 'Allgemeine Anfrage',
          message,
          to_email: 'info@energie360.de',
        },
        { publicKey: PUBLIC_KEY }
      );

      statusEl.className = 'form-status is-success';
      statusEl.textContent =
        'Vielen Dank! Ihre Anfrage wurde erfolgreich an info@energie360.de übermittelt.';
      form.reset();
    } catch (error) {
      console.error('[EmailJS] Fehler beim Senden des Formulars:', error);
      statusEl.className = 'form-status is-error';
      statusEl.textContent =
        'Senden fehlgeschlagen. Bitte versuchen Sie es erneut oder schreiben Sie an info@energie360.de.';
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Anfrage absenden';
      }
    }
  });
}

function initReveal(): void {
  const items = document.querySelectorAll<HTMLElement>('.reveal');
  if (items.length === 0) return;

  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );

  items.forEach((el) => observer.observe(el));
}

function initServicesCarousel(): void {
  const carousel = document.getElementById('services-carousel');
  if (!carousel) return;

  const stage = carousel.querySelector<HTMLElement>('.carousel-3d-stage');
  const cards = Array.from(carousel.querySelectorAll<HTMLElement>('.carousel-3d-track .service-card'));
  const dots = Array.from(carousel.querySelectorAll<HTMLButtonElement>('.carousel-dot'));
  const btnPrev = carousel.querySelector<HTMLButtonElement>('.carousel-btn-prev');
  const btnNext = carousel.querySelector<HTMLButtonElement>('.carousel-btn-next');
  const total = cards.length;
  if (total === 0) return;

  let currentIndex = 0;

  function updateCarousel(): void {
    const width = window.innerWidth;
    const isTiny = width <= 420;
    const isMobile = width <= 768 && width > 420;
    const isTablet = width <= 1024 && width > 768;

    const spacing = isTiny ? 105 : isMobile ? 160 : isTablet ? 270 : 350;
    const farSpacing = isTiny ? 160 : isMobile ? 240 : isTablet ? 430 : 580;
    const zDistance = isTiny ? -35 : isMobile ? -50 : -80;
    const zFarDistance = isTiny ? -80 : isMobile ? -120 : -180;
    const rotY = isTiny ? 18 : isMobile ? 22 : 28;
    const rotYFar = isTiny ? 30 : isMobile ? 36 : 45;

    cards.forEach((card, index) => {
      let offset = index - currentIndex;
      while (offset > Math.floor(total / 2)) offset -= total;
      while (offset < -Math.floor(total / 2)) offset += total;

      card.classList.remove('is-active');

      if (offset === 0) {
        card.classList.add('is-active');
        card.style.transform = `translateX(-50%) translateY(-50%) translateZ(80px) scale(${isTiny ? 0.95 : isMobile ? 1.0 : 1.06}) rotateY(0deg)`;
        card.style.opacity = '1';
        card.style.filter = 'brightness(1.04) contrast(1.02)';
        card.style.zIndex = '30';
        card.style.pointerEvents = 'auto';
      } else if (Math.abs(offset) === 1) {
        const x = offset * spacing;
        const r = offset * -rotY;
        card.style.transform = `translateX(calc(-50% + ${x}px)) translateY(-50%) translateZ(${zDistance}px) scale(${isTiny ? 0.78 : isMobile ? 0.84 : 0.92}) rotateY(${r}deg)`;
        card.style.opacity = isTiny ? '0.5' : isMobile ? '0.7' : '0.85';
        card.style.filter = 'brightness(0.85) contrast(0.96)';
        card.style.zIndex = '20';
        card.style.pointerEvents = 'auto';
      } else if (Math.abs(offset) === 2) {
        const dir = offset > 0 ? 1 : -1;
        const x = dir * farSpacing;
        const r = dir * -rotYFar;
        card.style.transform = `translateX(calc(-50% + ${x}px)) translateY(-50%) translateZ(${zFarDistance}px) scale(${isTiny ? 0.62 : isMobile ? 0.7 : 0.78}) rotateY(${r}deg)`;
        card.style.opacity = isTiny ? '0.2' : isMobile ? '0.35' : '0.45';
        card.style.filter = 'brightness(0.65) contrast(0.92)';
        card.style.zIndex = '10';
        card.style.pointerEvents = 'auto';
      } else {
        card.style.transform = 'translateX(-50%) translateY(-50%) translateZ(-240px) scale(0.65) rotateY(0deg)';
        card.style.opacity = '0';
        card.style.filter = 'brightness(0.5)';
        card.style.zIndex = '5';
        card.style.pointerEvents = 'none';
      }
    });

    dots.forEach((dot, idx) => {
      dot.classList.toggle('active', idx === currentIndex);
    });
  }

  function goTo(index: number): void {
    currentIndex = (index + total) % total;
    updateCarousel();
  }

  function next(): void {
    goTo(currentIndex + 1);
  }

  function prev(): void {
    goTo(currentIndex - 1);
  }

  btnNext?.addEventListener('click', (e) => {
    e.stopPropagation();
    next();
  });

  btnPrev?.addEventListener('click', (e) => {
    e.stopPropagation();
    prev();
  });

  cards.forEach((card, index) => {
    card.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a') && card.classList.contains('is-active')) {
        return;
      }
      if (index !== currentIndex) {
        e.preventDefault();
        goTo(index);
      }
    });
  });

  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => goTo(index));
  });

  let wheelTimeout: number | undefined;
  let wheelAccumulator = 0;
  carousel.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      const delta = e.deltaY || e.deltaX;
      wheelAccumulator += delta;

      if (Math.abs(wheelAccumulator) >= 35) {
        e.preventDefault();
        if (wheelAccumulator > 0) {
          next();
        } else {
          prev();
        }
        wheelAccumulator = 0;
      }

      window.clearTimeout(wheelTimeout);
      wheelTimeout = window.setTimeout(() => {
        wheelAccumulator = 0;
      }, 200);
    },
    { passive: false }
  );

  let touchStartX = 0;
  let touchDeltaX = 0;

  carousel.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      touchStartX = e.touches[0].clientX;
      touchDeltaX = 0;
    },
    { passive: true }
  );

  carousel.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      touchDeltaX = e.touches[0].clientX - touchStartX;
    },
    { passive: true }
  );

  carousel.addEventListener('touchend', () => {
    if (Math.abs(touchDeltaX) > 40) {
      if (touchDeltaX < 0) {
        next();
      } else {
        prev();
      }
    }
    touchDeltaX = 0;
  });

  let isMouseDown = false;
  let mouseStartX = 0;
  let mouseDeltaX = 0;

  stage?.addEventListener('mousedown', (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a')) return;
    isMouseDown = true;
    mouseStartX = e.clientX;
    mouseDeltaX = 0;
  });

  window.addEventListener('mousemove', (e: MouseEvent) => {
    if (!isMouseDown) return;
    mouseDeltaX = e.clientX - mouseStartX;
  });

  window.addEventListener('mouseup', () => {
    if (!isMouseDown) return;
    isMouseDown = false;
    if (Math.abs(mouseDeltaX) > 35) {
      if (mouseDeltaX < 0) {
        next();
      } else {
        prev();
      }
    }
    mouseDeltaX = 0;
  });

  carousel.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      prev();
    }
  });

  window.addEventListener('resize', updateCarousel, { passive: true });
  updateCarousel();
}

function initReviewModal(): void {
  const modal = document.getElementById('review-modal');
  if (!modal) return;

  const closeBtn = document.getElementById('review-modal-close');
  const starBtns = modal.querySelectorAll<HTMLButtonElement>('#star-rating .star-btn');
  const feedback = document.getElementById('star-feedback');
  const navLinks = document.querySelector<HTMLElement>('[data-nav-links]');
  const navToggle = document.querySelector<HTMLButtonElement>('[data-nav-toggle]');

  const labels: Record<number, string> = {
    1: 'Schlecht — wir möchten es besser machen.',
    2: 'Ausbaufähig — Ihr Feedback hilft uns!',
    3: 'In Ordnung — danke für Ihre Ehrlichkeit.',
    4: 'Gut — wir sind fast perfekt für Sie!',
    5: 'Ausgezeichnet! Vielen herzlichen Dank!',
  };

  let selectedRating = 0;

  function openModal(): void {
    modal!.classList.add('active');
    modal!.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (navLinks?.classList.contains('is-open')) {
      navLinks.classList.remove('is-open');
      navToggle?.setAttribute('aria-expanded', 'false');
    }
  }

  function closeModal(): void {
    modal!.classList.remove('active');
    modal!.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';

    if (window.location.hash === '#bewertung') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  document.querySelectorAll<HTMLElement>('[data-open-review-modal], a[href="#bewertung"]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      openModal();
    });
  });

  closeBtn?.addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeModal();
    }
  });

  function checkHash(): void {
    if (window.location.hash === '#bewertung') {
      openModal();
    }
  }
  checkHash();
  window.addEventListener('hashchange', checkHash);

  function updateStars(hoveredValue: number, selectedValue: number): void {
    starBtns.forEach((btn) => {
      const v = Number.parseInt(btn.dataset.value || '0', 10);
      btn.classList.remove('active', 'hovered');
      if (v <= selectedValue) {
        btn.classList.add('active');
      } else if (hoveredValue && v <= hoveredValue) {
        btn.classList.add('hovered');
      }
    });
  }

  starBtns.forEach((btn) => {
    btn.addEventListener('mouseenter', () => {
      const v = Number.parseInt(btn.dataset.value || '0', 10);
      updateStars(v, selectedRating);
      if (feedback && labels[v]) feedback.textContent = labels[v];
    });

    btn.addEventListener('mouseleave', () => {
      updateStars(0, selectedRating);
      if (feedback) {
        feedback.textContent = selectedRating && labels[selectedRating]
          ? labels[selectedRating]
          : 'Wählen Sie Ihre Bewertung ↑';
      }
    });

    btn.addEventListener('click', () => {
      selectedRating = Number.parseInt(btn.dataset.value || '0', 10);
      updateStars(0, selectedRating);
      if (feedback && labels[selectedRating]) feedback.textContent = labels[selectedRating];
    });
  });
}

function initTheme(): void {
  const storageKey = 'energie360-theme';
  const saved = localStorage.getItem(storageKey);
  const initialTheme = saved === 'light' || saved === 'dark'
    ? saved
    : window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';

  function applyTheme(theme: 'light' | 'dark'): void {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
    if (btn) {
      btn.setAttribute('aria-pressed', String(theme === 'light'));
      btn.setAttribute(
        'aria-label',
        theme === 'light' ? 'Zu Dark Mode wechseln' : 'Zu Light Mode wechseln'
      );
    }
  }

  applyTheme(initialTheme);

  const toggleBtn = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  toggleBtn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const next = current === 'light' ? 'dark' : 'light';
    localStorage.setItem(storageKey, next);
    applyTheme(next);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavigation();
  initGalleryFilter();
  initContactForm();
  initReveal();
  initServicesCarousel();
  initReviewModal();
});
