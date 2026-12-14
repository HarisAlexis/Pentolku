/* ==========================================================================
   PENTOL ASIK DIGITAL — PENGATURAN USAHA, QRIS RESMI & BACKUP/RESTORE (PHASE 5)
   Gambar QRIS & Logo disimpan di IndexedDB agar tidak memenuhi kuota LocalStorage.
   ========================================================================== */

(function (window, document) {
  'use strict';

  let eventsBound = false;

  async function renderSettingsForm() {
    if (!window.PentolStorage) return;
    const settings = window.PentolStorage.getSettings();

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val || '';
    };

    setVal('set-business-name', settings.businessName);
    setVal('set-business-address', settings.businessAddress);
    setVal('set-business-phone', settings.businessPhone);
    setVal('set-receipt-header', settings.receiptHeaderNote);
    setVal('set-receipt-footer', settings.receiptFooterNote);

    // Logo preview
    const logoPreview = document.getElementById('set-logo-preview');
    const removeLogoBtn = document.getElementById('btn-remove-logo');
    const customLogo = settings.hasCustomLogo ? await window.PentolStorage.getMedia('business_logo') : null;
    if (logoPreview) {
      logoPreview.src = customLogo || 'assets/images/logo-pentol-asik.svg';
    }
    removeLogoBtn?.classList.toggle('hidden', !customLogo);

    // QRIS preview
    const qrisPreview = document.getElementById('set-qris-preview');
    const qrisEmpty = document.getElementById('set-qris-empty');
    const qrisActions = document.getElementById('set-qris-existing-actions');
    const qrisDataUrl = settings.hasQrisImage ? await window.PentolStorage.getMedia('qris_image') : null;

    if (qrisDataUrl) {
      if (qrisPreview) {
        qrisPreview.src = qrisDataUrl;
        qrisPreview.classList.remove('hidden');
      }
      qrisEmpty?.classList.add('hidden');
      qrisActions?.classList.remove('hidden');
    } else {
      qrisPreview?.classList.add('hidden');
      qrisEmpty?.classList.remove('hidden');
      qrisActions?.classList.add('hidden');
    }
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    // Simpan profil usaha & struk
    document.getElementById('settings-business-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const businessName = document.getElementById('set-business-name')?.value.trim() || 'Pentol Asik Roni';
      const businessAddress =
        document.getElementById('set-business-address')?.value.trim() ||
        'Jalan Sersan Nasrul, Kabupaten Pamekasan';
      const businessPhone = document.getElementById('set-business-phone')?.value.trim() || '';
      const receiptHeaderNote = document.getElementById('set-receipt-header')?.value.trim() || '';
      const receiptFooterNote =
        document.getElementById('set-receipt-footer')?.value.trim() ||
        'Terima kasih telah berkunjung ke Pentol Asik Roni!';

      window.PentolStorage.saveSettings({
        businessName,
        businessAddress,
        businessPhone,
        receiptHeaderNote,
        receiptFooterNote
      });

      window.AppUtils.showToast({
        title: 'Pengaturan Disimpan',
        message: 'Informasi usaha dan struk berhasil diperbarui.',
        type: 'success'
      });
    });

    // Upload Logo Usaha
    document.getElementById('set-logo-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await window.PentolStorage.imageFileToDataUrl(file, {
          maxWidth: 400,
          maxHeight: 400,
          quality: 0.9
        });
        await window.PentolStorage.setMedia('business_logo', dataUrl);
        window.PentolStorage.saveSettings({ hasCustomLogo: true });
        await renderSettingsForm();
        window.AppUtils.showToast({
          title: 'Logo Diperbarui',
          message: 'Logo usaha tersimpan di IndexedDB browser.',
          type: 'success'
        });
      } catch (err) {
        window.AppUtils.showToast({ title: 'Gagal Mengunggah Logo', message: err.message, type: 'error' });
      } finally {
        e.target.value = '';
      }
    });

    // Hapus / Reset Logo ke default
    document.getElementById('btn-remove-logo')?.addEventListener('click', () => {
      window.AppUtils.confirmDialog({
        title: 'Reset Logo Usaha',
        message: 'Kembalikan logo struk ke logo bawaan PENTOL ASIK DIGITAL?',
        confirmLabel: 'Ya, Reset Logo',
        onConfirm: async () => {
          await window.PentolStorage.deleteMedia('business_logo');
          window.PentolStorage.saveSettings({ hasCustomLogo: false });
          await renderSettingsForm();
          window.AppUtils.showToast({ title: 'Logo Direset', message: 'Logo kembali ke default.', type: 'info' });
        }
      });
    });

    // Upload / Ganti Gambar QRIS Resmi
    const qrisInput = document.getElementById('set-qris-input');
    document.getElementById('btn-replace-qris')?.addEventListener('click', () => qrisInput?.click());

    qrisInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await window.PentolStorage.imageFileToDataUrl(file, {
          maxWidth: 1100,
          maxHeight: 1100,
          quality: 0.94
        });
        await window.PentolStorage.setMedia('qris_image', dataUrl);
        window.PentolStorage.saveSettings({ hasQrisImage: true });
        await renderSettingsForm();
        window.AppUtils.showToast({
          title: 'QRIS Resmi Tersimpan',
          message: 'Gambar QRIS siap digunakan pada menu Kasir / POS.',
          type: 'success'
        });
      } catch (err) {
        window.AppUtils.showToast({ title: 'Gagal Mengunggah QRIS', message: err.message, type: 'error' });
      } finally {
        e.target.value = '';
      }
    });

    // Hapus Gambar QRIS
    document.getElementById('btn-remove-qris')?.addEventListener('click', () => {
      window.AppUtils.confirmDialog({
        title: 'Hapus Gambar QRIS',
        message: 'Apakah Anda yakin ingin menghapus gambar QRIS resmi? Pembayaran QRIS di Kasir tidak dapat dikonfirmasi sampai gambar QRIS baru diunggah.',
        confirmLabel: 'Ya, Hapus QRIS',
        onConfirm: async () => {
          await window.PentolStorage.deleteMedia('qris_image');
          window.PentolStorage.saveSettings({ hasQrisImage: false });
          await renderSettingsForm();
          window.AppUtils.showToast({ title: 'QRIS Dihapus', message: 'Gambar QRIS telah dihapus.', type: 'info' });
        }
      });
    });

    // Backup Data ke JSON
    document.getElementById('btn-backup-json')?.addEventListener('click', async () => {
      try {
        const payload = await window.PentolStorage.exportBackupPayload();
        const stamp = new Date().toISOString().slice(0, 10);
        const filename = `backup-pentol-asik-${stamp}.json`;
        window.AppUtils.downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json');
        window.AppUtils.showToast({
          title: 'Backup Berhasil',
          message: `File ${filename} berhasil diunduh.`,
          type: 'success'
        });
      } catch (err) {
        window.AppUtils.showToast({ title: 'Backup Gagal', message: err.message, type: 'error' });
      }
    });

    // Restore Data dari JSON
    const restoreInput = document.getElementById('restore-json-input');
    document.getElementById('btn-restore-json')?.addEventListener('click', () => restoreInput?.click());

    restoreInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (!parsed || !parsed.data) {
            throw new Error('Struktur file JSON bukan merupakan cadangan PENTOL ASIK DIGITAL.');
          }
          const trxCount = Array.isArray(parsed.data.transactions) ? parsed.data.transactions.length : 0;
          const prdCount = Array.isArray(parsed.data.products) ? parsed.data.products.length : 0;

          window.AppUtils.confirmDialog({
            title: 'Konfirmasi Restore Data JSON',
            message: `Data saat ini akan digantikan oleh cadangan (${prdCount} produk, ${trxCount} transaksi). Lanjutkan proses restore?`,
            confirmLabel: 'Ya, Restore Data',
            confirmClass: 'btn btn-primary',
            onConfirm: async () => {
              await window.PentolStorage.importBackupPayload(parsed);
              await renderSettingsForm();
              window.AppUtils.showToast({
                title: 'Restore Berhasil',
                message: 'Seluruh data aplikasi berhasil dipulihkan dari file JSON.',
                type: 'success'
              });
            }
          });
        } catch (err) {
          window.AppUtils.showToast({ title: 'File Backup Tidak Valid', message: err.message, type: 'error' });
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    });

    // Reset Data Transaksi & Riwayat Stok (dengan konfirmasi)
    document.getElementById('btn-reset-transactions')?.addEventListener('click', () => {
      window.AppUtils.confirmDialog({
        title: 'Hapus Riwayat Transaksi & Mutasi Stok',
        message: 'Tindakan ini akan menghapus seluruh riwayat transaksi dan riwayat pergerakan stok secara permanen (produk dan bahan baku tetap dipertahankan). Pastikan Anda sudah melakukan Backup JSON terlebih dahulu. Lanjutkan?',
        confirmLabel: 'Ya, Hapus Transaksi',
        onConfirm: async () => {
          await window.PentolStorage.resetAllOperationalData({ includeProductsAndIngredients: false });
          window.AppUtils.showToast({
            title: 'Riwayat Dihapus',
            message: 'Data transaksi dan riwayat pergerakan stok telah dibersihkan.',
            type: 'info'
          });
        }
      });
    });

    // Reset Seluruh Data Operasional
    document.getElementById('btn-reset-all-data')?.addEventListener('click', () => {
      window.AppUtils.confirmDialog({
        title: 'Hapus Seluruh Data Usaha',
        message: 'PERHATIAN: Seluruh data produk, bahan baku, komposisi, riwayat stok, dan transaksi akan dihapus permanen dari browser ini. Lanjutkan?',
        confirmLabel: 'Ya, Hapus Semua Data',
        onConfirm: async () => {
          await window.PentolStorage.resetAllOperationalData({ includeProductsAndIngredients: true });
          window.AppUtils.showToast({
            title: 'Seluruh Data Dihapus',
            message: 'Data operasional telah dikosongkan.',
            type: 'info'
          });
        }
      });
    });
  }

  function render() {
    bindEvents();
    renderSettingsForm();
  }

  window.PentolPengaturan = {
    render
  };
})(window, document);

