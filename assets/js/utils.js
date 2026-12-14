/* ==========================================================================
   PENTOL ASIK DIGITAL — UTILITIES & UI HELPERS
   ========================================================================== */

(function (window) {
  'use strict';

  const AppUtils = {
    /**
     * Format angka menjadi mata uang Rupiah (IDR).
     * @param {number|string} value
     * @returns {string}
     */
    formatRupiah(value) {
      const numeric = Number(value) || 0;
      return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
      }).format(numeric);
    },

    /**
     * Format tanggal & waktu dalam Bahasa Indonesia.
     * @param {Date|string|number} dateInput
     * @returns {string}
     */
    formatDateTimeID(dateInput) {
      const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
      if (Number.isNaN(date.getTime())) return '-';
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(date);
    },

    /**
     * Format tanggal & waktu ringkas dalam Bahasa Indonesia.
     * @param {Date|string|number} dateInput
     * @returns {string}
     */
    formatDateTimeShortID(dateInput) {
      const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
      if (Number.isNaN(date.getTime())) return '-';
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(date);
    },

    /**
     * Mengunduh teks (CSV / JSON) sebagai file lokal.
     * @param {string} filename
     * @param {string} content
     * @param {string} mimeType
     */
    downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    /**
     * Escape karakter HTML untuk mencegah XSS saat merender string dinamis.
     * @param {string} str
     * @returns {string}
     */
    escapeHTML(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /**
     * Render ulang ikon Lucide dengan aman (tanpa error jika offline).
     */
    refreshIcons() {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    },

    /**
     * Menampilkan notifikasi toast di sudut kanan bawah.
     * @param {{ title: string, message?: string, type?: 'info'|'success'|'warning'|'error', duration?: number }} options
     */
    showToast({ title, message = '', type = 'info', duration = 3400 }) {
      const container = document.getElementById('toast-container');
      if (!container) return;

      const iconMap = {
        success: 'check-circle-2',
        warning: 'alert-triangle',
        error: 'x-circle',
        info: 'info'
      };

      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      toast.innerHTML = `
        <i data-lucide="${iconMap[type] || 'info'}"></i>
        <div class="toast-content">
          <strong>${AppUtils.escapeHTML(title)}</strong>
          ${message ? `<span>${AppUtils.escapeHTML(message)}</span>` : ''}
        </div>
      `;

      container.appendChild(toast);
      AppUtils.refreshIcons();

      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(20px)';
        toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
        setTimeout(() => toast.remove(), 200);
      }, duration);
    },

    /**
     * Membuka modal global yang dapat digunakan kembali di seluruh modul.
     * @param {{ title: string, bodyHTML: string, buttons?: Array<{ label: string, className?: string, onClick?: Function, closeOnClick?: boolean }> }} config
     */
    openModal({ title, bodyHTML, buttons = [] }) {
      const backdrop = document.getElementById('app-modal-backdrop');
      const titleEl = document.getElementById('modal-title');
      const bodyEl = document.getElementById('modal-body');
      const footerEl = document.getElementById('modal-footer');
      if (!backdrop || !titleEl || !bodyEl || !footerEl) return;

      titleEl.textContent = title;
      bodyEl.innerHTML = bodyHTML;
      footerEl.innerHTML = '';

      if (buttons.length === 0) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'btn btn-secondary';
        closeBtn.textContent = 'Tutup';
        closeBtn.addEventListener('click', AppUtils.closeModal);
        footerEl.appendChild(closeBtn);
      } else {
        buttons.forEach((btnConfig) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = btnConfig.className || 'btn btn-secondary';
          btn.textContent = btnConfig.label;
          btn.addEventListener('click', () => {
            if (typeof btnConfig.onClick === 'function') {
              btnConfig.onClick();
            }
            if (btnConfig.closeOnClick !== false) {
              AppUtils.closeModal();
            }
          });
          footerEl.appendChild(btn);
        });
      }

      backdrop.classList.remove('hidden');
      AppUtils.refreshIcons();
    },

    /**
     * Menutup modal global.
     */
    closeModal() {
      const backdrop = document.getElementById('app-modal-backdrop');
      if (backdrop) {
        backdrop.classList.add('hidden');
      }
    },

    /**
     * Dialog konfirmasi standar.
     */
    confirmDialog({ title, message, confirmLabel = 'Ya, Lanjutkan', confirmClass = 'btn btn-danger', onConfirm }) {
      AppUtils.openModal({
        title,
        bodyHTML: `<p style="margin:0; line-height:1.6;">${AppUtils.escapeHTML(message)}</p>`,
        buttons: [
          {
            label: 'Batal',
            className: 'btn btn-secondary'
          },
          {
            label: confirmLabel,
            className: confirmClass,
            onClick: onConfirm
          }
        ]
      });
    }
  };

  window.AppUtils = AppUtils;
})(window);

