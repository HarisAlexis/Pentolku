/* ==========================================================================
   PENTOL ASIK DIGITAL — KASIR / POINT OF SALE (PHASE 4)
   Katalog pentol, keranjang, Tunai, Transfer Bank, QRIS (Konfirmasi Manual),
   dan pencetakan struk pembayaran.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const posState = {
    search: '',
    category: 'all',
    cart: [], // [{ productId, productName, category, unitPrice, quantity }]
    paymentMethod: 'Tunai', // 'Tunai' | 'Transfer Bank' | 'QRIS'
    cashReceived: ''
  };

  let eventsBound = false;

  function getCartTotal() {
    return posState.cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  }

  function getCartCount() {
    return posState.cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  async function renderCatalog() {
    const grid = document.getElementById('kasir-catalog-grid');
    if (!grid || !window.PentolStorage) return;

    const allProducts = window.PentolStorage.getProducts();
    const filtered = allProducts.filter((p) => {
      const matchSearch =
        !posState.search ||
        p.name.toLowerCase().includes(posState.search.toLowerCase()) ||
        (p.category || '').toLowerCase().includes(posState.search.toLowerCase());
      const matchCat = posState.category === 'all' || p.category === posState.category;
      return matchSearch && matchCat;
    });

    if (allProducts.length === 0) {
      grid.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <div class="empty-state-icon"><i data-lucide="shopping-bag"></i></div>
          <h3>Katalog Produk Pentol Masih Kosong</h3>
          <p>Silakan tambahkan produk pentol terlebih dahulu melalui menu <strong>Data Produk</strong> agar dapat dipilih di kasir.</p>
        </div>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <div class="empty-state-icon"><i data-lucide="search"></i></div>
          <h3>Menu Tidak Ditemukan</h3>
          <p>Coba ubah kata kunci pencarian atau kategori pentol.</p>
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
        const isAvailable = product.status === 'tersedia';
        const inCart = posState.cart.find((c) => c.productId === product.id);
        return `
          <button
            type="button"
            class="pos-product-card ${isAvailable ? '' : 'is-disabled'}"
            data-product-id="${product.id}"
            ${isAvailable ? '' : 'disabled'}
          >
            <div class="pos-product-thumb">
              <img src="${imgSrc}" alt="${window.AppUtils.escapeHTML(product.name)}" loading="lazy">
              ${inCart ? `<span class="pos-cart-badge">${inCart.quantity}</span>` : ''}
              ${!isAvailable ? `<span class="pos-soldout-tag">Habis</span>` : ''}
            </div>
            <div class="pos-product-info">
              <span class="pos-product-cat">${window.AppUtils.escapeHTML(product.category)}</span>
              <strong>${window.AppUtils.escapeHTML(product.name)}</strong>
              <span class="pos-product-price">${window.AppUtils.formatRupiah(product.price)}</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function addToCart(productId) {
    const product = window.PentolStorage.getProducts().find((p) => p.id === productId);
    if (!product || product.status !== 'tersedia') return;

    const existing = posState.cart.find((item) => item.productId === product.id);
    if (existing) {
      existing.quantity += 1;
      existing.unitPrice = Number(product.price) || 0;
      existing.productName = product.name;
    } else {
      posState.cart.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        unitPrice: Number(product.price) || 0,
        quantity: 1
      });
    }

    renderCatalog();
    renderCart();
  }

  function updateCartQuantity(productId, deltaOrExact, isExact = false) {
    const idx = posState.cart.findIndex((i) => i.productId === productId);
    if (idx === -1) return;

    const nextQty = isExact ? Number(deltaOrExact) : posState.cart[idx].quantity + deltaOrExact;
    if (Number.isNaN(nextQty) || nextQty <= 0) {
      posState.cart.splice(idx, 1);
    } else {
      posState.cart[idx].quantity = Math.floor(nextQty);
    }

    renderCatalog();
    renderCart();
  }

  function clearCart() {
    posState.cart = [];
    posState.cashReceived = '';
    const cashInput = document.getElementById('kasir-cash-input');
    if (cashInput) cashInput.value = '';
    const noteInput = document.getElementById('kasir-payment-note');
    if (noteInput) noteInput.value = '';
    renderCatalog();
    renderCart();
  }

  function renderCart() {
    const listEl = document.getElementById('kasir-cart-items');
    const subtotalEl = document.getElementById('kasir-subtotal');
    const totalEl = document.getElementById('kasir-total');
    const countEl = document.getElementById('kasir-cart-count');
    const processBtn = document.getElementById('kasir-checkout-btn');
    if (!listEl) return;

    const total = getCartTotal();
    const totalItems = getCartCount();

    if (countEl) countEl.textContent = `${totalItems} item`;
    if (subtotalEl) subtotalEl.textContent = window.AppUtils.formatRupiah(total);
    if (totalEl) totalEl.textContent = window.AppUtils.formatRupiah(total);
    if (processBtn) processBtn.disabled = posState.cart.length === 0;

    if (posState.cart.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state-compact">
          <i data-lucide="shopping-cart"></i>
          <p>Keranjang masih kosong. Klik produk pentol di sebelah kiri untuk menambahkan pesanan.</p>
        </div>
      `;
      updatePaymentUI();
      window.AppUtils.refreshIcons();
      return;
    }

    listEl.innerHTML = posState.cart
      .map((item) => {
        const lineSubtotal = item.unitPrice * item.quantity;
        return `
          <div class="cart-item-row">
            <div class="cart-item-meta">
              <strong>${window.AppUtils.escapeHTML(item.productName)}</strong>
              <small>${window.AppUtils.formatRupiah(item.unitPrice)} / unit</small>
            </div>
            <div class="cart-item-controls">
              <div class="qty-stepper">
                <button type="button" class="qty-btn" data-cart-action="dec" data-id="${item.productId}" aria-label="Kurangi jumlah">-</button>
                <input type="number" class="qty-input" min="1" value="${item.quantity}" data-cart-qty="${item.productId}" aria-label="Jumlah ${window.AppUtils.escapeHTML(item.productName)}">
                <button type="button" class="qty-btn" data-cart-action="inc" data-id="${item.productId}" aria-label="Tambah jumlah">+</button>
              </div>
              <div class="cart-item-subtotal">${window.AppUtils.formatRupiah(lineSubtotal)}</div>
              <button type="button" class="icon-btn btn-remove-cart" data-cart-action="remove" data-id="${item.productId}" title="Hapus item" aria-label="Hapus item">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    updatePaymentUI();
    window.AppUtils.refreshIcons();
  }

  function updatePaymentUI() {
    const total = getCartTotal();
    const cashPanel = document.getElementById('kasir-cash-panel');
    const transferPanel = document.getElementById('kasir-transfer-panel');
    const qrisPanel = document.getElementById('kasir-qris-panel');
    const changeEl = document.getElementById('kasir-change-amount');
    const checkoutLabel = document.getElementById('kasir-checkout-label');

    document.querySelectorAll('.payment-method-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-method') === posState.paymentMethod);
    });

    cashPanel?.classList.toggle('hidden', posState.paymentMethod !== 'Tunai');
    transferPanel?.classList.toggle('hidden', posState.paymentMethod !== 'Transfer Bank');
    qrisPanel?.classList.toggle('hidden', posState.paymentMethod !== 'QRIS');

    if (posState.paymentMethod === 'Tunai') {
      const cashVal = Number(posState.cashReceived) || 0;
      const change = cashVal >= total && total > 0 ? cashVal - total : 0;
      if (changeEl) {
        changeEl.textContent = window.AppUtils.formatRupiah(change);
        changeEl.classList.toggle('text-danger', posState.cashReceived !== '' && cashVal < total);
      }
      if (checkoutLabel) checkoutLabel.textContent = 'Simpan & Bayar Tunai';
    } else if (posState.paymentMethod === 'Transfer Bank') {
      if (checkoutLabel) checkoutLabel.textContent = 'Konfirmasi Transfer & Simpan';
    } else {
      if (checkoutLabel) checkoutLabel.textContent = 'Tampilkan QRIS Pembayaran';
    }
  }

  /* ------------------------------------------------------------------------
     STRUK PEMBAYARAN (PREVIEW MODAL & CETAK PRINTER STANDAR)
  ------------------------------------------------------------------------ */
  async function buildReceiptHTML(transaction, details) {
    const settings = window.PentolStorage.getSettings();
    const customLogo = settings.hasCustomLogo ? await window.PentolStorage.getMedia('business_logo') : null;
    const logoSrc = customLogo || 'assets/images/logo-pentol-asik.svg';

    const itemsRows = details
      .map(
        (d) => `
        <tr>
          <td>
            <div class="rcp-item-name">${window.AppUtils.escapeHTML(d.productName)}</div>
            <div class="rcp-item-sub">${d.quantity} x ${window.AppUtils.formatRupiah(d.unitPrice)}</div>
          </td>
          <td class="text-right">${window.AppUtils.formatRupiah(d.subtotal)}</td>
        </tr>
      `
      )
      .join('');

    const cashRows =
      transaction.paymentMethod === 'Tunai'
        ? `
        <div class="rcp-summary-row">
          <span>Tunai Diterima</span>
          <span>${window.AppUtils.formatRupiah(transaction.cashReceived)}</span>
        </div>
        <div class="rcp-summary-row">
          <span>Kembalian</span>
          <span>${window.AppUtils.formatRupiah(transaction.changeAmount)}</span>
        </div>
      `
        : '';

    return `
      <div class="receipt-paper">
        <div class="rcp-header">
          <img src="${logoSrc}" alt="Logo Usaha" class="rcp-logo">
          <h3>${window.AppUtils.escapeHTML(settings.businessName || 'Pentol Asik Roni')}</h3>
          <p>${window.AppUtils.escapeHTML(settings.businessAddress || 'Jalan Sersan Nasrul, Kabupaten Pamekasan')}</p>
          ${settings.businessPhone ? `<p>Telp: ${window.AppUtils.escapeHTML(settings.businessPhone)}</p>` : ''}
          ${settings.receiptHeaderNote ? `<p class="rcp-note-top">${window.AppUtils.escapeHTML(settings.receiptHeaderNote)}</p>` : ''}
        </div>

        <div class="rcp-divider"></div>

        <div class="rcp-meta">
          <div><span>No. Transaksi</span><strong>${window.AppUtils.escapeHTML(transaction.transactionNumber)}</strong></div>
          <div><span>Tanggal</span><span>${window.AppUtils.escapeHTML(window.AppUtils.formatDateTimeShortID(transaction.createdAt))}</span></div>
          <div><span>Kasir</span><span>${window.AppUtils.escapeHTML(transaction.cashierName || 'Kasir')}</span></div>
          <div><span>Metode</span><strong>${window.AppUtils.escapeHTML(transaction.paymentMethod)}</strong></div>
          <div><span>Status</span><strong>${window.AppUtils.escapeHTML(transaction.paymentStatus)}</strong></div>
        </div>

        <div class="rcp-divider"></div>

        <table class="rcp-items-table">
          <thead>
            <tr>
              <th>Item</th>
              <th class="text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>

        <div class="rcp-divider"></div>

        <div class="rcp-summary">
          <div class="rcp-summary-row">
            <span>Subtotal (${transaction.totalItems} item)</span>
            <span>${window.AppUtils.formatRupiah(transaction.totalAmount)}</span>
          </div>
          <div class="rcp-summary-row rcp-grand-total">
            <span>Total Pembayaran</span>
            <span>${window.AppUtils.formatRupiah(transaction.totalAmount)}</span>
          </div>
          ${cashRows}
        </div>

        <div class="rcp-divider"></div>

        <div class="rcp-footer">
          <p>${window.AppUtils.escapeHTML(settings.receiptFooterNote || 'Terima kasih telah berbelanja di Pentol Asik Roni!')}</p>
          <small>PENTOL ASIK DIGITAL</small>
        </div>
      </div>
    `;
  }

  async function printReceipt(transaction, details) {
    const printArea = document.getElementById('print-area');
    if (!printArea) return;
    printArea.innerHTML = await buildReceiptHTML(transaction, details);
    setTimeout(() => {
      window.print();
    }, 150);
  }

  async function openReceiptModal(transaction, details) {
    const html = await buildReceiptHTML(transaction, details);
    window.AppUtils.openModal({
      title: `Struk Pembayaran — ${transaction.transactionNumber}`,
      bodyHTML: `<div class="receipt-modal-wrapper">${html}</div>`,
      buttons: [
        { label: 'Tutup', className: 'btn btn-secondary' },
        {
          label: 'Cetak Struk',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => printReceipt(transaction, details)
        }
      ]
    });
  }

  /* ------------------------------------------------------------------------
     MODAL PEMBAYARAN QRIS (KONFIRMASI MANUAL OLEH KASIR)
  ------------------------------------------------------------------------ */
  async function openQrisModal() {
    const total = getCartTotal();
    const settings = window.PentolStorage.getSettings();
    const qrisDataUrl = settings.hasQrisImage ? await window.PentolStorage.getMedia('qris_image') : null;

    if (!qrisDataUrl) {
      window.AppUtils.openModal({
        title: 'Pembayaran QRIS',
        bodyHTML: `
          <div class="qris-missing-box">
            <i data-lucide="qr-code"></i>
            <h4>QRIS Belum Dikonfigurasi</h4>
            <p>QRIS belum dikonfigurasi. Silakan unggah gambar QRIS melalui Pengaturan.</p>
          </div>
        `,
        buttons: [{ label: 'Tutup', className: 'btn btn-secondary' }]
      });
      return;
    }

    const currentUser = window.PentolApp.getState().currentUser;

    window.AppUtils.openModal({
      title: 'Pembayaran QRIS — Pentol Asik Roni',
      bodyHTML: `
        <div class="qris-modal-content">
          <div class="qris-amount-box">
            <span>Total Tagihan</span>
            <strong>${window.AppUtils.formatRupiah(total)}</strong>
          </div>

          <div class="qris-image-frame">
            <img src="${qrisDataUrl}" alt="QRIS Resmi Usaha">
          </div>

          <div class="qris-instruction-box">
            <p><strong>Instruksi Pelanggan:</strong> Silakan pindai gambar QRIS resmi di atas menggunakan aplikasi e-wallet atau mobile banking Anda, lalu selesaikan pembayaran sesuai nominal tagihan.</p>
            <div class="qris-warning-note">
              <i data-lucide="shield-alert"></i>
              <span>
                <strong>Perhatian Kasir:</strong> Sistem ini belum terhubung ke payment gateway atau API bank. Setelah pelanggan membayar, periksa mutasi masuk pada aplikasi/dashboard merchant resmi terlebih dahulu sebelum menekan <strong>Konfirmasi Pembayaran</strong>.
              </span>
            </div>
          </div>
        </div>
      `,
      buttons: [
        {
          label: 'Batalkan Pembayaran',
          className: 'btn btn-outline-danger',
          onClick: () => {
            window.AppUtils.showToast({
              title: 'Pembayaran QRIS Dibatalkan',
              message: 'Keranjang belanja tetap tersimpan.',
              type: 'info'
            });
          }
        },
        {
          label: 'Simpan (Menunggu Konfirmasi)',
          className: 'btn btn-secondary',
          closeOnClick: false,
          onClick: async () => {
            const { transaction, details } = window.PentolStorage.createTransaction({
              items: posState.cart,
              paymentMethod: 'QRIS',
              paymentStatus: 'Menunggu Konfirmasi',
              cashierName: currentUser?.name || 'Kasir'
            });
            clearCart();
            window.AppUtils.closeModal();
            window.AppUtils.showToast({
              title: 'Menunggu Konfirmasi Kasir',
              message: `Transaksi ${transaction.transactionNumber} disimpan. Konfirmasi melalui Riwayat Transaksi setelah dana diterima.`,
              type: 'warning'
            });
            await openReceiptModal(transaction, details);
          }
        },
        {
          label: 'Konfirmasi Pembayaran',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: async () => {
            const { transaction, details } = window.PentolStorage.createTransaction({
              items: posState.cart,
              paymentMethod: 'QRIS',
              paymentStatus: 'Dikonfirmasi Kasir',
              cashierName: currentUser?.name || 'Kasir'
            });
            clearCart();
            window.AppUtils.closeModal();
            window.AppUtils.showToast({
              title: 'Pembayaran QRIS Dikonfirmasi',
              message: `Transaksi ${transaction.transactionNumber} berhasil disimpan.`,
              type: 'success'
            });
            await openReceiptModal(transaction, details);
          }
        }
      ]
    });
  }

  /* ------------------------------------------------------------------------
     PROSES CHECKOUT
  ------------------------------------------------------------------------ */
  async function handleCheckout() {
    if (posState.cart.length === 0) {
      window.AppUtils.showToast({ title: 'Keranjang Kosong', message: 'Pilih minimal satu produk pentol.', type: 'warning' });
      return;
    }

    const total = getCartTotal();
    const currentUser = window.PentolApp.getState().currentUser;
    const note = document.getElementById('kasir-payment-note')?.value.trim() || '';

    if (posState.paymentMethod === 'QRIS') {
      await openQrisModal();
      return;
    }

    if (posState.paymentMethod === 'Tunai') {
      const cash = Number(posState.cashReceived);
      if (posState.cashReceived === '' || Number.isNaN(cash) || cash < total) {
        window.AppUtils.showToast({
          title: 'Uang Tunai Kurang',
          message: `Minimal uang diterima adalah ${window.AppUtils.formatRupiah(total)}.`,
          type: 'warning'
        });
        return;
      }

      const change = cash - total;
      const { transaction, details } = window.PentolStorage.createTransaction({
        items: posState.cart,
        paymentMethod: 'Tunai',
        paymentStatus: 'Dikonfirmasi Kasir',
        cashReceived: cash,
        changeAmount: change,
        paymentNote: note,
        cashierName: currentUser?.name || 'Kasir'
      });

      clearCart();
      window.AppUtils.showToast({
        title: 'Transaksi Tunai Berhasil',
        message: `${transaction.transactionNumber} — Kembalian ${window.AppUtils.formatRupiah(change)}`,
        type: 'success'
      });
      await openReceiptModal(transaction, details);
      return;
    }

    if (posState.paymentMethod === 'Transfer Bank') {
      window.AppUtils.confirmDialog({
        title: 'Konfirmasi Pembayaran Transfer Bank',
        message: `Pastikan dana sebesar ${window.AppUtils.formatRupiah(total)} sudah dicek masuk ke rekening usaha secara manual sebelum menyimpan transaksi.`,
        confirmLabel: 'Sudah Diterima & Simpan',
        confirmClass: 'btn btn-primary',
        onConfirm: async () => {
          const { transaction, details } = window.PentolStorage.createTransaction({
            items: posState.cart,
            paymentMethod: 'Transfer Bank',
            paymentStatus: 'Dikonfirmasi Kasir',
            paymentNote: note,
            cashierName: currentUser?.name || 'Kasir'
          });

          clearCart();
          window.AppUtils.showToast({
            title: 'Transaksi Transfer Disimpan',
            message: transaction.transactionNumber,
            type: 'success'
          });
          await openReceiptModal(transaction, details);
        }
      });
    }
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById('kasir-search-input')?.addEventListener('input', (e) => {
      posState.search = e.target.value || '';
      renderCatalog();
    });

    document.getElementById('kasir-category-filter')?.addEventListener('change', (e) => {
      posState.category = e.target.value || 'all';
      renderCatalog();
    });

    document.getElementById('kasir-catalog-grid')?.addEventListener('click', (e) => {
      const card = e.target.closest('.pos-product-card');
      if (!card || card.disabled) return;
      const productId = card.getAttribute('data-product-id');
      if (productId) addToCart(productId);
    });

    document.getElementById('kasir-cart-items')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cart-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-cart-action');
      const id = btn.getAttribute('data-id');
      if (!id) return;

      if (action === 'inc') updateCartQuantity(id, 1);
      if (action === 'dec') updateCartQuantity(id, -1);
      if (action === 'remove') updateCartQuantity(id, 0, true);
    });

    document.getElementById('kasir-cart-items')?.addEventListener('change', (e) => {
      const input = e.target.closest('input[data-cart-qty]');
      if (!input) return;
      const id = input.getAttribute('data-cart-qty');
      updateCartQuantity(id, input.value, true);
    });

    document.getElementById('kasir-clear-cart-btn')?.addEventListener('click', () => {
      if (posState.cart.length === 0) return;
      window.AppUtils.confirmDialog({
        title: 'Kosongkan Keranjang',
        message: 'Hapus seluruh produk pentol dari keranjang saat ini?',
        confirmLabel: 'Ya, Kosongkan',
        onConfirm: clearCart
      });
    });

    document.querySelectorAll('.payment-method-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        posState.paymentMethod = btn.getAttribute('data-method') || 'Tunai';
        updatePaymentUI();
      });
    });

    document.getElementById('kasir-cash-input')?.addEventListener('input', (e) => {
      posState.cashReceived = e.target.value;
      updatePaymentUI();
    });

    document.getElementById('kasir-cash-presets')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cash-preset]');
      if (!btn) return;
      const preset = btn.getAttribute('data-cash-preset');
      const total = getCartTotal();
      const val = preset === 'exact' ? total : Number(preset);
      posState.cashReceived = String(val);
      const input = document.getElementById('kasir-cash-input');
      if (input) input.value = posState.cashReceived;
      updatePaymentUI();
    });

    document.getElementById('kasir-checkout-btn')?.addEventListener('click', handleCheckout);
  }

  function render() {
    bindEvents();
    const catSelect = document.getElementById('kasir-category-filter');
    if (catSelect && catSelect.options.length <= 1 && window.PentolProduk) {
      window.PentolProduk.PENTOL_CATEGORIES.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catSelect.appendChild(opt);
      });
    }
    renderCatalog();
    renderCart();
  }

  window.PentolKasir = {
    render,
    openReceiptModal,
    printReceipt
  };
})(window, document);

