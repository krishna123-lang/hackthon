const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const ConsultationBooking = require('../models/ConsultationBooking');
const Diagnosis = require('../models/Diagnosis');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

const bookingPopulate = [
    { path: 'doctor', select: 'name specialization hospitalName' },
    { path: 'hospital', select: 'name address phone' }
];

async function resolvePatient(patientKey) {
    const trimmed = String(patientKey || '').trim();
    if (!trimmed) return null;

    let patient = await User.findOne({ patientId: trimmed }).select('-password');
    if (!patient && mongoose.isValidObjectId(trimmed)) {
        patient = await User.findById(trimmed).select('-password');
    }
    return patient;
}

async function enforceHospitalScope(user, patientId) {
    if (user?.role === 'doctor') {
        const doctor = await Doctor.findOne({ user: user.id });
        if (doctor?.hospital) {
            const hasBooking = await ConsultationBooking.findOne({
                patient: patientId,
                hospital: doctor.hospital
            }).select('_id');
            if (!hasBooking) {
                return 'This patient has no visits at your hospital.';
            }
        }
    }

    if (user?.role === 'admin' && user.adminType === 'hospital_admin' && user.assignedHospital) {
        const hasBooking = await ConsultationBooking.findOne({
            patient: patientId,
            hospital: user.assignedHospital
        }).select('_id');
        if (!hasBooking) {
            return 'This patient has no visits at your hospital.';
        }
    }

    return null;
}

router.get('/lookup', protect, authorize('doctor', 'admin'), async (req, res) => {
    try {
        const patientKey = req.query.patientId || req.query.q;
        if (!patientKey) {
            return res.status(400).json({ message: 'Patient ID is required' });
        }

        const patient = await resolvePatient(patientKey);
        if (!patient) {
            return res.status(404).json({ message: 'Patient not found' });
        }

        const scopeError = await enforceHospitalScope(req.user, patient._id);
        if (scopeError) {
            return res.status(403).json({ message: scopeError });
        }

        const [bookings, diagnoses] = await Promise.all([
            ConsultationBooking.find({ patient: patient._id })
                .sort({ consultationDate: -1 })
                .limit(25)
                .populate(bookingPopulate)
                .lean(),
            Diagnosis.find({ patient: patient._id })
                .sort({ createdAt: -1 })
                .limit(15)
                .lean()
        ]);

        const lastVisit = bookings[0]?.consultationDate || null;
        const summary = {
            totalBookings: bookings.length,
            completedBookings: bookings.filter((item) => item.bookingStatus === 'completed').length,
            lastVisit,
            lastDiagnosis: diagnoses[0]?.prediction || null
        };

        res.json({
            patient: {
                _id: patient._id,
                patientId: patient.patientId,
                name: patient.name,
                email: patient.email,
                phone: patient.phone,
                createdAt: patient.createdAt
            },
            summary,
            bookings,
            diagnoses
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
