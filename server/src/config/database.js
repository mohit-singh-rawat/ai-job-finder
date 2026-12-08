// TODO: Configure the database connection.
import { setServers } from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
export async function connectDB() {
//   const dnsServers = env.MONGODB_DNS_SERVERS
//     ?.split(',')
//     .map((server) => server.trim())
//     .filter(Boolean);
//     console.log('DNS Servers:', dnsServers);
//   if (dnsServers?.length) setServers(dnsServers);

  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB connected');
}