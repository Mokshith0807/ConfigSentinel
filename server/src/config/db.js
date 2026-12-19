const mongoose = require('mongoose');

let memoryServer = null;

async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/configsentinel';
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3000,
    });
    return { connection: mongoose.connection, isInMemory: false };
  } catch (err) {
    if (process.env.NODE_ENV === 'production') {
      throw err;
    }

    const { MongoMemoryServer } = require('mongodb-memory-server');
    console.warn(
      `Local MongoDB at ${mongoUri} unavailable (${err.message}). Starting embedded MongoDB instance for development...`
    );
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'configsentinel' },
    });
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    return { connection: mongoose.connection, isInMemory: true };
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
