import dotenv from "dotenv";
import app from "./app";
import { connectDB } from "./config/db";

dotenv.config();

const PORT = process.env.PORT || 5000;

export const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`PixelMart server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to MongoDB. Server will not start.", error);
    process.exit(1);
  }
};

// On Vercel (or other serverless hosts), src/app.ts is imported directly as the handler
if (!process.env.VERCEL) {
  startServer();
}

export default app;
