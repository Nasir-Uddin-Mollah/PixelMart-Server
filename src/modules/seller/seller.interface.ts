import { ObjectId } from "mongodb";

export type SellerApplicationStatus = "pending" | "approved" | "rejected";

export interface ISellerApplication {
  _id?: ObjectId;
  userId: string;
  storeName: string;
  storeDescription: string;
  phone: string;
  status: SellerApplicationStatus;
  reviewNote: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
