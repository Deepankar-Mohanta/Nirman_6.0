# Casha — Technical & Project Documentation

**Project Title:** Casha  
**Hackathon:** HACKNATION (2026)  
**Team:** Nexify (Silicon University, Bhubaneswar)  

---

## 1. Executive Summary
**Casha** is a unified, real-time resource redistribution platform designed to eliminate preventable waste across college campuses, institutional messes, and large-scale events. Rather than separating food donation from material reuse, Casha brings both high-volume campus waste streams into a single intelligent logistics network:
1. **Perishable Food Redistribution:** Rapid-response transfer of surplus cooked meals, packaged food, and perishables from canteens, hostels, and event caterers to nearby NGOs and shelter homes before spoilage.
2. **Non-Perishable & Event Material Reuse:** Peer-to-peer and inter-club circular reuse of leftover event materials—including stationery, flex banners, stage props, decor, packaging, and reusable campus supplies.

---

## 2. Backend & Tech Stack (Google Firebase)
Casha is powered by a serverless, event-driven **Google Firebase** architecture for zero-latency updates and rapid scalability:

* **Authentication (`Firebase Auth`):** Role-based login (Email/Password & Google Sign-In) with custom claims (`donor`, `recipient`, `campus_club`, `admin`) to enforce verified institutional and NGO access.
* **Database (`Cloud Firestore`):** Real-time NoSQL document store syncing live listings, recipient requests, and handover statuses across web/mobile clients without manual polling.
* **Geospatial Indexing (`geofire-common`):** Encodes pickup and drop-off coordinates into Geohashes inside Firestore documents to run fast radius-based proximity queries.
* **Serverless Compute (`Cloud Functions for Firebase — 2nd Gen`):** Event-driven Node.js functions triggered automatically on new Firestore listing writes (`onDocumentCreated`) to execute the matching algorithm.
* **Instant Alerts (`Firebase Cloud Messaging — FCM`):** Delivers immediate push notifications to top-matched NGOs and campus volunteers when urgent perishable food is listed.
* **Media & Hosting (`Cloud Storage` & `Firebase Hosting`):** Stores item verification photos and serves the frontend application over a global CDN.

---

## 3. System Workflow & Architecture

1. **Resource Listing (Donor Side):**
   * Verified donors (canteens, hostel messes, student clubs, event organizers) submit surplus inventory into Firestore.
   * Inputs captured: **Resource Category** (`PERISHABLE_FOOD` vs. `EVENT_MATERIAL`), **Quantity**, **GeoPoint + Geohash**, **Freshness / Expiry Timestamp**, and **Handling Notes**.
2. **Requirement Submission (Recipient Side):**
   * Verified recipients (local NGOs, community kitchens, student societies) maintain active demand documents specifying needed quantities, category preferences, and pickup radius.
3. **Event-Driven Intelligent Matching (Cloud Function Trigger):**
   * Writing a new document to `/listings` triggers a Cloud Function that queries nearby active recipients via Geohash bounds and computes a weighted priority score for each candidate.
4. **Mutual Confirmation & Handover:**
   * Top-matched recipients receive an FCM push alert. Once both parties confirm, Firestore updates the listing status to `MATCHED` and generates a 6-digit handover OTP.
5. **Impact & Sustainability Ledger:**
   * Upon OTP verification (`PICKED_UP`), a scheduled/triggered Cloud Function updates aggregated impact metrics (meals saved, waste diverted, $\text{CO}_2$ offset) for institutional dashboards.

---

## 4. Intelligent Matching Algorithm (X-Factor)

To prevent perishable food from spoiling in transit while maximizing fulfillment rates across all resource types, Casha's Cloud Function computes a **Match Priority Score (`S`)** for each eligible donor–recipient pair:

> **`S = (w₁ · P_proximity) + (w₂ · U_expiry) + (w₃ · C_capacity)`**

| Parameter | Weight (`w`) | Implementation in Firebase |
| :--- | :--- | :--- |
| **Geographical Proximity (`P_proximity`)** | High (`0.40`) | Filtered via `geofire-common` Geohash bounds and scored using Haversine distance (`geofire.distanceBetween`) between donor and recipient GeoPoints. |
| **Urgency / Expiry Window (`U_expiry`)** | Critical (`0.40`) | Computed from `expiresAt - serverTimestamp()`, exponentially prioritizing perishable food nearing its safe consumption cutoff (e.g., `< 2 hours` remaining). |
| **Resource Availability & Fit (`C_capacity`)** | Standard (`0.20`) | Compares `listing.quantity` against `recipient.requestedQuantity` to prioritize clean batch matches (e.g., 30 surplus meal packets matched to an NGO needing 25 meals). |

*Note: For **non-perishable event materials**, the urgency weight (`w₂`) dynamically adjusts toward **Category Relevance** and **Storage Window**, supporting multi-day handovers between campus events.*

## 5. Cloud Firestore Data Model (Collections)

### `/users/{uid}`
* `name`: `string` (Organization / Club / Canteen name)
* `role`: `string` (`"DONOR" | "RECIPIENT" | "HYBRID_CAMPUS_CLUB" | "ADMIN"`)
* `isVerified`: `boolean` (Verified institutional/NGO ID)
* `location`: `{ lat: number, lng: number, geohash: string }`
* `fcmToken`: `string` (For real-time push alerts)

### `/listings/{listingId}`
* `donorId`: `string` (Reference to `/users/{uid}`)
* `category`: `string` (`"PERISHABLE_FOOD" | "EVENT_MATERIAL" | "CAMPUS_SUPPLY"`)
* `title`: `string`
* `quantity`: `number` & `unit`: `string` (`"meal_packets" | "kg" | "units"`)
* `location`: `{ lat: number, lng: number, geohash: string }`
* `expiresAt`: `Timestamp`
* `status`: `string` (`"OPEN" | "MATCHED" | "PICKED_UP" | "EXPIRED"`)
* `createdAt`: `Timestamp`

### `/matches/{matchId}`
* `listingId`: `string`
* `donorId`: `string`
* `recipientId`: `string`
* `priorityScore`: `number` (`0.0` to `1.0`)
* `handoverOtp`: `string` (6-digit pickup verification code)
* `status`: `string` (`"PENDING_CONFIRMATION" | "CONFIRMED" | "COMPLETED"`)
* `completedAt`: `Timestamp | null`

---

## 6. Phased Implementation Roadmap

* **Phase 1 — Core MVP Development:**
  * Set up Firebase Auth, Firestore security rules, resource listing workflows, and the Cloud Function matching engine.
  * Deploy responsive web app on Firebase Hosting for donors and recipients.
* **Phase 2 — Campus & Local Pilot (Bhubaneswar):**
  * Test Casha across selected college canteens, student event organizers, and verified local NGOs.
  * Benchmark average match
