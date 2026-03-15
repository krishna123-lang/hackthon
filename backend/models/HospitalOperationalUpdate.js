const mongoose = require('mongoose');

const specialistAvailabilitySchema = new mongoose.Schema({
    specialization: { type: String, required: true },
    total: { type: Number, default: 0, min: 0 },
    available: { type: Number, default: 0, min: 0 },
    onCall: { type: Number, default: 0, min: 0 }
}, { _id: false });

const equipmentAvailabilitySchema = new mongoose.Schema({
    name: { type: String, required: true },
    category: { type: String, default: 'general' },
    total: { type: Number, default: 0, min: 0 },
    available: { type: Number, default: 0, min: 0 },
    status: {
        type: String,
        enum: ['operational', 'limited', 'maintenance'],
        default: 'operational'
    }
}, { _id: false });

const hospitalOperationalUpdateSchema = new mongoose.Schema({
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    reportDate: { type: Date, default: Date.now, index: true },
    shiftLabel: { type: String, default: 'Daily Report' },
    doctorAvailability: {
        totalDoctors: { type: Number, default: 0, min: 0 },
        availableDoctors: { type: Number, default: 0, min: 0 }
    },
    specialistAvailability: [specialistAvailabilitySchema],
    bedAvailability: {
        icuTotal: { type: Number, default: 0, min: 0 },
        icuAvailable: { type: Number, default: 0, min: 0 },
        emergencyTotal: { type: Number, default: 0, min: 0 },
        emergencyAvailable: { type: Number, default: 0, min: 0 },
        generalTotal: { type: Number, default: 0, min: 0 },
        generalAvailable: { type: Number, default: 0, min: 0 }
    },
    equipmentAvailability: [equipmentAvailabilitySchema],
    dailyPatientCount: { type: Number, default: 0, min: 0 },
    averageWaitingTimeMinutes: { type: Number, default: 0, min: 0 },
    appointmentsToday: { type: Number, default: 0, min: 0 },
    pendingPayments: { type: Number, default: 0, min: 0 },
    emergencyCases: { type: Number, default: 0, min: 0 },
    scheduledOperations: { type: Number, default: 0, min: 0 },
    pendingOperations: { type: Number, default: 0, min: 0 },
    notes: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('HospitalOperationalUpdate', hospitalOperationalUpdateSchema);

