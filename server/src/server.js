require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDB(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    app.listen(PORT, () => {
      console.log(`ConfigSentinel API listening on port ${PORT}`);
    });
  } catch (err) {
    console.error(`Failed to start ConfigSentinel server: ${err.message}`);
    process.exit(1);
  }
}

startServer();
