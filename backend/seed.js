const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Hospital = require('./models/Hospital');
const Doctor = require('./models/Doctor');
const Ambulance = require('./models/Ambulance');
const User = require('./models/User');
const DoctorAvailability = require('./models/DoctorAvailability');
const Emergency = require('./models/Emergency');
const TransferRequest = require('./models/TransferRequest');
const NetworkNotification = require('./models/NetworkNotification');
const AgentRun = require('./models/AgentRun');
const HospitalOperationalUpdate = require('./models/HospitalOperationalUpdate');

const connectDB = require('./config/db');

const hospitals = [
    {
        code: 'RHN-CENTRAL',
        name: 'AIIMS Rural Command Hospital',
        networkName: 'Rural Care Alliance',
        hospitalType: 'main',
        address: 'Bibinagar, Yadadri Bhuvanagiri, Telangana',
        location: { lat: 17.4975, lng: 78.8175 },
        phone: '+91-9876543210',
        adminContactName: 'Central Admin',
        icuBedsTotal: 18, icuBedsAvailable: 9,
        emergencyBedsTotal: 32, emergencyBedsAvailable: 20,
        generalBedsTotal: 120, generalBedsAvailable: 70,
        ambulancesTotal: 8, ambulancesAvailable: 5,
        specialists: ['Cardiology', 'Neurology', 'Emergency Medicine', 'General Surgery'],
        servicesProvided: ['Cardiac Stabilization', 'Stroke Care', 'Emergency Coordination'],
        equipmentInventory: [
            { name: 'ECG Machine', category: 'cardiac', total: 3, available: 2, status: 'operational' },
            { name: 'Defibrillator', category: 'cardiac', total: 2, available: 2, status: 'operational' },
            { name: 'CT Scanner', category: 'diagnostic', total: 1, available: 1, status: 'operational' },
            { name: 'Ventilator', category: 'critical_care', total: 4, available: 2, status: 'operational' }
        ],
        operationalMetrics: {
            dailyPatientCount: 88,
            averageWaitingTimeMinutes: 24,
            emergencyCases: 3,
            scheduledOperations: 5,
            pendingOperations: 1,
            appointmentsToday: 20,
            pendingPayments: 3,
            reportedTotalDoctors: 8,
            reportedAvailableDoctors: 5,
            specialistAvailability: [
                { specialization: 'Cardiology', total: 2, available: 1, onCall: 1 },
                { specialization: 'Neurology', total: 1, available: 1, onCall: 1 },
                { specialization: 'Emergency Medicine', total: 2, available: 1, onCall: 2 }
            ]
        },
        rating: 4.7
    },
    {
        code: 'RHN-GANDHI',
        name: 'Gandhi Community Hospital',
        networkName: 'Rural Care Alliance',
        hospitalType: 'sub',
        address: 'Secunderabad, Telangana',
        location: { lat: 17.4399, lng: 78.4983 },
        phone: '+91-9876543211',
        adminContactName: 'Branch Lead Gandhi',
        icuBedsTotal: 10, icuBedsAvailable: 1,
        emergencyBedsTotal: 20, emergencyBedsAvailable: 2,
        generalBedsTotal: 80, generalBedsAvailable: 20,
        ambulancesTotal: 5, ambulancesAvailable: 2,
        specialists: ['General Medicine', 'Pulmonology', 'Orthopedics'],
        servicesProvided: ['Emergency Intake', 'General OPD', 'Respiratory Care'],
        equipmentInventory: [
            { name: 'ECG Machine', category: 'cardiac', total: 1, available: 0, status: 'limited' },
            { name: 'Ventilator', category: 'critical_care', total: 2, available: 0, status: 'maintenance' },
            { name: 'Oxygen Support', category: 'respiratory', total: 4, available: 2, status: 'operational' }
        ],
        operationalMetrics: {
            dailyPatientCount: 128,
            averageWaitingTimeMinutes: 78,
            emergencyCases: 7,
            scheduledOperations: 6,
            pendingOperations: 3,
            appointmentsToday: 28,
            pendingPayments: 9,
            reportedTotalDoctors: 6,
            reportedAvailableDoctors: 2,
            specialistAvailability: [
                { specialization: 'General Medicine', total: 2, available: 1, onCall: 1 },
                { specialization: 'Pulmonology', total: 1, available: 0, onCall: 0 },
                { specialization: 'Cardiology', total: 1, available: 0, onCall: 0 }
            ]
        },
        rating: 4.1
    },
    {
        code: 'RHN-NIZAM',
        name: 'Nizam Rural Medical Center',
        networkName: 'Rural Care Alliance',
        hospitalType: 'sub',
        address: 'Medchal, Telangana',
        location: { lat: 17.6300, lng: 78.4800 },
        phone: '+91-9876543212',
        adminContactName: 'Branch Lead Nizam',
        icuBedsTotal: 8, icuBedsAvailable: 4,
        emergencyBedsTotal: 15, emergencyBedsAvailable: 8,
        generalBedsTotal: 60, generalBedsAvailable: 32,
        ambulancesTotal: 4, ambulancesAvailable: 3,
        specialists: ['Emergency Medicine', 'General Medicine', 'Dermatology'],
        servicesProvided: ['General Emergency', 'Rural Medicine', 'Day Care'],
        equipmentInventory: [
            { name: 'Emergency Monitor', category: 'general', total: 3, available: 2, status: 'operational' },
            { name: 'X-Ray Unit', category: 'diagnostic', total: 1, available: 1, status: 'operational' },
            { name: 'Ventilator', category: 'critical_care', total: 2, available: 1, status: 'operational' }
        ],
        operationalMetrics: {
            dailyPatientCount: 72,
            averageWaitingTimeMinutes: 34,
            emergencyCases: 2,
            scheduledOperations: 2,
            pendingOperations: 1,
            appointmentsToday: 14,
            pendingPayments: 2,
            reportedTotalDoctors: 5,
            reportedAvailableDoctors: 3,
            specialistAvailability: [
                { specialization: 'Emergency Medicine', total: 1, available: 1, onCall: 1 },
                { specialization: 'General Medicine', total: 2, available: 1, onCall: 1 }
            ]
        },
        rating: 4.0
    },
    {
        code: 'RHN-OSMANIA',
        name: 'Osmania District Hospital',
        networkName: 'Rural Care Alliance',
        hospitalType: 'sub',
        address: 'Koti, Hyderabad, Telangana',
        location: { lat: 17.3750, lng: 78.4800 },
        phone: '+91-9876543213',
        adminContactName: 'Branch Lead Osmania',
        icuBedsTotal: 20, icuBedsAvailable: 12,
        emergencyBedsTotal: 40, emergencyBedsAvailable: 28,
        generalBedsTotal: 150, generalBedsAvailable: 98,
        ambulancesTotal: 10, ambulancesAvailable: 7,
        specialists: ['Cardiology', 'Neurology', 'General Surgery', 'Pulmonology'],
        servicesProvided: ['Referral ICU', 'Cardiac Response', 'Specialist Hub'],
        equipmentInventory: [
            { name: 'ECG Machine', category: 'cardiac', total: 4, available: 3, status: 'operational' },
            { name: 'Defibrillator', category: 'cardiac', total: 3, available: 2, status: 'operational' },
            { name: 'CT Scanner', category: 'diagnostic', total: 1, available: 1, status: 'operational' },
            { name: 'Ventilator', category: 'critical_care', total: 5, available: 3, status: 'operational' }
        ],
        operationalMetrics: {
            dailyPatientCount: 86,
            averageWaitingTimeMinutes: 22,
            emergencyCases: 2,
            scheduledOperations: 4,
            pendingOperations: 1,
            appointmentsToday: 18,
            pendingPayments: 2,
            reportedTotalDoctors: 9,
            reportedAvailableDoctors: 6,
            specialistAvailability: [
                { specialization: 'Cardiology', total: 2, available: 1, onCall: 1 },
                { specialization: 'Neurology', total: 2, available: 1, onCall: 1 },
                { specialization: 'General Surgery', total: 2, available: 1, onCall: 1 }
            ]
        },
        rating: 4.6
    },
    {
        code: 'RHN-MAHAVIR',
        name: 'Mahavir Primary Health Center',
        networkName: 'Rural Care Alliance',
        hospitalType: 'sub',
        address: 'Shamshabad, Telangana',
        location: { lat: 17.2543, lng: 78.4265 },
        phone: '+91-9876543214',
        adminContactName: 'Branch Lead Mahavir',
        icuBedsTotal: 5, icuBedsAvailable: 0,
        emergencyBedsTotal: 10, emergencyBedsAvailable: 1,
        generalBedsTotal: 40, generalBedsAvailable: 18,
        ambulancesTotal: 3, ambulancesAvailable: 1,
        specialists: ['General Medicine', 'Emergency Medicine', 'Pediatrics'],
        servicesProvided: ['Primary Triage', 'Emergency Stabilization', 'Maternal Health'],
        equipmentInventory: [
            { name: 'Emergency Monitor', category: 'general', total: 2, available: 1, status: 'operational' },
            { name: 'Oxygen Support', category: 'respiratory', total: 2, available: 0, status: 'limited' }
        ],
        operationalMetrics: {
            dailyPatientCount: 94,
            averageWaitingTimeMinutes: 65,
            emergencyCases: 5,
            scheduledOperations: 1,
            pendingOperations: 1,
            appointmentsToday: 12,
            pendingPayments: 4,
            reportedTotalDoctors: 4,
            reportedAvailableDoctors: 1,
            specialistAvailability: [
                { specialization: 'General Medicine', total: 1, available: 1, onCall: 1 },
                { specialization: 'Emergency Medicine', total: 1, available: 0, onCall: 0 }
            ]
        },
        rating: 3.9
    }
];

const doctorBlueprints = [
    { hospitalCode: 'RHN-CENTRAL', name: 'Dr. Priya Sharma', specialization: 'Cardiology', available: true, currentPatients: 1, maxPatients: 5, phone: '+91-9876501001', experience: 12, consultationFee: 700 },
    { hospitalCode: 'RHN-CENTRAL', name: 'Dr. Rajesh Kumar', specialization: 'Neurology', available: true, currentPatients: 1, maxPatients: 4, phone: '+91-9876501002', experience: 15, consultationFee: 800 },
    { hospitalCode: 'RHN-CENTRAL', name: 'Dr. Anita Desai', specialization: 'Emergency Medicine', available: true, currentPatients: 2, maxPatients: 6, phone: '+91-9876501003', experience: 8, consultationFee: 500 },
    { hospitalCode: 'RHN-GANDHI', name: 'Dr. Vikram Singh', specialization: 'General Medicine', available: true, currentPatients: 4, maxPatients: 5, phone: '+91-9876502001', experience: 7, consultationFee: 450 },
    { hospitalCode: 'RHN-GANDHI', name: 'Dr. Meera Reddy', specialization: 'Pulmonology', available: false, currentPatients: 5, maxPatients: 5, phone: '+91-9876502002', experience: 10, consultationFee: 650 },
    { hospitalCode: 'RHN-GANDHI', name: 'Dr. Kavitha Nair', specialization: 'Orthopedics', available: true, currentPatients: 3, maxPatients: 5, phone: '+91-9876502003', experience: 9, consultationFee: 550 },
    { hospitalCode: 'RHN-NIZAM', name: 'Dr. Sunil Verma', specialization: 'Emergency Medicine', available: true, currentPatients: 1, maxPatients: 5, phone: '+91-9876503001', experience: 6, consultationFee: 450 },
    { hospitalCode: 'RHN-NIZAM', name: 'Dr. Sita Krishnan', specialization: 'General Medicine', available: true, currentPatients: 2, maxPatients: 5, phone: '+91-9876503002', experience: 16, consultationFee: 500 },
    { hospitalCode: 'RHN-NIZAM', name: 'Dr. Pooja Gupta', specialization: 'Dermatology', available: true, currentPatients: 1, maxPatients: 4, phone: '+91-9876503003', experience: 5, consultationFee: 400 },
    { hospitalCode: 'RHN-OSMANIA', name: 'Dr. Lakshmi Menon', specialization: 'Cardiology', available: true, currentPatients: 1, maxPatients: 5, phone: '+91-9876504001', experience: 18, consultationFee: 900 },
    { hospitalCode: 'RHN-OSMANIA', name: 'Dr. Arun Joshi', specialization: 'Neurology', available: true, currentPatients: 1, maxPatients: 4, phone: '+91-9876504002', experience: 13, consultationFee: 850 },
    { hospitalCode: 'RHN-OSMANIA', name: 'Dr. Suresh Patel', specialization: 'General Surgery', available: true, currentPatients: 2, maxPatients: 5, phone: '+91-9876504003', experience: 20, consultationFee: 750 },
    { hospitalCode: 'RHN-MAHAVIR', name: 'Dr. Arjun Rao', specialization: 'Pediatrics', available: true, currentPatients: 2, maxPatients: 5, phone: '+91-9876505001', experience: 11, consultationFee: 500 },
    { hospitalCode: 'RHN-MAHAVIR', name: 'Dr. Rahul Mishra', specialization: 'Emergency Medicine', available: false, currentPatients: 5, maxPatients: 5, phone: '+91-9876505002', experience: 8, consultationFee: 600 },
    { hospitalCode: 'RHN-MAHAVIR', name: 'Dr. Deepa Iyer', specialization: 'General Medicine', available: true, currentPatients: 4, maxPatients: 5, phone: '+91-9876505003', experience: 14, consultationFee: 550 }
];

const seedDB = async () => {
    try {
        await connectDB();

        await Promise.all([
            Hospital.deleteMany({}),
            Doctor.deleteMany({}),
            Ambulance.deleteMany({}),
            User.deleteMany({}),
            DoctorAvailability.deleteMany({}),
            Emergency.deleteMany({}),
            TransferRequest.deleteMany({}),
            NetworkNotification.deleteMany({}),
            AgentRun.deleteMany({}),
            HospitalOperationalUpdate.deleteMany({})
        ]);

        console.log('Cleared existing data');

        const createdHospitals = await Hospital.insertMany(hospitals);
        const hospitalMap = new Map(createdHospitals.map((hospital) => [hospital.code, hospital]));
        console.log(`Created ${createdHospitals.length} hospitals`);

        const doctorsToCreate = doctorBlueprints.map((doctor) => {
            const hospital = hospitalMap.get(doctor.hospitalCode);
            return {
                name: doctor.name,
                hospital: hospital._id,
                hospitalName: hospital.name,
                baseHospital: hospital._id,
                baseHospitalName: hospital.name,
                specialization: doctor.specialization,
                available: doctor.available,
                onCall: doctor.available,
                currentPatients: doctor.currentPatients,
                maxPatients: doctor.maxPatients,
                phone: doctor.phone,
                experience: doctor.experience,
                consultationFee: doctor.consultationFee,
                bio: `${doctor.name} supports network consultations for ${hospital.name}.`,
                languages: ['English', 'Hindi', 'Telugu'],
                rating: 4.4
            };
        });
        const createdDoctors = await Doctor.insertMany(doctorsToCreate);
        console.log(`Created ${createdDoctors.length} doctors`);

        const ambulancesToCreate = createdHospitals.flatMap((hospital, index) => ([
            {
                hospital: hospital._id,
                hospitalName: hospital.name,
                vehicleNumber: `TS-${String(10 + index).padStart(2, '0')}-AB-${String(2000 + index * 2)}`,
                status: 'available',
                currentLocation: { lat: hospital.location.lat, lng: hospital.location.lng },
                driverName: `Driver ${index * 2 + 1}`,
                driverPhone: `+91-987660${String(1000 + index * 2).padStart(4, '0')}`,
                type: 'ALS'
            },
            {
                hospital: hospital._id,
                hospitalName: hospital.name,
                vehicleNumber: `TS-${String(10 + index).padStart(2, '0')}-AB-${String(2001 + index * 2)}`,
                status: index === 1 ? 'maintenance' : 'available',
                currentLocation: { lat: hospital.location.lat, lng: hospital.location.lng },
                driverName: `Driver ${index * 2 + 2}`,
                driverPhone: `+91-987660${String(1001 + index * 2).padStart(4, '0')}`,
                type: 'BLS'
            }
        ]));
        const createdAmbulances = await Ambulance.insertMany(ambulancesToCreate);
        console.log(`Created ${createdAmbulances.length} ambulances`);

        const salt = await bcrypt.genSalt(10);
        const gandhiHospital = hospitalMap.get('RHN-GANDHI');
        const demoUsers = [
            {
                name: 'Demo Patient',
                email: 'patient@demo.com',
                password: await bcrypt.hash('password123', salt),
                role: 'patient',
                patientId: 'RHN-PT-24-100001',
                phone: '+91-9999900001',
                networkName: 'Rural Care Alliance',
                location: { lat: 17.3850, lng: 78.4867 }
            },
            {
                name: 'Dr. Priya Sharma',
                email: 'doctor@demo.com',
                password: await bcrypt.hash('password123', salt),
                role: 'doctor',
                phone: '+91-9999900002',
                networkName: 'Rural Care Alliance',
                location: { lat: 17.4399, lng: 78.4983 }
            },
            {
                name: 'Central Network Admin',
                email: 'admin@demo.com',
                password: await bcrypt.hash('password123', salt),
                role: 'admin',
                adminType: 'network_admin',
                networkName: 'Rural Care Alliance',
                phone: '+91-9999900003',
                location: { lat: 17.3750, lng: 78.4800 }
            },
            {
                name: 'Gandhi Branch Admin',
                email: 'branch@demo.com',
                password: await bcrypt.hash('password123', salt),
                role: 'admin',
                adminType: 'hospital_admin',
                assignedHospital: gandhiHospital._id,
                assignedHospitalName: gandhiHospital.name,
                networkName: 'Rural Care Alliance',
                phone: '+91-9999900004',
                location: gandhiHospital.location
            }
        ];
        const createdUsers = await User.insertMany(demoUsers);
        console.log(`Created ${createdUsers.length} demo users`);

        const demoDoctorUser = createdUsers.find((user) => user.role === 'doctor');
        const seededDoctor = await Doctor.findOne({ name: demoDoctorUser.name });
        if (seededDoctor) {
            seededDoctor.user = demoDoctorUser._id;
            await seededDoctor.save();
        }

        console.log('No pre-seeded slots - doctors will create their own availability from their dashboard.');
        console.log('Network demo data now includes live imbalance scenarios for the AI coordination agent.');

        console.log('\n--- Demo Credentials ---');
        console.log('Patient:       patient@demo.com / password123');
        console.log('Doctor:        doctor@demo.com / password123');
        console.log('Network Admin: admin@demo.com / password123');
        console.log('Branch Admin:  branch@demo.com / password123');
        console.log('------------------------\n');

        process.exit(0);
    } catch (error) {
        console.error('Seed error:', error);
        process.exit(1);
    }
};

seedDB();

