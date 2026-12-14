/* ==========================================================================
   PENTOL ASIK DIGITAL — LAPORAN PENJUALAN (PHASE 5)
   Harian, Mingguan, Bulanan, Tahunan, Rentang Tanggal, Ringkasan QRIS,
   Grafik Chart.js, Export CSV, dan Cetak Laporan.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const reportState = {
    period: 'daily', // 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'
    startDate: '',
    endDate: ''
  };

  let reportChartInstance = null;
  let eventsBound = false;

  function toDateInputString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getPeriodRange() {
    const now = new Date();
    const start = new Date(now);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);

    if (reportState.period === 'daily') {
      start.setHours(0, 0, 0, 0);
      return { start, end, label: `Harian (${toDateInputString(start)})` };
    }

    if (reportState.period === 'weekly') {
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 6);
      return { start, end, label: `Mingguan (${toDateInputString(start)} s/d ${toDateInputString(end)})` };
    }

    if (reportState.period === 'monthly') {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      return {
        start,
        end,
        label: `Bulanan (${new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now)})`
      };
    }

    if (reportState.period === 'yearly') {
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
      return { start, end, label: `Tahunan (${now.getFullYear()})` };
    }

    // custom
    const sDate = reportState.startDate ? new Date(`${reportState.startDate}T00:00:00`) : new Date(now.setHours(0, 0, 0, 0));
    const eDate = reportState.endDate ? new Date(`${reportState.endDate}T23:59:59.999`) : new Date();
    return {
      start: sDate,
      end: eDate,
      label: `Rentang Tanggal (${toDateInputString(sDate)} s/d ${toDateInputString(eDate)})`
    };
  }

  function buildReportData() {
    const S = window.PentolStorage;
    const { start, end, label } = getPeriodRange();
    const allTransactions = S.getTransactions();
    const allDetails = S.getTransactionDetails();

    const periodTransactions = allTransactions.filter((t) => {
      const dt = new Date(t.createdAt);
      return dt >= start && dt <= end;
    });

    const confirmed = periodTransactions.filter((t) => t.paymentStatus === 'Dikonfirmasi Kasir');
    const confirmedIds = new Set(confirmed.map((t) => t.id));

    const totalRevenue = confirmed.reduce((sum, t) => sum + (Number(t.totalAmount) || 0), 0);
    const totalTransactions = confirmed.length;
    const avgTransaction = totalTransactions > 0 ? Math.round(totalRevenue / totalTransactions) : 0;

    // Produk terlaris
    const productMap = new Map();
    allDetails.forEach((d) => {
      if (!confirmedIds.has(d.transactionId)) return;
      const cur = productMap.get(d.productName) || { name: d.productName, qty: 0, revenue: 0 };
      cur.qty += Number(d.quantity) || 0;
      cur.revenue += Number(d.subtotal) || 0;
      productMap.set(d.productName, cur);
    });
    const topProducts = Array.from(productMap.values()).sort((a, b) => b.qty - a.qty);

    // Ringkasan metode pembayaran (transaksi terkonfirmasi)
    const methodSummary = {
      Tunai: { count: 0, total: 0 },
      'Transfer Bank': { count: 0, total: 0 },
      QRIS: { count: 0, total: 0 }
    };
    confirmed.forEach((t) => {
      if (!methodSummary[t.paymentMethod]) {
        methodSummary[t.paymentMethod] = { count: 0, total: 0 };
      }
      methodSummary[t.paymentMethod].count += 1;
      methodSummary[t.paymentMethod].total += Number(t.totalAmount) || 0;
    });

    // Ringkasan khusus transaksi QRIS (semua status)
    const qrisAll = periodTransactions.filter((t) => t.paymentMethod === 'QRIS');
    const qrisConfirmed = qrisAll.filter((t) => t.paymentStatus === 'Dikonfirmasi Kasir');
    const qrisPending = qrisAll.filter((t) => t.paymentStatus === 'Menunggu Konfirmasi');
    const qrisCancelled = qrisAll.filter((t) => t.paymentStatus === 'Dibatalkan');

    const qrisSummary = {
      totalCount: qrisAll.length,
      confirmedCount: qrisConfirmed.length,
      confirmedAmount: qrisConfirmed.reduce((s, t) => s + (Number(t.totalAmount) || 0), 0),
      pendingCount: qrisPending.length,
      pendingAmount: qrisPending.reduce((s, t) => s + (Number(t.totalAmount) || 0), 0),
      cancelledCount: qrisCancelled.length
    };

    // Buckets grafik
    const bucketMap = new Map();
    confirmed.forEach((t) => {
      const dt = new Date(t.createdAt);
      const bucketKey =
        reportState.period === 'yearly'
          ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
          : reportState.period === 'daily'
          ? `${String(dt.getHours()).padStart(2, '0')}:00`
          : toDateInputString(dt);
      bucketMap.set(bucketKey, (bucketMap.get(bucketKey) || 0) + (Number(t.totalAmount) || 0));
    });

    const sortedKeys = Array.from(bucketMap.keys()).sort();

    return {
      periodLabel: label,
      periodTransactions,
      confirmed,
      totalRevenue,
      totalTransactions,
      avgTransaction,
      topProducts,
      methodSummary,
      qrisSummary,
      chartLabels: sortedKeys,
      chartValues: sortedKeys.map((k) => bucketMap.get(k) || 0)
    };
  }

  function renderChart(report) {
    const canvas = document.getElementById('laporan-sales-chart');
    const emptyEl = document.getElementById('laporan-chart-empty');
    if (!canvas) return;

    if (typeof window.Chart !== 'function') {
      if (emptyEl) {
        emptyEl.textContent = 'Grafik Chart.js memerlukan koneksi CDN atau browser modern.';
        emptyEl.classList.remove('hidden');
      }
      return;
    }

    if (reportChartInstance) reportChartInstance.destroy();
    const hasData = report.chartLabels.length > 0;
    if (emptyEl) emptyEl.classList.toggle('hidden', hasData);

    reportChartInstance = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels: hasData ? report.chartLabels : ['Belum ada transaksi'],
        datasets: [
          {
            label: 'Pendapatan (Rp)',
            data: hasData ? report.chartValues : [0],
            backgroundColor: '#F97316',
            borderRadius: 8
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
            ticks: { callback: (val) => window.AppUtils.formatRupiah(val) },
            grid: { color: '#F1F5F9' }
          },
          x: { grid: { display: false } }
        }
      }
    });
  }

  function render() {
    bindEvents();
    const report = buildReportData();

    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setEl('lap-period-label', report.periodLabel);
    setEl('lap-total-revenue', window.AppUtils.formatRupiah(report.totalRevenue));
    setEl('lap-total-transactions', String(report.totalTransactions));
    setEl('lap-avg-transaction', window.AppUtils.formatRupiah(report.avgTransaction));
    setEl('lap-top-product-name', report.topProducts[0] ? `${report.topProducts[0].name} (${report.topProducts[0].qty})` : '-');

    // Ringkasan metode pembayaran
    const methodBody = document.getElementById('laporan-method-summary');
    if (methodBody) {
      methodBody.innerHTML = ['Tunai', 'Transfer Bank', 'QRIS']
        .map((m) => {
          const info = report.methodSummary[m] || { count: 0, total: 0 };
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

    // Ringkasan QRIS
    const qrisEl = document.getElementById('laporan-qris-summary');
    if (qrisEl) {
      const q = report.qrisSummary;
      qrisEl.innerHTML = `
        <div class="qris-stat-list">
          <div><span>QRIS Dikonfirmasi Kasir (${q.confirmedCount})</span><strong>${window.AppUtils.formatRupiah(q.confirmedAmount)}</strong></div>
          <div><span>QRIS Menunggu Konfirmasi (${q.pendingCount})</span><strong>${window.AppUtils.formatRupiah(q.pendingAmount)}</strong></div>
          <div><span>QRIS Dibatalkan</span><strong>${q.cancelledCount} transaksi</strong></div>
          <div><span>Total Percobaan / Transaksi QRIS</span><strong>${q.totalCount} transaksi</strong></div>
        </div>
      `;
    }

    // Tabel produk terlaris
    const topBody = document.getElementById('laporan-top-products-tbody');
    if (topBody) {
      if (report.topProducts.length === 0) {
        topBody.innerHTML = `
          <tr>
            <td colspan="4">
              <div class="empty-state-compact">
                <i data-lucide="bar-chart-3"></i>
                <p>Belum ada penjualan produk pentol pada periode ini.</p>
              </div>
            </td>
          </tr>
        `;
      } else {
        topBody.innerHTML = report.topProducts
          .map(
            (p, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${window.AppUtils.escapeHTML(p.name)}</strong></td>
              <td>${p.qty} unit</td>
              <td class="text-right"><strong>${window.AppUtils.formatRupiah(p.revenue)}</strong></td>
            </tr>
          `
          )
          .join('');
      }
    }

    renderChart(report);
    window.AppUtils.refreshIcons();
  }

  function exportCSV() {
    const report = buildReportData();
    const settings = window.PentolStorage.getSettings();
    const escapeCSV = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = [
      [escapeCSV('LAPORAN PENJUALAN - PENTOL ASIK DIGITAL')],
      [escapeCSV('Usaha'), escapeCSV(settings.businessName)],
      [escapeCSV('Alamat'), escapeCSV(settings.businessAddress)],
      [escapeCSV('Periode'), escapeCSV(report.periodLabel)],
      [escapeCSV('Total Pendapatan (Terkonfirmasi)'), escapeCSV(report.totalRevenue)],
      [escapeCSV('Total Transaksi (Terkonfirmasi)'), escapeCSV(report.totalTransactions)],
      [],
      [
        escapeCSV('No. Transaksi'),
        escapeCSV('Tanggal & Waktu'),
        escapeCSV('Kasir'),
        escapeCSV('Total Item'),
        escapeCSV('Total Pembayaran'),
        escapeCSV('Metode Pembayaran'),
        escapeCSV('Status Pembayaran')
      ]
    ];

    report.periodTransactions.forEach((trx) => {
      lines.push([
        escapeCSV(trx.transactionNumber),
        escapeCSV(window.AppUtils.formatDateTimeShortID(trx.createdAt)),
        escapeCSV(trx.cashierName),
        escapeCSV(trx.totalItems),
        escapeCSV(trx.totalAmount),
        escapeCSV(trx.paymentMethod),
        escapeCSV(trx.paymentStatus)
      ]);
    });

    const csvContent = '\uFEFF' + lines.map((row) => row.join(',')).join('\r\n');
    const filename = `laporan-penjualan-${toDateInputString(new Date())}.csv`;
    window.AppUtils.downloadTextFile(filename, csvContent, 'text/csv;charset=utf-8;');
    window.AppUtils.showToast({
      title: 'Laporan Diekspor',
      message: `File ${filename} berhasil diunduh.`,
      type: 'success'
    });
  }

  function printReport() {
    const report = buildReportData();
    const settings = window.PentolStorage.getSettings();
    const printArea = document.getElementById('print-area');
    if (!printArea) return;

    printArea.innerHTML = `
      <div class="report-print-sheet">
        <div class="report-print-header">
          <h2>LAPORAN PENJUALAN — PENTOL ASIK DIGITAL</h2>
          <p><strong>${window.AppUtils.escapeHTML(settings.businessName)}</strong> &bull; ${window.AppUtils.escapeHTML(settings.businessAddress)}</p>
          <p>Periode: ${window.AppUtils.escapeHTML(report.periodLabel)}</p>
        </div>

        <div class="report-print-kpis">
          <div><span>Total Pendapatan</span><strong>${window.AppUtils.formatRupiah(report.totalRevenue)}</strong></div>
          <div><span>Total Transaksi Valid</span><strong>${report.totalTransactions}</strong></div>
          <div><span>QRIS Terkonfirmasi</span><strong>${window.AppUtils.formatRupiah(report.qrisSummary.confirmedAmount)}</strong></div>
        </div>

        <h3>Ringkasan Metode Pembayaran</h3>
        <table class="print-table">
          <thead><tr><th>Metode</th><th>Jumlah Transaksi</th><th class="text-right">Total</th></tr></thead>
          <tbody>
            ${['Tunai', 'Transfer Bank', 'QRIS']
              .map((m) => {
                const info = report.methodSummary[m] || { count: 0, total: 0 };
                return `<tr><td>${m}</td><td>${info.count}</td><td class="text-right">${window.AppUtils.formatRupiah(info.total)}</td></tr>`;
              })
              .join('')}
          </tbody>
        </table>

        <h3>Produk Terlaris</h3>
        <table class="print-table">
          <thead><tr><th>No</th><th>Nama Produk</th><th>Terjual</th><th class="text-right">Pendapatan</th></tr></thead>
          <tbody>
            ${
              report.topProducts.length > 0
                ? report.topProducts
                    .map(
                      (p, i) =>
                        `<tr><td>${i + 1}</td><td>${window.AppUtils.escapeHTML(p.name)}</td><td>${p.qty}</td><td class="text-right">${window.AppUtils.formatRupiah(p.revenue)}</td></tr>`
                    )
                    .join('')
                : '<tr><td colspan="4">Tidak ada penjualan produk pada periode ini.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;

    setTimeout(() => window.print(), 150);
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    const todayStr = toDateInputString(new Date());
    const startInput = document.getElementById('laporan-start-date');
    const endInput = document.getElementById('laporan-end-date');
    if (startInput && !startInput.value) startInput.value = todayStr;
    if (endInput && !endInput.value) endInput.value = todayStr;
    reportState.startDate = startInput?.value || todayStr;
    reportState.endDate = endInput?.value || todayStr;

    document.querySelectorAll('#laporan-period-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        reportState.period = btn.getAttribute('data-period') || 'daily';
        document.querySelectorAll('#laporan-period-tabs .tab-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        document.getElementById('laporan-custom-range')?.classList.toggle('hidden', reportState.period !== 'custom');
        render();
      });
    });

    document.getElementById('laporan-apply-range-btn')?.addEventListener('click', () => {
      reportState.startDate = document.getElementById('laporan-start-date')?.value || todayStr;
      reportState.endDate = document.getElementById('laporan-end-date')?.value || todayStr;
      render();
    });

    document.getElementById('laporan-export-csv-btn')?.addEventListener('click', exportCSV);
    document.getElementById('laporan-print-btn')?.addEventListener('click', printReport);
  }

  window.PentolLaporan = {
    render
  };
})(window, document);

