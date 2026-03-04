# Architecture Review Answers

## Question A — Firestore at Scale
To reduce Firestore read operations in a high-traffic Staff ERP portal, I would implement the following three strategies:

1. **Cursor-based Pagination with Manual Refresh**: Switch from a global `onSnapshot` listener on the entire `patients` collection to a paginated `getDocs` approach using `limit()` and `startAfter()`. 
   - **Trade-offs**: This significantly reduces the initial data payload and prevents re-renders (and re-reads) for off-screen data. However, the staff lose "live" updates for patients outside the current view and must manually refresh or rely on a "New Data Available" toast.

2. **Server-side Aggregation (Counters)**: Implement a Cloud Function that maintains an `aggregation` document (e.g., `/stats/patients`) containing totals and filtered counts (e.g., `inquiryCount`, `qualifiedCount`). The list view can fetch this single document to show status badges without querying the underlying patient records.
   - **Trade-offs**: Reduces total reads from O(N) to O(1) for high-level overview. The downside is increased write complexity and potential eventual consistency (counts might be slightly out of sync for a few seconds).

3. **Query Result Caching with IndexedDB**: Enable Firestore's persistence layer (`enableIndexedDbPersistence`). This allows the SDK to serve data from the local cache rather than fetching from the network if the data hasn't changed.
   - **Trade-offs**: Drastically reduces network reads for frequently accessed data. However, it increases local storage usage on the staff's browser and requires careful handling if multiple staff members are editing the same record simultaneously (though Firestore handles conflict resolution well).

## Question B — Security Rules vs. Cloud Functions
I **partially disagree** with the proposal to move all data access to Cloud Functions while keeping rules permissive.

**Evaluation**:
- **Security High-Risk**: Rules are the only layer between your data and the public internet. If a Cloud Function has a minor logic bug (e.g., missing an auth check) or if an attacker finds a way to use the client SDK with the permissive rules, the entire database is exposed. "Permissive rules" are a massive security debt.
- **Performance**: Cloud Functions introduce network latency and "cold start" penalties. Querying Firestore directly via the Client SDK is significantly faster and allows for built-in offline support and real-time syncing.
- **Maintenance**: Building a custom API for every CRUD operation (Create, Read, Update, Delete) creates a heavy maintenance burden and negates the primary benefit of using a Backend-as-a-Service like Firebase.

**Recommendation**:
For this platform, I recommend an **Access Matrix approach** using strict Security Rules for 90% of standard operations. This provides the best performance and security. I would use Cloud Functions exclusively for the 10% of "high-privileged" logic (e.g., stage transitions, AI extraction, payment processing) where the Admin SDK is required to maintain system integrity.

## Question C — Real-time Messaging Design
Implementing a real-time unread badge across multiple patient sub-collections is inefficient due to Firestore's shallow query limitation.

**Proposed Design: The "Inbox Mirror" Pattern**
I would implement a top-level `/globalInbox` collection. Whenever a message is created in `/patients/{id}/messages`, a Cloud Function clones a "pointer" or "summary" of that message into the `/globalInbox` with a `caseManagerId` field.

**Firestore Query Pattern**:
- **Global Badge**: `db.collection('globalInbox').where('caseManagerId', '==', cmId).where('read', '==', false)` (Listen to the size of this snapshot).
- **Inbox Feed**: `db.collection('globalInbox').where('caseManagerId', '==', cmId).orderBy('createdAt', 'desc').limit(50)`.

**Limitations**:
1. **Data Duplication**: You are paying for an extra write every time a message is sent. However, for an ERP where staff efficiency is paramount, this is a valid trade-off.
2. **Synchronization**: If a message is deleted or updated in the patient sub-collection, the Cloud Function must also update the global inbox to prevent orphans or stale notifications.
3. **Write Throughput**: If thousands of messages are sent simultaneously, this could hit Firestore's write limits, but for 500 active patients, this will be well within limits.
