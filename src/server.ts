import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./config/db";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("PixelMart Backend is running!");
});

const startServer = async () => {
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

startServer();
