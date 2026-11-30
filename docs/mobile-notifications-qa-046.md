# Mobile notifications (QA-046)

The Android client uses Firebase Cloud Messaging for competition-operation push notifications. Notification records and per-device delivery rows form a transactional outbox; business mutations only write database rows and never wait for Firebase.

## Required deployment configuration

- Backend: set `FIREBASE_SERVICE_ACCOUNT_JSON` to the complete service-account JSON through the deployment secret store. Never add it to Git or a Flutter build.
- Backend worker: set a high-entropy `MOBILE_PUSH_WORKER_SECRET`. A trusted scheduler calls `POST /api/internal/mobile-notifications/deliver` with `Authorization: Bearer <secret>` at least once per minute.
- Scheduled EVENT reminder generation is separate from delivery. The same trusted scheduler should first call `POST /api/internal/mobile-notifications/generate-event-vote-reminders` with the worker bearer secret, then call the delivery endpoint. The generator only creates deduplicated outbox rows for confirmed, unvoted member participants from the scheduled start until the voting deadline; guests are excluded. Apply this timer change during a later Production deployment, not from a development checkout.
- Meetup attendance reminders: the scheduler should also call `POST /api/internal/mobile-notifications/generate-attendance-reminders` (same bearer secret) before the delivery endpoint, every few minutes is enough. For each meetup with attendance turned on that starts within the next 24 hours, it creates one `ATTENDANCE_REMINDER` per active (non-blinded) member who has not answered yet. Nothing is generated during quiet hours (22:00-09:00 KST), within the last hour before the start, after the lane draw has started, or after a TEAM/EVENT competition closed attendance. The dedupe key includes the meetup date, so a rescheduled meetup reminds again.
- Results posted: publishing an INDIVIDUAL, TEAM, or EVENT competition result adds a `COMPETITION_RESULTS_PUBLISHED` notification for every attending member inside the publishing transaction (target `COMPETITION_RESULT`, which opens the event's competition section). Reopening and re-publishing increments the publication revision, so members are told about the corrected result once.
- Android: add the real Firebase Android app configuration as `mobile/android/app/google-services.json` through the protected release pipeline, apply the Google Services Gradle plugin required by FlutterFire, and build with `--dart-define=FCM_ENABLED=true`.
- The repository intentionally contains no Firebase project identifier, API key, service-account key, or placeholder credential. Without release configuration, the app reports that Firebase configuration is required and all existing app features remain available.

The worker atomically claims each due delivery as `PROCESSING` before contacting FCM, so overlapping worker runs do not send the same row twice. A five-minute claim lease allows a later run to recover work after a crashed worker. Transient failures use bounded exponential delay. Invalid or unregistered FCM tokens disable only the affected device. Notification bodies, routing context, and safe provider error codes are stored; provider responses and credentials are not stored.

## API

- `POST /api/mobile/v1/push/devices`: register or refresh the current user's Android token.
- `DELETE /api/mobile/v1/push/devices`: revoke the current user's token before logout.
- `GET /api/mobile/v1/notifications`: list only the current user's notifications.
- `POST /api/mobile/v1/notifications/{id}/read`: mark only the current user's notification as read.

FCM payload navigation uses `type`, `teamId`, `eventId`, and `target`. A tap while logged out is retained in memory and opened after authentication succeeds.
