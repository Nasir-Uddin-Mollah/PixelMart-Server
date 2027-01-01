import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import { AuthUser } from "../../types/express";
import { IReview } from "./review.interface";

const getReviewCollection = () => getDB().collection<IReview>("reviews");
const getProductCollection = () => getDB().collection("products");
const getOrderCollection = () => getDB().collection("orders");
const getUserCollection = () => getDB().collection("user");

let indexPromise: Promise<unknown> | null = null;
const ensureIndexes = async () => {
  if (!indexPromise) {
    indexPromise = getReviewCollection()
      .createIndex({ productId: 1, buyerId: 1 }, { unique: true })
      .catch((err) => {
        indexPromise = null;
        throw err;
      });
  }
  await indexPromise;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

const recalcProductRating = async (productId: string) => {
  const rows = await getReviewCollection()
    .aggregate<{ _id: string; avg: number; count: number }>([
      { $match: { productId } },
      { $group: { _id: "$productId", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ])
    .toArray();

  const stats = rows[0];
  const ratingAvg = stats ? round1(stats.avg) : 0;
  const ratingCount = stats ? stats.count : 0;

  if (ObjectId.isValid(productId)) {
    await getProductCollection().updateOne(
      { _id: new ObjectId(productId) },
      { $set: { ratingAvg, ratingCount, updatedAt: new Date() } }
    );
  }

  return { ratingAvg, ratingCount };
};

export const getProductReviews = async (productId: string) => {
  if (!ObjectId.isValid(productId)) {
    throw new AppError(400, "Invalid product id");
  }

  const product = await getProductCollection().findOne(
    { _id: new ObjectId(productId) },
    { projection: { _id: 1, status: 1, ratingAvg: 1, ratingCount: 1 } }
  );

  if (!product || product.status !== "active") {
    throw new AppError(404, "Product not found");
  }

  const reviews = await getReviewCollection()
    .find({ productId })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  return {
    summary: {
      ratingAvg: Number(product.ratingAvg || 0),
      ratingCount: Number(product.ratingCount || 0),
    },
    reviews: reviews.map((r) => ({
      id: String(r._id),
      productId: r.productId,
      buyerId: r.buyerId,
      buyerName: r.buyerName || "Buyer",
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  };
};

export const getMyReviewEligibility = async (user: AuthUser, productId: string) => {
  if (!ObjectId.isValid(productId)) {
    throw new AppError(400, "Invalid product id");
  }

  const product = await getProductCollection().findOne(
    { _id: new ObjectId(productId) },
    { projection: { _id: 1, status: 1, sellerId: 1 } }
  );

  if (!product || product.status !== "active") {
    throw new AppError(404, "Product not found");
  }

  const paidOrder = await getOrderCollection().findOne({
    buyerId: user.id,
    paymentStatus: "paid",
    "items.productId": productId,
  });

  const hasPurchased = Boolean(paidOrder);
  const isOwner = product.sellerId === user.id;
  const myReview = await getReviewCollection().findOne({ productId, buyerId: user.id });

  return {
    hasPurchased,
    canReview: hasPurchased && !isOwner,
    isOwner,
    myReview: myReview
      ? {
          id: String(myReview._id),
          rating: myReview.rating,
          comment: myReview.comment,
          createdAt: myReview.createdAt,
          updatedAt: myReview.updatedAt,
        }
      : null,
  };
};

export const upsertReview = async (
  user: AuthUser,
  productId: string,
  input: { rating?: unknown; comment?: unknown }
) => {
  await ensureIndexes();

  if (!ObjectId.isValid(productId)) {
    throw new AppError(400, "Invalid product id");
  }

  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, "Rating must be an integer between 1 and 5");
  }

  const comment = String(input.comment ?? "").trim();
  if (comment.length > 1000) {
    throw new AppError(400, "Review comment must be 1000 characters or less");
  }

  const product = await getProductCollection().findOne(
    { _id: new ObjectId(productId) },
    { projection: { _id: 1, status: 1, sellerId: 1 } }
  );

  if (!product || product.status !== "active") {
    throw new AppError(404, "Product not found");
  }

  if (product.sellerId === user.id) {
    throw new AppError(403, "You cannot review your own product");
  }

  const paidOrder = await getOrderCollection().findOne({
    buyerId: user.id,
    paymentStatus: "paid",
    "items.productId": productId,
  });

  if (!paidOrder) {
    throw new AppError(403, "You can only review products you have purchased.");
  }

  const userDoc = await getUserCollection().findOne(
    { _id: new ObjectId(user.id) },
    { projection: { name: 1, email: 1 } }
  );

  const buyerName = String(userDoc?.name || "Buyer");
  const buyerEmail = String(userDoc?.email || user.email || "");
  const now = new Date();

  const existing = await getReviewCollection().findOne({ productId, buyerId: user.id });

  if (existing) {
    await getReviewCollection().updateOne(
      { _id: existing._id },
      { $set: { rating, comment, buyerName, buyerEmail, updatedAt: now } }
    );
  } else {
    await getReviewCollection().insertOne({
      productId,
      buyerId: user.id,
      buyerName,
      buyerEmail,
      rating,
      comment,
      createdAt: now,
      updatedAt: now,
    });
  }

  const summary = await recalcProductRating(productId);
  const saved = await getReviewCollection().findOne({ productId, buyerId: user.id });

  return {
    review: saved
      ? {
          id: String(saved._id),
          productId: saved.productId,
          buyerId: saved.buyerId,
          buyerName: saved.buyerName,
          rating: saved.rating,
          comment: saved.comment,
          createdAt: saved.createdAt,
          updatedAt: saved.updatedAt,
        }
      : null,
    summary,
  };
};
