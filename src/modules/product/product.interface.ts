import { ObjectId } from "mongodb";

export type ProductStatus = "active" | "inactive";

export interface IProduct {
  _id?: ObjectId;
  title: string;
  description: string;
  price: number;
  discountPrice?: number;
  categoryId: ObjectId;
  sellerId: string;
  images: string[];
  tags: string[];
  fileUrl: string;
  status: ProductStatus;
  salesCount: number;
  ratingAvg?: number;
  ratingCount?: number;
  createdAt: Date;
  updatedAt: Date;
}
