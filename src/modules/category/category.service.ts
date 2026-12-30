import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import { ICategory } from "./category.interface";

const getCollection = () => getDB().collection<ICategory>("categories");

export const createCategory = async (name: string) => {
  const cleanName = name.trim();
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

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

  return {
    _id: result.insertedId,
    ...newCategory,
  };
};

export const getAllCategories = async () => {
  const categories = await getCollection()
    .find({ isActive: true })
    .sort({ name: 1 })
    .toArray();

  return categories;
};
