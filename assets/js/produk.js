/* ==========================================================================
   PENTOL ASIK DIGITAL — MANAJEMEN DATA PRODUK PENTOL (PHASE 3)
   Khusus produk pentol (tanpa minuman). Harga diatur langsung oleh pemilik.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const PENTOL_CATEGORIES = [
    'Pentol Original',
    'Pentol Isi',
    'Pentol Tahu & Gorengan',
    'Paket Pentol'
  ];

  const filterState = {
    search: '',
    category: 'all',
    status: 'all'
  };

  let pendingImageDataUrl = null;
  let removeExistingImage = false;
  let eventsBound = false;

  async function renderProductList() {
    const grid = document.getElementById('produk-grid');
    const summaryEl = document.getElementById('produk-count-summary');
    if (!grid || !window.PentolStorage) return;

    const allProducts = window.PentolStorage.getProducts();
    const recipes = window.PentolStorage.getProductRecipes();

    const filtered = allProducts.filter((p) => {
      const matchSearch =
        !filterState.search ||
        p.name.toLowerCase().includes(filterState.search.toLowerCase()) ||
        (p.category || '').toLowerCase().includes(filterState.search.toLowerCase());
      const matchCat = filterState.category === 'all' || p.category === filterState.category;
      const matchStatus = filterState.status === 'all' || p.status === filterState.status;
      return matchSearch && matchCat && matchStatus;
    });

    if (summaryEl) {
      summaryEl.textContent = `Menampilkan ${filtered.length} dari ${allProducts.length} produk pentol`;
    }

    if (allProducts.length === 0) {
      grid.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <div class="empty-state-icon"><i data-lucide="utensils"></i></div>
          <h3>Belum Ada Data Produk Pentol</h3>
          <p>Silakan tambahkan menu pentol Anda sendiri (contoh: Pentol Tahu, Pentol Telur Puyuh, Pentol Daging) dan tentukan harga jual sesuai usaha Anda.</p>
          <button type="button" class="btn btn-primary" id="produk-empty-add-btn">
            <i data-lucide="plus"></i>
            <span>Tambah Produk Pentol</span>
          </button>
        </div>
      `;
      document.getElementById('produk-empty-add-btn')?.addEventListener('click', () => openProductModal(null));
      window.AppUtils.refreshIcons();
      return;
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <div class="empty-state-icon"><i data-lucide="search"></i></div>
          <h3>Produk Tidak Ditemukan</h3>
          <p>Tidak ada produk pentol yang sesuai dengan kata kunci atau filter yang dipilih.</p>
        </div>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    const mediaList = await Promise.all(
      filtered.map((p) => (p.hasImage ? window.PentolStorage.getMedia(`product_${p.id}`) : Promise.resolve(null)))
    );

    grid.innerHTML = filtered
      .map((product, idx) => {
        const imgSrc = mediaList[idx] || 'assets/images/no-image.svg';
        const recipeCount = recipes.filter((r) => r.productId === product.id).length;
        const isAvailable = product.status === 'tersedia';
        return `
          <article class="product-card">
            <div class="product-card-media">
              <img src="${imgSrc}" alt="${window.AppUtils.escapeHTML(product.name)}" loading="lazy">
              <span class="badge ${isAvailable ? 'badge-success' : 'badge-danger'} product-status-pill">
                ${isAvailable ? 'Tersedia' : 'Habis'}
              </span>
            </div>
            <div class="product-card-body">
              <span class="product-cat-label">${window.AppUtils.escapeHTML(product.category)}</span>
              <h4 class="product-title">${window.AppUtils.escapeHTML(product.name)}</h4>
              <div class="product-price">${window.AppUtils.formatRupiah(product.price)}</div>
              <div class="product-recipe-info">
                <i data-lucide="layers"></i>
                <span>${recipeCount > 0 ? `Komposisi: ${recipeCount} bahan` : 'Komposisi bahan belum diatur'}</span>
              </div>
            </div>
            <div class="product-card-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit-product" data-id="${product.id}">
                <i data-lucide="pencil"></i>
                <span>Edit</span>
              </button>
              <button type="button" class="btn btn-outline-danger btn-sm" data-action="delete-product" data-id="${product.id}">
                <i data-lucide="trash-2"></i>
                <span>Hapus</span>
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    window.AppUtils.refreshIcons();
  }

  async function openProductModal(productId) {
    const isEdit = Boolean(productId);
    const product = isEdit
      ? window.PentolStorage.getProducts().find((p) => p.id === productId)
      : null;

    if (isEdit && !product) return;

    pendingImageDataUrl = null;
    removeExistingImage = false;
    const currentImage =
      isEdit && product.hasImage ? await window.PentolStorage.getMedia(`product_${product.id}`) : null;

    const categoryOptions = PENTOL_CATEGORIES.map(
      (cat) =>
        `<option value="${window.AppUtils.escapeHTML(cat)}" ${
          product?.category === cat ? 'selected' : ''
        }>${window.AppUtils.escapeHTML(cat)}</option>`
    ).join('');

    window.AppUtils.openModal({
      title: isEdit ? 'Edit Produk Pentol' : 'Tambah Produk Pentol',
      bodyHTML: `
        <form id="product-form" class="modal-form" novalidate>
          <div class="form-group">
            <label for="prd-name">Nama Produk Pentol *</label>
            <input type="text" id="prd-name" class="form-control" placeholder="Contoh: Pentol Tahu, Pentol Telur Puyuh, Pentol Daging" value="${window.AppUtils.escapeHTML(product?.name || '')}" required>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label for="prd-category">Kategori Pentol *</label>
              <select id="prd-category" class="form-control">
                ${categoryOptions}
              </select>
            </div>
            <div class="form-group">
              <label for="prd-status">Status Ketersediaan *</label>
              <select id="prd-status" class="form-control">
                <option value="tersedia" ${product?.status !== 'habis' ? 'selected' : ''}>Tersedia</option>
                <option value="habis" ${product?.status === 'habis' ? 'selected' : ''}>Habis</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label for="prd-price">Harga Jual (Rp) *</label>
            <input type="number" id="prd-price" class="form-control" min="0" step="100" placeholder="Masukkan harga jual (Rp)" value="${product ? Number(product.price) : ''}" required>
            <small class="form-hint">Harga diatur sepenuhnya oleh pemilik usaha. Hanya produk pentol yang dikelola.</small>
          </div>

          <div class="form-group">
            <label for="prd-photo">Foto Produk Pentol (Opsional)</label>
            <div class="image-upload-box">
              <img id="prd-photo-preview" src="${currentImage || 'assets/images/no-image.svg'}" alt="Preview foto produk" class="image-upload-preview">
              <div class="image-upload-controls">
                <input type="file" id="prd-photo" accept="image/*" class="form-control-file">
                <button type="button" id="prd-photo-remove" class="btn btn-outline-danger btn-sm ${currentImage ? '' : 'hidden'}">
                  <i data-lucide="x"></i>
                  <span>Hapus Foto</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      `,
      buttons: [
        { label: 'Batal', className: 'btn btn-secondary' },
        {
          label: isEdit ? 'Simpan Perubahan' : 'Simpan Produk',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: async () => {
            const name = document.getElementById('prd-name')?.value.trim() || '';
            const category = document.getElementById('prd-category')?.value || PENTOL_CATEGORIES[0];
            const status = document.getElementById('prd-status')?.value || 'tersedia';
            const rawPrice = document.getElementById('prd-price')?.value;
            const price = Number(rawPrice);

            if (!name) {
              window.AppUtils.showToast({ title: 'Validasi', message: 'Nama produk pentol wajib diisi.', type: 'warning' });
              return;
            }
            if (rawPrice === '' || Number.isNaN(price) || price < 0) {
              window.AppUtils.showToast({ title: 'Validasi', message: 'Harga jual harus berupa angka valid (minimal 0).', type: 'warning' });
              return;
            }

            const hasImage = pendingImageDataUrl
              ? true
              : removeExistingImage
              ? false
              : Boolean(product?.hasImage);

            const saved = window.PentolStorage.upsertProduct({
              id: product?.id,
              name,
              category,
              price,
              status,
              hasImage
            });

            if (pendingImageDataUrl) {
              await window.PentolStorage.setMedia(`product_${saved.id}`, pendingImageDataUrl);
            } else if (removeExistingImage && product?.id) {
              await window.PentolStorage.deleteMedia(`product_${product.id}`);
            }

            window.AppUtils.closeModal();
            await renderProductList();
            window.AppUtils.showToast({
              title: isEdit ? 'Produk Diperbarui' : 'Produk Ditambahkan',
              message: `${saved.name} (${window.AppUtils.formatRupiah(saved.price)})`,
              type: 'success'
            });
          }
        }
      ]
    });

    const fileInput = document.getElementById('prd-photo');
    const previewImg = document.getElementById('prd-photo-preview');
    const removeBtn = document.getElementById('prd-photo-remove');

    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingImageDataUrl = await window.PentolStorage.imageFileToDataUrl(file, {
          maxWidth: 640,
          maxHeight: 480,
          quality: 0.85
        });
        removeExistingImage = false;
        if (previewImg) previewImg.src = pendingImageDataUrl;
        removeBtn?.classList.remove('hidden');
      } catch (err) {
        window.AppUtils.showToast({ title: 'Gagal Memuat Foto', message: err.message, type: 'error' });
      }
    });

    removeBtn?.addEventListener('click', () => {
      pendingImageDataUrl = null;
      removeExistingImage = true;
      if (fileInput) fileInput.value = '';
      if (previewImg) previewImg.src = 'assets/images/no-image.svg';
      removeBtn.classList.add('hidden');
    });
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById('btn-add-produk')?.addEventListener('click', () => openProductModal(null));

    document.getElementById('produk-search-input')?.addEventListener('input', (e) => {
      filterState.search = e.target.value || '';
      renderProductList();
    });

    document.getElementById('produk-filter-category')?.addEventListener('change', (e) => {
      filterState.category = e.target.value || 'all';
      renderProductList();
    });

    document.getElementById('produk-filter-status')?.addEventListener('change', (e) => {
      filterState.status = e.target.value || 'all';
      renderProductList();
    });

    document.getElementById('produk-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      if (!id) return;

      if (action === 'edit-product') {
        openProductModal(id);
      } else if (action === 'delete-product') {
        const product = window.PentolStorage.getProducts().find((p) => p.id === id);
        if (!product) return;
        window.AppUtils.confirmDialog({
          title: 'Hapus Produk Pentol',
          message: `Apakah Anda yakin ingin menghapus produk "${product.name}"? Komposisi bahan terkait juga akan dihapus.`,
          confirmLabel: 'Ya, Hapus Produk',
          onConfirm: async () => {
            await window.PentolStorage.deleteProduct(id);
            await renderProductList();
            window.AppUtils.showToast({
              title: 'Produk Dihapus',
              message: `${product.name} telah dihapus.`,
              type: 'info'
            });
          }
        });
      }
    });
  }

  function render() {
    bindEvents();
    const catSelect = document.getElementById('produk-filter-category');
    if (catSelect && catSelect.options.length <= 1) {
      PENTOL_CATEGORIES.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catSelect.appendChild(opt);
      });
    }
    renderProductList();
  }

  window.PentolProduk = {
    PENTOL_CATEGORIES,
    render
  };
})(window, document);

