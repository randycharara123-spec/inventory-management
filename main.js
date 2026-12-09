const scanBtn = document.querySelector('#scan-barcode');
const inventoryContainer = document.querySelector('#inventory-list');
const scanInput = document.querySelector('input');

if (scanBtn && inventoryContainer) {
  const totalCount = document.createElement('p');
  const clearBtn = document.createElement('button');
  const itemList = document.createElement('ul');

  let scannedCount = 0;

  totalCount.textContent = 'Items scanned: 0';
  clearBtn.type = 'button';
  clearBtn.textContent = 'Clear List';

  inventoryContainer.append(totalCount, clearBtn, itemList);

  scanBtn.addEventListener('click', () => {
    const item = document.createElement('li');
    const timestamp = new Date().toLocaleString();

    item.textContent = `Scanned newltem — ${timestamp}`;
    itemList.appendChild(item);

    scannedCount += 1;
    totalCount.textContent = `Items scanned: ${scannedCount}`;

    if (scanInput) {
      scanInput.value = '';
    }
  });

  clearBtn.addEventListener('click', () => {
    itemList.replaceChildren();
    scannedCount = 0;
    totalCount.textContent = 'Items scanned: 0';
  });
}
