# OpsPulse

OpsPulse helps a developer spot an unavailable HTTPS service, record when the problem was identified and see when the service recovered. It runs on one computer and stores results in MongoDB.

## Quick start

Use Node.js 24, npm and a running MongoDB server. From the repository root, build the React client and install the API dependencies.

```sh
cd frontend
npm ci
npm run build
cd ../backend
npm ci
```

For local MongoDB on its default port, run the following in backend. Shell variables take priority over a local .env file.

```sh
npm run start:local
```

Open http://127.0.0.1:5050. Rebuild the frontend after editing it. For Atlas, set MONGODB_URI in backend/.env to the driver's connection string with /opspulse before the query string, set PORT=5050 and run npm start. Use an account restricted to this database, encode password characters and allow only your current network address. Never commit .env. Database startup fails closed if the configured server is unreachable.

## One-minute demonstration

![Demo API marked Down with 92.11% uptime across 38 checks](screenshots/demo-outage.png)

The two latest simulated checks failed. The green availability line drops to zero while the simulated response time rises to 450 ms. Uptime still shows 92.11% because 35 of the 38 recorded checks succeeded.

1. Choose **Add demo monitor**. The first simulated check succeeds. Select the service name to display its chart.
2. Choose **Simulate outage**. The operational count drops and one incident opens. Use **Check now** to see a repeated failure without another incident.
3. Under **Incidents**, choose **Mark identified**. Return to **Services** and choose **Recover**. The next successful result resolves the incident automatically.
4. Inspect the recovery time and **Activity**. Reload to see the persisted history. Use search and health filters to narrow the view.
5. To monitor a real service, choose **Add service** and enter a public HTTPS endpoint you control. Changing its address resets checks and incidents. Deletion removes the entire monitor.

## Design

React and Recharts display data fetched every ten seconds from the same Express server. Zod validates inputs. Mongoose stores each monitor and its bounded history in one document. Optimistic concurrency prevents overlapping saves from silently replacing newer results. The scheduler runs once a minute while the server is running. Manual and scheduled checks share the same incident logic.

| Method | Route | Purpose |
| --- | --- | --- |
| GET / POST | /api/services | List monitors or add a name and URL |
| PUT / DELETE | /api/services/:id | Replace configuration or remove a monitor |
| POST | /api/services/:id/check | Check immediately |
| POST | /api/services/:id/identify | Mark an active incident identified |
| POST | /api/services/:id/toggle | Switch the demo between failure and recovery |

## Tests and limitations

Run **npm test** in backend with local MongoDB running. Set TEST_PORT if needed. Tests create and remove a uniquely named local test database. They cover validation, origin checks, local address rejection, duplicates, edits, repeated failures, identification, recovery, uptime and deletion. Run **npm run lint** and **npm run build** in frontend.

- Uptime is the fraction of successful checks among the most recent 1,440 samples, including manual checks. It is not time-weighted. Charts show up to 60 checks. Each service keeps 100 incidents and 100 events, with 30 events returned for display.
- Checks use public IPv4 HTTPS on port 443. Responses from 200 to 399 count as available. Redirects are not followed. The five-second request timeout starts after DNS resolution. Demo timings are simulated.
- This is a loopback-only, single-user app without authentication. Keep it private. Checks run sequentially and a slow batch can skip a minute. Do not include secrets in service paths.
- Local MongoDB was tested. The Atlas connection failed during TLS negotiation before authentication.

## Development tools

Code0 (Frigga Labs, VS Code) assisted with review, design and testing. Codex assisted with implementation and verification. Proposals were evaluated in an isolated copy before applying changes. The following decisions can be checked with the backend tests.

| Code0 activity | Independent verification | Outcome |
| --- | --- | --- |
| Review incident handling | Code0 questioned whether an identified incident could recover. A demo outage, a second failure, identification and recovery produced one resolved record with a closing time. | Retained automatic resolution. The integration test checks the saved incident after each transition. |
| Improve validation and diagnostics | Compared the suggested hostname-only pattern with actual HTTPS URLs and the demo value. Checked that raw error details could not reach clients or logs. | Shared URL validation between the API and model, kept the demo value, and stored safe error categories. A database round trip verifies the DNS category. |
| Generate automated tests | The proposed tests lacked the test import. With a temporary import and simulated DNS, 21 of 24 passed. Two valid-document tests and the HTTP success mock failed. The logging test checked a label instead of the logged data. | Reworked the tests to await document validation, simulate the three-argument HTTPS call, and exercise the actual error middleware. The revised suite checks response and log status together. |

## Reproduce the checks

With local MongoDB running, run **npm test** from backend. The revised suite contains 29 tests. Network failures in the diagnostics suite are simulated for repeatability. The integration suite uses a separate local database. In frontend, run **npm run lint** and **npm run build**.

## How a check becomes an incident

The API accepts an endpoint, validates it and runs a check. A failed result opens an incident only if the newest incident is already closed or absent. Another failure adds a sample without opening a duplicate. Identifying the cause changes the investigation state. Only a successful check records recovery. For example, two successful checks and one failed check yield 66.67% uptime.

## Recorded API demonstration

These results came from an isolated local MongoDB run using the simulated monitor. The second failure keeps the same incident open. Identifying it does not trigger another check.

| Action | Health | Checks | Uptime | Incidents | Latest state |
| --- | --- | ---: | ---: | ---: | --- |
| Create demo | Up | 1 | 100.00% | 0 | None |
| Simulate outage | Down | 2 | 50.00% | 1 | Investigating |
| Check again | Down | 3 | 33.33% | 1 | Investigating |
| Mark identified | Down | 3 | 33.33% | 1 | Identified |
| Recover | Up | 4 | 50.00% | 1 | Resolved |
