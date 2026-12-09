const scanBtn = document.querySelector("#scan-barcode");
const inventoryContainer = document.querySelector("#inventory-list");
const totalProducts = document.querySelector("#total-products");
const lowStock = document.querySelector("#low-stock");
const outOfStock = document.querySelector("#out-of-stock");
const inventoryValue = document.querySelector("#inventory-value");
const searchInput = document.querySelector("#inventory-search");
const recentActivity = document.querySelector("#recent-activity");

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

let products = load(STORAGE.products);
let adjustments = load(STORAGE.adjustments);
let scans = load(STORAGE.scans);
let editingId = null;

function save() {
  localStorage.setItem(STORAGE.products, JSON.stringify(products));
  localStorage.setItem(STORAGE.adjustments, JSON.stringify(adjustments));
  localStorage.setItem(STORAGE.scans, JSON.stringify(scans));
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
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
          product.stockQuantity > 0 && product.stockQuantity <= 5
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

  if (options.min !== undefined) {
    input.min = String(options.min);
  }

  if (options.step !== undefined) {
    input.step = String(options.step);
  }

  label.appendChild(input);
  form.appendChild(label);
  return input;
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

  if (editingId) {
    const product = products.find((item) => item.id === editingId);

    if (product) {
      barcodeField.value = product.barcode;
      nameField.value = product.name;
      descriptionField.value = product.description;
      priceField.value = (product.priceCents / 100).toFixed(2);
      quantityField.value = String(product.stockQuantity);
    }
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

    if (
      !barcode ||
      !name ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(quantity) ||
      quantity < 0
    ) {
      window.alert(
        "Enter a barcode, product name, valid price, and whole-number stock quantity."
      );
      return;
    }

    const duplicateBarcode = products.some(
      (product) =>
        product.barcode === barcode &&
        product.id !== editingId &&
        !product.archivedAt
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
      `${product.stockQuantity} in stock · ${formatPrice(product.priceCents)}`;

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "Edit";

    editBtn.addEventListener("click", () => {
      editingId = product.id;
      renderInventory();
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "Remove";

    removeBtn.addEventListener("click", () => {
      if (
        !window.confirm(
          `Remove "${product.name}" from active inventory?`
        )
      ) {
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

      if (editingId === product.id) {
        editingId = null;
      }

      save();
      renderInventory();
      renderActivity();
    });

    item.append(details, editBtn, removeBtn);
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
        `${entry.quantityDelta > 0 ? "+" : ""}${entry.quantityDelta} ` +
        `· ${entry.reason}`,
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
