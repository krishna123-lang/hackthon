const mongoose = require('mongoose');

const assessmentSchema = new mongoose.Schema({
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' },
    hospitalName: { type: String },
    currentLoadScore: { type: Number, default: 0 },
    predictedLoadScore: { type: Number, default: 0 },
    criticalShortages: [{ type: String }],
    surplusResources: [{ type: String }],
    recommendationCount: { type: Number, default: 0 }
}, { _id: false });

const agentRunSchema = new mongoose.Schema({
    trigger: {
        type: String,
        enum: ['scheduler', 'manual', 'emergency'],
        default: 'scheduler',
        index: true
    },
    status: {
        type: String,
        enum: ['started', 'completed', 'failed'],
        default: 'started',
        index: true
    },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date },
    summary: { type: String },
    hospitalsAnalyzed: { type: Number, default: 0 },
    recommendationsCreated: { type: Number, default: 0 },
    alertsCreated: { type: Number, default: 0 },
    errorMessage: { type: String },
    assessments: [assessmentSchema]
}, { timestamps: true });

module.exports = mongoose.model('AgentRun', agentRunSchema);

