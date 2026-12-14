/* ==========================================================================
   PENTOL ASIK DIGITAL — RIWAYAT TRANSAKSI (PHASE 4)
   Filter tanggal, metode pembayaran, status pembayaran, detail & cetak ulang struk.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const filterState = {
    date: '',
    method: 'all',
    status: 'all',
    search: ''
  };

  let eventsBound = false;

  function toLocalDateInputValue(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function renderList() {
    const tbody = document.getElementById('transaksi-tbody');
    const summaryEl = document.getElementById('transaksi-count-summary');
    if (!tbody || !window.PentolStorage) return;

    const transactions = window.PentolStorage.getTransactions();
    const allDetails = window.PentolStorage.getTransactionDetails();

    const filtered = transactions.filter((trx) => {
      const trxDetails = allDetails.filter((d) => d.transactionId === trx.id);
      const productsSummary = trxDetails.map((d) => d.productName).join(' ').toLowerCase();

      const matchDate = !filterState.date || toLocalDateInputValue(trx.createdAt) === filterState.date;
      const matchMethod = filterState.method === 'all' || trx.paymentMethod === filterState.method;
      const matchStatus = filterState.status === 'all' || trx.paymentStatus === filterState.status;
      const matchSearch =
        !filterState.search ||
        trx.transactionNumber.toLowerCase().includes(filterState.search.toLowerCase()) ||
        productsSummary.includes(filterState.search.toLowerCase());

      return matchDate && matchMethod && matchStatus && matchSearch;
    });

    if (summaryEl) {
      summaryEl.textContent = `Menampilkan ${filtered.length} dari ${transactions.length} transaksi`;
    }

    if (transactions.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8">
            <div class="empty-state-compact">
              <i data-lucide="receipt-text"></i>
              <p>Belum ada riwayat transaksi. Transaksi dari menu Kasir / POS akan muncul di sini secara otomatis.</p>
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
          <td colspan="8">
            <div class="empty-state-compact">
              <i data-lucide="filter"></i>
              <p>Tidak ada transaksi yang cocok dengan filter yang dipilih.</p>
            </div>
          </td>
        </tr>
      `;
      window.AppUtils.refreshIcons();
      return;
    }

    tbody.innerHTML = filtered
      .map((trx) => {
        const trxDetails = allDetails.filter((d) => d.transactionId === trx.id);
        const productText =
          trxDetails.length > 0
            ? trxDetails.map((d) => `${window.AppUtils.escapeHTML(d.productName)} (x${d.quantity})`).join(', ')
            : '-';

        const statusBadge =
          trx.paymentStatus === 'Dikonfirmasi Kasir'
            ? 'badge-success'
            : trx.paymentStatus === 'Menunggu Konfirmasi'
            ? 'badge-amber'
            : 'badge-danger';

        const pendingActions =
          trx.paymentStatus === 'Menunggu Konfirmasi'
            ? `
              <button type="button" class="btn btn-primary btn-xs" data-trx-action="confirm" data-id="${trx.id}" title="Konfirmasi Pembayaran">
                <i data-lucide="check"></i>
              </button>
              <button type="button" class="btn btn-outline-danger btn-xs" data-trx-action="cancel" data-id="${trx.id}" title="Batalkan Transaksi">
                <i data-lucide="x"></i>
              </button>
            `
            : '';

        return `
          <tr>
            <td><strong>${window.AppUtils.escapeHTML(trx.transactionNumber)}</strong></td>
            <td>${window.AppUtils.escapeHTML(window.AppUtils.formatDateTimeShortID(trx.createdAt))}</td>
            <td class="trx-products-cell">${productText}</td>
            <td>${trx.totalItems} item</td>
            <td><strong>${window.AppUtils.formatRupiah(trx.totalAmount)}</strong></td>
            <td>${window.AppUtils.escapeHTML(trx.paymentMethod)}</td>
            <td><span class="badge ${statusBadge}">${window.AppUtils.escapeHTML(trx.paymentStatus)}</span></td>
            <td>
              <div class="table-actions">
                <button type="button" class="btn btn-secondary btn-xs" data-trx-action="detail" data-id="${trx.id}" title="Detail Transaksi">
                  <i data-lucide="eye"></i>
                  <span>Detail</span>
                </button>
                <button type="button" class="btn btn-secondary btn-xs" data-trx-action="reprint" data-id="${trx.id}" title="Cetak Ulang Struk">
                  <i data-lucide="printer"></i>
                </button>
                ${pendingActions}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    window.AppUtils.refreshIcons();
  }

  function openDetailModal(transactionId) {
    const trx = window.PentolStorage.getTransactions().find((t) => t.id === transactionId);
    if (!trx) return;
    const details = window.PentolStorage.getDetailsByTransactionId(transactionId);

    window.AppUtils.openModal({
      title: `Detail Transaksi — ${trx.transactionNumber}`,
      bodyHTML: `
        <div class="detail-grid">
          <div><span>Nomor Transaksi</span><strong>${window.AppUtils.escapeHTML(trx.transactionNumber)}</strong></div>
          <div><span>Waktu</span><strong>${window.AppUtils.escapeHTML(window.AppUtils.formatDateTimeID(trx.createdAt))}</strong></div>
          <div><span>Kasir</span><strong>${window.AppUtils.escapeHTML(trx.cashierName || '-')}</strong></div>
          <div><span>Metode Pembayaran</span><strong>${window.AppUtils.escapeHTML(trx.paymentMethod)}</strong></div>
          <div><span>Status Pembayaran</span><strong>${window.AppUtils.escapeHTML(trx.paymentStatus)}</strong></div>
          <div><span>Total Item</span><strong>${trx.totalItems} item</strong></div>
        </div>
        ${trx.paymentNote ? `<p class="detail-note"><strong>Catatan:</strong> ${window.AppUtils.escapeHTML(trx.paymentNote)}</p>` : ''}
        <div class="table-responsive" style="margin-top:14px;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Produk</th>
                <th>Qty</th>
                <th class="text-right">Harga</th>
                <th class="text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${details
                .map(
                  (d) => `
                <tr>
                  <td>${window.AppUtils.escapeHTML(d.productName)}</td>
                  <td>${d.quantity}</td>
                  <td class="text-right">${window.AppUtils.formatRupiah(d.unitPrice)}</td>
                  <td class="text-right"><strong>${window.AppUtils.formatRupiah(d.subtotal)}</strong></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
        <div class="detail-total-bar">
          <span>Total Pembayaran</span>
          <strong>${window.AppUtils.formatRupiah(trx.totalAmount)}</strong>
        </div>
      `,
      buttons: [
        { label: 'Tutup', className: 'btn btn-secondary' },
        {
          label: 'Cetak Ulang Struk',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            window.AppUtils.closeModal();
            window.PentolKasir.openReceiptModal(trx, details);
          }
        }
      ]
    });
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById('trx-filter-search')?.addEventListener('input', (e) => {
      filterState.search = e.target.value || '';
      renderList();
    });

    document.getElementById('trx-filter-date')?.addEventListener('change', (e) => {
      filterState.date = e.target.value || '';
      renderList();
    });

    document.getElementById('trx-filter-method')?.addEventListener('change', (e) => {
      filterState.method = e.target.value || 'all';
      renderList();
    });

    document.getElementById('trx-filter-status')?.addEventListener('change', (e) => {
      filterState.status = e.target.value || 'all';
      renderList();
    });

    document.getElementById('trx-reset-filters-btn')?.addEventListener('click', () => {
      filterState.date = '';
      filterState.method = 'all';
      filterState.status = 'all';
      filterState.search = '';
      const s = document.getElementById('trx-filter-search');
      const d = document.getElementById('trx-filter-date');
      const m = document.getElementById('trx-filter-method');
      const st = document.getElementById('trx-filter-status');
      if (s) s.value = '';
      if (d) d.value = '';
      if (m) m.value = 'all';
      if (st) st.value = 'all';
      renderList();
    });

    document.getElementById('transaksi-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-trx-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-trx-action');
      const id = btn.getAttribute('data-id');
      if (!id) return;

      const trx = window.PentolStorage.getTransactions().find((t) => t.id === id);
      if (!trx) return;

      if (action === 'detail') {
        openDetailModal(id);
      } else if (action === 'reprint') {
        const details = window.PentolStorage.getDetailsByTransactionId(id);
        window.PentolKasir.openReceiptModal(trx, details);
      } else if (action === 'confirm') {
        window.AppUtils.confirmDialog({
          title: 'Konfirmasi Pembayaran Transaksi',
          message: `Pastikan dana untuk transaksi ${trx.transactionNumber} (${window.AppUtils.formatRupiah(trx.totalAmount)}) sudah diterima di aplikasi/merchant resmi. Lanjutkan konfirmasi?`,
          confirmLabel: 'Konfirmasi Pembayaran',
          confirmClass: 'btn btn-primary',
          onConfirm: () => {
            window.PentolStorage.updateTransactionStatus(id, 'Dikonfirmasi Kasir');
            renderList();
            window.AppUtils.showToast({
              title: 'Transaksi Dikonfirmasi',
              message: `${trx.transactionNumber} berstatus Dikonfirmasi Kasir.`,
              type: 'success'
            });
          }
        });
      } else if (action === 'cancel') {
        window.AppUtils.confirmDialog({
          title: 'Batalkan Transaksi',
          message: `Ubah status transaksi ${trx.transactionNumber} menjadi Dibatalkan?`,
          confirmLabel: 'Ya, Batalkan',
          onConfirm: () => {
            window.PentolStorage.updateTransactionStatus(id, 'Dibatalkan');
            renderList();
            window.AppUtils.showToast({
              title: 'Transaksi Dibatalkan',
              message: `${trx.transactionNumber} telah dibatalkan.`,
              type: 'info'
            });
          }
        });
      }
    });
  }

  function render() {
    bindEvents();
    renderList();
  }

  window.PentolTransaksi = {
    render
  };
})(window, document);
