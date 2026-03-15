const mongoose = require('mongoose');
const { runMonitoringCycle } = require('./aiMonitoringAgent');

class NetworkMonitoringScheduler {
    constructor(io, intervalMs = 120000) {
        this.io = io;
        this.intervalMs = intervalMs;
        this.timer = null;
        this.running = false;
    }

    async execute(trigger = 'scheduler') {
        if (this.running || mongoose.connection.readyState !== 1) {
            return null;
        }

        this.running = true;
        try {
            return await runMonitoringCycle({ io: this.io, trigger });
        } finally {
            this.running = false;
        }
    }

    start() {
        if (this.timer) {
            return;
        }

        setTimeout(() => {
            this.execute('scheduler').catch((error) => {
                console.error('Network monitoring startup run failed:', error.message);
            });
        }, 15000);

        this.timer = setInterval(() => {
            this.execute('scheduler').catch((error) => {
                console.error('Network monitoring cycle failed:', error.message);
            });
        }, this.intervalMs);
    }

    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}

module.exports = NetworkMonitoringScheduler;

