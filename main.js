const scanBtn = document.querySelector("#scan-barcode");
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
const STORAGE = {
  products: "inventory-products-v1",
  adjustments: "inventory-adjustments-v1",
  scans: "inventory-scans-v1",
};

function load(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// Migrate products created by the earlier version by adding a default threshold.
let products = load(STORAGE.products).map((product) => ({
  ...product,
  lowStockThreshold: Number.isInteger(product.lowStockThreshold)
    ? Math.max(0, product.lowStockThreshold)
    : 5,
  archivedAt: product.archivedAt || null,
}));

let adjustments = load(STORAGE.adjustments);
let scans = load(STORAGE.scans);
let editingId = null;

function save() {
  try {
    localStorage.setItem(STORAGE.products, JSON.stringify(products));
    localStorage.setItem(STORAGE.adjustments, JSON.stringify(adjustments));
    localStorage.setItem(STORAGE.scans, JSON.stringify(scans));
    return true;
  } catch {
    window.alert("Could not save inventory data in this browser.");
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
}

function addField(form, labelText, name, options = {}) {
  const label = document.createElement("label");
  label.textContent = labelText;

  const input = document.createElement("input");
  input.name = name;
  input.type = options.type || "text";
  input.required = options.required !== false;

  if (options.min !== undefined) input.min = String(options.min);
  if (options.step !== undefined) input.step = String(options.step);

  label.appendChild(input);
  form.appendChild(label);
  return input;
}
const translations = {
  en: {
    products: "Products",
    addProduct: "Add a product",
    editProduct: "Edit product",
    barcode: "Barcode",
    productName: "Product name",
    description: "Description",
    unitPrice: "Unit price",
    stockQuantity: "Stock quantity",
    lowStockThreshold: "Low-stock alert threshold",
    addProductButton: "Add product",
    saveChanges: "Save changes",
    cancel: "Cancel",
    edit: "Edit",
    remove: "Remove",
    adjustStock: "Adjust stock",
    noProducts: "No products yet. Add one using the form above.",
    noSearchResults: "No products match your search.",
    scanPrompt: "Scan or enter a product barcode:",
    barcodeNotFound: "Barcode not found. Add the product using the form.",
    lowStockAlert: "Low stock alert: {products}",
  },
  es: {
    products: "Productos",
    addProduct: "Añadir un producto",
    editProduct: "Editar producto",
    barcode: "Código de barras",
    productName: "Nombre del producto",
    description: "Descripción",
    unitPrice: "Precio unitario",
    stockQuantity: "Cantidad en stock",
    lowStockThreshold: "Umbral de alerta de pocas existencias",
    addProductButton: "Añadir producto",
    saveChanges: "Guardar cambios",
    cancel: "Cancelar",
    edit: "Editar",
    remove: "Eliminar",
    adjustStock: "Ajustar existencias",
    noProducts: "Todavía no hay productos. Añade uno con el formulario.",
    noSearchResults: "No hay productos que coincidan con la búsqueda.",
    scanPrompt: "Escanea o introduce el código de barras:",
    barcodeNotFound: "No se encontró el código. Añade el producto con el formulario.",
    lowStockAlert: "Alerta de pocas existencias: {products}",
  },
  fr: {
    products: "Produits",
    addProduct: "Ajouter un produit",
    editProduct: "Modifier le produit",
    barcode: "Code-barres",
    productName: "Nom du produit",
    description: "Description",
    unitPrice: "Prix unitaire",
    stockQuantity: "Quantité en stock",
    lowStockThreshold: "Seuil d’alerte de stock faible",
    addProductButton: "Ajouter le produit",
    saveChanges: "Enregistrer les modifications",
    cancel: "Annuler",
    edit: "Modifier",
    remove: "Supprimer",
    adjustStock: "Ajuster le stock",
    noProducts: "Aucun produit. Ajoutez-en un avec le formulaire.",
    noSearchResults: "Aucun produit ne correspond à votre recherche.",
    scanPrompt: "Scannez ou saisissez un code-barres :",
    barcodeNotFound: "Code-barres introuvable. Ajoutez le produit avec le formulaire.",
    lowStockAlert: "Alerte de stock faible : {products}",
  },
};

const languageSelect = document.querySelector("#language-select");
let currentLanguage = localStorage.getItem("inventory-language") || "en";

function t(key, values = {}) {
  let text = translations[currentLanguage]?.[key] ?? translations.en[key] ?? key;

  for (const [name, value] of Object.entries(values)) {
    text = text.replaceAll(`{${name}}`, value);
  }

  return text;
}

function applyTranslations() {
  // Translate static HTML elements marked with data-i18n.
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });

  // Refresh generated inventory and activity text too.
  renderInventory();
  renderActivity();
}

if (languageSelect) {
  languageSelect.value = currentLanguage;

  languageSelect.addEventListener("change", () => {
    currentLanguage = translations[languageSelect.value]
      ? languageSelect.value
      : "en";

    localStorage.setItem("inventory-language", currentLanguage);
    document.documentElement.lang = currentLanguage;
    applyTranslations();
  });
}

document.documentElement.lang = currentLanguage;function renderInventory() {
  if (!inventoryContainer) return;

  inventoryContainer.replaceChildren();

  const form = document.createElement("form");
  form.className = "product-form";
  form.setAttribute("aria-label", "Add or edit a product");

  const formHeading = document.createElement("h3");
  formHeading.textContent = editingId ? "Edit product" : "Add a product";
  form.appendChild(formHeading);

  const barcodeField = addField(form, "Barcode", "barcode");
  const nameField = addField(form, "Product name", "name");
  const descriptionField = addField(form, "Description", "description", {
    required: false,
  });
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
      barcodeField.value = product.barcode;
      nameField.value = product.name;
      descriptionField.value = product.description || "";
      priceField.value = (product.priceCents / 100).toFixed(2);
      quantityField.value = String(product.stockQuantity);
      thresholdField.value = String(product.lowStockThreshold);
    }
  } else {
    thresholdField.value = "5";
  }

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.textContent = editingId ? "Save changes" : "Add product";
  form.appendChild(submitBtn);

  if (editingId) {
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", () => {
      editingId = null;
      renderInventory();
    });
    form.appendChild(cancelBtn);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const barcode = barcodeField.value.trim();
    const name = nameField.value.trim();
    const description = descriptionField.value.trim();
    const price = Number(priceField.value);
    const quantity = Number(quantityField.value);
    const threshold = Number(thresholdField.value);

    if (
      !barcode ||
      !name ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      !Number.isInteger(threshold) ||
      threshold < 0
    ) {
      window.alert(
        "Enter a barcode, product name, valid price, and whole-number quantities."
      );
      return;
    }

    const duplicateBarcode = activeProducts().some(
      (product) =>
        product.barcode === barcode && product.id !== editingId
    );

    if (duplicateBarcode) {
      window.alert("That barcode is already assigned to a product.");
      return;
    }

    const now = new Date().toISOString();
    const priceCents = Math.round(price * 100);

    if (editingId) {
      const product = products.find((item) => item.id === editingId);
      if (!product) return;

      const quantityDelta = quantity - product.stockQuantity;

      Object.assign(product, {
        barcode,
        name,
        description,
        priceCents,
        stockQuantity: quantity,
        lowStockThreshold: threshold,
        updatedAt: now,
      });

      recordAdjustment(product, quantityDelta, "Manual product edit");
    } else {
      const product = {
        id: makeId(),
        barcode,
        name,
        description,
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
  });

  inventoryContainer.appendChild(form);

  const listHeading = document.createElement("h3");
  listHeading.textContent = "Products";
  inventoryContainer.appendChild(listHeading);

  const query = searchInput?.value.trim().toLowerCase() || "";
  const visibleProducts = activeProducts().filter((product) =>
    `${product.name} ${product.barcode}`.toLowerCase().includes(query)
  );

  if (visibleProducts.length === 0) {
    const message = document.createElement("p");
    message.textContent = query
      ? "No products match your search."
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
      `Low-stock alert at ${product.lowStockThreshold}`;

    if (product.stockQuantity === 0) {
      details.append(" · OUT OF STOCK");
    } else if (product.stockQuantity <= product.lowStockThreshold) {
      details.append(" · LOW STOCK");
    }

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => {
      editingId = product.id;
      renderInventory();
    });

    const adjustForm = document.createElement("form");
    adjustForm.className = "stock-adjustment-form";
    adjustForm.setAttribute("aria-label", `Adjust stock for ${product.name}`);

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

    const adjustBtn = document.createElement("button");
    adjustBtn.type = "submit";
    adjustBtn.textContent = "Adjust stock";

    adjustForm.append(deltaInput, reasonInput, adjustBtn);
    adjustForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const delta = Number(deltaInput.value);
      const updatedQuantity = product.stockQuantity + delta;

      if (!Number.isInteger(delta) || delta === 0) {
        window.alert("Enter a non-zero whole number, such as 5 or -2.");
        return;
      }

      if (updatedQuantity < 0) {
        window.alert("Stock cannot be adjusted below zero.");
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
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      if (!window.confirm(`Remove "${product.name}" from active inventory?`)) {
        return;
      }

      const now = new Date().toISOString();

      // Archive the product so its adjustment history remains available.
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
    });

    item.append(details, editBtn, adjustForm, removeBtn);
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
        `${new Date(entry.scannedAt).toLocaleString()}`,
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

if (scanBtn) {
  scanBtn.addEventListener("click", () => {
    const barcode = window.prompt("Scan or enter a product barcode:");
    if (!barcode?.trim()) return;

    const product = activeProducts().find(
      (item) => item.barcode === barcode.trim()
    );

    if (!product) {
      window.alert("Barcode not found. Add the product using the form.");
      return;
    }

    scans.unshift({
      id: makeId(),
      productId: product.id,
      productName: product.name,
      scannedAt: new Date().toISOString(),
    });

    save();
    renderActivity();
  });
}

searchInput?.addEventListener("input", renderInventory);

renderInventory();
renderActivity();
const root = document.documentElement;
const themeToggle = document.querySelector("#theme-toggle");
const moonIcon = themeToggle?.querySelector(".theme-icon-moon");
const sunIcon = themeToggle?.querySelector(".theme-icon-sun");

const savedTheme = localStorage.getItem("theme");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
const initialTheme = savedTheme || (prefersDark ? "dark" : "light");

function setTheme(theme) {
  const isDark = theme === "dark";

  root.dataset.theme = theme;
  localStorage.setItem("theme", theme);

  if (moonIcon && sunIcon) {
    moonIcon.hidden = isDark;
    sunIcon.hidden = !isDark;
  }

  if (themeToggle) {
    const nextTheme = isDark ? "light" : "dark";
    themeToggle.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
    themeToggle.title = `Switch to ${nextTheme} mode`;
  }
}

setTheme(initialTheme);

themeToggle?.addEventListener("click", () => {
  const nextTheme =
    root.dataset.theme === "dark" ? "light" : "dark";

  setTheme(nextTheme);
});
if (lowStockAlert) {
  const lowProducts = active.filter(
    (product) => product.stockQuantity <= product.lowStockThreshold
  );

  if (lowProducts.length > 0) {
    lowStockAlert.hidden = false;
    lowStockAlert.textContent =
      "Low stock alert: " +
      lowProducts
        .map((product) => `${product.name} (${product.stockQuantity} left)`)
        .join(", ");
  } else {
    lowStockAlert.hidden = true;
    lowStockAlert.textContent = "";
  }
}
