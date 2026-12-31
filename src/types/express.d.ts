export interface AuthUser {
  id: string;
  email: string;
  role: "buyer" | "seller" | "admin";
  accountStatus: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
