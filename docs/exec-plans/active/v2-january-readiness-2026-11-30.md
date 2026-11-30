# January Portal Readiness

Scope: stabilize and verify the protected synthetic portal; no public or VPS
write authorization. The readiness report owns operational findings and the
acceptance cards own the business walkthrough.

| Step | Entry / exit | Status |
| --- | --- | --- |
| 1. Establish baseline | Bind portal source, existing package and local schema; read private pilot and TLS, no changes. | Baseline and TLS expiry verified; live DB ledger needs operator. |
| 2. Verify locally | Existing launcher, five roles, synthetic PostgreSQL, access boundaries, calendar and request workflow, restart and cleanup. | PASS: 48 integrated and 157 focused checks; launcher restart and cleanup. |
| 3. Accept with Manuel and Frau Rappelt | Five cards, key business decisions and separate spoken NVDA evidence. | Cards prepared; business acceptance and speech pending. |
| 4. Clarify EDV dependencies in parallel | Named owner and date for each DNS, HTTPS, proxy, mail, support and recovery decision. | [Draft ready](../../operations/portal-v2-januar-edv-entwurf.md), not sent. |
| 5. Qualify independent recovery | Authorized protected off-VPS destination and exact restore proof including startup. | Externally blocked, no data access or transfer. |
| 6. Controlled clone | Fresh exact package and scope-bound approval; isolated clone with schema and functional checks, independent rollback. | Operational sequence exists; no execution approval. |

Evidence and gates: [January readiness](../../operations/portal-v2-january-readiness-2026-11-30.md).
