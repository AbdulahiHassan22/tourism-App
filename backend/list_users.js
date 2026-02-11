const mongoose = require('mongoose');
require('dotenv').config();
const User = require('./models/User');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tourismApp';

async function main(){
  await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
  const users = await User.find({}, 'email role createdAt updatedAt').lean();
  console.log('Users:', users);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
