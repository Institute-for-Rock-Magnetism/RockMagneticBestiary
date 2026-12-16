// Renders single or multi-image galleries for Microscopy and Grain Size tabs

function findImageCaption(meta = {}, fileName) {
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const targets = [
    `caption_${baseName}`.toLowerCase(),
    `caption_${fileName}`.toLowerCase()
  ];

  const match = Object.entries(meta).find(([key]) => targets.includes(key.trim().toLowerCase()));
  return match ? match[1] : baseName;
}

function stripHtml(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || '';
}

export function renderMicroscopyGallery(chartDiv, images, meta = {}, context, heading = 'Microscopy Images') {
  if (!chartDiv) return;

  const { activeMineral, activeSpecimen } = context;
  chartDiv.innerHTML = '';

  if (!images || images.length === 0) {
    chartDiv.innerHTML = '<p style="padding:2rem;color:#64748b;">No images found for this specimen.</p>';
    return;
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'gallery-wrapper';

  const title = document.createElement('h2');
  title.className = 'gallery-title';
  title.textContent = `${activeMineral} (${activeSpecimen}) — ${heading}`;
  wrapper.appendChild(title);

  const grid = document.createElement('div');
  grid.className = images.length === 1 ? 'gallery-grid single-image' : 'gallery-grid';

  images.forEach(({ fileName, url }) => {
    const captionHtml = findImageCaption(meta, fileName);

    const card = document.createElement('figure');
    card.className = 'gallery-card';

    const img = document.createElement('img');
    img.src = url;
    img.alt = stripHtml(captionHtml);
    img.loading = 'lazy';
    img.addEventListener('click', () => openLightbox(url, captionHtml));

    const caption = document.createElement('figcaption');
    caption.innerHTML = captionHtml;

    card.appendChild(img);
    card.appendChild(caption);
    grid.appendChild(card);
  });

  wrapper.appendChild(grid);
  chartDiv.appendChild(wrapper);
}

function openLightbox(url, captionHtml) {
  document.getElementById('image-lightbox')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'image-lightbox';
  overlay.className = 'image-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');

  const closeLightbox = () => {
    document.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') closeLightbox();
  };

  overlay.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', onKeyDown);

  const img = document.createElement('img');
  img.src = url;
  img.alt = stripHtml(captionHtml);

  const label = document.createElement('div');
  label.className = 'lightbox-caption';
  label.innerHTML = captionHtml;
  label.addEventListener('click', (e) => e.stopPropagation());

  overlay.appendChild(img);
  overlay.appendChild(label);
  document.body.appendChild(overlay);
}