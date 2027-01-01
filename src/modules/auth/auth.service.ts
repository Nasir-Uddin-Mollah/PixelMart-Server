import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";

export type UserRole = "buyer" | "seller" | "admin";
export type AccountStatus = "active" | "blocked";

const getUserCollection = () => getDB().collection("user");

const toPublicUser = (user: any) => ({
  id: String(user._id),
  name: String(user.name || ""),
  email: String(user.email || ""),
  role: (user.role as UserRole) || "buyer",
  accountStatus: (user.accountStatus as AccountStatus) || "active",
  image: user.image ? String(user.image) : null,
  createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
});

export const getUsers = async (filters: {
  role?: string;
  status?: string;
  search?: string;
}) => {
  const query: Record<string, unknown> = {};

  if (filters.role && ["buyer", "seller", "admin"].includes(filters.role)) {
    query.role = filters.role;
  }

  if (filters.status && ["active", "blocked"].includes(filters.status)) {
    query.accountStatus = filters.status;
  }

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().slice(0, 80);
    query.$or = [
      { name: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
    ];
  }

  const users = await getUserCollection()
    .find(query)
    .project({ name: 1, email: 1, role: 1, accountStatus: 1, image: 1, createdAt: 1 })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();

  return users.map(toPublicUser);
};

export const updateUserRole = async (
  targetUserId: string,
  actingAdminId: string,
  role: UserRole
) => {
  if (!ObjectId.isValid(targetUserId)) {
    throw new AppError(400, "Invalid user id");
  }
  if (!["buyer", "seller", "admin"].includes(role)) {
    throw new AppError(400, "Invalid role");
  }
  if (targetUserId === actingAdminId) {
    throw new AppError(400, "You cannot change your own role");
  }

  const user = await getUserCollection().findOne({ _id: new ObjectId(targetUserId) });
  if (!user) {
    throw new AppError(404, "User not found");
  }

  await getUserCollection().updateOne(
    { _id: new ObjectId(targetUserId) },
    { $set: { role, updatedAt: new Date() } }
  );

  const updated = await getUserCollection().findOne(
    { _id: new ObjectId(targetUserId) },
    { projection: { name: 1, email: 1, role: 1, accountStatus: 1, image: 1, createdAt: 1 } }
  );
  if (!updated) throw new AppError(404, "User not found after update");
  return toPublicUser(updated);
};

export const updateUserStatus = async (
  targetUserId: string,
  actingAdminId: string,
  accountStatus: AccountStatus
) => {
  if (!ObjectId.isValid(targetUserId)) {
    throw new AppError(400, "Invalid user id");
  }
  if (!["active", "blocked"].includes(accountStatus)) {
    throw new AppError(400, "Invalid account status");
  }
  if (targetUserId === actingAdminId) {
    throw new AppError(400, "You cannot change your own account status");
  }

  const user = await getUserCollection().findOne({ _id: new ObjectId(targetUserId) });
  if (!user) {
    throw new AppError(404, "User not found");
  }

  await getUserCollection().updateOne(
    { _id: new ObjectId(targetUserId) },
    { $set: { accountStatus, updatedAt: new Date() } }
  );

  const updated = await getUserCollection().findOne(
    { _id: new ObjectId(targetUserId) },
    { projection: { name: 1, email: 1, role: 1, accountStatus: 1, image: 1, createdAt: 1 } }
  );
  if (!updated) throw new AppError(404, "User not found after update");
  return toPublicUser(updated);
};
