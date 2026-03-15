const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['patient', 'doctor', 'admin'], default: 'patient' },
    patientId: { type: String, unique: true, sparse: true, index: true },
    adminType: { type: String, enum: ['network_admin', 'hospital_admin'] },
    assignedHospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    assignedHospitalName: { type: String },
    networkName: { type: String, default: 'Rural Care Alliance' },
    phone: { type: String },
    location: {
        lat: { type: Number, default: 17.3850 },
        lng: { type: Number, default: 78.4867 }
    }
}, { timestamps: true });

async function generatePatientId(user) {
    const year = new Date().getFullYear().toString().slice(-2);
    let attempts = 0;
    while (attempts < 5) {
        const suffix = Math.floor(100000 + Math.random() * 900000);
        const patientId = `RHN-PT-${year}-${suffix}`;
        const exists = await user.constructor.findOne({ patientId }).select('_id').lean();
        if (!exists) {
            user.patientId = patientId;
            return;
        }
        attempts += 1;
    }
    user.patientId = `RHN-PT-${year}-${String(Date.now()).slice(-6)}`;
}

userSchema.pre('save', async function () {
    if (this.role === 'patient' && !this.patientId) {
        await generatePatientId(this);
    }
    if (!this.isModified('password')) return;
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

