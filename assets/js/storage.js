/* ==========================================================================
   PENTOL ASIK DIGITAL — STORAGE SYSTEM (LocalStorage + IndexedDB Media)
   Menyimpan data terstruktur:
   users, products, ingredients, productRecipes, stockMovements,
   transactions, transactionDetails, settings + media (QRIS, Logo, Foto Produk)
   ========================================================================== */

(function (window) {
  'use strict';

  const KEYS = {
    USERS: 'pentol_asik_users',
    PRODUCTS: 'pentol_asik_products',
    INGREDIENTS: 'pentol_asik_ingredients',
    PRODUCT_RECIPES: 'pentol_asik_product_recipes',
    STOCK_MOVEMENTS: 'pentol_asik_stock_movements',
    TRANSACTIONS: 'pentol_asik_transactions',
    TRANSACTION_DETAILS: 'pentol_asik_transaction_details',
    SETTINGS: 'pentol_asik_settings'
  };

  const DEFAULT_SETTINGS = {
    businessName: 'Pentol Asik Roni',
    businessAddress: 'Jalan Sersan Nasrul, Kabupaten Pamekasan',
    businessPhone: '',
    receiptHeaderNote: 'Spesialis Pentol Hangat & Berkualitas',
    receiptFooterNote: 'Terima kasih telah berkunjung ke Pentol Asik Roni!',
    hasCustomLogo: false,
    hasQrisImage: false,
    updatedAt: null
  };

  const IDB_NAME = 'PentolAsikMediaDB';
  const IDB_VERSION = 1;
  const IDB_STORE = 'media';
  const memoryMediaFallback = new Map();

  /* ------------------------------------------------------------------------
     HELPER LOCALSTORAGE AMAN
  ------------------------------------------------------------------------ */
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null || raw === undefined || raw === '') return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function emitDataChanged(collection) {
    window.dispatchEvent(
      new CustomEvent('pentol:data-changed', {
        detail: { collection, timestamp: Date.now() }
      })
    );
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 7);
    return `${prefix}-${Date.now()}-${rand}`;
  }

  /* ------------------------------------------------------------------------
     INDEXEDDB UNTUK GAMBAR (QRIS, LOGO, FOTO PRODUK)
  ------------------------------------------------------------------------ */
  function openMediaDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB tidak tersedia di browser ini.'));
        return;
      }
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB.'));
    });
  }

  async function setMedia(key, dataUrl) {
    if (!key || !dataUrl) return;
    memoryMediaFallback.set(key, dataUrl);
    try {
      const db = await openMediaDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put({ key, dataUrl, updatedAt: new Date().toISOString() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      // Fallback ke memory map jika IndexedDB diblokir
    }
    emitDataChanged('media');
  }

  async function getMedia(key) {
    if (!key) return null;
    try {
      const db = await openMediaDB();
      const result = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.dataUrl : null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (result) {
        memoryMediaFallback.set(key, result);
        return result;
      }
    } catch (err) {
      // Abaikan dan gunakan fallback
    }
    return memoryMediaFallback.get(key) || null;
  }

  async function deleteMedia(key) {
    if (!key) return;
    memoryMediaFallback.delete(key);
    try {
      const db = await openMediaDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      // Abaikan
    }
    emitDataChanged('media');
  }

  async function getAllMedia() {
    const map = {};
    try {
      const db = await openMediaDB();
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      rows.forEach((row) => {
        if (row && row.key && row.dataUrl) {
          map[row.key] = row.dataUrl;
        }
      });
    } catch (err) {
      memoryMediaFallback.forEach((val, k) => {
        map[k] = val;
      });
    }
    return map;
  }

  async function clearAllMedia() {
    memoryMediaFallback.clear();
    try {
      const db = await openMediaDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      // Abaikan
    }
  }

  /**
   * Mengonversi File gambar menjadi DataURL terkompresi yang rapi.
   * Untuk QRIS gunakan maxWidth/maxHeight lebih besar agar tetap tajam.
   */
  function imageFileToDataUrl(file, { maxWidth = 900, maxHeight = 900, quality = 0.88 } = {}) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('File yang dipilih harus berupa gambar (PNG, JPG, WEBP, atau SVG).'));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const rawDataUrl = reader.result;
        if (file.type === 'image/svg+xml') {
          resolve(rawDataUrl);
          return;
        }

        const img = new Image();
        img.onerror = () => resolve(rawDataUrl);
        img.onload = () => {
          let width = img.width;
          let height = img.height;

          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(outputType, quality));
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ------------------------------------------------------------------------
     INISIALISASI KOLEKSI DATA (TANPA MENGHAPUS DATA LAMA)
  ------------------------------------------------------------------------ */
  function initCollections() {
    const arrayKeys = [
      KEYS.PRODUCTS,
      KEYS.INGREDIENTS,
      KEYS.PRODUCT_RECIPES,
      KEYS.STOCK_MOVEMENTS,
      KEYS.TRANSACTIONS,
      KEYS.TRANSACTION_DETAILS
    ];

    arrayKeys.forEach((key) => {
      if (localStorage.getItem(key) === null) {
        writeJSON(key, []);
      }
    });

    const existingSettings = readJSON(KEYS.SETTINGS, null);
    if (!existingSettings || typeof existingSettings !== 'object') {
      writeJSON(KEYS.SETTINGS, { ...DEFAULT_SETTINGS });
    } else {
      // Merge field baru tanpa menimpa pengaturan milik pemilik
      writeJSON(KEYS.SETTINGS, { ...DEFAULT_SETTINGS, ...existingSettings });
    }
  }

  /* ------------------------------------------------------------------------
     SETTINGS
  ------------------------------------------------------------------------ */
  function getSettings() {
    return { ...DEFAULT_SETTINGS, ...readJSON(KEYS.SETTINGS, {}) };
  }

  function saveSettings(partial) {
    const current = getSettings();
    const next = {
      ...current,
      ...partial,
      updatedAt: new Date().toISOString()
    };
    writeJSON(KEYS.SETTINGS, next);
    emitDataChanged('settings');
    return next;
  }

  /* ------------------------------------------------------------------------
     PRODUK (KHUSUS PENTOL)
  ------------------------------------------------------------------------ */
  function getProducts() {
    const list = readJSON(KEYS.PRODUCTS, []);
    return Array.isArray(list) ? list : [];
  }

  function saveProducts(list) {
    writeJSON(KEYS.PRODUCTS, list);
    emitDataChanged('products');
  }

  function upsertProduct(productData) {
    const products = getProducts();
    const now = new Date().toISOString();

    if (productData.id) {
      const idx = products.findIndex((p) => p.id === productData.id);
      if (idx !== -1) {
        products[idx] = {
          ...products[idx],
          ...productData,
          price: Number(productData.price) || 0,
          updatedAt: now
        };
        saveProducts(products);
        return products[idx];
      }
    }

    const created = {
      id: generateId('prd'),
      name: String(productData.name || '').trim(),
      category: String(productData.category || 'Pentol Original').trim(),
      price: Number(productData.price) || 0,
      status: productData.status === 'habis' ? 'habis' : 'tersedia',
      hasImage: Boolean(productData.hasImage),
      createdAt: now,
      updatedAt: now
    };
    products.unshift(created);
    saveProducts(products);
    return created;
  }

  async function deleteProduct(productId) {
    const products = getProducts().filter((p) => p.id !== productId);
    saveProducts(products);

    // Hapus komposisi resep produk terkait
    const recipes = getProductRecipes().filter((r) => r.productId !== productId);
    saveProductRecipes(recipes);

    await deleteMedia(`product_${productId}`);
  }

  /* ------------------------------------------------------------------------
     BAHAN BAKU & MUTASI STOK
  ------------------------------------------------------------------------ */
  function getIngredients() {
    const list = readJSON(KEYS.INGREDIENTS, []);
    return Array.isArray(list) ? list : [];
  }

  function saveIngredients(list) {
    writeJSON(KEYS.INGREDIENTS, list);
    emitDataChanged('ingredients');
  }

  function upsertIngredient(data) {
    const list = getIngredients();
    const now = new Date().toISOString();

    if (data.id) {
      const idx = list.findIndex((item) => item.id === data.id);
      if (idx !== -1) {
        list[idx] = {
          ...list[idx],
          name: String(data.name || list[idx].name).trim(),
          unit: String(data.unit || list[idx].unit).trim(),
          minStock: Math.max(0, Number(data.minStock) || 0),
          stock: data.stock !== undefined ? Math.max(0, Number(data.stock) || 0) : list[idx].stock,
          updatedAt: now
        };
        saveIngredients(list);
        return list[idx];
      }
    }

    const initialStock = Math.max(0, Number(data.stock) || 0);
    const created = {
      id: generateId('ing'),
      name: String(data.name || '').trim(),
      unit: String(data.unit || 'gram').trim(),
      stock: initialStock,
      minStock: Math.max(0, Number(data.minStock) || 0),
      createdAt: now,
      updatedAt: now
    };
    list.unshift(created);
    saveIngredients(list);

    if (initialStock > 0) {
      addStockMovement({
        ingredientId: created.id,
        ingredientName: created.name,
        unit: created.unit,
        type: 'Stok Awal',
        quantity: initialStock,
        beforeStock: 0,
        afterStock: initialStock,
        note: 'Penambahan bahan baku baru'
      });
    }

    return created;
  }

  function deleteIngredient(ingredientId) {
    const list = getIngredients().filter((item) => item.id !== ingredientId);
    saveIngredients(list);

    // Bersihkan bahan dari komposisi produk agar tidak yatim
    const recipes = getProductRecipes().filter((r) => r.ingredientId !== ingredientId);
    saveProductRecipes(recipes);
  }

  function getStockMovements() {
    const list = readJSON(KEYS.STOCK_MOVEMENTS, []);
    return Array.isArray(list) ? list : [];
  }

  function addStockMovement(entry) {
    const list = getStockMovements();
    const movement = {
      id: generateId('mov'),
      ingredientId: entry.ingredientId,
      ingredientName: entry.ingredientName,
      unit: entry.unit || '',
      type: entry.type || 'Penyesuaian',
      quantity: Number(entry.quantity) || 0,
      beforeStock: Number(entry.beforeStock) || 0,
      afterStock: Number(entry.afterStock) || 0,
      note: String(entry.note || '').trim(),
      createdAt: entry.createdAt || new Date().toISOString()
    };
    list.unshift(movement);
    writeJSON(KEYS.STOCK_MOVEMENTS, list);
    emitDataChanged('stockMovements');
    return movement;
  }

  /**
   * Mutasi stok bahan baku: 'masuk' | 'keluar' | 'penyesuaian'
   */
  function adjustIngredientStock({ ingredientId, mode, amount, note = '' }) {
    const list = getIngredients();
    const idx = list.findIndex((i) => i.id === ingredientId);
    if (idx === -1) {
      throw new Error('Bahan baku tidak ditemukan.');
    }

    const item = list[idx];
    const beforeStock = Number(item.stock) || 0;
    const val = Number(amount);
    if (Number.isNaN(val) || val < 0) {
      throw new Error('Jumlah stok tidak valid.');
    }

    let afterStock = beforeStock;
    let typeLabel = 'Penyesuaian';
    let movementQty = val;

    if (mode === 'masuk') {
      if (val <= 0) throw new Error('Jumlah stok masuk harus lebih dari 0.');
      afterStock = Number((beforeStock + val).toFixed(3));
      typeLabel = 'Stok Masuk';
    } else if (mode === 'keluar') {
      if (val <= 0) throw new Error('Jumlah stok keluar harus lebih dari 0.');
      if (val > beforeStock) {
        throw new Error(`Stok "${item.name}" tidak mencukupi (tersedia ${beforeStock} ${item.unit}).`);
      }
      afterStock = Number((beforeStock - val).toFixed(3));
      typeLabel = 'Stok Keluar';
    } else if (mode === 'penyesuaian') {
      afterStock = Number(val.toFixed(3));
      movementQty = Number(Math.abs(afterStock - beforeStock).toFixed(3));
      typeLabel = 'Penyesuaian Stok';
    } else {
      throw new Error('Jenis mutasi stok tidak dikenal.');
    }

    list[idx] = {
      ...item,
      stock: afterStock,
      updatedAt: new Date().toISOString()
    };
    saveIngredients(list);

    addStockMovement({
      ingredientId: item.id,
      ingredientName: item.name,
      unit: item.unit,
      type: typeLabel,
      quantity: movementQty,
      beforeStock,
      afterStock,
      note: note || typeLabel
    });

    return list[idx];
  }

  /* ------------------------------------------------------------------------
     KOMPOSISI BAHAN BAKU PER PRODUK (productRecipes)
  ------------------------------------------------------------------------ */
  function getProductRecipes() {
    const list = readJSON(KEYS.PRODUCT_RECIPES, []);
    return Array.isArray(list) ? list : [];
  }

  function saveProductRecipes(list) {
    writeJSON(KEYS.PRODUCT_RECIPES, list);
    emitDataChanged('productRecipes');
  }

  function getRecipeByProductId(productId) {
    return getProductRecipes().filter((r) => r.productId === productId);
  }

  function saveRecipeForProduct(productId, items) {
    const others = getProductRecipes().filter((r) => r.productId !== productId);
    const cleaned = (items || [])
      .filter((item) => item.ingredientId && Number(item.quantity) > 0)
      .map((item) => ({
        id: item.id || generateId('rcp'),
        productId,
        ingredientId: item.ingredientId,
        quantity: Number(item.quantity)
      }));

    saveProductRecipes([...others, ...cleaned]);
    return cleaned;
  }

  /* ------------------------------------------------------------------------
     TRANSAKSI & PENGURANGAN STOK OTOMATIS (HANYA JIKA KOMPOSISI DIISI)
  ------------------------------------------------------------------------ */
  function getTransactions() {
    const list = readJSON(KEYS.TRANSACTIONS, []);
    return Array.isArray(list) ? list : [];
  }

  function getTransactionDetails() {
    const list = readJSON(KEYS.TRANSACTION_DETAILS, []);
    return Array.isArray(list) ? list : [];
  }

  function getDetailsByTransactionId(transactionId) {
    return getTransactionDetails().filter((d) => d.transactionId === transactionId);
  }

  function generateTransactionNumber() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const prefix = `TRX-${y}${m}${d}-`;

    const existingToday = getTransactions().filter((t) =>
      String(t.transactionNumber || '').startsWith(prefix)
    );
    const nextSeq = String(existingToday.length + 1).padStart(4, '0');
    return `${prefix}${nextSeq}`;
  }

  /**
   * Mengurangi stok bahan baku secara otomatis ONLY apabila produk memiliki komposisi resep.
   */
  function applyRecipeStockDeduction(transaction, details) {
    if (!transaction || transaction.stockDeducted) return;
    const recipes = getProductRecipes();
    if (recipes.length === 0) return;

    const ingredients = getIngredients();
    const ingredientMap = new Map(ingredients.map((i) => [i.id, i]));
    let anyModified = false;

    details.forEach((detail) => {
      const productRecipes = recipes.filter((r) => r.productId === detail.productId);
      if (productRecipes.length === 0) return;

      productRecipes.forEach((rcp) => {
        const ing = ingredientMap.get(rcp.ingredientId);
        if (!ing) return;

        const usedQty = Number((Number(rcp.quantity) * Number(detail.quantity)).toFixed(3));
        if (usedQty <= 0) return;

        const beforeStock = Number(ing.stock) || 0;
        const afterStock = Math.max(0, Number((beforeStock - usedQty).toFixed(3)));
        ing.stock = afterStock;
        ing.updatedAt = new Date().toISOString();
        anyModified = true;

        addStockMovement({
          ingredientId: ing.id,
          ingredientName: ing.name,
          unit: ing.unit,
          type: 'Penjualan Otomatis',
          quantity: usedQty,
          beforeStock,
          afterStock,
          note: `${transaction.transactionNumber} (${detail.productName} x${detail.quantity})`
        });
      });
    });

    if (anyModified) {
      saveIngredients(Array.from(ingredientMap.values()));
    }
  }

  function createTransaction({
    items,
    paymentMethod,
    paymentStatus = 'Dikonfirmasi Kasir',
    cashReceived = 0,
    changeAmount = 0,
    paymentNote = '',
    cashierName = 'Kasir'
  }) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Keranjang belanja masih kosong.');
    }

    const now = new Date().toISOString();
    const trxId = generateId('trx');
    const transactionNumber = generateTransactionNumber();

    const normalizedItems = items.map((item) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Math.max(0, Number(item.unitPrice) || 0);
      return {
        id: generateId('trxd'),
        transactionId: trxId,
        productId: item.productId,
        productName: item.productName,
        category: item.category || '',
        unitPrice: price,
        quantity: qty,
        subtotal: price * qty
      };
    });

    const totalAmount = normalizedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalItems = normalizedItems.reduce((sum, i) => sum + i.quantity, 0);
    const isConfirmed = paymentStatus === 'Dikonfirmasi Kasir';

    const transaction = {
      id: trxId,
      transactionNumber,
      createdAt: now,
      updatedAt: now,
      cashierName,
      totalItems,
      totalAmount,
      paymentMethod,
      paymentStatus,
      cashReceived: paymentMethod === 'Tunai' ? Number(cashReceived) || 0 : totalAmount,
      changeAmount: paymentMethod === 'Tunai' ? Math.max(0, Number(changeAmount) || 0) : 0,
      paymentNote: String(paymentNote || '').trim(),
      stockDeducted: false
    };

    if (isConfirmed) {
      applyRecipeStockDeduction(transaction, normalizedItems);
      transaction.stockDeducted = true;
    }

    const transactions = getTransactions();
    transactions.unshift(transaction);
    writeJSON(KEYS.TRANSACTIONS, transactions);

    const details = getTransactionDetails();
    writeJSON(KEYS.TRANSACTION_DETAILS, [...normalizedItems, ...details]);

    emitDataChanged('transactions');
    return { transaction, details: normalizedItems };
  }

  function updateTransactionStatus(transactionId, newStatus) {
    const transactions = getTransactions();
    const idx = transactions.findIndex((t) => t.id === transactionId);
    if (idx === -1) {
      throw new Error('Transaksi tidak ditemukan.');
    }

    const current = transactions[idx];
    const details = getDetailsByTransactionId(transactionId);

    if (newStatus === 'Dikonfirmasi Kasir' && !current.stockDeducted) {
      applyRecipeStockDeduction(current, details);
      current.stockDeducted = true;
    }

    current.paymentStatus = newStatus;
    current.updatedAt = new Date().toISOString();
    transactions[idx] = current;
    writeJSON(KEYS.TRANSACTIONS, transactions);
    emitDataChanged('transactions');
    return current;
  }

  /* ------------------------------------------------------------------------
     BACKUP & RESTORE JSON
  ------------------------------------------------------------------------ */
  async function exportBackupPayload() {
    const media = await getAllMedia();
    return {
      app: 'PENTOL ASIK DIGITAL',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: {
        users: readJSON(KEYS.USERS, []),
        products: getProducts(),
        ingredients: getIngredients(),
        productRecipes: getProductRecipes(),
        stockMovements: getStockMovements(),
        transactions: getTransactions(),
        transactionDetails: getTransactionDetails(),
        settings: getSettings()
      },
      media
    };
  }

  async function importBackupPayload(payload) {
    if (!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object') {
      throw new Error('Format file JSON cadangan tidak valid.');
    }

    const { data, media } = payload;
    const requiredArrays = [
      'products',
      'ingredients',
      'productRecipes',
      'stockMovements',
      'transactions',
      'transactionDetails'
    ];

    for (const field of requiredArrays) {
      if (!Array.isArray(data[field])) {
        throw new Error(`Data "${field}" pada file backup tidak valid atau rusak.`);
      }
    }

    if (Array.isArray(data.users) && data.users.length > 0) {
      writeJSON(KEYS.USERS, data.users);
    }
    writeJSON(KEYS.PRODUCTS, data.products);
    writeJSON(KEYS.INGREDIENTS, data.ingredients);
    writeJSON(KEYS.PRODUCT_RECIPES, data.productRecipes);
    writeJSON(KEYS.STOCK_MOVEMENTS, data.stockMovements);
    writeJSON(KEYS.TRANSACTIONS, data.transactions);
    writeJSON(KEYS.TRANSACTION_DETAILS, data.transactionDetails);
    writeJSON(KEYS.SETTINGS, { ...DEFAULT_SETTINGS, ...(data.settings || {}) });

    await clearAllMedia();
    if (media && typeof media === 'object') {
      const entries = Object.entries(media);
      for (const [k, v] of entries) {
        if (typeof v === 'string' && v.startsWith('data:image/')) {
          await setMedia(k, v);
        }
      }
    }

    emitDataChanged('all');
  }

  async function resetAllOperationalData({ includeProductsAndIngredients = false } = {}) {
    writeJSON(KEYS.TRANSACTIONS, []);
    writeJSON(KEYS.TRANSACTION_DETAILS, []);
    writeJSON(KEYS.STOCK_MOVEMENTS, []);

    if (includeProductsAndIngredients) {
      writeJSON(KEYS.PRODUCTS, []);
      writeJSON(KEYS.INGREDIENTS, []);
      writeJSON(KEYS.PRODUCT_RECIPES, []);
      const allMedia = await getAllMedia();
      for (const k of Object.keys(allMedia)) {
        if (k.startsWith('product_')) {
          await deleteMedia(k);
        }
      }
    }
    emitDataChanged('all');
  }

  initCollections();

  window.PentolStorage = {
    KEYS,
    DEFAULT_SETTINGS,
    initCollections,
    getSettings,
    saveSettings,
    getProducts,
    upsertProduct,
    deleteProduct,
    getIngredients,
    upsertIngredient,
    deleteIngredient,
    getStockMovements,
    addStockMovement,
    adjustIngredientStock,
    getProductRecipes,
    getRecipeByProductId,
    saveRecipeForProduct,
    getTransactions,
    getTransactionDetails,
    getDetailsByTransactionId,
    createTransaction,
    updateTransactionStatus,
    setMedia,
    getMedia,
    deleteMedia,
    getAllMedia,
    imageFileToDataUrl,
    exportBackupPayload,
    importBackupPayload,
    resetAllOperationalData
  };
})(window);

