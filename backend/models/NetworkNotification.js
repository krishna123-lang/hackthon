const mongoose = require('mongoose');

const recipientSchema = new mongoose.Schema({
    audience: {
        type: String,
        enum: ['network_admin', 'hospital_admin', 'sending_hospital', 'receiving_hospital', 'doctor', 'system'],
        required: true
    },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    readAt: { type: Date }
}, { _id: false });

const networkNotificationSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: ['resource_alert', 'transfer_request', 'transfer_update', 'emergency_coordination', 'daily_report', 'system'],
        required: true,
        index: true
    },
    severity: {
        type: String,
        enum: ['info', 'warning', 'critical'],
        default: 'info',
        index: true
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    transferRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'TransferRequest' },
    emergency: { type: mongoose.Schema.Types.ObjectId, ref: 'Emergency' },
    metadata: { type: mongoose.Schema.Types.Mixed },
    recipients: [recipientSchema],
    resolvedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('NetworkNotification', networkNotificationSchema);

