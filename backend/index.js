const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const AmbulanceTracker = require('./socket/ambulanceTracker');
const NetworkMonitoringScheduler = require('./services/networkMonitoringScheduler');

require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }
});

function probeExistingBackend(port) {
    return new Promise((resolve) => {
        const request = http.get({
            hostname: '127.0.0.1',
            port,
            path: '/api/health',
            timeout: 1500
        }, (response) => {
            response.resume();
            resolve(response.statusCode >= 200 && response.statusCode < 500);
        });

        request.on('timeout', () => {
            request.destroy();
            resolve(false);
        });

        request.on('error', () => {
            resolve(false);
        });
    });
}

const ambulanceTracker = new AmbulanceTracker(io);
const smsService = require('./services/smsService');
smsService.setSocketIO(io);
console.log('SMS provider status:', smsService.getProviderStatus());

app.set('io', io);
app.set('ambulanceTracker', ambulanceTracker);

app.use(cors());
app.use(express.json());

connectDB();

app.use('/api/auth', require('./routes/auth'));
app.use('/api/diagnosis', require('./routes/diagnosis'));
app.use('/api/hospitals', require('./routes/hospitals'));
app.use('/api/emergency', require('./routes/emergency'));
app.use('/api/sms', require('./routes/sms'));
app.use('/api/consultations', require('./routes/consultations'));
app.use('/api/chatbot', require('./routes/chatbot'));
app.use('/api/network', require('./routes/network'));
app.use('/api/patients', require('./routes/patients'));

app.get('/api/health', (req, res) => {
    res.json({ status: 'healthy', service: 'Rural Health Backend', timestamp: new Date().toISOString() });
});

app.get('/api/sms/recent', (req, res) => {
    res.json(smsService.getRecentMessages());
});

io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);

    socket.on('ambulance:location', (data) => {
        io.emit('ambulance:location', data);
    });

    socket.on('ambulance:eta', (data) => {
        io.emit('ambulance:eta', data);
    });

    socket.on('disconnect', () => {
        console.log(`Client disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 5000;
const networkScheduler = new NetworkMonitoringScheduler(io, Number(process.env.NETWORK_AGENT_INTERVAL_MS) || 120000);

server.on('error', async (error) => {
    if (error.code === 'EADDRINUSE') {
        const backendAlreadyRunning = await probeExistingBackend(PORT);

        if (backendAlreadyRunning) {
            console.log(`Backend is already running on port ${PORT}. Reuse the existing server or stop it before starting a new one.`);
            process.exit(0);
        }

        console.error(`Port ${PORT} is already in use. Stop the existing backend process or set PORT to a different value in backend/.env.`);
        process.exit(1);
    }

    console.error('Server startup failed:', error.message);
    process.exit(1);
});

server.listen(PORT, () => {
    networkScheduler.start();
    console.log(`Server running on port ${PORT}`);
    console.log(`REST API: http://localhost:${PORT}/api`);
    console.log(`WebSocket: ws://localhost:${PORT}`);
});

