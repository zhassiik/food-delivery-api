// The shopping cart. It is saved in localStorage, so it survives a page reload.
// A cart belongs to ONE restaurant (one order = one restaurant, like in the backend).
//
// Saved as JSON:
// { restaurant: {id, name, delivery_fee, min_order_amount}, items: [{id, name, price, quantity}] }

const CART_KEY = "food_delivery_cart";

function emptyCart() {
  return { restaurant: null, items: [] };
}

export function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || emptyCart();
  } catch {
    return emptyCart();
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

// Returns false if the cart has food from another restaurant and the user does not want to clear it
export function addToCart(restaurant, item) {
  let cart = getCart();

  if (cart.restaurant && cart.restaurant.id !== restaurant.id) {
    const ok = confirm(
      `Your cart has food from ${cart.restaurant.name}. Clear it and start a new order from ${restaurant.name}?`,
    );
    if (!ok) {
      return false;
    }
    cart = emptyCart();
  }

  cart.restaurant = {
    id: restaurant.id,
    name: restaurant.name,
    delivery_fee: restaurant.delivery_fee,
    min_order_amount: restaurant.min_order_amount,
  };

  const line = cart.items.find((existing) => existing.id === item.id);
  if (line) {
    line.quantity += 1;
  } else {
    cart.items.push({ id: item.id, name: item.name, price: item.price, quantity: 1 });
  }
  saveCart(cart);
  return true;
}

// change = +1 or -1. A line with quantity 0 is removed.
export function changeQuantity(itemId, change) {
  const cart = getCart();
  cart.items = cart.items
    .map((line) => (line.id === itemId ? { ...line, quantity: line.quantity + change } : line))
    .filter((line) => line.quantity > 0);
  saveCart(cart.items.length ? cart : emptyCart());
}

export function clearCart() {
  saveCart(emptyCart());
}

export function quantityOf(itemId) {
  const line = getCart().items.find((existing) => existing.id === itemId);
  return line ? line.quantity : 0;
}

// Numbers for the cart box: food total, delivery fee, total, how much is missing to the minimum order
export function cartTotals(cart = getCart()) {
  const itemsTotal = cart.items.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const count = cart.items.reduce((sum, line) => sum + line.quantity, 0);
  const deliveryFee = cart.restaurant ? cart.restaurant.delivery_fee : 0;
  const minOrder = cart.restaurant ? cart.restaurant.min_order_amount : 0;
  return {
    itemsTotal,
    count,
    deliveryFee,
    total: itemsTotal + deliveryFee,
    missingForMinimum: Math.max(0, minOrder - itemsTotal), // > 0: the backend would answer 400
  };
}
