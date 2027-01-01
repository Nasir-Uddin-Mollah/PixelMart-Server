import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import { ICategory } from "./category.interface";

const getCollection = () => getDB().collection<ICategory>("categories");

const toSlug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export const createCategory = async (name: string) => {
  const cleanName = name.trim();
  const slug = toSlug(cleanName);

  if (!slug) {
    throw new AppError(400, "Category name must contain letters or numbers");
  }

  const existingCategory = await getCollection().findOne({ slug });
  if (existingCategory) {
    throw new AppError(409, "Category already exists");
  }

  const newCategory: ICategory = {
    name: cleanName,
    slug,
    isActive: true,
    createdAt: new Date(),
  };

  const result = await getCollection().insertOne(newCategory);
  return { _id: result.insertedId, ...newCategory };
};

export const getAllCategories = async () => {
  return getCollection().find({ isActive: true }).sort({ name: 1 }).toArray();
};

export const getAllCategoriesAdmin = async () => {
  return getCollection().find({}).sort({ createdAt: -1 }).toArray();
};

export const updateCategoryStatus = async (id: string, isActive: boolean) => {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid category id");
  }

  const category = await getCollection().findOne({ _id: new ObjectId(id) });
  if (!category) {
    throw new AppError(404, "Category not found");
  }

  await getCollection().updateOne(
    { _id: new ObjectId(id) },
    { $set: { isActive, updatedAt: new Date() } }
  );

  return getCollection().findOne({ _id: new ObjectId(id) });
};
