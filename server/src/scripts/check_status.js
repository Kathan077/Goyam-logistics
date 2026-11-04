import mongoose from 'mongoose';

async function check() {
  const conn = await mongoose.connect('mongodb+srv://sanmoratechno_db_user:sanmora_db2025@cluster0.ubbchtn.mongodb.net/logistics?appName=Cluster0');
  const db = conn.connection.db;
  
  const bookings = await db.collection('bookings').find({}).toArray();
  const customers = await db.collection('customermasters').find({}).toArray();
  const custMap = {};
  customers.forEach(c => {
    custMap[c._id.toString()] = { name: c.name, company: c.company ? c.company.toString() : null };
  });

  console.log('--- BOOKINGS AND LINKED CUSTOMERS ---');
  for (const b of bookings) {
    const cust = custMap[b.customer ? b.customer.toString() : ''];
    console.log(`Booking: ${b.booking_no} | Co: ${b.company} | Cust: ${b.customer} (${cust ? cust.name : 'Unknown'})`);
  }

  await mongoose.disconnect();
}

check().catch(console.error);
