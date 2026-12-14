/* ==========================================================================
   PENTOL ASIK DIGITAL — DASHBOARD MODULE (PHASE 2)
   Statistik otomatis, grafik Chart.js, metode pembayaran, jam ramai
   ========================================================================== */

(function (window, document) {
  'use strict';

  let salesChartInstance = null;
  let topProductsChartInstance = null;

  function isSameLocalDay(dateA, dateB) {
    return (
      dateA.getFullYear() === dateB.getFullYear() &&
      dateA.getMonth() === dateB.getMonth() &&
      dateA.getDate() === dateB.getDate()
    );
  }

  function toLocalDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatShortDay(date) {
    return new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }).format(date);
  }

  function computeDashboardMetrics() {
    const S = window.PentolStorage;
    const products = S.getProducts();
    const ingredients = S.getIngredients();
    const transactions = S.getTransactions();
    const details = S.getTransactionDetails();

    const now = new Date();
    const confirmedTrx = transactions.filter((t) => t.paymentStatus === 'Dikonfirmasi Kasir');
    const confirmedToday = confirmedTrx.filter((t) => isSameLocalDay(new Date(t.createdAt), now));

    const totalSalesToday = confirmedToday.reduce((sum, t) => sum + (Number(t.totalAmount) || 0), 0);
    const totalTrxToday = confirmedToday.length;
    const activeProductsCount = products.filter((p) => p.status === 'tersedia').length;
    const ingredientsCount = ingredients.length;
    const lowStockList = ingredients.filter((i) => Number(i.stock) <= Number(i.minStock));

    // Grafik penjualan 7 hari terakhir
    const last7Days = [];
    const dailyTotals = new Map();
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      const key = toLocalDateKey(d);
      last7Days.push({ key, label: formatShortDay(d) });
      dailyTotals.set(key, 0);
    }

    confirmedTrx.forEach((t) => {
      const d = new Date(t.createdAt);
      const key = toLocalDateKey(d);
      if (dailyTotals.has(key)) {
        dailyTotals.set(key, dailyTotals.get(key) + (Number(t.totalAmount) || 0));
      }
    });

    // Produk terlaris (berdasarkan transaksi terkonfirmasi)
    const confirmedIds = new Set(confirmedTrx.map((t) => t.id));
    const productSalesMap = new Map();
    details.forEach((d) => {
      if (!confirmedIds.has(d.transactionId)) return;
      const existing = productSalesMap.get(d.productName) || { name: d.productName, qty: 0, revenue: 0 };
      existing.qty += Number(d.quantity) || 0;
      existing.revenue += Number(d.subtotal) || 0;
      productSalesMap.set(d.productName, existing);
    });
    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    // Ringkasan metode pembayaran (semua transaksi terkonfirmasi)
    const paymentSummary = {
      Tunai: { count: 0, total: 0 },
      'Transfer Bank': { count: 0, total: 0 },
      QRIS: { count: 0, total: 0 }
    };
    confirmedTrx.forEach((t) => {
      if (!paymentSummary[t.paymentMethod]) {
        paymentSummary[t.paymentMethod] = { count: 0, total: 0 };
      }
      paymentSummary[t.paymentMethod].count += 1;
      paymentSummary[t.paymentMethod].total += Number(t.totalAmount) || 0;
    });

    // Jam transaksi paling ramai
    const hourBuckets = new Array(24).fill(0);
    confirmedTrx.forEach((t) => {
      const dt = new Date(t.createdAt);
      if (!Number.isNaN(dt.getTime())) {
        hourBuckets[dt.getHours()] += 1;
      }
    });
    let busiestHour = -1;
    let busiestCount = 0;
    hourBuckets.forEach((count, hour) => {
      if (count > busiestCount) {
        busiestCount = count;
        busiestHour = hour;
      }
    });

    return {
      totalSalesToday,
      totalTrxToday,
      activeProductsCount,
      totalProductsCount: products.length,
      ingredientsCount,
      lowStockList,
      salesChartLabels: last7Days.map((d) => d.label),
      salesChartValues: last7Days.map((d) => dailyTotals.get(d.key) || 0),
      topProducts,
      paymentSummary,
      busiestHour,
      busiestCount,
      recentTransactions: transactions.slice(0, 6)
    };
  }

  function renderCharts(metrics) {
    const salesCanvas = document.getElementById('dashboard-sales-chart');
    const topCanvas = document.getElementById('dashboard-top-products-chart');
    const salesEmpty = document.getElementById('dashboard-sales-chart-empty');
    const topEmpty = document.getElementById('dashboard-top-chart-empty');

    if (typeof window.Chart !== 'function') {
      if (salesEmpty) {
        salesEmpty.textContent = 'Grafik Chart.js memerlukan koneksi CDN atau browser modern.';
        salesEmpty.classList.remove('hidden');
      }
      if (topEmpty) {
        topEmpty.textContent = 'Grafik Chart.js memerlukan koneksi CDN atau browser modern.';
        topEmpty.classList.remove('hidden');
      }
      return;
    }

    if (salesCanvas) {
      if (salesChartInstance) salesChartInstance.destroy();
      const hasAnySales = metrics.salesChartValues.some((v) => v > 0);
      if (salesEmpty) salesEmpty.classList.toggle('hidden', hasAnySales);

      salesChartInstance = new window.Chart(salesCanvas, {
        type: 'line',
        data: {
          labels: metrics.salesChartLabels,
          datasets: [
            {
              label: 'Penjualan (Rp)',
              data: metrics.salesChartValues,
              borderColor: '#F97316',
              backgroundColor: 'rgba(249, 115, 22, 0.14)',
              borderWidth: 3,
              pointBackgroundColor: '#EA580C',
              pointBorderColor: '#FFFFFF',
              pointBorderWidth: 2,
              pointRadius: 4,
              fill: true,
              tension: 0.35
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => ` ${window.AppUtils.formatRupiah(ctx.parsed.y)}`
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                callback: (val) => window.AppUtils.formatRupiah(val)
              },
              grid: { color: '#F1F5F9' }
            },
            x: {
              grid: { display: false }
            }
          }
        }
      });
    }

    if (topCanvas) {
      if (topProductsChartInstance) topProductsChartInstance.destroy();
      const hasTop = metrics.topProducts.length > 0;
      if (topEmpty) topEmpty.classList.toggle('hidden', hasTop);

      topProductsChartInstance = new window.Chart(topCanvas, {
        type: 'bar',
        data: {
          labels: hasTop ? metrics.topProducts.map((p) => p.name) : ['Belum ada data'],
          datasets: [
            {
              label: 'Terjual (Unit)',
              data: hasTop ? metrics.topProducts.map((p) => p.qty) : [0],
              backgroundColor: ['#F97316', '#0F172A', '#FB923C', '#334155', '#EA580C'],
              borderRadius: 8
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { precision: 0 },
              grid: { color: '#F1F5F9' }
            },
            x: {
              grid: { display: false }
            }
          }
        }
      });
    }
  }

  function render() {
    const root = document.getElementById('page-dashboard');
    if (!root || !window.PentolStorage) return;

    const settings = window.PentolStorage.getSettings();
    const metrics = computeDashboardMetrics();

    const setEl = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    setEl('dash-business-name', settings.businessName || 'Pentol Asik Roni');
    setEl('dash-business-address', settings.businessAddress || 'Jalan Sersan Nasrul, Kabupaten Pamekasan');
    setEl('stat-sales-today', window.AppUtils.formatRupiah(metrics.totalSalesToday));
    setEl('stat-trx-today', String(metrics.totalTrxToday));
    setEl('stat-products-active', String(metrics.activeProductsCount));
    setEl('stat-products-foot', `Dari total ${metrics.totalProductsCount} produk pentol terdaftar`);
    setEl('stat-ingredients-count', String(metrics.ingredientsCount));
    setEl('stat-low-stock-count', String(metrics.lowStockList.length));

    // Jam paling ramai
    const peakEl = document.getElementById('dash-peak-hour');
    const peakDescEl = document.getElementById('dash-peak-hour-desc');
    if (peakEl && peakDescEl) {
      if (metrics.busiestHour >= 0) {
        const hhStart = String(metrics.busiestHour).padStart(2, '0');
        const hhEnd = String((metrics.busiestHour + 1) % 24).padStart(2, '0');
        peakEl.textContent = `${hhStart}:00 - ${hhEnd}:00 WIB`;
        peakDescEl.textContent = `Tercatat ${metrics.busiestCount} transaksi terkonfirmasi pada jam tersebut.`;
      } else {
        peakEl.textContent = 'Belum ada transaksi';
        peakDescEl.textContent = 'Jam transaksi paling ramai akan terhitung otomatis setelah ada penjualan.';
      }
    }

    // Peringatan stok menipis
    const lowStockBox = document.getElementById('dash-low-stock-alert');
    if (lowStockBox) {
      if (metrics.lowStockList.length > 0) {
        lowStockBox.classList.remove('hidden');
        lowStockBox.innerHTML = `
          <i data-lucide="alert-triangle"></i>
          <div>
            <strong>Peringatan Stok Bahan Baku Menipis (${metrics.lowStockList.length} item)</strong>
            <span>${metrics.lowStockList
              .slice(0, 4)
              .map((i) => `${window.AppUtils.escapeHTML(i.name)} (${i.stock} ${window.AppUtils.escapeHTML(i.unit)})`)
              .join(', ')}${metrics.lowStockList.length > 4 ? ', dll.' : ''}</span>
          </div>
        `;
      } else {
        lowStockBox.classList.add('hidden');
      }
    }

    // Ringkasan metode pembayaran
    const payContainer = document.getElementById('dash-payment-summary');
    if (payContainer) {
      const methods = ['Tunai', 'Transfer Bank', 'QRIS'];
      payContainer.innerHTML = methods
        .map((m) => {
          const info = metrics.paymentSummary[m] || { count: 0, total: 0 };
          return `
            <div class="payment-summary-item">
              <div>
                <strong>${window.AppUtils.escapeHTML(m)}</strong>
                <small>${info.count} transaksi terkonfirmasi</small>
              </div>
              <span class="payment-summary-amount">${window.AppUtils.formatRupiah(info.total)}</span>
            </div>
          `;
        })
        .join('');
    }

    // Daftar transaksi terbaru
    const recentContainer = document.getElementById('dash-recent-transactions');
    if (recentContainer) {
      if (metrics.recentTransactions.length === 0) {
        recentContainer.innerHTML = `
          <div class="empty-state-compact">
            <i data-lucide="receipt"></i>
            <p>Belum ada transaksi tersimpan. Lakukan transaksi pertama melalui menu Kasir / POS.</p>
          </div>
        `;
      } else {
        recentContainer.innerHTML = `
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>No. Transaksi</th>
                  <th>Waktu</th>
                  <th>Metode</th>
                  <th>Status</th>
                  <th class="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${metrics.recentTransactions
                  .map((trx) => {
                    const statusBadge =
                      trx.paymentStatus === 'Dikonfirmasi Kasir'
                        ? 'badge-success'
                        : trx.paymentStatus === 'Menunggu Konfirmasi'
                        ? 'badge-amber'
                        : 'badge-danger';
                    return `
                      <tr>
                        <td><strong>${window.AppUtils.escapeHTML(trx.transactionNumber)}</strong></td>
                        <td>${window.AppUtils.escapeHTML(window.AppUtils.formatDateTimeShortID(trx.createdAt))}</td>
                        <td>${window.AppUtils.escapeHTML(trx.paymentMethod)}</td>
                        <td><span class="badge ${statusBadge}">${window.AppUtils.escapeHTML(trx.paymentStatus)}</span></td>
                        <td class="text-right"><strong>${window.AppUtils.formatRupiah(trx.totalAmount)}</strong></td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    }

    renderCharts(metrics);
    window.AppUtils.refreshIcons();
  }

  window.PentolDashboard = {
    render
  };
})(window, document);

