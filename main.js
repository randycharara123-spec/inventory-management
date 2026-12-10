const scanBtn = document.querySelector("#scan-barcode");
const closeScannerBtn = document.querySelector("#close-scanner");
const scannerPanel = document.querySelector("#scanner-panel");
const scannerVideo = document.querySelector("#scanner-video");
const scannerStatus = document.querySelector("#scanner-status");
const scanAction = document.querySelector("#scan-action");

const inventoryContainer = document.querySelector("#inventory-list");
const totalProducts = document.querySelector("#total-products");
const lowStock = document.querySelector("#low-stock");
const outOfStock = document.querySelector("#out-of-stock");
const inventoryValue = document.querySelector("#inventory-value");
const searchInput = document.querySelector("#inventory-search");
const recentActivity = document.querySelector("#recent-activity");
const lowStockAlert = document.querySelector("#low-stock-alert");
const stockFilter = document.querySelector("#stock-filter");
const productSort = document.querySelector("#product-sort");
const appStatus = document.querySelector("#app-status");

const themeToggle = document.querySelector("#theme-toggle");
const moonIcon = themeToggle?.querySelector(".theme-icon-moon");
const sunIcon = themeToggle?.querySelector(".theme-icon-sun");

const exportCsvButton = document.querySelector("#export-products");
const exportBackupButton = document.querySelector("#export-backup");
const importBackupInput = document.querySelector("#import-backup");

const STORAGE = {
  products: "inventory-products-v1",
  adjustments: "inventory-adjustments-v1",
  scans: "inventory-scans-v1",
  theme: "inventory-theme-v1",
  language: "inventory-language-v1",
};

function loadArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function loadSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The app can still be used if browser storage is unavailable.
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeProduct(product) {
  const priceCents = Number.isInteger(product.priceCents)
    ? Math.max(0, product.priceCents)
    : Math.max(0, Math.round(Number(product.price || 0) * 100));

  return {
    id: String(product.id || makeId()),
    name: String(product.name || ""),
    barcode: String(product.barcode || ""),
    description: String(product.description || ""),
    supplierName: String(product.supplierName || ""),
    priceCents,
    stockQuantity: Number.isInteger(product.stockQuantity)
      ? Math.max(0, product.stockQuantity)
      : Math.max(0, Math.floor(Number(product.stockQuantity) || 0)),
    lowStockThreshold: Number.isInteger(product.lowStockThreshold)
      ? Math.max(0, product.lowStockThreshold)
      : 5,
    createdAt: product.createdAt || new Date().toISOString(),
    updatedAt: product.updatedAt || new Date().toISOString(),
    archivedAt: product.archivedAt || null,
  };
}

let products = loadArray(STORAGE.products).map(normalizeProduct);
let adjustments = loadArray(STORAGE.adjustments);
let scans = loadArray(STORAGE.scans);
let editingId = null;

function notify(message) {
  if (appStatus) {
    appStatus.textContent = message;
  } else {
    console.info(message);
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE.products, JSON.stringify(products));
    localStorage.setItem(STORAGE.adjustments, JSON.stringify(adjustments));
    localStorage.setItem(STORAGE.scans, JSON.stringify(scans));
    return true;
  } catch {
    notify("Could not save inventory data in this browser.");
    return false;
  }
}

function activeProducts() {
  return products.filter((product) => !product.archivedAt);
}

function formatPrice(cents) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function recordAdjustment(product, quantityDelta, reason) {
  if (quantityDelta === 0) return;

  adjustments.unshift({
    id: makeId(),
    productId: product.id,
    productName: product.name,
    barcodeAtTime: product.barcode,
    quantityDelta,
    reason,
    createdAt: new Date().toISOString(),
  });
}

function updateDashboard() {
  const active = activeProducts();

  if (totalProducts) {
    totalProducts.textContent = String(active.length);
  }

  if (lowStock) {
    lowStock.textContent = String(
      active.filter(
        (product) =>
          product.stockQuantity > 0 &&
          product.stockQuantity <= product.lowStockThreshold
      ).length
    );
  }

  if (outOfStock) {
    outOfStock.textContent = String(
      active.filter((product) => product.stockQuantity === 0).length
    );
  }

  if (inventoryValue) {
    const cents = active.reduce(
      (sum, product) => sum + product.priceCents * product.stockQuantity,
      0
    );
    inventoryValue.textContent = formatPrice(cents);
  }

  if (lowStockAlert) {
    const alertProducts = active.filter(
      (product) => product.stockQuantity <= product.lowStockThreshold
    );

    lowStockAlert.hidden = alertProducts.length === 0;
    lowStockAlert.textContent = alertProducts.length
      ? `Low stock alert: ${alertProducts
          .map(
            (product) =>
              `${product.name} (${product.stockQuantity} left)`
          )
          .join(", ")}`
      : "";
  }
}

function addField(form, labelText, name, options = {}) {
  const label = document.createElement("label");
  label.textContent = labelText;

  const field = options.multiline
    ? document.createElement("textarea")
    : document.createElement("input");

  field.name = name;
  field.required = options.required !== false;

  if (options.multiline) {
    field.rows = options.rows || 3;
  } else {
    field.type = options.type || "text";
  }

  if (options.min !== undefined) field.min = String(options.min);
  if (options.step !== undefined) field.step = String(options.step);

  label.appendChild(field);
  form.appendChild(label);
  return field;
}

function getVisibleProducts() {
  const query = searchInput?.value.trim().toLowerCase() || "";
  const filter = stockFilter?.value || "all";
  const sort = productSort?.value || "name";

  return activeProducts()
    .filter((product) => {
      const searchableText = [
        product.name,
        product.barcode,
        product.description,
        product.supplierName,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchableText.includes(query);

      const matchesFilter =
        filter === "low"
          ? product.stockQuantity > 0 &&
            product.stockQuantity <= product.lowStockThreshold
          : filter === "out"
            ? product.stockQuantity === 0
            : true;

      return matchesSearch && matchesFilter;
    })
    .sort((a, b) => {
      if (sort === "quantity") {
        return a.stockQuantity - b.stockQuantity;
      }

      if (sort === "price") {
        return a.priceCents - b.priceCents;
      }

      return a.name.localeCompare(b.name);
    });
}

function renderInventory() {
  if (!inventoryContainer) return;

  inventoryContainer.replaceChildren();

  const form = document.createElement("form");
  form.className = "product-form";
  form.setAttribute("aria-label", "Add or edit a product");

  const formHeading = document.createElement("h3");
  formHeading.textContent = editingId ? "Edit product" : "Add a product";
  form.appendChild(formHeading);

  // Field order: name, barcode, price, quantity, description, supplier, threshold.
  const nameField = addField(form, "Product name", "name");
  const barcodeField = addField(form, "Barcode", "barcode");
  const priceField = addField(form, "Unit price", "price", {
    type: "number",
    min: 0,
    step: "0.01",
  });
  const quantityField = addField(form, "Stock quantity", "quantity", {
    type: "number",
    min: 0,
    step: 1,
  });
  const descriptionField = addField(form, "Description", "description", {
    required: false,
    multiline: true,
  });
  const supplierField = addField(form, "Supplier name", "supplierName", {
    required: false,
  });
  const thresholdField = addField(
    form,
    "Low-stock alert threshold",
    "lowStockThreshold",
    {
      type: "number",
      min: 0,
      step: 1,
    }
  );

  if (editingId) {
    const product = products.find((item) => item.id === editingId);

    if (product) {
      nameField.value = product.name;
      barcodeField.value = product.barcode;
      priceField.value = (product.priceCents / 100).toFixed(2);
      quantityField.value = String(product.stockQuantity);
      descriptionField.value = product.description;
      supplierField.value = product.supplierName;
      thresholdField.value = String(product.lowStockThreshold);
    }
  } else {
    thresholdField.value = "5";
  }

  const submitButton = document.createElement("button");
  submitButton.type = "submit";
  submitButton.textContent = editingId ? "Save changes" : "Add product";
  form.appendChild(submitButton);

  if (editingId) {
    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";
    cancelButton.addEventListener("click", () => {
      editingId = null;
      renderInventory();
    });
    form.appendChild(cancelButton);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = nameField.value.trim();
    const barcode = barcodeField.value.trim();
    const description = descriptionField.value.trim();
    const supplierName = supplierField.value.trim();
    const price = Number(priceField.value);
    const quantity = Number(quantityField.value);
    const threshold = Number(thresholdField.value);

    if (
      !name ||
      !barcode ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      !Number.isInteger(threshold) ||
      threshold < 0
    ) {
      notify(
        "Enter a product name, barcode, valid price, and whole-number quantities."
      );
      return;
    }

    const duplicateBarcode = activeProducts().some(
      (product) =>
        product.barcode === barcode && product.id !== editingId
    );

    if (duplicateBarcode) {
      notify("That barcode is already assigned to a product.");
      return;
    }

    const now = new Date().toISOString();
    const priceCents = Math.round(price * 100);

    if (editingId) {
      const product = products.find((item) => item.id === editingId);
      if (!product) return;

      const quantityDelta = quantity - product.stockQuantity;

      Object.assign(product, {
        name,
        barcode,
        description,
        supplierName,
        priceCents,
        stockQuantity: quantity,
        lowStockThreshold: threshold,
        updatedAt: now,
      });

      recordAdjustment(product, quantityDelta, "Manual product edit");
    } else {
      const product = {
        id: makeId(),
        name,
        barcode,
        description,
        supplierName,
        priceCents,
        stockQuantity: quantity,
        lowStockThreshold: threshold,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };

      products.unshift(product);
      recordAdjustment(product, quantity, "Initial stock");
    }

    editingId = null;
    save();
    renderInventory();
    renderActivity();
    notify("Product saved.");
  });

  inventoryContainer.appendChild(form);

  const listHeading = document.createElement("h3");
  listHeading.textContent = "Products";
  inventoryContainer.appendChild(listHeading);

  const visibleProducts = getVisibleProducts();

  if (visibleProducts.length === 0) {
    const message = document.createElement("p");
    const hasFilters =
      Boolean(searchInput?.value.trim()) ||
      (stockFilter && stockFilter.value !== "all");

    message.textContent = hasFilters
      ? "No products match your search or filters."
      : "No products yet. Add one using the form above.";

    inventoryContainer.appendChild(message);
  }

  const list = document.createElement("ul");

  for (const product of visibleProducts) {
    const item = document.createElement("li");
    const details = document.createElement("p");

    details.textContent =
      `${product.name} · Barcode: ${product.barcode} · ` +
      `${product.stockQuantity} in stock · ${formatPrice(product.priceCents)} · ` +
      `Supplier: ${product.supplierName || "Not specified"} · ` +
      `Low-stock alert at ${product.lowStockThreshold}` +
      (product.description ? ` · ${product.description}` : "");

    if (product.stockQuantity === 0) {
      details.append(" · OUT OF STOCK");
    } else if (product.stockQuantity <= product.lowStockThreshold) {
      details.append(" · LOW STOCK");
    }

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => {
      editingId = product.id;
      renderInventory();
    });

    const adjustForm = document.createElement("form");
    adjustForm.className = "stock-adjustment-form";
    adjustForm.setAttribute(
      "aria-label",
      `Adjust stock for ${product.name}`
    );

    const deltaInput = document.createElement("input");
    deltaInput.type = "number";
    deltaInput.step = "1";
    deltaInput.required = true;
    deltaInput.placeholder = "e.g. 5 or -2";
    deltaInput.setAttribute("aria-label", "Stock change amount");

    const reasonInput = document.createElement("input");
    reasonInput.type = "text";
    reasonInput.placeholder = "Reason (optional)";
    reasonInput.setAttribute("aria-label", "Adjustment reason");

    const adjustButton = document.createElement("button");
    adjustButton.type = "submit";
    adjustButton.textContent = "Adjust stock";

    adjustForm.append(deltaInput, reasonInput, adjustButton);
    adjustForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const delta = Number(deltaInput.value);
      const updatedQuantity = product.stockQuantity + delta;

      if (!Number.isInteger(delta) || delta === 0) {
        notify("Enter a non-zero whole number, such as 5 or -2.");
        return;
      }

      if (updatedQuantity < 0) {
        notify("Stock cannot be adjusted below zero.");
        return;
      }

      product.stockQuantity = updatedQuantity;
      product.updatedAt = new Date().toISOString();

      recordAdjustment(
        product,
        delta,
        reasonInput.value.trim() || "Manual stock adjustment"
      );

      save();
      renderInventory();
      renderActivity();
      notify(`Stock updated for ${product.name}.`);
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", () => {
      if (!window.confirm(`Remove "${product.name}" from active inventory?`)) {
        return;
      }

      const now = new Date().toISOString();

      recordAdjustment(
        product,
        -product.stockQuantity,
        "Product removed from active inventory"
      );

      product.stockQuantity = 0;
      product.archivedAt = now;
      product.updatedAt = now;

      if (editingId === product.id) editingId = null;

      save();
      renderInventory();
      renderActivity();
      notify(`${product.name} was removed from active inventory.`);
    });

    item.append(details, editButton, adjustForm, removeButton);
    list.appendChild(item);
  }

  inventoryContainer.appendChild(list);
  updateDashboard();
}

function renderActivity() {
  if (!recentActivity) return;

  recentActivity.replaceChildren();

  const entries = [
    ...adjustments.map((entry) => ({
      date: entry.createdAt,
      text:
        `${entry.productName}: stock ` +
        `${entry.quantityDelta > 0 ? "+" : ""}${entry.quantityDelta} · ` +
        entry.reason,
    })),
    ...scans.map((entry) => ({
      date: entry.scannedAt,
      text:
        `Scanned ${entry.productName} · ` +
        new Date(entry.scannedAt).toLocaleString(),
    })),
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 8);

  if (entries.length === 0) {
    const message = document.createElement("p");
    message.textContent = "Recent inventory activity will appear here.";
    recentActivity.appendChild(message);
    return;
  }

  for (const entry of entries) {
    const message = document.createElement("p");
    message.textContent = entry.text;
    recentActivity.appendChild(message);
  }
}

function stopBarcodeScanner() {
  if (scanFrameId !== null) {
    cancelAnimationFrame(scanFrameId);
    scanFrameId = null;
  }

  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  barcodeDetector = null;
  detectionInProgress = false;

  if (scannerVideo) {
    scannerVideo.srcObject = null;
  }
}

let cameraStream = null;
let barcodeDetector = null;
let scanFrameId = null;
let detectionInProgress = false;

async function startBarcodeScanner() {
  if (!scannerPanel || !scannerVideo || !scannerStatus) return;

  scannerPanel.hidden = false;

  if (!navigator.mediaDevices?.getUserMedia) {
    scannerStatus.textContent =
      "Camera access is unavailable. Use HTTPS or localhost and a supported browser.";
    return;
  }

  if (!("BarcodeDetector" in window)) {
    scannerStatus.textContent =
      "Barcode scanning is not supported in this browser.";
    return;
  }

  try {
    barcodeDetector = new BarcodeDetector({
      formats: [
        "ean_13",
        "ean_8",
        "upc_a",
        "upc_e",
        "code_128",
        "code_39",
        "qr_code",
      ],
    });

    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });

    scannerVideo.srcObject = cameraStream;
    await scannerVideo.play();

    scannerStatus.textContent = "Camera is active. Point it at a barcode.";
    scanFrameId = requestAnimationFrame(scanFrame);
  } catch (error) {
    stopBarcodeScanner();

    scannerStatus.textContent =
      error?.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access and try again."
        : "Could not start the camera. Check camera access and try again.";
  }
}

async function scanFrame() {
  if (!barcodeDetector || !scannerVideo) return;

  if (
    scannerVideo.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
    detectionInProgress
  ) {
    scanFrameId = requestAnimationFrame(scanFrame);
    return;
  }

  detectionInProgress = true;

  try {
    const results = await barcodeDetector.detect(scannerVideo);

    if (results.length > 0) {
      handleScannedBarcode(results[0].rawValue);
      return;
    }
  } catch {
    scannerStatus.textContent =
      "Could not read the barcode. Try repositioning it.";
  } finally {
    detectionInProgress = false;
  }

  scanFrameId = requestAnimationFrame(scanFrame);
}

function handleScannedBarcode(rawValue) {
  const barcode = String(rawValue || "").trim();
  if (!barcode) return;

  const product = activeProducts().find(
    (item) => item.barcode === barcode
  );

  if (!product) {
    scannerStatus.textContent =
      `Barcode ${barcode} was not found. Add the product before scanning it.`;
    stopBarcodeScanner();
    return;
  }

  const delta = Number(scanAction?.value || 1);
  const updatedQuantity = product.stockQuantity + delta;

  if (updatedQuantity < 0) {
    scannerStatus.textContent =
      `${product.name} has no stock to remove.`;
    stopBarcodeScanner();
    return;
  }

  product.stockQuantity = updatedQuantity;
  product.updatedAt = new Date().toISOString();

  recordAdjustment(
    product,
    delta,
    delta > 0 ? "Barcode scan: stock added" : "Barcode scan: stock removed"
  );

  scans.unshift({
    id: makeId(),
    productId: product.id,
    productName: product.name,
    scannedAt: new Date().toISOString(),
  });

  save();
  renderInventory();
  renderActivity();

  if (scannerStatus) {
    scannerStatus.textContent =
      `${product.name} updated. Stock quantity: ${product.stockQuantity}.`;
  }

  // Stop after a scan to avoid repeatedly changing stock while the barcode
  // remains in the camera view. Reopen the scanner for the next scan.
  stopBarcodeScanner();
}

scanBtn?.addEventListener("click", startBarcodeScanner);

closeScannerBtn?.addEventListener("click", () => {
  stopBarcodeScanner();

  if (scannerPanel) scannerPanel.hidden = true;
  if (scannerStatus) scannerStatus.textContent = "Camera is not active.";
});

window.addEventListener("pagehide", stopBarcodeScanner);

function setTheme(theme) {
  const isDark = theme === "dark";
  const selectedTheme = isDark ? "dark" : "light";

  document.documentElement.dataset.theme = selectedTheme;
  saveSetting(STORAGE.theme, selectedTheme);

  if (moonIcon) moonIcon.hidden = isDark;
  if (sunIcon) sunIcon.hidden = !isDark;

  if (themeToggle) {
    const nextTheme = isDark ? "light" : "dark";
    themeToggle.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
    themeToggle.title = `Switch to ${nextTheme} mode`;
  }
}

const savedTheme = loadSetting(STORAGE.theme);
const systemPrefersDark =
  window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;

setTheme(savedTheme || (systemPrefersDark ? "dark" : "light"));

themeToggle?.addEventListener("click", () => {
  const nextTheme =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(nextTheme);
});

const languageSelect = document.querySelector("#language-select");

if (languageSelect) {
  const savedLanguage = loadSetting(STORAGE.language);

  if (
    savedLanguage &&
    [...languageSelect.options].some((option) => option.value === savedLanguage)
  ) {
    languageSelect.value = savedLanguage;
  }

  languageSelect.addEventListener("change", () => {
    saveSetting(STORAGE.language, languageSelect.value);
  });
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function escapeCsv(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

exportCsvButton?.addEventListener("click", () => {
  const headers = [
    "Product name",
    "Barcode",
    "Description",
    "Supplier name",
    "Unit price",
    "Stock quantity",
    "Low-stock alert threshold",
  ];

  const rows = activeProducts().map((product) => [
    product.name,
    product.barcode,
    product.description,
    product.supplierName,
    (product.priceCents / 100).toFixed(2),
    product.stockQuantity,
    product.lowStockThreshold,
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsv).join(","))
    .join("\r\n");

  downloadFile("inventory-products.csv", csv, "text/csv;charset=utf-8");
  notify("CSV export downloaded.");
});

exportBackupButton?.addEventListener("click", () => {
  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    products,
    adjustments,
    scans,
  };

  downloadFile(
    "inventory-backup.json",
    JSON.stringify(backup, null, 2),
    "application/json"
  );

  notify("Inventory backup downloaded.");
});

importBackupInput?.addEventListener("change", async () => {
  const file = importBackupInput.files?.[0];
  if (!file) return;

  try {
    const backup = JSON.parse(await file.text());

    if (!backup || !Array.isArray(backup.products)) {
      throw new Error("This file is not a valid inventory backup.");
    }

    if (
      !window.confirm(
        "Importing a backup will replace the inventory currently saved in this browser. Continue?"
      )
    ) {
      importBackupInput.value = "";
      return;
    }

    products = backup.products.map(normalizeProduct);
    adjustments = Array.isArray(backup.adjustments)
      ? backup.adjustments
      : [];
    scans = Array.isArray(backup.scans) ? backup.scans : [];
    editingId = null;

    if (save()) {
      renderInventory();
      renderActivity();
      notify("Inventory backup imported.");
    }
  } catch (error) {
    notify(error.message || "Could not import that backup file.");
  } finally {
    importBackupInput.value = "";
  }
});

searchInput?.addEventListener("input", renderInventory);
stockFilter?.addEventListener("change", renderInventory);
productSort?.addEventListener("change", renderInventory);

renderInventory();
renderActivity();
function renderInventory() {
  if (!inventoryContainer) return;

  inventoryContainer.replaceChildren();

  const form = document.createElement("form");
  form.className = "product-form";
  form.setAttribute("aria-label", "Add or edit a product");

  const formHeading = document.createElement("h3");
  formHeading.textContent = editingId ? "Edit product" : "Add a product";
  form.appendChild(formHeading);

  // Field order: name, barcode, price, quantity, description, supplier, threshold.
  const nameField = addField(form, "Product name", "name");
  const barcodeField = addField(form, "Barcode", "barcode");
  const priceField = addField(form, "Unit price", "price", {
    type: "number",
    min: 0,
    step: "0.01",
  });
  const quantityField = addField(form, "Stock quantity", "quantity", {
    type: "number",
    min: 0,
    step: 1,
  });
  const descriptionField = addField(form, "Description", "description", {
    required: false,
    multiline: true,
  });
  const supplierField = addField(form, "Supplier name", "supplierName", {
    required: false,
  });
  const thresholdField = addField(
    form,
    "Low-stock alert threshold",
    "lowStockThreshold",
    {
      type: "number",
      min: 0,
      step: 1,
    }
  );

  if (editingId) {
    const product = products.find((item) => item.id === editingId);

    if (product) {
      nameField.value = product.name;
      barcodeField.value = product.barcode;
      priceField.value = (product.priceCents / 100).toFixed(2);
      quantityField.value = String(product.stockQuantity);
      descriptionField.value = product.description;
      supplierField.value = product.supplierName;
      thresholdField.value = String(product.lowStockThreshold);
    }
  } else {
    thresholdField.value = "5";
  }

  const submitButton = document.createElement("button");
  submitButton.type = "submit";
  submitButton.textContent = editingId ? "Save changes" : "Add product";
  form.appendChild(submitButton);

  if (editingId) {
    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";
    cancelButton.addEventListener("click", () => {
      editingId = null;
      renderInventory();
    });
    form.appendChild(cancelButton);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = nameField.value.trim();
    const barcode = barcodeField.value.trim();
    const description = descriptionField.value.trim();
    const supplierName = supplierField.value.trim();
    const price = Number(priceField.value);
    const quantity = Number(quantityField.value);
    const threshold = Number(thresholdField.value);

    if (
      !name ||
      !barcode ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      !Number.isInteger(threshold) ||
      threshold < 0
    ) {
      notify(
        "Enter a product name, barcode, valid price, and whole-number quantities."
      );
      return;
    }

    const duplicateBarcode = activeProducts().some(
      (product) =>
        product.barcode === barcode && product.id !== editingId
    );

    if (duplicateBarcode) {
      notify("That barcode is already assigned to a product.");
      return;
    }

    const now = new Date().toISOString();
    const priceCents = Math.round(price * 100);

    if (editingId) {
      const product = products.find((item) => item.id === editingId);
      if (!product) return;

      const quantityDelta = quantity - product.stockQuantity;

      Object.assign(product, {
        name,
        barcode,
        description,
        supplierName,
        priceCents,
        stockQuantity: quantity,
        lowStockThreshold: threshold,
        updatedAt: now,
      });

      recordAdjustment(product, quantityDelta, "Manual product edit");
    } else {
      const product = {
        id: makeId(),
        name,
        barcode,
        description,
        supplierName,
        priceCents,
        stockQuantity: quantity,
        lowStockThreshold: threshold,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };

      products.unshift(product);
      recordAdjustment(product, quantity, "Initial stock");
    }

    editingId = null;
    save();
    renderInventory();
    renderActivity();
    notify("Product saved.");
  });

  inventoryContainer.appendChild(form);

  const listHeading = document.createElement("h3");
  listHeading.textContent = "Products";
  inventoryContainer.appendChild(listHeading);

  const visibleProducts = getVisibleProducts();

  if (visibleProducts.length === 0) {
    const message = document.createElement("p");
    const hasFilters =
      Boolean(searchInput?.value.trim()) ||
      (stockFilter && stockFilter.value !== "all");

    message.textContent = hasFilters
      ? "No products match your search or filters."
      : "No products yet. Add one using the form above.";

    inventoryContainer.appendChild(message);
    updateDashboard();
    return;
  }

  const tableWrapper = document.createElement("div");
  tableWrapper.className = "product-table-wrapper";

  const table = document.createElement("table");
  table.className = "product-table";

  const caption = document.createElement("caption");
  caption.className = "visually-hidden";
  caption.textContent = "Inventory products";
  table.appendChild(caption);

  const headers = [
    "Product",
    "Barcode",
    "Supplier",
    "Unit price",
    "Quantity",
    "Status",
    "Actions",
  ];

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  for (const headerText of headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = headerText;
    headerRow.appendChild(th);
  }

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  function addCell(row, label, content) {
    const cell = document.createElement("td");
    cell.dataset.label = label;

    if (content instanceof Node) {
      cell.appendChild(content);
    } else {
      cell.textContent = content;
    }

    row.appendChild(cell);
    return cell;
  }

  for (const product of visibleProducts) {
    const row = document.createElement("tr");

    const productInfo = document.createElement("div");
    productInfo.className = "product-name-cell";

    const productName = document.createElement("strong");
    productName.textContent = product.name;
    productInfo.appendChild(productName);

    if (product.description) {
      const description = document.createElement("small");
      description.textContent = product.description;
      productInfo.appendChild(description);
    }

    addCell(row, "Product", productInfo);
    addCell(row, "Barcode", product.barcode);
    addCell(row, "Supplier", product.supplierName || "—");
    addCell(row, "Unit price", formatPrice(product.priceCents));
    addCell(row, "Quantity", String(product.stockQuantity));

    const status = document.createElement("span");
    status.className = "stock-status";

    if (product.stockQuantity === 0) {
      status.classList.add("stock-status--out");
      status.textContent = "Out of stock";
    } else if (product.stockQuantity <= product.lowStockThreshold) {
      status.classList.add("stock-status--low");
      status.textContent = "Low stock";
    } else {
      status.classList.add("stock-status--in");
      status.textContent = "In stock";
    }

    addCell(row, "Status", status);

    const actionsCell = document.createElement("td");
    actionsCell.dataset.label = "Actions";

    const actions = document.createElement("div");
    actions.className = "product-row-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => {
      editingId = product.id;
      renderInventory();
    });

    const adjustForm = document.createElement("form");
    adjustForm.className = "stock-adjustment-form";
    adjustForm.setAttribute(
      "aria-label",
      `Adjust stock for ${product.name}`
    );

    const deltaInput = document.createElement("input");
    deltaInput.type = "number";
    deltaInput.step = "1";
    deltaInput.required = true;
    deltaInput.placeholder = "+5 or -2";
    deltaInput.setAttribute("aria-label", "Stock change amount");

    const reasonInput = document.createElement("input");
    reasonInput.type = "text";
    reasonInput.placeholder = "Reason (optional)";
    reasonInput.setAttribute("aria-label", "Adjustment reason");

    const adjustButton = document.createElement("button");
    adjustButton.type = "submit";
    adjustButton.textContent = "Adjust";

    adjustForm.append(deltaInput, reasonInput, adjustButton);
    adjustForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const delta = Number(deltaInput.value);
      const updatedQuantity = product.stockQuantity + delta;

      if (!Number.isInteger(delta) || delta === 0) {
        notify("Enter a non-zero whole number, such as 5 or -2.");
        return;
      }

      if (updatedQuantity < 0) {
        notify("Stock cannot be adjusted below zero.");
        return;
      }

      product.stockQuantity = updatedQuantity;
      product.updatedAt = new Date().toISOString();

      recordAdjustment(
        product,
        delta,
        reasonInput.value.trim() || "Manual stock adjustment"
      );

      save();
      renderInventory();
      renderActivity();
      notify(`Stock updated for ${product.name}.`);
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-product-button";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", () => {
      if (!window.confirm(`Remove "${product.name}" from active inventory?`)) {
        return;
      }

      const now = new Date().toISOString();

      recordAdjustment(
        product,
        -product.stockQuantity,
        "Product removed from active inventory"
      );

      product.stockQuantity = 0;
      product.archivedAt = now;
      product.updatedAt = now;

      if (editingId === product.id) editingId = null;

      save();
      renderInventory();
      renderActivity();
      notify(`${product.name} was removed from active inventory.`);
    });

    actions.append(editButton, adjustForm, removeButton);
    actionsCell.appendChild(actions);
    row.appendChild(actionsCell);
    tbody.appendChild(row);
  }

  table.appendChild(tbody);
  tableWrapper.appendChild(table);
  inventoryContainer.appendChild(tableWrapper);

  updateDashboard();
}
