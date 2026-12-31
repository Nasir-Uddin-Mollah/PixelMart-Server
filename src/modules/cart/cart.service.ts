import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import { AuthUser } from "../../types/express";

interface CartProductDoc {
  _id: ObjectId;
  title: string;
  price: number;
  discountPrice?: number;
  images?: string[];
  status: string;
  sellerId: string;
  categoryId: ObjectId;
}

export interface CartItemView {
  productId: string;
  title: string;
  price: number;
  discountPrice?: number;
  unitPrice: number;
  image: string;
  sellerId: string;
  sellerName: string;
  categoryName: string;
  isAvailable: boolean;
}

export interface CartView {
  items: CartItemView[];
  totalItems: number;
  subtotal: number;
}

const getUserCollection = () => getDB().collection("user");
const getProductCollection = () => getDB().collection<CartProductDoc>("products");
const getOrderCollection = () => getDB().collection("orders");

const getRawCartIds = async (userId: string): Promise<string[]> => {
  const user = await getUserCollection().findOne(
    { _id: new ObjectId(userId) },
    { projection: { cart: 1 } }
  );

  const raw = Array.isArray(user?.cart) ? (user.cart as unknown[]) : [];
  const strings = raw.map((v) => String(v)).filter((id) => ObjectId.isValid(id));
  return Array.from(new Set(strings));
};

export const getCart = async (userId: string): Promise<CartView> => {
  const cartIds = await getRawCartIds(userId);

  if (cartIds.length === 0) {
    return { items: [], totalItems: 0, subtotal: 0 };
  }

  const objectIds = cartIds.map((id) => new ObjectId(id));
  const products = await getProductCollection()
    .find({ _id: { $in: objectIds } })
    .toArray();

  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const sellerIds = Array.from(
    new Set(
      products
        .map((p) => p.sellerId)
        .filter((id) => ObjectId.isValid(id))
        .map((id) => new ObjectId(id))
    )
  );
  const categoryIds = products
    .map((p) => p.categoryId)
    .filter((id) => id instanceof ObjectId);

  const [sellers, categories] = await Promise.all([
    sellerIds.length
      ? getUserCollection()
          .find({ _id: { $in: sellerIds } })
          .project({ name: 1, storeName: 1 })
          .toArray()
      : [],
    categoryIds.length
      ? getDB()
          .collection("categories")
          .find({ _id: { $in: categoryIds } })
          .project({ name: 1 })
          .toArray()
      : [],
  ]);

  const sellerMap = new Map(
    sellers.map((s) => [
      String(s._id),
      String(s.storeName || s.name || "Seller"),
    ])
  );
  const categoryMap = new Map(
    categories.map((c) => [String(c._id), String(c.name || "")])
  );

  const items: CartItemView[] = [];

  for (const id of cartIds) {
    const p = productMap.get(id);
    if (!p) continue;

    const unitPrice =
      p.discountPrice !== undefined && p.discountPrice !== null
        ? p.discountPrice
        : p.price;

    items.push({
      productId: id,
      title: p.title,
      price: p.price,
      ...(p.discountPrice !== undefined ? { discountPrice: p.discountPrice } : {}),
      unitPrice,
      image: Array.isArray(p.images) && p.images.length > 0 ? String(p.images[0]) : "",
      sellerId: p.sellerId,
      sellerName: sellerMap.get(p.sellerId) || "Seller",
      categoryName: categoryMap.get(String(p.categoryId)) || "",
      isAvailable: p.status === "active",
    });
  }

  const subtotal =
    Math.round(
      items
        .filter((i) => i.isAvailable)
        .reduce((sum, i) => sum + i.unitPrice, 0) * 100
    ) / 100;

  return { items, totalItems: items.length, subtotal };
};

export const addToCart = async (user: AuthUser, productId: unknown) => {
  if (typeof productId !== "string" || !ObjectId.isValid(productId)) {
    throw new AppError(400, "Valid productId is required");
  }

  const product = await getProductCollection().findOne({
    _id: new ObjectId(productId),
  });

  if (!product || product.status !== "active") {
    throw new AppError(404, "This product is not available right now");
  }

  if (product.sellerId === user.id) {
    throw new AppError(400, "You cannot buy or add your own product to the cart");
  }

  const alreadyOwned = await getOrderCollection().findOne({
    buyerId: user.id,
    paymentStatus: "paid",
    "items.productId": productId,
  });

  if (alreadyOwned) {
    throw new AppError(
      409,
      "You already own this product. Open My Orders to download it."
    );
  }

  await getUserCollection().updateOne(
    { _id: new ObjectId(user.id) },
    { $addToSet: { cart: productId } }
  );

  return getCart(user.id);
};

export const removeFromCart = async (userId: string, productId: string) => {
  await getUserCollection().updateOne(
    { _id: new ObjectId(userId) },
    { $pull: { cart: productId } } as never
  );

  return getCart(userId);
};

export const clearCart = async (userId: string) => {
  await getUserCollection().updateOne(
    { _id: new ObjectId(userId) },
    { $set: { cart: [] } }
  );

  return getCart(userId);
};
