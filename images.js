// =============================================================
// images.js
// Local image handling: resize on add, edit-form carousel,
// preview-pane carousel, lightbox. Upload-to-cloud is in supabase.js.
// Depends on: state.js, supabase.js
// =============================================================
'use strict';

// Resize an uploaded File to a JPEG data URL with max dimension.
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
          if (width > height) {
            height = Math.round(height * MAX_IMAGE_DIM / width);
            width = MAX_IMAGE_DIM;
          } else {
            width = Math.round(width * MAX_IMAGE_DIM / height);
            height = MAX_IMAGE_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', IMAGE_QUALITY));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Edit-form carousel (with remove button, dots, nav)
function renderImageCarousel() {
  const carousel = document.getElementById('imageCarousel');
  carousel.innerHTML = '';
  if (editingImages.length === 0) return;

  if (currentImageIndex >= editingImages.length) currentImageIndex = editingImages.length - 1;
  if (currentImageIndex < 0) currentImageIndex = 0;

  const total = editingImages.length;
  const current = editingImages[currentImageIndex];

  const img = document.createElement('img');
  img.alt = 'รูปที่ ' + (currentImageIndex + 1);
  img.className = 'carousel-img';
  setImageElement(img, current);
  img.addEventListener('click', () => openLightboxFor(current));
  carousel.appendChild(img);

  const counter = document.createElement('div');
  counter.className = 'carousel-counter';
  counter.textContent = (currentImageIndex + 1) + ' / ' + total;
  carousel.appendChild(counter);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'carousel-remove';
  removeBtn.setAttribute('aria-label', 'ลบรูปนี้');
  removeBtn.textContent = '×';
  removeBtn.addEventListener('click', () => {
    editingImages.splice(currentImageIndex, 1);
    if (currentImageIndex >= editingImages.length) {
      currentImageIndex = Math.max(0, editingImages.length - 1);
    }
    renderImageCarousel();
    // NOTE: keep image in Drive — old revisions may still reference it.
  });
  carousel.appendChild(removeBtn);

  if (total > 1) {
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'carousel-nav prev';
    prev.setAttribute('aria-label', 'รูปก่อนหน้า');
    prev.textContent = '‹';
    prev.addEventListener('click', () => {
      currentImageIndex = (currentImageIndex - 1 + total) % total;
      renderImageCarousel();
    });
    carousel.appendChild(prev);

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'carousel-nav next';
    next.setAttribute('aria-label', 'รูปถัดไป');
    next.textContent = '›';
    next.addEventListener('click', () => {
      currentImageIndex = (currentImageIndex + 1) % total;
      renderImageCarousel();
    });
    carousel.appendChild(next);

    const dots = document.createElement('div');
    dots.className = 'carousel-dots';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('div');
      dot.className = 'carousel-dot' + (i === currentImageIndex ? ' active' : '');
      dot.addEventListener('click', () => {
        currentImageIndex = i;
        renderImageCarousel();
      });
      dots.appendChild(dot);
    }
    carousel.appendChild(dots);
  }
}

// Read-only carousel used in preview pane
function buildPreviewCarousel(images) {
  const wrapper = document.createElement('div');
  wrapper.className = 'image-carousel';
  let idx = 0;
  function paint() {
    wrapper.innerHTML = '';
    const total = images.length;
    if (total === 0) return;
    const img = document.createElement('img');
    img.alt = 'รูปที่ ' + (idx + 1);
    img.className = 'carousel-img';
    setImageElement(img, images[idx]);
    img.addEventListener('click', () => openLightboxFor(images[idx]));
    wrapper.appendChild(img);

    const counter = document.createElement('div');
    counter.className = 'carousel-counter';
    counter.textContent = (idx + 1) + ' / ' + total;
    wrapper.appendChild(counter);

    if (total > 1) {
      const prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'carousel-nav prev';
      prev.setAttribute('aria-label', 'รูปก่อนหน้า');
      prev.textContent = '‹';
      prev.addEventListener('click', () => { idx = (idx - 1 + total) % total; paint(); });
      wrapper.appendChild(prev);

      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'carousel-nav next';
      next.setAttribute('aria-label', 'รูปถัดไป');
      next.textContent = '›';
      next.addEventListener('click', () => { idx = (idx + 1) % total; paint(); });
      wrapper.appendChild(next);

      const dots = document.createElement('div');
      dots.className = 'carousel-dots';
      for (let i = 0; i < total; i++) {
        const dot = document.createElement('div');
        dot.className = 'carousel-dot' + (i === idx ? ' active' : '');
        dot.addEventListener('click', () => { idx = i; paint(); });
        dots.appendChild(dot);
      }
      wrapper.appendChild(dots);
    }
  }
  paint();
  return wrapper;
}

// Accept files from input/drop, resize, store locally, upload in background.
async function addImageFiles(files) {
  const remaining = MAX_IMAGES - editingImages.length;
  if (remaining <= 0) {
    toast('สูงสุด ' + MAX_IMAGES + ' รูปต่องาน');
    return;
  }
  const accepted = Array.from(files)
    .filter(f => f.type.startsWith('image/'))
    .slice(0, remaining);
  if (!accepted.length) {
    toast('กรุณาเลือกไฟล์รูปภาพ');
    return;
  }
  try {
    for (const file of accepted) {
      const dataUrl = await resizeImage(file);
      const img = { dataUrl }; // show locally immediately via data URL
      editingImages.push(img);
      currentImageIndex = editingImages.length - 1;
      renderImageCarousel();
      // Upload to Supabase Storage in background; replace data URL with public URL once done
      uploadImageToCloud(dataUrl).then(({ url, path }) => {
        img.url = url;
        img.path = path;
        delete img.dataUrl; // shrink memory + ensures we save the public URL, not the inlined data
        renderImageCarousel();
      }).catch(e => {
        console.error('Image upload:', e);
        toast('อัปโหลดรูปไม่สำเร็จ');
      });
    }
  } catch (err) {
    toast('โหลดรูปไม่สำเร็จ');
  }
}

// Lightbox
function openLightbox(src) {
  const lb = document.getElementById('lightbox');
  lb.querySelector('img').src = src;
  lb.classList.add('open');
}
function closeLightbox() {
  document.getElementById('lightbox').classList.remove('open');
}
function openLightboxFor(img) {
  img = normalizeImage(img);
  if (!img) return;
  const direct = getImageSrc(img);
  if (direct) openLightbox(direct);
}
