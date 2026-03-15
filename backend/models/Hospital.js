const mongoose = require('mongoose');

const specialistAvailabilitySchema = new mongoose.Schema({
    specialization: { type: String, required: true },
    total: { type: Number, default: 0, min: 0 },
    available: { type: Number, default: 0, min: 0 },
    onCall: { type: Number, default: 0, min: 0 }
}, { _id: false });

const equipmentSchema = new mongoose.Schema({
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

const operationalMetricsSchema = new mongoose.Schema({
    dailyPatientCount: { type: Number, default: 0, min: 0 },
    averageWaitingTimeMinutes: { type: Number, default: 15, min: 0 },
    emergencyCases: { type: Number, default: 0, min: 0 },
    scheduledOperations: { type: Number, default: 0, min: 0 },
    pendingOperations: { type: Number, default: 0, min: 0 },
    appointmentsToday: { type: Number, default: 0, min: 0 },
    pendingPayments: { type: Number, default: 0, min: 0 },
    reportedTotalDoctors: { type: Number, default: 0, min: 0 },
    reportedAvailableDoctors: { type: Number, default: 0, min: 0 },
    currentLoadScore: { type: Number, default: 0, min: 0 },
    predictedLoadScore: { type: Number, default: 0, min: 0 },
    lastReportAt: { type: Date },
    lastAgentAnalysisAt: { type: Date },
    specialistAvailability: [specialistAvailabilitySchema]
}, { _id: false });

const hospitalSchema = new mongoose.Schema({
    name: { type: String, required: true },
    code: { type: String, index: true },
    networkName: { type: String, default: 'Rural Care Alliance' },
    hospitalType: {
        type: String,
        enum: ['main', 'sub'],
        default: 'sub',
        index: true
    },
    parentHospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    address: { type: String },
    location: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true }
    },
    phone: { type: String },
    adminContactName: { type: String },
    icuBedsTotal: { type: Number, default: 10 },
    icuBedsAvailable: { type: Number, default: 10 },
    emergencyBedsTotal: { type: Number, default: 20 },
    emergencyBedsAvailable: { type: Number, default: 20 },
    generalBedsTotal: { type: Number, default: 50 },
    generalBedsAvailable: { type: Number, default: 50 },
    ambulancesTotal: { type: Number, default: 5 },
    ambulancesAvailable: { type: Number, default: 5 },
    specialists: [{ type: String }],
    servicesProvided: [{ type: String }],
    equipmentInventory: [equipmentSchema],
    operationalMetrics: { type: operationalMetricsSchema, default: () => ({}) },
    operationalStatus: {
        type: String,
        enum: ['normal', 'watch', 'critical'],
        default: 'normal'
    },
    contactEmail: { type: String },
    rating: { type: Number, default: 4.0 }
}, { timestamps: true });

hospitalSchema.index({ networkName: 1, hospitalType: 1 });

module.exports = mongoose.model('Hospital', hospitalSchema);


