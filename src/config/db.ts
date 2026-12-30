import { MongoClient, Db } from "mongodb";

let client: MongoClient | null = null;
let database: Db | null = null;

export const connectDB = async (): Promise<Db> => {
  if (database) {
    return database;
  }

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || "pixelmart";

  if (!uri) {
    throw new Error("MONGODB_URI is missing in .env! Check your .env file.");
  }

  client = new MongoClient(uri);
  await client.connect();

  database = client.db(dbName);
  await database.command({ ping: 1 });

  console.log(`MongoDB connected successfully! Database: ${dbName}`);

  return database;
};

export const getDB = (): Db => {
  if (!database) {
    throw new Error("Database is not connected yet! Call connectDB() first.");
  }
  return database;
};
