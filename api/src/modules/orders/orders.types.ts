export type OrderItem = {
  productId: number;
  quantity: number;
};

export type PricedOrderItem = OrderItem & {
  unitPriceCents: number;
};
