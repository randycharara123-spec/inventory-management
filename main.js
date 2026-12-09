const scanBtn = document.querySelector("#scan-barcode");
const inventoryContainer = document.querySelector("#inventory-list");
const totalProducts = document.querySelector("#total-scanned, #total-products");
const searchInput = document.querySelector("#inventory-search");
const recentActivity = document.querySelector("#recent-activity");

if (scanBtn && inventoryContainer) {
  const countDisplay = document.createElement("p");
  const clearBtn = document.createElement("button");
  const itemList = document.createElement("ul");

  let scannedCount = Number.parseInt(totalProducts?.textContent, 10) || 0;

  countDisplay.textContent = `Items scanned: ${scannedCount}`;
  clearBtn.type = "button";
  clearBtn.textContent = "Clear List";

  inventoryContainer.append(countDisplay, clearBtn, itemList);

  scanBtn.addEventListener("click", () => {
    const timestamp = new Date();
    const item = document.createElement("li");
    const time = document.createElement("time");

    time.dateTime = timestamp.toISOString();
    time.textContent = timestamp.toLocaleString();
    item.append("Scanned new item — ", time);
    itemList.appendChild(item);

    scannedCount += 1;
    countDisplay.textContent = `Items scanned: ${scannedCount}`;

    if (totalProducts) {
      totalProducts.textContent = String(scannedCount);
    }

    if (searchInput) {
      searchInput.value = "";
    }

    if (recentActivity) {
      recentActivity.querySelector("p")?.remove();

      const activity = document.createElement("p");
      activity.textContent = `Item scanned — ${timestamp.toLocaleString()}`;
      recentActivity.prepend(activity);
    }
  });

  clearBtn.addEventListener("click", () => {
    itemList.replaceChildren();
    scannedCount = 0;
    countDisplay.textContent = "Items scanned: 0";

    if (totalProducts) {
      totalProducts.textContent = "0";
    }
  });
}
