import mongoose from 'mongoose';


export default async function connectDatabase(MONGO_URI) {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('MongoDB Connected product-customizer');
  } catch (error) {
    console.error('MongoDB connection error:', error.message);

  }
}