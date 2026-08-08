'use strict';

/**
 * Подключение HTML-партиалов (header/footer) в разметку страницы.
 *
 * Важно: fetch работает только по протоколу http(s).
 * При открытии файла напрямую (file://) браузер заблокирует запрос — нужен локальный сервер.
 */

/** Белый список партиалов: запрещает загрузить произвольный путь, подставленный в data-include. */
const ALLOWED_PARTIALS = new Set(['header.html', 'footer.html']);

/**
 * Загружает партиал и вставляет его содержимое в элемент-контейнер.
 * @param {HTMLElement} host — элемент с атрибутом data-include
 */
async function includePartial(host) {
  const src = host.dataset.include;

  if (!ALLOWED_PARTIALS.has(src)) {
    console.error(`[include] Путь "${src}" не в белом списке — загрузка отменена.`);
    return;
  }

  try {
    const response = await fetch(src, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const html = await response.text();

    // Парсим в изолированном документе, а не через innerHTML напрямую:
    // так можно вырезать потенциальные <script> до вставки в живой DOM.
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    parsed.querySelectorAll('script').forEach((node) => node.remove());

    host.replaceChildren(...parsed.body.childNodes);
  } catch (error) {
    console.error(`[include] Не удалось загрузить "${src}":`, error);
  }
}

/** Подсвечивает ссылку текущей страницы в шапке. */
function markActiveLink() {
  const current = location.pathname.split('/').pop() || 'index.html';

  document.querySelectorAll('.header__link').forEach((link) => {
    if (link.getAttribute('href') === current) {
      link.setAttribute('aria-current', 'page');
    }
  });
}

/**
 * Предпросмотр PDF в модальном окне.
 *
 * Ссылка остаётся обычной <a href="cv.pdf"> — без JS файл просто откроется в браузере.
 * JS перехватывает клик и показывает тот же файл во встроенном окне.
 */

/** Белый список PDF: не даёт открыть во фрейме произвольный адрес из разметки. */
const ALLOWED_PDF = new Set(['cv.pdf']);

/** Ленивая инициализация: окно создаётся один раз при первом открытии. */
let pdfModal = null;

function createPdfModal() {
  const dialog = document.createElement('dialog');
  dialog.className = 'pdf-modal';

  const close = document.createElement('button');
  close.className = 'pdf-modal__close';
  close.type = 'button';
  close.textContent = 'закрыть';
  close.addEventListener('click', () => dialog.close());

  const frame = document.createElement('iframe');
  frame.className = 'pdf-modal__frame';
  frame.title = 'предпросмотр cv';

  dialog.append(close, frame);

  // Клик по подложке закрывает окно
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  // Выгружаем PDF при закрытии, чтобы не держать его в памяти
  dialog.addEventListener('close', () => frame.removeAttribute('src'));

  document.body.append(dialog);
  return { dialog, frame };
}

function openPdfPreview(src) {
  pdfModal ??= createPdfModal();
  pdfModal.frame.src = src;
  pdfModal.dialog.showModal();
}

/**
 * Делегированный обработчик: ловит клики по любым [data-pdf],
 * включая ссылки внутри партиалов, подгруженных позже.
 */
function initPdfPreview() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-pdf]');
    if (!link) return;

    const src = link.getAttribute('href');
    if (!ALLOWED_PDF.has(src)) return;   // не в списке — открываем обычной ссылкой

    event.preventDefault();
    openPdfPreview(src);
  });
}

/**
 * Просмотрщик картинок галереи. Только десктоп — на узких экранах клик игнорируется.
 */

/** Ниже этой ширины просмотрщик не открывается (совпадает с брейкпоинтом в styles.css). */
const VIEWER_MEDIA = '(min-width: 769px)';

let viewer = null;
let viewerSources = [];
let viewerIndex = 0;

function createViewer() {
  const dialog = document.createElement('dialog');
  dialog.className = 'viewer';

  const inner = document.createElement('div');
  inner.className = 'viewer__inner';

  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'viewer__btn';
  prev.textContent = 'назад';
  prev.addEventListener('click', () => showViewerImage(viewerIndex - 1));

  const image = document.createElement('img');
  image.className = 'viewer__img';
  image.alt = '';

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'viewer__btn';
  next.textContent = 'далее';
  next.addEventListener('click', () => showViewerImage(viewerIndex + 1));

  inner.append(prev, image, next);
  dialog.append(inner);

  // Клик мимо композиции закрывает просмотрщик
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => image.removeAttribute('src'));

  document.body.append(dialog);
  return { dialog, image };
}

/** Показывает картинку по индексу. Переключение зациклено в обе стороны. */
function showViewerImage(index) {
  const total = viewerSources.length;
  viewerIndex = (index + total) % total;
  viewer.image.src = viewerSources[viewerIndex];
}

function initViewer() {
  const gallery = document.querySelector('.gallery');
  if (!gallery) return;

  viewerSources = [...gallery.querySelectorAll('.card__img')].map((img) => img.getAttribute('src'));

  gallery.addEventListener('click', (event) => {
    const image = event.target.closest('.card__img');
    if (!image || !window.matchMedia(VIEWER_MEDIA).matches) return;

    viewer ??= createViewer();
    showViewerImage(viewerSources.indexOf(image.getAttribute('src')));
    viewer.dialog.showModal();
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const hosts = document.querySelectorAll('[data-include]');
  await Promise.all([...hosts].map(includePartial));
  markActiveLink();
  initPdfPreview();
  initViewer();
});
