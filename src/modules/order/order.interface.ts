import { ObjectId } from "mongodb";

export type OrderStatus = "pending" | "completed" | "cancelled";
export type PaymentStatus = "unpaid" | "paid";

export interface IOrderItem {
  productId: string;
  title: string;
  price: number;
  discountPrice?: number;
  unitPrice: number;
  image: string;
}

export interface IOrder {
  _id?: ObjectId;
  orderNumber: string;
  checkoutGroupId: string;
  paymentGroupId?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  sellerId: string;
  sellerStoreName: string;
  items: IOrderItem[];
  totalAmount: number;
  currency: string;
  paymentMethod: "stripe";
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  stripeSessionId?: string;
  transactionId?: string;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPayment {
  userId: string;
  userEmail: string;
  orderIds: ObjectId[];
  amount: number;
  currency: string;
  transactionId: string;
  stripeSessionId: string;
  paymentMethod: "stripe";
  paymentStatus: "paid";
  paidAt: Date;
  createdAt: Date;
}

export interface OrderStats {
  totalOrders: number;
  pendingOrders: number;
  paidOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
  totalItemsSold: number;
}
