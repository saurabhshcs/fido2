# WSO2 Asgardeo — Vendor Engagement: Pricing & Capability Clarification

**Document type:** Internal reference + outbound email draft  
**Prepared by:** Engineering & Architecture  
**Date:** 2026-04-14  
**Audience:** Account Manager / Solutions Architect at WSO2  
**Context:** Existing WSO2 Asgardeo CIAM contract; evaluating scope expansion for FIDO2.1 biometric passkeys, adaptive MFA, and future advanced authentication workflows serving 10–15M European telecommunications customers

---

## Part A — Questionnaire (Internal Reference)

Use this as the master question set before and during the WSO2 call. Each question maps to a concern in the PoC design or commercial decision.

---

### A1. Current Contract & Billing Model

| # | Question | Why It Matters |
|---|---|---|
| Q1 | What is the precise definition of "active user" or "MAU" in our current billing tier? Does a user who authenticates via the Native Authentication API (no hosted UI redirect) count the same as a user who authenticates via the Asgardeo-hosted login page? | Our PoC uses the Native Authentication API exclusively. We must confirm billing is not double-counted or excluded from tier allowances. |
| Q2 | At what customer volume thresholds do tier pricing changes apply — specifically at 1M, 5M, 10M, and 15M active users? Please provide the per-unit rate and any flat-fee components at each tier. | We need to model cost at PoC scale (~5K users) vs. production scale (10–15M) and present a 3-year TCO to our CFO. |
| Q3 | Does enabling FIDO2.1 / passkey authentication attract any feature-tier uplift or add-on charge on top of the base MAU price? If so, what is the per-MAU delta? | The FIDO2 feature must be costed separately from base identity before we commit to the PoC business case. |
| Q4 | Is Adaptive Authentication (script-based conditional step-up — routing FIDO2 vs. MFA based on device enrolment) included in our current plan, or does it require a plan upgrade? | Our entire authentication decision tree depends on Asgardeo's Adaptive Auth engine. If it requires an upgrade, that is a PoC gate. |
| Q5 | Are SMS OTP and email OTP connectors (for MFA fallback) included in our current plan? If SMS OTP is consumed from a third-party gateway, who manages that relationship and at what cost model? | MFA fallback is a mandatory flow for new-device and account recovery scenarios. We need confirmation before building the MFA sequence. |

---

### A2. Native Authentication API (headless / no redirect)

| # | Question | Why It Matters |
|---|---|---|
| Q6 | Does the **Native Authentication API** (`/oauth2/authorize?response_mode=direct`) support the complete FIDO2 assertion and attestation ceremony — including WebAuthn `navigator.credentials.create()` challenge generation, credential storage, and `navigator.credentials.get()` assertion validation — without requiring any redirect to the Asgardeo-hosted login page? | Our React Native mobile app must never redirect to a browser or WebView. All FIDO2 challenges and responses must pass through the BFF via the Native Authentication API. |
| Q7 | Does the Native Authentication API support the full **Adaptive Authentication** decision routing — i.e., server-side Adaptive Auth scripts can inspect `hasFIDO2` custom user attributes and branch the login flow to either FIDO2 or MFA without any hosted UI involvement? | The smart login decision tree in our PoC routes entirely server-side. We must confirm the Adaptive Auth engine fires even in `response_mode=direct` mode. |
| Q8 | What is the SLA on the Native Authentication API endpoint (`/oauth2/authorize`) at the Asgardeo SaaS tier we are on? Is there a separate SLA for `response_mode=direct` vs. standard redirect flows? | A production system serving telecom customers requires 99.9%+ availability on the authentication path. We need the SLA documented for our architecture sign-off. |
| Q9 | Is the FIDO2 Metadata Service (FIDO MDS v3 / FIDO Alliance attestation validation) integrated into Asgardeo's FIDO2 credential verification, or must we supply our own attestation trust anchors? | We require attestation validation to confirm authentic platform authenticators (Touch ID, Face ID, Android Biometric). The answer determines our security review scope. |

---

### A3. FIDO2.1 Capability Scope

| # | Question | Why It Matters |
|---|---|---|
| Q10 | Does Asgardeo support `UV=required` (`userVerification: "required"`) in the FIDO2 assertion flow — meaning the platform authenticator (Face ID / fingerprint) is always enforced and a PIN-only fallback is rejected? | OWASP MASVS L2 and our security posture require biometric verification to be mandatory. PIN-only or click-through must be blocked. |
| Q11 | Does Asgardeo enforce `signCount` anti-replay validation per FIDO2 §6.1? If a cloned credential is presented with a stale or identical `signCount`, will Asgardeo reject the assertion and invalidate the credential? | Anti-replay via `signCount` is a FIDO2 security requirement. We need confirmation this is implemented, not just surfaced to the relying party. |
| Q12 | Can a single Asgardeo user account hold **multiple registered FIDO2 passkeys** (e.g., iPhone + iPad + Android)? Is there a per-user credential limit? | Multi-device passkey registration is a stated user journey in our PoC. We need the credential-per-user ceiling and the UI/API model for credential management. |
| Q13 | Is **resident credential / discoverable credential** storage (`residentKey: "required"`) supported, enabling passwordless login without a username hint? | Discoverable credentials are the UX baseline for true passwordless authentication. We need this confirmed before committing the design to the passwordless flow. |

---

### A4. Future Roadmap & Extensibility

| # | Question | Why It Matters |
|---|---|---|
| Q14 | What is the WSO2 Asgardeo product roadmap for FIDO2 passkey capabilities over the next 12–18 months? Specifically: passkey syncing across devices via iCloud Keychain / Google Password Manager, hybrid transport (CTAP2.1 QR-code flow), and cross-device authentication (CDA)? | Our telecommunications customers expect FIDO2 to evolve. We must not build on a platform that will fall behind the FIDO Alliance specification. |
| Q15 | Does Asgardeo's Adaptive Authentication engine support future extension to additional step-up flows — such as push notification approval, step-up biometric, or risk-based authentication via a fraud-scoring webhook? | We have an extensibility hook in the current design for fraud scoring. Confirming this is feasible now prevents a platform switch later. |
| Q16 | What is the migration path if we outgrow the SaaS tier and require a private-cloud or on-premise WSO2 Identity Server deployment? Is the Native Authentication API and FIDO2 feature set fully portable across deployment models? | A 15M-customer production system may require on-premise deployment for data residency and NIS2 Art. 21 compliance. We need the exit ramp defined now. |

---

### A5. Data Residency & Compliance

| # | Question | Why It Matters |
|---|---|---|
| Q17 | In which AWS / Azure / GCP regions does Asgardeo SaaS store FIDO2 credential data and user profile data? Is EU data residency (Frankfurt / Dublin) available at our current tier, or does it require a tier change? | We have GDPR Art. 44 obligations for our European telecommunications customers. All customer identity data must remain within the EU. |
| Q18 | Does WSO2 hold ISO 27001, SOC 2 Type II, or equivalent certifications for the Asgardeo SaaS platform? Can you provide current audit certificates or third-party attestation reports for our security review? | ISO27001 alignment is a stated compliance requirement in our architecture. We need documented evidence for our Head of Security sign-off. |

---

## Part B — Draft Email

**To:** `[WSO2 Account Manager / Solutions Architect name and email]`  
**CC:** `[Your Lead Architect]`, `[Your Head of Engineering]`  
**Subject:** Asgardeo — Pricing & Native API Capability Confirmation for FIDO2 Biometric PoC

---

Dear [Name],

I hope this message finds you well. We are preparing to commence a Proof of Concept for FIDO2.1 biometric passkey authentication across our European telecommunications customer base, using WSO2 Asgardeo as our CIAM/IdP. Before we finalise the business case and proceed to implementation, we require clarity on several commercial and technical points directly relevant to our existing contract and to the specific integration pattern we are using.

**Our integration pattern:** We are not using the Asgardeo-hosted login UI. Our React Native mobile application communicates exclusively via the **Native Authentication API** (`/oauth2/authorize?response_mode=direct`), routing all authentication challenges through a Node.js BFF (Backend for Frontend). We require confirmation that the full FIDO2.1 and Adaptive Authentication capability set is accessible through this headless API path.

---

### 1. Commercial Clarifications

We require written confirmation of the following before presenting the 3-year TCO to our CFO and COO:

1. The precise definition of "active user" under our current billing tier, and whether users authenticating via `response_mode=direct` are counted identically to users authenticating via the hosted UI.
2. Per-MAU pricing at customer volumes of 1M, 5M, 10M, and 15M.
3. Whether FIDO2.1 passkey authentication is included in our current plan or requires a feature-tier uplift, and the cost differential per MAU if applicable.
4. Whether Adaptive Authentication (conditional step-up scripting) and OTP connectors (email and SMS) are included in our current plan or require a plan change.

---

### 2. Native Authentication API — FIDO2 Capability Confirmation

We require confirmation that the Native Authentication API supports the following without any redirect to the Asgardeo-hosted login page:

1. Full FIDO2 attestation ceremony: WebAuthn challenge generation → credential creation response → Asgardeo-side credential storage.
2. Full FIDO2 assertion ceremony: WebAuthn challenge generation → assertion response → Asgardeo-side signature verification with `signCount` anti-replay enforcement.
3. Adaptive Authentication script execution in `response_mode=direct` — specifically, server-side scripts that inspect custom user attributes (e.g., `hasFIDO2`) and branch the authentication flow to FIDO2 or MFA without hosted UI involvement.
4. `UV=required` (`userVerification: "required"`) enforcement — with rejection of PIN-only assertions.
5. Resident credential / discoverable credential support (`residentKey: "required"`).
6. Multiple passkeys per user account, with confirmation of any per-user credential limit.
7. FIDO MDS v3 attestation validation — whether this is handled by Asgardeo internally or requires configuration of external trust anchors.

---

### 3. Data Residency & Compliance

Please confirm:

1. The AWS/Azure/GCP regions in which FIDO2 credential data and user profile data are stored at our current tier, and whether EU data residency (Frankfurt or Dublin) is available without a tier change.
2. Current ISO 27001, SOC 2 Type II, or equivalent certifications for the Asgardeo SaaS platform, with supporting audit documentation where available.

---

### 4. Roadmap Visibility

To support our 12–18 month product planning, we would welcome a brief overview of the Asgardeo FIDO2 roadmap — specifically covering passkey sync (iCloud Keychain / Google Password Manager), CTAP2.1 hybrid transport, and cross-device authentication (CDA). We would also value confirmation that Adaptive Authentication is extensible to push notification step-up and risk-based webhook integration.

---

We have attached our questionnaire (18 questions across five topic areas) for your Solutions Architect's reference. We are targeting a 2-week turnaround on written responses so that we can present the finalised business case to our leadership group by end of April 2026.

We are happy to arrange a 60-minute call with your Solutions Architect to walk through the technical questions if that is more efficient. Please let us know your availability.

Thank you for your continued support. We look forward to your response.

Kind regards,

[Your Name]  
[Your Title]  
[Your Organisation]  
[Your Direct Line]  
[Your Email]

---

## Part C — Call Agenda (if a call is arranged)

**Duration:** 60 minutes  
**Attendees (our side):** Lead Architect, Head of Engineering, Head of Security (optional)  
**Attendees (WSO2):** Account Manager + Solutions Architect

| Time | Topic | Owner |
|---|---|---|
| 0:00–0:05 | Introductions and agenda confirmation | Both |
| 0:05–0:15 | Our PoC architecture overview — Native Authentication API pattern, BFF, React Native | Us |
| 0:15–0:30 | FIDO2 capability walkthrough — Q6–Q13 from questionnaire | WSO2 SA |
| 0:30–0:40 | Commercial: billing model, tier thresholds, FIDO2 uplift, Adaptive Auth inclusion — Q1–Q5 | WSO2 AM |
| 0:40–0:50 | Data residency, ISO27001, SOC 2 — Q17–Q18 | WSO2 SA |
| 0:50–0:55 | Roadmap: CTAP2.1, passkey sync, extensibility — Q14–Q16 | WSO2 SA |
| 0:55–1:00 | Next steps: written confirmation timeline, PoC enablement support | Both |

---

## Part D — Decision Criteria

The responses to the questionnaire will inform the following decisions:

| Decision | Trigger |
|---|---|
| **Proceed with Asgardeo** | FIDO2 fully supported via Native API; EU data residency confirmed; FIDO2 not a separate add-on cost (or add-on cost is commercially justified at scale) |
| **Negotiate plan change** | FIDO2 or Adaptive Auth requires tier upgrade — renegotiate contract before PoC start |
| **Evaluate alternative IdP** | Native API does not support headless FIDO2; or EU data residency requires on-premise deployment not available at our scale; or per-MAU cost at 15M customers exceeds the £330K human build cost |
| **Escalate to Head of Security** | ISO 27001 / SOC 2 documentation not available; attestation validation not handled by Asgardeo |

---

*Document owner: Engineering & Architecture*  
*Next review: Upon receipt of WSO2 written response*
