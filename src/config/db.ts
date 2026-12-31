import { MongoClient, Db } from "mongodb";

let client: MongoClient | null = null;
let database: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export const connectDB = async (): Promise<Db> => {
  if (database) {
    return database;
  }

  // Share a single in-flight connection on cold starts / concurrent requests
  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    const uri = process.env.MONGODB_URI;
    const dbName = process.env.DB_NAME || "pixelmart";

    if (!uri) {
      throw new Error("MONGODB_URI is missing in .env! Check your .env file.");
    }

    const nextClient = new MongoClient(uri);
    await nextClient.connect();
    const nextDb = nextClient.db(dbName);
    await nextDb.command({ ping: 1 });

    client = nextClient;
    database = nextDb;
    console.log(`MongoDB connected successfully! Database: ${dbName}`);
    return nextDb;
  })().catch((err) => {
    connectPromise = null;
    throw err;
  });

  return connectPromise;
};

export const getDB = (): Db => {
  if (!database) {
    throw new Error("Database is not connected yet! Call connectDB() first.");
  }
  return database;
};
