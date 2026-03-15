const mongoose = require('mongoose');

const reviewEntrySchema = new mongoose.Schema({
    action: { type: String, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String },
    actorRole: { type: String },
    note: { type: String },
    changes: { type: mongoose.Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now }
}, { _id: false });

const transferRequestSchema = new mongoose.Schema({
    requestType: {
        type: String,
        enum: ['doctor_transfer', 'equipment_transfer', 'bed_allocation', 'patient_redirect'],
        required: true,
        index: true
    },
    status: {
        type: String,
        enum: ['pending_admin_review', 'approved', 'rejected', 'modified', 'completed'],
        default: 'pending_admin_review',
        index: true
    },
    triggerType: {
        type: String,
        enum: ['ai_monitor', 'emergency_coordination', 'manual'],
        default: 'ai_monitor',
        index: true
    },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        default: 'medium',
        index: true
    },
    fromHospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    fromHospitalName: { type: String },
    toHospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    toHospitalName: { type: String },
    resourceType: {
        type: String,
        enum: ['doctor', 'specialist', 'equipment', 'icu_bed', 'general_bed', 'patient'],
        required: true
    },
    resourceName: { type: String },
    quantity: { type: Number, default: 1, min: 1 },
    resourceDetails: { type: mongoose.Schema.Types.Mixed },
    aiReasoning: { type: String },
    expectedImpact: { type: String },
    shortageSummary: [{ type: String }],
    recommendedWindowMinutes: { type: Number, default: 30 },
    patientEtaMinutes: { type: Number },
    doctorEtaMinutes: { type: Number },
    relatedDoctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor' },
    relatedEmergency: { type: mongoose.Schema.Types.ObjectId, ref: 'Emergency' },
    relatedPatientName: { type: String },
    requestedByAgent: { type: Boolean, default: true },
    reviewNotes: { type: String },
    modifiedPlan: { type: mongoose.Schema.Types.Mixed },
    requestedAt: { type: Date, default: Date.now },
    reviewedAt: { type: Date },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lastNotifiedAt: { type: Date },
    reviewHistory: [reviewEntrySchema]
}, { timestamps: true });

transferRequestSchema.index({
    status: 1,
    requestType: 1,
    fromHospital: 1,
    toHospital: 1,
    resourceName: 1
});

module.exports = mongoose.model('TransferRequest', transferRequestSchema);

