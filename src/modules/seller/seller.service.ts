import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";
import AppError from "../../errors/AppError";
import {
  ISellerApplication,
  SellerApplicationStatus,
} from "./seller.interface";

const getCollection = () =>
  getDB().collection<ISellerApplication>("sellerApplications");

const getUserCollection = () => getDB().collection("user");

export interface ApplyPayload {
  storeName: string;
  storeDescription: string;
  phone?: string;
}

export const applyForSeller = async (
  userId: string,
  payload: ApplyPayload
): Promise<ISellerApplication> => {
  const user = await getUserCollection().findOne({
    _id: new ObjectId(userId),
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  if (user.role === "seller") {
    throw new AppError(400, "You are already a seller");
  }

  if (user.role === "admin") {
    throw new AppError(403, "Admin accounts cannot apply for seller role");
  }

  const now = new Date();
  const storeName = payload.storeName.trim();
  const storeDescription = payload.storeDescription.trim();
  const phone = (payload.phone || "").trim();

  const existing = await getCollection().findOne({ userId });

  if (existing && existing.status === "pending") {
    throw new AppError(
      409,
      "You already have a pending seller application. Please wait for admin review."
    );
  }

  if (existing) {
    await getCollection().updateOne(
      { userId },
      {
        $set: {
          storeName,
          storeDescription,
          phone,
          status: "pending",
          reviewNote: "",
          updatedAt: now,
        },
        $unset: {
          reviewedBy: "",
          reviewedAt: "",
        },
      }
    );
  } else {
    const newApplication: ISellerApplication = {
      userId,
      storeName,
      storeDescription,
      phone,
      status: "pending",
      reviewNote: "",
      createdAt: now,
      updatedAt: now,
    };

    await getCollection().insertOne(newApplication);
  }

  const saved = await getCollection().findOne({ userId });
  if (!saved) {
    throw new AppError(500, "Could not save seller application");
  }

  return saved;
};

export const getMyApplication = async (userId: string) => {
  return getCollection().findOne({ userId });
};

export const getApplications = async (statusFilter?: string) => {
  const allowedStatuses: SellerApplicationStatus[] = [
    "pending",
    "approved",
    "rejected",
  ];

  const query =
    statusFilter &&
    allowedStatuses.includes(statusFilter as SellerApplicationStatus)
      ? { status: statusFilter as SellerApplicationStatus }
      : {};

  const applications = await getCollection()
    .find(query)
    .sort({ createdAt: -1 })
    .toArray();

  const userIds = applications
    .map((app) => app.userId)
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  const users = userIds.length
    ? await getUserCollection()
        .find({ _id: { $in: userIds } })
        .project({ name: 1, email: 1 })
        .toArray()
    : [];

  const userMap = new Map(
    users.map((u) => [
      String(u._id),
      { name: String(u.name || ""), email: String(u.email || "") },
    ])
  );

  return applications.map((app) => ({
    ...app,
    applicant: userMap.get(app.userId) || null,
  }));
};

export const reviewApplication = async (
  applicationId: string,
  adminId: string,
  status: "approved" | "rejected",
  reviewNote?: string
) => {
  if (!ObjectId.isValid(applicationId)) {
    throw new AppError(400, "Invalid application id");
  }

  const application = await getCollection().findOne({
    _id: new ObjectId(applicationId),
  });

  if (!application) {
    throw new AppError(404, "Seller application not found");
  }

  const now = new Date();

  await getCollection().updateOne(
    { _id: new ObjectId(applicationId) },
    {
      $set: {
        status,
        reviewNote: (reviewNote || "").trim(),
        reviewedBy: adminId,
        reviewedAt: now,
        updatedAt: now,
      },
    }
  );

  if (status === "approved" && ObjectId.isValid(application.userId)) {
    await getUserCollection().updateOne(
      { _id: new ObjectId(application.userId) },
      {
        $set: {
          role: "seller",
          storeName: application.storeName,
          storeDescription: application.storeDescription,
          ...(application.phone ? { phone: application.phone } : {}),
          updatedAt: now,
        },
      }
    );
  }

  return getCollection().findOne({
    _id: new ObjectId(applicationId),
  });
};
