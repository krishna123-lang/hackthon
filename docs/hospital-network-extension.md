# Hospital Network Resource Coordination Extension

## Updated folder structure

```text
backend/
  index.js
  models/
    AgentRun.js
    Emergency.js
    Hospital.js
    HospitalOperationalUpdate.js
    NetworkNotification.js
    TransferRequest.js
    ...existing models
  routes/
    auth.js
    consultations.js
    emergency.js
    network.js
    ...existing routes
  services/
    aiMonitoringAgent.js
    emergencyCoordinationService.js
    networkAnalyticsService.js
    networkDecisionSupport.js
    networkMonitoringScheduler.js
    notificationService.js
    transferRequestService.js
    ...existing services
  utils/
    geo.js
frontend/
  src/
    components/
      network/
        NetworkAdminDashboard.jsx
        SubHospitalDashboard.jsx
      NotificationToast.jsx
    pages/
      HospitalDashboard.jsx
```

## Database schema changes

### `Hospital`
- Added network metadata: `code`, `networkName`, `hospitalType`, `parentHospital`, `adminContactName`
- Added `equipmentInventory[]`
- Added `operationalMetrics` for branch reports, reported doctor counts, wait times, load scores, emergency counts, and specialist availability
- Added `operationalStatus`

### `User`
- Added `adminType` to distinguish `network_admin` vs `hospital_admin`
- Added `assignedHospital`, `assignedHospitalName`, `networkName`

### `Doctor`
- Added `baseHospital`, `baseHospitalName`
- Added `onCall`, `networkStatus`, `temporaryAssignment`

### `Emergency`
- Added `coordination` block for strategy, required specialty/equipment, support hospital, transfer request, and ETA details

### New collections
- `HospitalOperationalUpdate`: branch daily reports
- `TransferRequest`: AI/manual transfer recommendations and admin approvals
- `NetworkNotification`: network alerts and real-time dashboard notifications
- `AgentRun`: monitoring agent execution log

## New backend modules

### `routes/network.js`
- Network dashboard API
- Branch dashboard API
- Branch daily update submission
- Manual AI agent trigger
- Transfer review workflow

### `services/networkAnalyticsService.js`
- Aggregates hospitals, doctors, emergencies, bookings, transfers, and reports
- Produces network-level and branch-level dashboard payloads

### `services/aiMonitoringAgent.js`
- Runs periodic imbalance detection
- Scores hospital load
- Generates alerts and transfer recommendations

### `services/transferRequestService.js`
- Deduplicates AI transfer recommendations
- Applies approved transfer effects to doctor/equipment/bed state
- Emits notifications and socket events

### `services/emergencyCoordinationService.js`
- Chooses hospital treatment strategy for emergencies
- Detects when to transfer a specialist vs redirect a patient
- Creates transfer requests linked to emergencies

### `services/networkMonitoringScheduler.js`
- Runs the AI monitoring cycle on an interval for demo mode

## Frontend changes

### Main admin dashboard
- Network-wide overview
- Hospital load charts
- Pending AI transfer approvals with approve/reject/modify actions
- Resource alerts and branch reports

### Sub hospital dashboard
- Daily operational update form
- Specialist and equipment availability updates
- Local transfer activity and notifications
- Link to existing appointment/payment workflow

## Demo flow supported

1. Branch admin updates local resources.
2. AI monitoring agent detects imbalance and creates transfer requests.
3. Main admin approves, rejects, or modifies transfer requests.
4. Network notifications push to all dashboards in real time.
5. Emergency trigger now uses network-aware coordination for specialist transfer or patient redirect.
