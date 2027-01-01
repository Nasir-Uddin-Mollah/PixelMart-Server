import { ObjectId } from "mongodb";

export interface IReview {
  _id?: ObjectId;
  productId: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}
