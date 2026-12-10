

// Keep inventory management focused on the table; product entry is handled outside this view.
const renderInventoryWithProductForm = renderInventory;
renderInventory = function renderInventoryWithoutProductForm() {
  renderInventoryWithProductForm();
  inventoryContainer?.querySelector(".product-form")?.remove();
};
renderInventory();
