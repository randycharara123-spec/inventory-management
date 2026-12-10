(() => {
  const form = document.querySelector("#transaction-form");
  const linesBody = document.querySelector("#transaction-lines");
  const addLineButton = document.querySelector("#add-transaction-line");
  const typeButtons = [...document.querySelectorAll("[data-transaction-type]")];
  const typeInput = document.querySelector("#transaction-type");
  const contactHeading = document.querySelector("#transaction-contact-heading");
  const contactLabel = document.querySelector("#transaction-contact-label");
  const numberOutput = document.querySelector("#invoice-number");
  const dateOutput = document.querySelector("#invoice-date");
  const paymentType = document.querySelector("#payment-type");
  const amountPaid = document.querySelector("#amount-paid");
  const totalDiscount = document.querySelector("#transaction-discount");
  const subtotalOutput = document.querySelector("#transaction-subtotal");
  const totalOutput = document.querySelector("#transaction-total");
  const balanceOutput = document.querySelector("#transaction-balance");
  const history = document.querySelector("#transaction-history");
  const status = document.querySelector("#transaction-status");
  const STORAGE_KEY = "inventory-transactions-v1";
  const SEQUENCE_KEY = "inventory-invoice-sequence-v1";
  const currency = "USD";
  let transactions = readTransactions();

  function readTransactions() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function money(cents) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
    }).format(cents / 100);
  }

  function cents(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number * 100) : NaN;
  }

  function nextInvoiceNumber() {
    const sequence = Number(localStorage.getItem(SEQUENCE_KEY) || 0) + 1;
    const date = new Date();
    const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
    return { sequence, number: `INV-${stamp}-${String(sequence).padStart(4, "0")}` };
  }

  function setStatus(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = isError ? "error" : "success";
  }

  function updateType(type) {
    typeInput.value = type;
    typeButtons.forEach((button) => {
      const selected = button.dataset.transactionType === type;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("is-active", selected);
    });
    const isPurchase = type === "purchase";
    contactHeading.textContent = isPurchase ? "Supplier details" : "Customer details";
    contactLabel.textContent = isPurchase ? "Supplier name" : "Customer name";
    form.querySelector("#transaction-submit").textContent =
      type === "sale" ? "Complete sale" : type === "return" ? "Save return" : "Receive purchase";
    updateTotals();
  }

  function productForBarcode(barcode) {
    if (typeof activeProducts === "function") {
      return activeProducts().find((product) => product.barcode === barcode);
    }
    try {
      const items = JSON.parse(localStorage.getItem("inventory-products-v1") || "[]");
      return items.find((product) => product.barcode === barcode && !product.archivedAt);
    } catch {
      return null;
    }
  }

  function createLine(initial = {}) {
    const row = document.createElement("tr");
    row.className = "transaction-line";
    const barcode = document.createElement("input");
    barcode.type = "text";
    barcode.required = true;
    barcode.autocomplete = "off";
    barcode.placeholder = "Scan or enter barcode";
    barcode.setAttribute("aria-label", "Product barcode");
    barcode.value = initial.barcode || "";

    const description = document.createElement("input");
    description.type = "text";
    description.required = true;
    description.placeholder = "Product description";
    description.setAttribute("aria-label", "Product description");
    description.value = initial.description || "";

    const pack = document.createElement("input");
    pack.type = "text";
    pack.placeholder = "e.g. 12 pcs";
    pack.setAttribute("aria-label", "Pack size");
    pack.value = initial.pack || "";

    const quantity = document.createElement("input");
    quantity.type = "number";
    quantity.min = "1";
    quantity.step = "1";
    quantity.required = true;
    quantity.value = String(initial.quantity || 1);
    quantity.setAttribute("aria-label", "Quantity");

    const unit = document.createElement("select");
    unit.setAttribute("aria-label", "Unit");
    for (const optionValue of ["PCS", "Box", "Pack", "Kg", "Litre", "Other"]) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = optionValue;
      unit.appendChild(option);
    }
    unit.value = initial.unit || "PCS";

    const site = document.createElement("input");
    site.type = "text";
    site.required = true;
    site.value = initial.site || "Main";
    site.setAttribute("aria-label", "Site or warehouse");

    const price = document.createElement("input");
    price.type = "number";
    price.min = "0";
    price.step = "0.01";
    price.required = true;
    price.value = initial.price ?? "";
    price.setAttribute("aria-label", "Unit price");

    const discount = document.createElement("input");
    discount.type = "number";
    discount.min = "0";
    discount.step = "0.01";
    discount.value = initial.discount || "0";
    discount.setAttribute("aria-label", "Line discount amount");

    const lineTotal = document.createElement("output");
    lineTotal.className = "transaction-line-total";
    lineTotal.setAttribute("aria-label", "Line total");

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "transaction-remove-line";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove this invoice line");
    remove.addEventListener("click", () => {
      row.remove();
      if (!linesBody.children.length) createLine();
      updateTotals();
    });

    const cells = [barcode, description, pack, quantity, unit, site, price, discount, lineTotal, remove];
    for (const control of cells) {
      const cell = document.createElement("td");
      cell.appendChild(control);
      row.appendChild(cell);
    }

    barcode.addEventListener("change", () => {
      const product = productForBarcode(barcode.value.trim());
      if (!product) {
        setStatus("Barcode not found in Products. Add the product to inventory first.", true);
        return;
      }
      description.value = product.name || product.description || "";
      if (!price.value) price.value = (Number(product.priceCents || 0) / 100).toFixed(2);
      setStatus(`${product.name} added to invoice.`);
      updateTotals();
    });

    for (const control of [quantity, price, discount, totalDiscount, paymentType, amountPaid]) {
      control?.addEventListener("input", updateTotals);
      control?.addEventListener("change", updateTotals);
    }
    linesBody.appendChild(row);
    updateTotals();
    return row;
  }

  function readLines() {
    return [...linesBody.querySelectorAll(".transaction-line")].map((row) => {
      const fields = row.querySelectorAll("td > input, td > select");
      const [barcode, description, pack, quantity, unit, site, price, discount] = fields;
      const qty = Number(quantity.value);
      const unitPriceCents = cents(price.value);
      const grossCents = Math.round(unitPriceCents * qty);
      const discountCents = cents(discount.value || 0);
      return {
        barcode: barcode.value.trim(),
        description: description.value.trim(),
        pack: pack.value.trim(),
        quantity: qty,
        unit: unit.value,
        site: site.value.trim(),
        unitPriceCents,
        discountCents,
        totalCents: grossCents - discountCents,
      };
    });
  }

  function calculate() {
    const lines = readLines();
    const subtotal = lines.reduce((sum, line) => sum + (Number.isFinite(line.totalCents) ? line.totalCents : 0), 0);
    const invoiceDiscount = Math.max(0, cents(totalDiscount.value || 0) || 0);
    const total = Math.max(0, subtotal - invoiceDiscount);
    const paid = Math.max(0, cents(amountPaid.value || 0) || 0);
    return { lines, subtotal, invoiceDiscount, total, paid, balance: Math.max(0, total - paid) };
  }

  function updateTotals() {
    if (!linesBody) return;
    const totals = calculate();
    [...linesBody.querySelectorAll(".transaction-line")].forEach((row, index) => {
      const output = row.querySelector(".transaction-line-total");
      const line = totals.lines[index];
      output.textContent = Number.isFinite(line.totalCents) ? money(Math.max(0, line.totalCents)) : money(0);
    });
    subtotalOutput.textContent = money(totals.subtotal);
    totalOutput.textContent = money(totals.total);
    balanceOutput.textContent = money(totals.balance);
  }

  function renderHistory() {
    if (!history) return;
    history.replaceChildren();
    const recent = transactions.slice(0, 10);
    if (!recent.length) {
      const empty = document.createElement("p");
      empty.textContent = "Completed invoices and transactions will appear here.";
      history.appendChild(empty);
      return;
    }
    const table = document.createElement("table");
    table.className = "transaction-history-table";
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const title of ["Invoice", "Date", "Type", "Customer / Supplier", "Payment", "Total"]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = title;
      headRow.appendChild(th);
    }
    head.appendChild(headRow);
    table.appendChild(head);
    const body = document.createElement("tbody");
    recent.forEach((transaction) => {
      const row = document.createElement("tr");
      const values = [transaction.invoiceNumber, new Date(transaction.createdAt).toLocaleString(), transaction.typeLabel, transaction.contact.name, transaction.paymentType, money(transaction.totalCents)];
      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = String(value ?? "");
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    table.appendChild(body);
    history.appendChild(table);
  }

  function rollbackProducts(snapshot) {
    if (typeof products !== "undefined") products = snapshot;
  }

  function completeTransaction(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const type = typeInput.value;
    const totals = calculate();
    const contactName = form.elements.contactName.value.trim();

    if (!totals.lines.length || totals.lines.some((line) =>
      !line.barcode || !line.description || !line.site || !Number.isInteger(line.quantity) || line.quantity < 1 ||
      !Number.isFinite(line.unitPriceCents) || line.unitPriceCents < 0 || !Number.isFinite(line.discountCents) ||
      line.discountCents < 0 || line.discountCents > line.unitPriceCents * line.quantity || line.totalCents < 0
    )) {
      setStatus("Check each line: barcode, description, positive whole quantity, valid price, and discount.", true);
      return;
    }
    if (totals.invoiceDiscount > totals.subtotal) {
      setStatus("Invoice discount cannot be greater than the subtotal.", true);
      return;
    }
    if (totals.paid > totals.total) {
      setStatus("Amount received cannot be greater than the transaction total.", true);
      return;
    }
    if (paymentType.value === "cash" && totals.paid !== totals.total) {
      setStatus("For Cash payment, amount received must equal the total. Choose Credit for a partial payment.", true);
      return;
    }

    const sourceProducts = typeof products !== "undefined" ? products : null;
    if (!sourceProducts || typeof save !== "function") {
      setStatus("Inventory module is unavailable. Reload the page and try again.", true);
      return;
    }
    const productSnapshot = JSON.parse(JSON.stringify(sourceProducts));
    const adjustmentsSnapshot = typeof adjustments !== "undefined" ? JSON.parse(JSON.stringify(adjustments)) : [];
    const movements = new Map();

    for (const line of totals.lines) {
      const product = activeProducts().find((item) => item.barcode === line.barcode);
      if (!product) {
        setStatus(`Barcode ${line.barcode} is not in active inventory. Add it in Products first.`, true);
        return;
      }
      const movement = type === "sale" ? -line.quantity : line.quantity;
      movements.set(product.id, (movements.get(product.id) || 0) + movement);
    }
    for (const [productId, movement] of movements) {
      const product = sourceProducts.find((item) => item.id === productId);
      if (type === "sale" && product.stockQuantity + movement < 0) {
        setStatus(`Not enough stock for ${product.name}. Available: ${product.stockQuantity}.`, true);
        return;
      }
    }

    const invoice = nextInvoiceNumber();
    const createdAt = new Date().toISOString();
    const kindLabel = type === "sale" ? "Sale" : type === "return" ? "Return Sale" : "Purchase";
    const transaction = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      invoiceNumber: invoice.number,
      sequence: invoice.sequence,
      createdAt,
      type,
      typeLabel: kindLabel,
      contact: {
        name: contactName,
        phone: form.elements.contactPhone.value.trim(),
        address: form.elements.contactAddress.value.trim(),
        id: form.elements.contactId.value.trim(),
      },
      paymentType: paymentType.value === "cash" ? "Cash" : "Credit",
      amountPaidCents: totals.paid,
      balanceCents: totals.balance,
      subtotalCents: totals.subtotal,
      discountCents: totals.invoiceDiscount + totals.lines.reduce((sum, line) => sum + line.discountCents, 0),
      totalCents: totals.total,
      lines: totals.lines,
    };

    for (const [productId, movement] of movements) {
      const product = sourceProducts.find((item) => item.id === productId);
      product.stockQuantity += movement;
      product.updatedAt = createdAt;
      if (typeof recordAdjustment === "function") {
        const reason = type === "sale" ? `Sale ${invoice.number}` : type === "return" ? `Return ${invoice.number}` : `Purchase ${invoice.number}`;
        recordAdjustment(product, movement, reason);
      }
    }

    const oldTransactions = localStorage.getItem(STORAGE_KEY);
    const oldSequence = localStorage.getItem(SEQUENCE_KEY);
    try {
      transactions.unshift(transaction);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
      localStorage.setItem(SEQUENCE_KEY, String(invoice.sequence));
      if (!save()) throw new Error("Could not save product stock changes.");
    } catch (error) {
      rollbackProducts(productSnapshot);
      if (typeof adjustments !== "undefined") adjustments = adjustmentsSnapshot;
      if (oldTransactions === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, oldTransactions);
      if (oldSequence === null) localStorage.removeItem(SEQUENCE_KEY);
      else localStorage.setItem(SEQUENCE_KEY, oldSequence);
      save();
      transactions = readTransactions();
      setStatus(error.message || "Could not save transaction.", true);
      return;
    }

    if (typeof renderInventory === "function") renderInventory();
    if (typeof renderActivity === "function") renderActivity();
    renderHistory();
    setStatus(`${kindLabel} ${invoice.number} saved. Inventory updated.`);
    form.elements.contactName.value = "";
    form.elements.contactPhone.value = "";
    form.elements.contactAddress.value = "";
    form.elements.contactId.value = "";
    totalDiscount.value = "0";
    paymentType.value = "cash";
    amountPaid.value = "";
    linesBody.replaceChildren();
    createLine();
    refreshInvoiceMeta();
  }

  function refreshInvoiceMeta() {
    const invoice = nextInvoiceNumber();
    numberOutput.textContent = invoice.number;
    dateOutput.textContent = new Date().toLocaleString();
  }

  if (!form || !linesBody) return;
  typeButtons.forEach((button) => button.addEventListener("click", () => updateType(button.dataset.transactionType)));
  addLineButton.addEventListener("click", () => createLine());
  paymentType.addEventListener("change", () => {
    if (paymentType.value === "cash") amountPaid.value = "";
    updateTotals();
  });
  amountPaid.addEventListener("input", updateTotals);
  totalDiscount.addEventListener("input", updateTotals);
  form.addEventListener("submit", completeTransaction);
  createLine();
  refreshInvoiceMeta();
  updateType("sale");
  renderHistory();
})();
