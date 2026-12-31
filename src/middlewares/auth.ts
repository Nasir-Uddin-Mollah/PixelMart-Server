import { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db";
import AppError from "../errors/AppError";

type UserRole = "buyer" | "seller" | "admin";

interface TokenPayload {
  sub?: string;
  email?: string;
  role?: string;
}

let jwks: any = null;

const getJwks = async () => {
  if (jwks) {
    return jwks;
  }

  const { createRemoteJWKSet } = await import("jose");
  const baseUrl = process.env.BETTER_AUTH_URL || "http://localhost:3000";
  jwks = createRemoteJWKSet(new URL(`${baseUrl}/api/auth/jwks`));
  return jwks;
};

const getBearerToken = (authorization?: string) => {
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return null;
  }

  return authorization.slice("Bearer ".length).trim();
};

export const verifyToken = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const token = getBearerToken(req.headers.authorization);

  if (!token) {
    throw new AppError(401, "Unauthorized: No token provided");
  }

  try {
    const { jwtVerify } = await import("jose");
    const keySet = await getJwks();
    const { payload } = await jwtVerify(token, keySet);
    const tokenPayload = payload as TokenPayload;

    if (!tokenPayload.sub) {
      throw new AppError(401, "Unauthorized: Invalid token payload");
    }

    if (!ObjectId.isValid(tokenPayload.sub)) {
      throw new AppError(401, "Unauthorized: Invalid user id in token");
    }

    const user = await getDB().collection("user").findOne({
      _id: new ObjectId(tokenPayload.sub),
    });

    if (!user) {
      throw new AppError(401, "Unauthorized: User not found");
    }

    if (user.accountStatus === "blocked") {
      throw new AppError(403, "Forbidden: Your account is blocked");
    }

    req.user = {
      id: String(user._id),
      email: String(user.email || ""),
      role: (user.role as UserRole) || "buyer",
      accountStatus: String(user.accountStatus || "active"),
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(401, "Unauthorized: Invalid or expired token");
  }
};

const verifyRole = (...allowedRoles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new AppError(401, "Unauthorized: No token provided");
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, "Forbidden: You do not have access to this resource");
    }

    next();
  };
};

export const verifyAdmin = verifyRole("admin");
export const verifySeller = verifyRole("seller");
export const verifyBuyer = verifyRole("buyer");
export const verifySellerOrAdmin = verifyRole("seller", "admin");
