const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

let model = {services:{}, gallery:[], settings:{}};
let lightboxItems = [], lightboxIndex = 0, touchStartX = 0, lastLightboxTrigger = null;

// Public service cards are built directly from the exact category names saved in Supabase.
const SERVICE_GROUPS = [];

async function load() {
  try {
    // Connect to the Render Spring Boot backend
    const response = await fetch(window.API_BASE_URL + '/api/content', {
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error('Could not load salon content from the Java server.');
    }

    model = await response.json();

    model.services = model.services && typeof model.services === 'object'
      ? model.services
      : {};

    model.gallery = Array.isArray(model.gallery)
      ? model.gallery
      : [];

    renderSettings();
    renderServices();
    renderGallery();
    renderHeroImage();

  } catch(error) {
    console.error('Website content could not be loaded', error);

    const empty = $('#galleryEmpty');
    if (empty) empty.hidden = false;
  }
}

function renderSettings() {
  const settings = model.settings || {};

  const whatsapp = 'https://wa.me/' +
    String(settings.whatsapp || '').replace(/\D/g, '') +
    '?text=' +
    encodeURIComponent('Hello Sujatha Spa & Saloon, I would like to enquire about your services.');

  ['#whatsapp','#heroWhatsApp','#visitWhatsApp','#footerWhatsApp'].forEach(selector => {
    const link = $(selector);
    if (link && settings.whatsapp) link.href = whatsapp;
  });

  const setHref = (selector,value) => {
    const el = $(selector);
    if (el && value) el.href = value;
  };

  const setText = (selector,value) => {
    const el = $(selector);
    if (el && value) el.textContent = value;
  };

  setText('#address',settings.address);
  setText('#footerAddress',settings.address);

  setHref('#instagram',settings.instagram);
  setHref('#instaGallery',settings.instagram);
  setHref('#instagramFooter',settings.instagram);
  setHref('#directions',settings.maps);
  setHref('#readReviews',settings.reviewUrl || settings.maps);

  const write = $('#writeReview');

  if (write && settings.reviewUrl) {
    write.href = settings.reviewUrl;
    write.hidden = false;
  }

  const rating = $('#reviewRating');

  if (rating && settings.rating) {
    rating.textContent = 'Google rating: ' + settings.rating;
    rating.hidden = false;
  }

  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();
}

function renderServices() {
  const filters = $('#serviceFilters');
  const grid = $('#serviceGrid');

  if (!filters || !grid) return;

  const all = model.services || {};
  const hidden = new Set(model.disabledServices || []);

  const grouped = Object.entries(all).map(([category,items]) => ({
    name: category,
    subtitle: 'Explore available salon services.',
    entries: (Array.isArray(items) ? items : [])
      .filter(item => !hidden.has(category+'::'+item))
      .map(item => ({source:category,name:item}))
  })).filter(group => group.entries.length);

  const filtersList = ['All',...grouped.map(group => group.name)];
  let current = 'All';

  const draw = () => {
    const visible = current === 'All'
      ? grouped
      : grouped.filter(group => group.name === current);

    grid.innerHTML = visible.map(group =>
      `<article class="service-card">
        <div class="service-card-top">
          <span class="service-icon" aria-hidden="true">${serviceIcon(group.name)}</span>
          <div>
            <h3>${esc(group.name)}</h3>
            <p>${esc(group.subtitle)}</p>
          </div>
        </div>
        <ul>${group.entries.map(item => `<li>${esc(item.name)}</li>`).join('')}</ul>
      </article>`
    ).join('');

    grid.classList.remove('is-updating');
    void grid.offsetWidth;
    grid.classList.add('is-updating');
  };

  filters.innerHTML = filtersList.map((name,index) =>
    `<button type="button"
      data-filter="${esc(name)}"
      class="${index===0?'active':''}"
      aria-pressed="${index===0?'true':'false'}">${esc(name)}</button>`
  ).join('');

  filters.onclick = event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;

    current = button.dataset.filter;

    $$('button',filters).forEach(item => {
      const active = item === button;
      item.classList.toggle('active',active);
      item.setAttribute('aria-pressed',String(active));
    });

    draw();
  };

  draw();
}

function serviceIcon(name) {
  if (name.includes('Skin')) return '✧';
  if (name.includes('Hair')) return '❀';
  if (name.includes('Removal')) return '◇';
  if (name.includes('Makeup')) return '✦';
  if (name.includes('Saree')) return '⌁';
  return '✧';
}

function renderHeroImage() {
  // Keep the salon's original logo in the homepage hero.
  // Portfolio photos belong only in the portfolio gallery.

  const hero = $('#heroPortfolioImage');
  if (!hero) return;

  hero.src = 'assets/logo.webp';
  hero.alt = 'Original circular Sujatha Spa & Saloon logo';
  hero.onerror = null;
}

function renderGallery() {
  const grid = $('#galleryGrid');
  const filterBar = $('#portfolioFilters');
  const moreButton = $('#portfolioSeeMore');

  if (!grid || !filterBar || !moreButton) return;

  const gallery = (model.gallery || []).filter(item => item.url);

  const categories = [...new Set([
    ...(model.portfolioSections || []),
    ...gallery.map(item => item.section).filter(Boolean)
  ])];

  let currentFilter = 'All';
  let expanded = false;

  const draw = () => {
    const filtered = gallery.filter(item =>
      currentFilter === 'All' || item.section === currentFilter
    );

    const visible = expanded ? filtered : filtered.slice(0,6);

    lightboxItems = filtered.filter(item => item.type !== 'video');

    let photoIndex = 0;

    grid.innerHTML = visible.map(item => {
      const index = item.type === 'video' ? -1 : photoIndex++;

      const media = item.type === 'video'
        ? `<video controls playsinline preload="none"
            src="${esc(item.url)}"
            aria-label="${esc(item.title||'Salon portfolio video')}"></video>`
        : `<button class="gallery-open"
            type="button"
            data-gallery-index="${index}"
            aria-label="View ${esc(item.title||'portfolio photograph')}">
            <img loading="lazy"
              decoding="async"
              src="${esc(item.url)}"
              alt="${esc(item.title||item.section||'Sujatha Spa & Saloon portfolio photograph')}"
              width="600"
              height="900">
          </button>`;

      return `<figure>
        <div class="portfolio-image-frame">${media}</div>
        <figcaption>${esc(item.title||item.section||'Our work')}</figcaption>
      </figure>`;
    }).join('');

    const empty = $('#galleryEmpty');
    if (empty) empty.hidden = filtered.length > 0;

    moreButton.hidden = filtered.length <= 6;

    moreButton.textContent = expanded
      ? 'Show Less'
      : `See More Portfolio (${filtered.length-6} more)`;

    moreButton.setAttribute('aria-expanded',String(expanded));

    grid.classList.remove('is-updating');
    void grid.offsetWidth;
    grid.classList.add('is-updating');
  };

  filterBar.innerHTML = ['All',...categories].map((name,index) =>
    `<button type="button"
      data-filter="${esc(name)}"
      class="${index===0?'active':''}"
      aria-pressed="${index===0?'true':'false'}">${esc(name)}</button>`
  ).join('');

  filterBar.hidden = categories.length === 0;

  filterBar.onclick = event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;

    currentFilter = button.dataset.filter;
    expanded = false;

    $$('button',filterBar).forEach(item => {
      const active = item === button;
      item.classList.toggle('active',active);
      item.setAttribute('aria-pressed',String(active));
    });

    draw();
  };

  moreButton.onclick = () => {
    expanded = !expanded;
    draw();

    if (!expanded) {
      $('#gallery')?.scrollIntoView({
        behavior:'smooth',
        block:'start'
      });
    }
  };

  grid.onclick = event => {
    const button = event.target.closest('[data-gallery-index]');
    if (!button) return;

    const filtered = gallery
      .filter(item => currentFilter === 'All' || item.section === currentFilter)
      .filter(item => item.type !== 'video');

    openLightbox(filtered,Number(button.dataset.galleryIndex));
  };

  draw();
}

function openLightbox(items,index) {
  const dialog = $('#portfolioLightbox');
  if (!dialog || !items.length) return;

  lastLightboxTrigger = document.activeElement;
  lightboxItems = items;
  lightboxIndex = Math.max(0,Math.min(index,items.length-1));

  updateLightbox();

  dialog.hidden = false;
  dialog.setAttribute('aria-hidden','false');

  document.body.classList.add('lightbox-open');

  requestAnimationFrame(() => $('.lightbox-close',dialog)?.focus());
}

function updateLightbox() {
  const item = lightboxItems[lightboxIndex];
  if (!item) return;

  const image = $('#lightboxImage');
  image.src = item.url;
  image.alt = item.title || 'Sujatha Spa & Saloon portfolio photograph';

  $('#lightboxCaption').textContent = item.title || item.section || 'Our work';

  $('.lightbox-prev').disabled = lightboxItems.length < 2;
  $('.lightbox-next').disabled = lightboxItems.length < 2;
}

function closeLightbox() {
  const dialog = $('#portfolioLightbox');
  if (!dialog) return;

  dialog.hidden = true;
  dialog.setAttribute('aria-hidden','true');

  document.body.classList.remove('lightbox-open');

  if (lastLightboxTrigger &&
      typeof lastLightboxTrigger.focus === 'function') {
    lastLightboxTrigger.focus();
  }
}

function moveLightbox(direction) {
  if (!lightboxItems.length) return;

  lightboxIndex = (lightboxIndex + direction + lightboxItems.length)
    % lightboxItems.length;

  updateLightbox();
}

function setupLightbox() {
  const dialog = $('#portfolioLightbox');
  if (!dialog) return;

  const closeButton = $('.lightbox-close',dialog);
  const previousButton = $('.lightbox-prev',dialog);
  const nextButton = $('.lightbox-next',dialog);

  if (closeButton) {
    closeButton.addEventListener('click',event => {
      event.preventDefault();
      event.stopPropagation();
      closeLightbox();
    });
  }

  if (previousButton) {
    previousButton.addEventListener('click',event => {
      event.preventDefault();
      event.stopPropagation();
      moveLightbox(-1);
    });
  }

  if (nextButton) {
    nextButton.addEventListener('click',event => {
      event.preventDefault();
      event.stopPropagation();
      moveLightbox(1);
    });
  }

  dialog.addEventListener('click',event => {
    if (event.target === dialog) closeLightbox();
  });

  dialog.addEventListener('touchstart',event => {
    touchStartX = event.changedTouches[0].clientX;
  },{passive:true});

  dialog.addEventListener('touchend',event => {
    const delta = event.changedTouches[0].clientX-touchStartX;
    if (Math.abs(delta)>45) moveLightbox(delta<0?1:-1);
  },{passive:true});

  document.addEventListener('keydown',event => {
    if (dialog.hidden) return;

    if (event.key === 'Escape') closeLightbox();
    if (event.key === 'ArrowLeft') moveLightbox(-1);
    if (event.key === 'ArrowRight') moveLightbox(1);
  });
}

// Count page visits through the Spring Boot + MySQL API.
async function countWebsiteVisit() {
  const output = $('#siteVisitCount');
  if (!output) return;

  try {
    const response = await fetch(
      window.API_BASE_URL + '/api/visits/increment',
      {
        method:'POST',
        cache:'no-store'
      }
    );

    if (!response.ok) {
      throw new Error('Visitor counter request failed');
    }

    const result = await response.json();

    output.textContent = new Intl.NumberFormat().format(result.total);

  } catch (error) {
    console.warn('Visitor counter is unavailable.',error);
    output.textContent = '—';
  }
}

function setupNavigation() {
  const toggle = $('#menuToggle');
  const nav = $('#nav');

  if (toggle && nav) {
    toggle.onclick = () => {
      const open = nav.classList.toggle('open');

      toggle.setAttribute('aria-expanded',String(open));

      toggle.setAttribute(
        'aria-label',
        open ? 'Close navigation' : 'Open navigation'
      );

      toggle.textContent = open ? '×' : '☰';
    };
  }

  $$('header nav a').forEach(link => {
    link.addEventListener('click',() => {
      nav?.classList.remove('open');
      toggle?.setAttribute('aria-expanded','false');
    });
  });
}

setupNavigation();
setupLightbox();
load();
countWebsiteVisit();
