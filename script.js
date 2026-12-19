// ===== أدوات =====
const $ = id => document.getElementById(id);

// يمنع حقن HTML: كل نص قادم من البيانات يمرّ من هنا
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// يقبل فقط روابط آمنة: ملفات الموقع أو http/https
function safeUrl(u) {
    u = String(u || '').trim();
    return /^(https?:\/\/|\/|uploads\/|data\/)/i.test(u) ? u : '';
}

const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* التخزين غير متاح */ } }
};

// ===== الحالة =====
let site = { settings: {}, categories: [], books: [], links: [] };
let currentFilter = 'all';
let currentSearch = '';
let lastFocus = null;

// ===== تحميل البيانات =====
async function loadSite() {
    try {
        const res = await fetch('data/site.json', { cache: 'no-store' });
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        site = {
            settings: data.settings || {},
            categories: data.categories || [],
            books: data.books || [],
            links: data.links || []
        };
    } catch (err) {
        console.error('تعذّر تحميل بيانات الموقع:', err);
        $('booksGrid').innerHTML =
            '<p class="empty">تعذّر تحميل البيانات. شغّل الموقع عبر الخادم (node server.js) ولا تفتح الملف مباشرة.</p>';
        return;
    }
    applySettings();
    renderFilters();
    renderBooks();
}

// ===== تطبيق الإعدادات =====
function applySettings() {
    const s = site.settings;
    document.title = s.siteName || 'مكتبتي';

    const root = document.documentElement.style;
    if (s.primary) root.setProperty('--primary', s.primary);
    if (s.accent) root.setProperty('--accent', s.accent);
    const hero = safeUrl(s.heroImage);
    root.setProperty('--hero-image', hero ? `url("${hero.replace(/["\\()]/g, encodeURIComponent)}")` : 'none');
    $('home').classList.toggle('has-image', !!hero);

    const logoImg = safeUrl(s.logoImage);
    $('logo').innerHTML = (logoImg
        ? `<img src="${esc(logoImg)}" alt="" class="logo-img">`
        : esc(s.logoEmoji || '')) + ' <span>' + esc(s.siteName || '') + '</span>';

    $('navHome').textContent = s.navHome || '';
    $('navBooks').textContent = s.navBooks || '';
    $('navAbout').textContent = s.navAbout || '';
    $('navAbout').hidden = !s.aboutText;
    $('heroTitle').textContent = s.heroTitle || '';
    $('heroSubtitle').textContent = s.heroSubtitle || '';
    $('searchInput').placeholder = s.searchPlaceholder || '';
    $('booksTitle').textContent = s.booksTitle || '';
    $('aboutTitle').textContent = s.aboutTitle || '';
    $('aboutText').textContent = s.aboutText || '';
    $('about').hidden = !s.aboutText;
    $('footerText').textContent = s.footerText || '';

    $('footerLinks').innerHTML = site.links
        .filter(l => l.label && safeUrl(l.url))
        .map(l => `<a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`)
        .join('');
}

// ===== أزرار التصفية =====
function renderFilters() {
    const bar = $('filterBar');
    const all = [{ value: 'all', label: site.settings.allLabel || 'الكل' }]
        .concat(site.categories.map(c => ({ value: c, label: c })));
    bar.innerHTML = all.map(c =>
        `<button type="button" class="filter-btn${c.value === currentFilter ? ' active' : ''}" data-category="${esc(c.value)}">${esc(c.label)}</button>`
    ).join('');
    bar.hidden = site.categories.length === 0;
}

// ===== عرض الكتب =====
function renderBooks() {
    const grid = $('booksGrid');
    const q = currentSearch.trim().toLowerCase();

    const filtered = site.books.filter(book => {
        const matchCategory = currentFilter === 'all' || book.category === currentFilter;
        const matchSearch = !q ||
            String(book.title || '').toLowerCase().includes(q) ||
            String(book.author || '').toLowerCase().includes(q);
        return matchCategory && matchSearch;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `<p class="empty">${esc(site.settings.emptyText || '')}</p>`;
        return;
    }

    grid.innerHTML = filtered.map(book => {
        const img = safeUrl(book.coverImage);
        const cover = img
            ? `<img src="${esc(img)}" alt="" loading="lazy">`
            : `<span>${esc(book.cover || '📖')}</span>`;
        return `
        <button type="button" class="book-card" data-id="${esc(book.id)}">
            <div class="book-cover">${cover}</div>
            <div class="book-info">
                <div class="book-title">${esc(book.title)}</div>
                <div class="book-author">✍️ ${esc(book.author)}</div>
                ${book.category ? `<span class="book-category">${esc(book.category)}</span>` : ''}
            </div>
        </button>`;
    }).join('');
}

// ===== فتح كتاب =====
function openBook(id) {
    const book = site.books.find(b => String(b.id) === String(id));
    if (!book) return;

    lastFocus = document.activeElement;
    $('modalTitle').textContent = book.title + (book.author ? ' - ' + book.author : '');
    $('modalContent').textContent = book.content || '';

    const file = safeUrl(book.file);
    const box = $('modalFile');
    box.innerHTML = '';
    if (file) {
        const a = document.createElement('a');
        a.href = file;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'file-link';
        a.textContent = /\.pdf$/i.test(file) ? '📄 فتح الكتاب (PDF)' : '📎 فتح / تحميل الملف';
        box.appendChild(a);
    }
    box.hidden = !file;

    $('readerModal').classList.add('active');
    document.body.style.overflow = 'hidden';
    $('closeModal').focus();
}

function closeModal() {
    if (!$('readerModal').classList.contains('active')) return;
    $('readerModal').classList.remove('active');
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
}

// ===== الأحداث =====
$('searchInput').addEventListener('input', e => {
    currentSearch = e.target.value;
    renderBooks();
});

$('filterBar').addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    currentFilter = btn.dataset.category;
    renderFilters();
    renderBooks();
});

$('booksGrid').addEventListener('click', e => {
    const card = e.target.closest('.book-card');
    if (card) openBook(card.dataset.id);
});

$('closeModal').addEventListener('click', closeModal);
$('readerModal').addEventListener('click', e => { if (e.target.id === 'readerModal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// ===== الوضع الليلي (يحترم إعداد الجهاز عند أول زيارة) =====
function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    $('themeToggle').textContent = theme === 'dark' ? '☀️' : '🌙';
}

$('themeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    setTheme(next);
    store.set('theme', next);
});

setTheme(store.get('theme') ||
    (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

loadSite();
