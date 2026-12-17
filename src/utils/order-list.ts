// The value of one line of an order (spec m4-sales.md, Q-ENG-4): quantity x price - discount.
// The same rule as the order value in the engine (metrics.ts).
export const orderLineValue = (line: {
  quantity: number;
  price: number;
  discount: number;
}) => line.quantity * line.price - line.discount;
