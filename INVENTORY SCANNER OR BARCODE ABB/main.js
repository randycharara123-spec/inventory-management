const scanBtn = document.querySelector('button');
const inventoryList = document.querySelector('#inventory-list');

scanBtn.addEventListener('click', () => {
  const newItem = document.createElement('li');
  newItem.textContent = 'Scanned newltem';
  inventoryList.appendChild(newItem);
