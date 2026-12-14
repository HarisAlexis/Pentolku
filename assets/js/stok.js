/* ==========================================================================
   PENTOL ASIK DIGITAL — STOK BAHAN BAKU, MUTASI & KOMPOSISI PRODUK (PHASE 3)
   Pengurangan stok otomatis hanya terjadi jika pemilik telah mengisi komposisi.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const UNIT_OPTIONS = ['gram', 'kg', 'butir', 'buah', 'pcs', 'pack', 'liter', 'ml', 'ons'];
  let activeTab = 'ingredients'; // 'ingredients' | 'movements' | 'recipes'
  let searchQuery = '';
  let eventsBound = false;

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('#page-stok .tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });
    document.querySelectorAll('#page-stok .tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `stok-tab-${tab}`);
    });

    if (tab === 'ingredients') renderIngredientsTable();
    if (tab === 'movements') renderMovementsTable();
    if (tab === 'recipes') renderRecipesPanel();
  }

  function renderLowStockBanner(ingredients) {
    const banner = document.getElementById('stok-low-banner');
    if (!banner) return;
    const lowItems = ingredients.filter((i) => Number(i.stock) <= Number(i.minStock));
    if (lowItems.length === 0) {
      banner.classList.add('hidden');
      return;
    }

    banner.classList.remove('hidden');
    banner.innerHTML = `
      <i data-lucide="alert-triangle"></i>
      <div>
        <strong>Notifikasi Stok Menipis (${lowItems.length} Bahan Baku)</strong>
        <span>${lowItems
          .map((i) => `${window.AppUtils.escapeHTML(i.name)}: sisa ${i.stock} ${window.AppUtils.escapeHTML(i.unit)} (min. ${i.minStock})`)
          .join(' &bull; ')}</span>
      </div>
    `;
  }

  function renderIngredientsTable() {
    const tbody = document.getElementById('stok-ingredients-tbody');
    if (!tbody || !window.PentolStorage) return;

    const allIngredients = window.PentolStorage.getIngredients();
    renderLowStockBanner(allIngredients);

    const filtered = allIngredients.filter((item) => {
      if (!searchQuery) return true;
      return (
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.unit || '').toLowerCase().includes(searchQuery.toLowerCase())
      );
    });

    if (allIngredients.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state-compact">
              <i data-lucide="boxes"></i>
              <p>Belum ada data bahan baku. Klik "Tambah Bahan Baku" untuk mulai mencatat stok gudang.</p>
            </div>
          </td>
        </tr>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state-compact">
              <i data-lucide="search"></i>
              <p>Tidak ditemukan bahan baku dengan kata kunci "${window.AppUtils.escapeHTML(searchQuery)}".</p>
            </div>
          </td>
        </tr>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    tbody.innerHTML = filtered
      .map((item) => {
        const isLow = Number(item.stock) <= Number(item.minStock);
        return `
          <tr class="${isLow ? 'row-warning' : ''}">
            <td><strong>${window.AppUtils.escapeHTML(item.name)}</strong></td>
            <td><strong>${item.stock}</strong> ${window.AppUtils.escapeHTML(item.unit)}</td>
            <td>${item.minStock} ${window.AppUtils.escapeHTML(item.unit)}</td>
            <td>
              <span class="badge ${isLow ? 'badge-danger' : 'badge-success'}">
                ${isLow ? 'Stok Menipis' : 'Aman'}
              </span>
            </td>
            <td>${window.AppUtils.escapeHTML(window.AppUtils.formatDateTimeShortID(item.updatedAt))}</td>
            <td>
              <div class="table-actions">
                <button type="button" class="btn btn-secondary btn-xs" data-action="adjust-stock" data-id="${item.id}" title="Stok Masuk / Keluar / Penyesuaian">
                  <i data-lucide="arrow-up-down"></i>
                  <span>Mutasi</span>
                </button>
                <button type="button" class="btn btn-secondary btn-xs" data-action="edit-ing" data-id="${item.id}" title="Edit Bahan Baku">
                  <i data-lucide="pencil"></i>
                </button>
                <button type="button" class="btn btn-outline-danger btn-xs" data-action="delete-ing" data-id="${item.id}" title="Hapus Bahan Baku">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    window.AppUtils.refreshIcons();
  }

  function renderMovementsTable() {
    const tbody = document.getElementById('stok-movements-tbody');
    if (!tbody || !window.PentolStorage) return;

    const movements = window.PentolStorage.getStockMovements();
    if (movements.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state-compact">
              <i data-lucide="history"></i>
              <p>Belum ada riwayat pergerakan stok bahan baku.</p>
            </div>
          </td>
        </tr>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    tbody.innerHTML = movements
      .slice(0, 100)
      .map((m) => {
        const badgeClass =
          m.type === 'Stok Masuk' || m.type === 'Stok Awal'
            ? 'badge-success'
            : m.type === 'Stok Keluar' || m.type === 'Penjualan Otomatis'
            ? 'badge-amber'
            : 'badge-navy';
        return `
          <tr>
            <td>${window.AppUtils.escapeHTML(window.AppUtils.formatDateTimeShortID(m.createdAt))}</td>
            <td><strong>${window.AppUtils.escapeHTML(m.ingredientName)}</strong></td>
            <td><span class="badge ${badgeClass}">${window.AppUtils.escapeHTML(m.type)}</span></td>
            <td><strong>${m.quantity}</strong> ${window.AppUtils.escapeHTML(m.unit)}</td>
            <td>${m.beforeStock} &rarr; <strong>${m.afterStock}</strong> ${window.AppUtils.escapeHTML(m.unit)}</td>
            <td>${window.AppUtils.escapeHTML(m.note || '-')}</td>
          </tr>
        `;
      })
      .join('');

    window.AppUtils.refreshIcons();
  }

  function renderRecipesPanel() {
    const selectEl = document.getElementById('recipe-product-select');
    const container = document.getElementById('recipe-editor-container');
    if (!selectEl || !container || !window.PentolStorage) return;

    const products = window.PentolStorage.getProducts();
    const ingredients = window.PentolStorage.getIngredients();

    const prevValue = selectEl.value;
    selectEl.innerHTML = `<option value="">-- Pilih Produk Pentol --</option>`;
    products.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} (${p.category})`;
      selectEl.appendChild(opt);
    });

    if (prevValue && products.some((p) => p.id === prevValue)) {
      selectEl.value = prevValue;
    } else if (products.length > 0 && !selectEl.value) {
      selectEl.value = products[0].id;
    }

    if (products.length === 0) {
      container.innerHTML = `
        <div class="empty-state-compact">
          <i data-lucide="utensils"></i>
          <p>Belum ada produk pentol. Tambahkan produk di menu <strong>Data Produk</strong> terlebih dahulu untuk mengatur komposisinya.</p>
        </div>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    if (ingredients.length === 0) {
      container.innerHTML = `
        <div class="empty-state-compact">
          <i data-lucide="boxes"></i>
          <p>Belum ada data bahan baku. Tambahkan bahan baku terlebih dahulu pada tab <strong>Daftar Bahan Baku</strong>.</p>
        </div>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    const selectedProductId = selectEl.value;
    if (!selectedProductId) {
      container.innerHTML = `<p class="text-muted">Pilih produk pentol di atas untuk mengatur komposisi bahan bakunya.</p>`;
      return;
    }

    const existingRecipe = window.PentolStorage.getRecipeByProductId(selectedProductId);
    renderRecipeRowsUI(selectedProductId, existingRecipe, ingredients);
  }

  function renderRecipeRowsUI(productId, recipeItems, ingredients) {
    const container = document.getElementById('recipe-editor-container');
    if (!container) return;

    const rows = recipeItems.length > 0 ? recipeItems : [];

    const buildRowHTML = (item = { ingredientId: '', quantity: '' }) => `
      <div class="recipe-row">
        <select class="form-control recipe-ing-select">
          <option value="">-- Pilih Bahan Baku --</option>
          ${ingredients
            .map(
              (ing) =>
                `<option value="${ing.id}" ${item.ingredientId === ing.id ? 'selected' : ''}>${window.AppUtils.escapeHTML(ing.name)} (${window.AppUtils.escapeHTML(ing.unit)})</option>`
            )
            .join('')}
        </select>
        <input type="number" class="form-control recipe-qty-input" min="0.001" step="any" placeholder="Takaran per 1 porsi/unit" value="${item.quantity || ''}">
        <button type="button" class="btn btn-outline-danger btn-sm recipe-remove-row" title="Hapus baris">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `;

    container.innerHTML = `
      <div class="info-callout">
        <i data-lucide="info"></i>
        <span>Pengurangan stok otomatis saat penjualan <strong>hanya berjalan</strong> jika komposisi bahan baku produk ini sudah diisi dan disimpan oleh pemilik.</span>
      </div>
      <div id="recipe-rows-list" class="recipe-rows-list">
        ${rows.length > 0 ? rows.map(buildRowHTML).join('') : buildRowHTML()}
      </div>
      <div class="recipe-editor-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-add-recipe-row">
          <i data-lucide="plus"></i>
          <span>Tambah Baris Bahan</span>
        </button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-save-recipe">
          <i data-lucide="save"></i>
          <span>Simpan Komposisi Produk</span>
        </button>
      </div>
    `;

    document.getElementById('btn-add-recipe-row')?.addEventListener('click', () => {
      const listEl = document.getElementById('recipe-rows-list');
      if (!listEl) return;
      const wrapper = document.createElement('div');
      wrapper.innerHTML = buildRowHTML();
      listEl.appendChild(wrapper.firstElementChild);
      window.AppUtils.refreshIcons();
    });

    document.getElementById('recipe-rows-list')?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('.recipe-remove-row');
      if (!removeBtn) return;
      removeBtn.closest('.recipe-row')?.remove();
    });

    document.getElementById('btn-save-recipe')?.addEventListener('click', () => {
      const rowEls = document.querySelectorAll('#recipe-rows-list .recipe-row');
      const items = [];
      const seenIng = new Set();

      for (const row of rowEls) {
        const ingredientId = row.querySelector('.recipe-ing-select')?.value || '';
        const qtyRaw = row.querySelector('.recipe-qty-input')?.value;
        const qty = Number(qtyRaw);

        if (!ingredientId && !qtyRaw) continue;
        if (!ingredientId || Number.isNaN(qty) || qty <= 0) {
          window.AppUtils.showToast({
            title: 'Komposisi Belum Lengkap',
            message: 'Pastikan setiap baris memilih bahan baku dan mengisi takaran lebih dari 0.',
            type: 'warning'
          });
          return;
        }
        if (seenIng.has(ingredientId)) {
          window.AppUtils.showToast({
            title: 'Bahan Duplikat',
            message: 'Satu bahan baku cukup dimasukkan satu kali pada produk yang sama.',
            type: 'warning'
          });
          return;
        }
        seenIng.add(ingredientId);
        items.push({ ingredientId, quantity: qty });
      }

      window.PentolStorage.saveRecipeForProduct(productId, items);
      window.AppUtils.showToast({
        title: 'Komposisi Disimpan',
        message: items.length > 0 ? `${items.length} bahan baku terhubung ke produk ini.` : 'Komposisi produk dikosongkan.',
        type: 'success'
      });
    });

    window.AppUtils.refreshIcons();
  }

  function openIngredientModal(ingredientId = null) {
    const isEdit = Boolean(ingredientId);
    const ing = isEdit ? window.PentolStorage.getIngredients().find((i) => i.id === ingredientId) : null;
    if (isEdit && !ing) return;

    const unitChoices = Array.from(new Set([...UNIT_OPTIONS, ...(ing?.unit ? [ing.unit] : [])]));

    window.AppUtils.openModal({
      title: isEdit ? 'Edit Bahan Baku' : 'Tambah Bahan Baku',
      bodyHTML: `
        <form id="ing-form" class="modal-form" novalidate>
          <div class="form-group">
            <label for="ing-name">Nama Bahan Baku *</label>
            <input type="text" id="ing-name" class="form-control" placeholder="Contoh: Daging Sapi Giling, Tepung Tapioka, Telur Puyuh" value="${window.AppUtils.escapeHTML(ing?.name || '')}" required>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label for="ing-unit">Satuan *</label>
              <select id="ing-unit" class="form-control">
                ${unitChoices.map((u) => `<option value="${window.AppUtils.escapeHTML(u)}" ${ing?.unit === u ? 'selected' : ''}>${window.AppUtils.escapeHTML(u)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label for="ing-min-stock">Batas Stok Minimum *</label>
              <input type="number" id="ing-min-stock" class="form-control" min="0" step="any" value="${ing ? ing.minStock : 0}" required>
            </div>
          </div>
          ${
            isEdit
              ? `<p class="form-hint">Untuk menambah/mengurangi jumlah stok saat ini (${ing.stock} ${window.AppUtils.escapeHTML(ing.unit)}), gunakan tombol <strong>Mutasi</strong> agar tercatat di riwayat pergerakan stok.</p>`
              : `<div class="form-group">
                   <label for="ing-initial-stock">Stok Awal</label>
                   <input type="number" id="ing-initial-stock" class="form-control" min="0" step="any" value="0">
                 </div>`
          }
        </form>
      `,
      buttons: [
        { label: 'Batal', className: 'btn btn-secondary' },
        {
          label: isEdit ? 'Simpan Perubahan' : 'Simpan Bahan Baku',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const name = document.getElementById('ing-name')?.value.trim() || '';
            const unit = document.getElementById('ing-unit')?.value || 'gram';
            const minStock = Number(document.getElementById('ing-min-stock')?.value || 0);
            const initialStock = isEdit ? ing.stock : Number(document.getElementById('ing-initial-stock')?.value || 0);

            if (!name) {
              window.AppUtils.showToast({ title: 'Validasi', message: 'Nama bahan baku wajib diisi.', type: 'warning' });
              return;
            }
            if (Number.isNaN(minStock) || minStock < 0 || Number.isNaN(initialStock) || initialStock < 0) {
              window.AppUtils.showToast({ title: 'Validasi', message: 'Nilai stok tidak boleh negatif.', type: 'warning' });
              return;
            }

            window.PentolStorage.upsertIngredient({
              id: ing?.id,
              name,
              unit,
              minStock,
              stock: initialStock
            });
            window.AppUtils.closeModal();
            renderIngredientsTable();
            window.AppUtils.showToast({
              title: isEdit ? 'Bahan Baku Diperbarui' : 'Bahan Baku Ditambahkan',
              message: name,
              type: 'success'
            });
          }
        }
      ]
    });
  }

  function openStockAdjustModal(ingredientId) {
    const ing = window.PentolStorage.getIngredients().find((i) => i.id === ingredientId);
    if (!ing) return;

    window.AppUtils.openModal({
      title: `Mutasi Stok — ${ing.name}`,
      bodyHTML: `
        <div class="modal-info-strip">
          <span>Stok Saat Ini:</span>
          <strong>${ing.stock} ${window.AppUtils.escapeHTML(ing.unit)}</strong>
        </div>
        <form id="stock-adjust-form" class="modal-form" novalidate>
          <div class="form-group">
            <label for="adj-mode">Jenis Mutasi *</label>
            <select id="adj-mode" class="form-control">
              <option value="masuk">Stok Masuk (+)</option>
              <option value="keluar">Stok Keluar (-)</option>
              <option value="penyesuaian">Penyesuaian Stok (Set Nilai Akhir)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="adj-amount" id="adj-amount-label">Jumlah (${window.AppUtils.escapeHTML(ing.unit)}) *</label>
            <input type="number" id="adj-amount" class="form-control" min="0" step="any" placeholder="Masukkan jumlah" required>
          </div>
          <div class="form-group">
            <label for="adj-note">Catatan</label>
            <input type="text" id="adj-note" class="form-control" placeholder="Contoh: Belanja pasar pagi / Koreksi stok opname">
          </div>
        </form>
      `,
      buttons: [
        { label: 'Batal', className: 'btn btn-secondary' },
        {
          label: 'Simpan Mutasi',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const mode = document.getElementById('adj-mode')?.value || 'masuk';
            const rawVal = document.getElementById('adj-amount')?.value;
            const amount = Number(rawVal);
            const note = document.getElementById('adj-note')?.value.trim() || '';

            if (rawVal === '' || Number.isNaN(amount)) {
              window.AppUtils.showToast({ title: 'Validasi', message: 'Masukkan jumlah stok yang valid.', type: 'warning' });
              return;
            }

            try {
              const updated = window.PentolStorage.adjustIngredientStock({
                ingredientId: ing.id,
                mode,
                amount,
                note
              });
              window.AppUtils.closeModal();
              renderIngredientsTable();
              window.AppUtils.showToast({
                title: 'Stok Diperbarui',
                message: `${updated.name} sekarang ${updated.stock} ${updated.unit}.`,
                type: 'success'
              });
            } catch (err) {
              window.AppUtils.showToast({ title: 'Gagal Memproses Mutasi', message: err.message, type: 'error' });
            }
          }
        }
      ]
    });

    const modeSelect = document.getElementById('adj-mode');
    const amountLabel = document.getElementById('adj-amount-label');
    modeSelect?.addEventListener('change', () => {
      if (!amountLabel) return;
      amountLabel.textContent =
        modeSelect.value === 'penyesuaian'
          ? `Stok Akhir Seharusnya (${ing.unit}) *`
          : `Jumlah (${ing.unit}) *`;
    });
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById('btn-add-ingredient')?.addEventListener('click', () => openIngredientModal(null));

    document.getElementById('stok-search-input')?.addEventListener('input', (e) => {
      searchQuery = e.target.value || '';
      renderIngredientsTable();
    });

    document.querySelectorAll('#page-stok .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    document.getElementById('recipe-product-select')?.addEventListener('change', () => {
      renderRecipesPanel();
    });

    document.getElementById('stok-ingredients-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      if (!id) return;

      if (action === 'adjust-stock') {
        openStockAdjustModal(id);
      } else if (action === 'edit-ing') {
        openIngredientModal(id);
      } else if (action === 'delete-ing') {
        const ing = window.PentolStorage.getIngredients().find((i) => i.id === id);
        if (!ing) return;
        window.AppUtils.confirmDialog({
          title: 'Hapus Bahan Baku',
          message: `Hapus bahan baku "${ing.name}"? Bahan ini juga akan dilepas dari komposisi produk terkait.`,
          confirmLabel: 'Ya, Hapus',
          onConfirm: () => {
            window.PentolStorage.deleteIngredient(id);
            renderIngredientsTable();
            window.AppUtils.showToast({ title: 'Bahan Baku Dihapus', message: ing.name, type: 'info' });
          }
        });
      }
    });
  }

  function render() {
    bindEvents();
    switchTab(activeTab);
  }

  window.PentolStok = {
    render
  };
})(window, document);

