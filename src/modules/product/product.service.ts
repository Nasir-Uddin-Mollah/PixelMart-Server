import { Filter, ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import { AuthUser } from "../../types/express";
import { IProduct, ProductStatus } from "./product.interface";

const getCollection = () => getDB().collection<IProduct>("products");
const getCategoryCollection = () =>
  getDB().collection<{ name: string; slug: string; isActive?: boolean }>("categories");
const getUserCollection = () => getDB().collection("user");

export interface ProductInput {
  title?: string;
  description?: string;
  price?: number;
  discountPrice?: number | null;
  categoryId?: string;
  images?: string[];
  tags?: string[];
  fileUrl?: string;
  status?: ProductStatus;
}

export interface ProductListQuery {
  search?: string;
  category?: string;
  sort?: string;
  minPrice?: string;
  maxPrice?: string;
  page?: string;
  limit?: string;
}

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const cleanStringArray = (values?: string[]) => {
  if (!Array.isArray(values)) return [];
  return Array.from(
    new Set(values.map((v) => String(v).trim()).filter(Boolean))
  );
};

const ensureValidPrice = (price: unknown) => {
  const numeric = Number(price);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new AppError(400, "Price must be a non-negative number");
  }
  return numeric;
};

const ensureValidDiscount = (
  discountPrice: number | null | undefined,
  price: number
): number | undefined => {
  if (discountPrice === undefined || discountPrice === null || (discountPrice as unknown) === "") {
    return undefined;
  }

  const numeric = Number(discountPrice);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric >= price) {
    throw new AppError(
      400,
      "Discount price must be a non-negative number smaller than the price"
    );
  }
  return numeric;
};

const resolveCategory = async (categoryId?: string) => {
  if (!categoryId || !ObjectId.isValid(categoryId)) {
    throw new AppError(400, "Please select a valid category");
  }

  const category = await getCategoryCollection().findOne({
    _id: new ObjectId(categoryId) as never,
    isActive: { $ne: false },
  });

  if (!category) {
    throw new AppError(400, "Selected category does not exist");
  }

  return category._id as ObjectId;
};

const populateProducts = async (products: IProduct[]) => {
  const categoryIds = products.map((p) => p.categoryId);
  const sellerObjectIds = products
    .map((p) => p.sellerId)
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  const [categories, users] = await Promise.all([
    categoryIds.length
      ? getCategoryCollection()
          .find({ _id: { $in: categoryIds } } as never)
          .toArray()
      : [],
    sellerObjectIds.length
      ? getUserCollection()
          .find({ _id: { $in: sellerObjectIds } })
          .project({ name: 1, storeName: 1 })
          .toArray()
      : [],
  ]);

  const categoryMap = new Map(
    categories.map((c) => [
      String(c._id),
      { id: String(c._id), name: c.name, slug: c.slug },
    ])
  );
  const userMap = new Map(
    users.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        name: String(u.name || ""),
        storeName: String(u.storeName || ""),
      },
    ])
  );

  return products.map((product) => ({
    ...product,
    category: categoryMap.get(String(product.categoryId)) || null,
    seller: userMap.get(product.sellerId) || null,
  }));
};

export const createProduct = async (
  sellerId: string,
  input: ProductInput
) => {
  const title = String(input.title || "").trim();
  const description = String(input.description || "").trim();

  if (title.length < 3) {
    throw new AppError(400, "Product title must be at least 3 characters");
  }
  if (description.length < 10) {
    throw new AppError(400, "Product description must be at least 10 characters");
  }

  const price = ensureValidPrice(input.price);
  const discountPrice = ensureValidDiscount(input.discountPrice, price);
  const categoryId = await resolveCategory(input.categoryId);

  const now = new Date();
  const newProduct: IProduct = {
    title,
    description,
    price,
    ...(discountPrice !== undefined ? { discountPrice } : {}),
    categoryId,
    sellerId,
    images: cleanStringArray(input.images),
    tags: cleanStringArray(input.tags),
    fileUrl: String(input.fileUrl || "").trim(),
    status: input.status === "inactive" ? "inactive" : "active",
    salesCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const result = await getCollection().insertOne(newProduct);
  const created = await getCollection().findOne({ _id: result.insertedId });
  const [populated] = created ? await populateProducts([created]) : [newProduct];
  return populated;
};

export const getPublicProducts = async (params: ProductListQuery) => {
  const page = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);
  const limit = Math.min(
    48,
    Math.max(1, Number.parseInt(params.limit || "12", 10) || 12)
  );
  const skip = (page - 1) * limit;

  const query: Filter<IProduct> = { status: "active" };

  const categoryParam = params.category?.trim();
  if (categoryParam) {
    if (ObjectId.isValid(categoryParam)) {
      query.categoryId = new ObjectId(categoryParam);
    } else {
      const category = await getCategoryCollection().findOne({
        $or: [
          { slug: categoryParam.toLowerCase() },
          { name: new RegExp(`^${escapeRegex(categoryParam)}$`, "i") },
        ],
      } as never);

      if (!category) {
        return {
          products: [],
          meta: { page, limit, total: 0, totalPages: 0 },
        };
      }
      query.categoryId = category._id as ObjectId;
    }
  }

  const search = params.search?.trim();
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    query.$or = [{ title: regex }, { description: regex }, { tags: regex }];
  }

  const minPrice = params.minPrice ? Number(params.minPrice) : undefined;
  const maxPrice = params.maxPrice ? Number(params.maxPrice) : undefined;

  if (
    (minPrice !== undefined && Number.isFinite(minPrice)) ||
    (maxPrice !== undefined && Number.isFinite(maxPrice))
  ) {
    const conditions: Record<string, unknown>[] = [];
    if (minPrice !== undefined && Number.isFinite(minPrice)) {
      conditions.push({
        $gte: [{ $ifNull: ["$discountPrice", "$price"] }, minPrice],
      });
    }
    if (maxPrice !== undefined && Number.isFinite(maxPrice)) {
      conditions.push({
        $lte: [{ $ifNull: ["$discountPrice", "$price"] }, maxPrice],
      });
    }
    query.$expr = { $and: conditions };
  }

  const sortKey = params.sort || "newest";
  const sortMap: Record<string, Record<string, 1 | -1>> = {
    newest: { createdAt: -1 },
    "price-asc": { effectivePrice: 1, createdAt: -1 },
    "price-desc": { effectivePrice: -1, createdAt: -1 },
    popular: { salesCount: -1, createdAt: -1 },
  };
  const sort = sortMap[sortKey] || sortMap.newest;

  const [rawProducts, total] = await Promise.all([
    getCollection()
      .aggregate<IProduct>([
        { $match: query },
        {
          $addFields: {
            effectivePrice: { $ifNull: ["$discountPrice", "$price"] },
          },
        },
        { $sort: sort },
        { $skip: skip },
        { $limit: limit },
        { $project: { effectivePrice: 0, fileUrl: 0 } },
      ])
      .toArray(),
    getCollection().countDocuments(query),
  ]);

  return {
    products: await populateProducts(rawProducts),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getMyProducts = async (user: AuthUser) => {
  const products =
    user.role === "admin"
      ? await getCollection().find({}).sort({ createdAt: -1 }).toArray()
      : await getCollection().find({ sellerId: user.id }).sort({ createdAt: -1 }).toArray();

  return populateProducts(products);
};

export const getProductById = async (id: string) => {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid product id");
  }

  const product = await getCollection().findOne({
    _id: new ObjectId(id),
    status: "active",
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  const [populated] = await populateProducts([product]);
  const { fileUrl, ...safeProduct } = populated;
  void fileUrl;
  return safeProduct;
};

export const updateProduct = async (
  id: string,
  user: AuthUser,
  input: ProductInput
) => {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid product id");
  }

  const product = await getCollection().findOne({
    _id: new ObjectId(id),
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  if (product.sellerId !== user.id && user.role !== "admin") {
    throw new AppError(403, "You can only update your own products");
  }

  const $set: Partial<IProduct> = { updatedAt: new Date() };
  let unsetDiscount = false;

  if (input.title !== undefined) {
    const title = String(input.title).trim();
    if (title.length < 3) {
      throw new AppError(400, "Product title must be at least 3 characters");
    }
    $set.title = title;
  }

  if (input.description !== undefined) {
    const description = String(input.description).trim();
    if (description.length < 10) {
      throw new AppError(400, "Product description must be at least 10 characters");
    }
    $set.description = description;
  }

  const finalPrice =
    input.price !== undefined ? ensureValidPrice(input.price) : product.price;

  if (input.price !== undefined) {
    $set.price = finalPrice;
  }

  if (input.discountPrice !== undefined) {
    const discount = ensureValidDiscount(input.discountPrice, finalPrice);
    if (discount === undefined) {
      unsetDiscount = true;
    } else {
      $set.discountPrice = discount;
    }
  } else if (input.price !== undefined && product.discountPrice !== undefined) {
    if (product.discountPrice >= finalPrice) {
      throw new AppError(
        400,
        "New price must be higher than the existing discount price"
      );
    }
  }

  if (input.categoryId !== undefined) {
    $set.categoryId = await resolveCategory(input.categoryId);
  }

  if (input.images !== undefined) {
    $set.images = cleanStringArray(input.images);
  }

  if (input.tags !== undefined) {
    $set.tags = cleanStringArray(input.tags);
  }

  if (input.fileUrl !== undefined) {
    $set.fileUrl = String(input.fileUrl).trim();
  }

  if (input.status !== undefined) {
    if (input.status !== "active" && input.status !== "inactive") {
      throw new AppError(400, "Status must be active or inactive");
    }
    $set.status = input.status;
  }

  await getCollection().updateOne(
    { _id: new ObjectId(id) },
    {
      $set,
      ...(unsetDiscount ? { $unset: { discountPrice: "" } } : {}),
    }
  );

  const updated = await getCollection().findOne({
    _id: new ObjectId(id),
  });

  const [populated] = updated ? await populateProducts([updated]) : [];
  return populated;
};

export const deleteProduct = async (id: string, user: AuthUser) => {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid product id");
  }

  const product = await getCollection().findOne({
    _id: new ObjectId(id),
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  if (product.sellerId !== user.id && user.role !== "admin") {
    throw new AppError(403, "You can only delete your own products");
  }

  await getCollection().deleteOne({ _id: new ObjectId(id) });
  return { id };
};
