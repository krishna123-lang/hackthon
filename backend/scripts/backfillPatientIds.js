const mongoose = require('mongoose');
const User = require('../models/User');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/rural-health';

async function run() {
    await mongoose.connect(MONGO_URI);

    const missing = await User.find({
        role: 'patient',
        $or: [{ patientId: null }, { patientId: { $exists: false } }, { patientId: '' }]
    });

    if (!missing.length) {
        console.log('No patient records missing patientId.');
        await mongoose.disconnect();
        return;
    }

    console.log(`Backfilling ${missing.length} patient records...`);
    for (const user of missing) {
        await user.save();
        console.log(`Updated ${user.email || user._id}: ${user.patientId}`);
    }

    await mongoose.disconnect();
    console.log('Backfill complete.');
}

run().catch((err) => {
    console.error('Backfill failed:', err.message);
    process.exit(1);
});
