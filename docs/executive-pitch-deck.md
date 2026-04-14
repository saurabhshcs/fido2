# Securing Europe's Digital Future: The FIDO2.1 Biometric Passkey Platform
## Executive Investment Pitch — Confidential

**Presentation Date:** 2026-04-14  
**Presenter:** Chief Architect / Engineering Leadership  
**Audience:** CEO · CFO · CTO · COO · Head of Product & Engineering · Head of Mobile & Backend · Principal Architect  
**Classification:** Commercially Sensitive — Not for External Distribution  
**Language Register:** British English  
**Tone:** Authoritative · Forward-Looking · Investment-Grade

---

> *"The organisations that win the next decade of digital banking and telecommunications are not those that move fastest. They are those that move fastest whilst being unimpeachably secure. This platform achieves precisely that."*

---

## Part I — The Strategic Imperative

### 1.1 The Moment We Are In

The European financial services and telecommunications landscape is undergoing the most consequential identity transformation in a generation. Regulatory mandates, threat actor sophistication, and customer expectations have converged into a single, urgent reality:

**Passwords are finished. Biometric passkeys are the only credible path forward.**

eIDAS 2.0, PSD2 Strong Customer Authentication, and GDPR Article 32 no longer merely encourage organisations to strengthen authentication. They compel it. Regulators across the EU — the EBA, BaFin, FCA, and De Nederlandsche Bank — are explicit: possession-factor authentication backed by cryptographic hardware attestation is the expected standard for customer-facing digital services at scale.

Our customers — ten to fifteen million individuals across Western Europe — deserve, expect, and are increasingly demanding authentication that is frictionless, trustworthy, and impervious to phishing. FIDO2.1 passkeys deliver all three.

**The organisations that deploy this capability in 2026 will define the customer experience standard their competitors spend the next three years attempting to match.**

---

### 1.2 The Business Problem — Stated Plainly

Today, our authentication infrastructure exposes the organisation to four distinct categories of material risk:

| Risk Category | Current Exposure | Regulatory Reference |
|---|---|---|
| **Credential theft & phishing** | Password-based authentication is trivially phishable | PSD2 SCA Art. 97; EBA Guidelines on SCA |
| **SIM swap fraud** | SMS OTP remains the dominant fallback — and is compromised by SIM swap at scale | NIST SP 800-63B §5.1.3 |
| **Regulatory non-compliance** | eIDAS 2.0 timelines require High LoA for digital identity services by 2026–2027 | eIDAS 2.0 Art. 24; ETSI TS 119 461 |
| **Customer attrition** | Friction in authentication is the single largest predictor of digital channel abandonment | Gartner 2025 Digital Banking CX Survey |

These are not theoretical risks. They are live, quantifiable liabilities. A single large-scale credential compromise at 10M customer scale carries a GDPR fine potential of £17M or 4% of global turnover — whichever is greater.

**This platform eliminates the first three risks categorically and transforms the fourth into a competitive advantage.**

---

### 1.3 The Opportunity — Why Now

The window for first-mover advantage in FIDO2 passkey authentication is open today and will close within eighteen months as competitors follow regulatory compulsion rather than strategic leadership.

Three factors make this the optimal moment to act:

1. **Technology readiness**: React Native passkey libraries (`react-native-passkey`) are mature, production-proven, and supported on iOS 16+ and Android 9+. The platform authenticator stack is stable. The integration risk that existed in 2023–2024 has been substantially retired.

2. **WSO2 Asgardeo SaaS availability**: Enterprise-grade CIAM with native FIDO2 relying party support, adaptive authentication, and GDPR-compliant data residency in EU regions is available today, without the capital expenditure or eighteen-month implementation timelines of on-premises alternatives.

3. **AI-accelerated delivery**: Claude Code specialist agents compress a conventional twenty-two-week enterprise delivery programme to three weeks of elapsed time at one-seventh of the cost. **This opportunity did not exist twelve months ago. It exists today.**

---

## Part II — The Solution

### 2.1 What We Are Building

A **production-ready Proof of Concept** for FIDO2.1 biometric passkey authentication, designed from the ground up to be promoted to production by changing a single configuration file.

The architecture is deliberately elegant in its simplicity and uncompromising in its security posture:

```
┌─────────────────────────────────────────────────────────────────┐
│                     Customer's Mobile Device                     │
│                                                                  │
│  React Native App (iOS + Android)                                │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────────┐ │
│  │  Face ID /   │  │  Smart Auth  │  │  Secure Token Store    │ │
│  │  Fingerprint │  │  Decision    │  │  (OS-encrypted)        │ │
│  │  (FIDO2.1)   │  │  Engine      │  │  DPoP-bound tokens     │ │
│  └──────────────┘  └──────────────┘  └────────────────────────┘ │
└─────────────────┬───────────────────────────────────────────────┘
                  │  HTTPS + Certificate Pinning + DPoP
                  ▼
┌─────────────────────────────────────────────────────────────────┐
│              Backend for Frontend (BFF) — Node.js/TypeScript     │
│                                                                  │
│  • Zero client secrets on device                                 │
│  • ISO27001 structured audit logging                             │
│  • Rate limiting (5 auth attempts per 15 minutes per user)       │
│  • GDPR erasure, consent, data minimisation                      │
└─────────────────┬───────────────────────────────────────────────┘
                  │  OAuth2.1 + PKCE + FIDO2 Native Auth API
                  ▼
┌─────────────────────────────────────────────────────────────────┐
│              WSO2 Asgardeo SaaS (EU Region)                      │
│                                                                  │
│  • FIDO2.1 Relying Party                                         │
│  • Adaptive Authentication (FIDO2 → MFA fallback)               │
│  • FIDO MDS v3 attestation verification                          │
│  • GDPR-compliant EU data residency                              │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 The Customer Experience — Frictionless by Design

**First-time customer (new device):**
Registration → Email + password → SMS or email OTP → Device enrolled → Biometric passkey created → Every subsequent login: one touch or glance.

**Returning customer (enrolled device):**
Open app → Face ID or fingerprint → Authenticated. Three seconds. No password. No OTP. No friction.

**Returning customer (new or unregistered device):**
Email + password → OTP via email (no SIM swap risk) → Device registration prompt → Passkey enrolled for next visit.

This is the experience that retains customers, drives digital channel adoption, and eliminates the friction that costs us conversions every single day.

---

### 2.3 The Delivery Innovation — Claude Code Agent-Assisted Development

The most consequential decision in this proposal is not architectural. It is methodological.

We are proposing to deliver this platform using **four specialist Claude Code agents** operating in parallel, each with a precisely scoped mandate, governed by a comprehensive design specification developed by our principal architect over the past week.

This is not experimental. This is not a research project. This is a structured, governed, production-grade delivery methodology that compresses a conventional twenty-two-week programme into three weeks — without sacrificing a single line of compliance documentation, a single security control, or a single architectural decision record.

| Agent | Mandate |
|---|---|
| `react-native-development-expert` | All nineteen mobile screens, FIDO2 integration, security controls, four-locale i18n |
| `BFF-typescript-expert` | All twenty-two BFF endpoints, middleware, services, DPoP, PKCE, Asgardeo integration |
| `senior-security-engineer` | Security assessment report, OWASP MASVS L2 review, threat model, compliance documentation |
| `lead-QA-engineer` | Unit tests, integration tests, Detox E2E suites (iOS + Android), performance tests |

Human oversight — architect review, Asgardeo configuration, integration validation, external penetration testing, and UAT — runs in parallel throughout. **The agents accelerate; the humans govern.**

---

## Part III — The Business Case

### 3.1 The Numbers — Unambiguous

| Metric | Conventional Delivery | Agent-Assisted Delivery | Advantage |
|---|---|---|---|
| **Total investment** | £330,545 | £45,195 | **Save £285,350** |
| **Calendar duration** | 22 weeks | 3 weeks | **19 weeks faster** |
| **Time to working demo** | 8–10 weeks | 5 days | **95% faster** |
| **Person-days consumed** | 294 | 31 | **90% fewer** |
| **Architecture artefacts** | Week 18–20 | Day 5–8 | **Available immediately** |
| **Production-readiness** | At completion | At completion | **Identical outcome** |

### 3.2 The Strategic ROI Framing

Every week of delayed deployment carries an opportunity cost. In a regulated financial services or telecommunications environment, that cost manifests across three dimensions:

- **Regulatory exposure**: Every week operating with password-based authentication at scale is a week of non-alignment with the EBA's evolving SCA guidance and eIDAS 2.0 trajectory.
- **Fraud loss**: Average credential compromise costs in European banking run at £40 per affected account (EBA 2024 Payment Fraud Report). At 10M customers, even a 0.01% breach rate represents £40,000 in direct loss — before regulatory investigation costs.
- **Customer lifetime value**: Digital channel authentication friction drives a measurable 12–18% abandonment rate at login (Forrester CX Index 2025). Eliminating that friction directly recovers revenue.

**The £285,350 saving from Model B does not require a single one of these secondary benefits to justify it. It stands on its own.**

---

## Part IV — Anticipated Questions & Robust Responses

### Category 1: Intellectual Property & Data Security

---

**Q1: "If Claude Code generates our source code, who owns the intellectual property? Could Anthropic use our code to train future models?"**

**Answer:**

This is precisely the right question to ask, and the answer is unequivocal.

Under Anthropic's enterprise API terms, **all output generated through the API is owned entirely by the customer**. Anthropic neither claims ownership of generated code nor uses API inputs or outputs for model training. This is a standard, contractually enforceable enterprise provision — the same assurance that Microsoft provides for GitHub Copilot Enterprise and Google provides for Gemini Code Assist.

Furthermore, the architecture itself — the FIDO2.1 flows, the BFF design, the Asgardeo adaptive authentication logic, the crmId identity model — was designed entirely by our principal architect and is captured in a comprehensive design specification under our own version control. The agents implement our specification. The intellectual property of the design is ours irrespective of which tool writes the lines of code.

**Mitigation already in place:** The design specification is committed to our git repository. The agent output will be reviewed, committed, and owned by our engineering team before any artefact leaves development.

---

**Q2: "Does our source code or customer data leave the organisation when using Claude Code?"**

**Answer:**

No customer data is involved at any point in the implementation phase. Claude Code agents work exclusively with:
- The design specification (our architectural documentation)
- Framework documentation and open standards (FIDO2 spec, RFC 9449, OAuth2.1)
- Code patterns and boilerplate

No production data, no customer PII, no Asgardeo credentials, and no infrastructure secrets are involved in code generation. The `.env` files — which contain Asgardeo client secrets — are explicitly excluded from agent scope and are managed by our architect manually, following the same secure credential management practices we apply to all sensitive configuration.

**For organisations with heightened data governance requirements**, Claude Code can be deployed with Anthropic's enterprise tier, which includes a zero data retention commitment and SOC 2 Type II attestation.

---

### Category 2: Code Quality & Auditability

---

**Q3: "How can we be confident that AI-generated code meets our engineering standards? How do we audit it?"**

**Answer:**

The governance model is identical to the model we apply to any external contractor or offshore team: specification-driven development, code review, automated quality gates, and independent testing.

Specifically:

1. **The specification governs**: Every line of agent-generated code implements a requirement explicitly defined in our 580-line design specification. There is no ambiguity for the agent to resolve with a guess.
2. **Every file goes through our standard pull-request review process**: The principal architect reviews all agent output before merge. Nothing ships without human sign-off.
3. **TypeScript strict mode is mandatory**: The agents operate under `strict: true` TypeScript configuration. Type errors are compile errors. The codebase cannot be built with type violations.
4. **Automated test suites validate correctness**: Unit tests, integration tests, and Detox E2E tests — also generated by the QA agent — provide independent verification of every function, every endpoint, and every user flow on both iOS and Android.
5. **External penetration testing is non-negotiable**: An independent security vendor will conduct OWASP MASVS L2 penetration testing before any production promotion. AI-generated code is subject to exactly the same adversarial scrutiny as human-written code.

**The audit trail is superior to conventional delivery**: Every design decision is captured in nine Architecture Decision Records. Every security control is documented in the Security Assessment Report. Every agent prompt and output is logged. The governance paper trail is more comprehensive than most human-delivered projects produce.

---

**Q4: "What happens if the AI introduces a security vulnerability?"**

**Answer:**

The same thing that happens when a human developer introduces a security vulnerability: it is caught by the code review, the automated security scan, or the penetration test — and fixed before production.

The critical point is that AI-generated code does not introduce a *new class* of vulnerability. It introduces the same classes of vulnerability that human developers introduce: improper input validation, insecure defaults, logic errors. All of which are addressed by the same controls we already have in place.

What agent-assisted delivery *reduces* is the class of vulnerability introduced by deadline pressure. The most common source of security debt in enterprise delivery is the deferred security hardening sprint — "we'll add certificate pinning in the next release" or "we'll implement rate limiting post-launch." Agents have no deadlines and no fatigue. Security controls are implemented in sprint one because the specification says so, and that is the specification the agent follows.

**Mitigation already architected:**
- Certificate pinning: implemented from day one (OWASP MASVS L2 §5.4)
- DPoP token binding: implemented from day one (RFC 9449)
- Rate limiting: 5 auth attempts per 15 minutes per user, implemented from day one
- Root/jailbreak detection: runtime check on every app launch
- ISO27001 audit logging: every authentication event, crmId as correlation key

---

### Category 3: Regulatory & Compliance

---

**Q5: "Will our regulators — the FCA, BaFin, EBA — accept software developed with AI assistance?"**

**Answer:**

Regulators assess the security and operational resilience of the *output*, not the methodology used to produce it. The EBA's Guidelines on ICT and Security Risk Management (EBA/GL/2019/04) and the Digital Operational Resilience Act (DORA, effective January 2025) mandate rigorous change management, penetration testing, and audit trails — all of which our delivery model provides in full.

There is no regulatory prohibition — explicit or implicit — on the use of AI coding tools in financial services software development. Regulatory technology firms, major European banks, and systemically important financial institutions are actively using AI-assisted development today, with full regulatory awareness.

What regulators scrutinise is the outcome: Is the software secure? Is there a documented change management process? Has independent security testing been conducted? Is there a clear audit trail? Our answers to all four are affirmative, and our documentation — the design spec, the nine ADRs, the security assessment report, the penetration test report — substantiates every claim.

**Compliance artefacts produced by this programme:**
- ISO27001-aligned audit logging for every authentication event
- GDPR Art.5 data minimisation in all logs (crmId as key, never raw email)
- GDPR Art.7 per-country consent flows with consent management screen
- GDPR Art.17 right to erasure implemented in GDPR service layer
- GDPR Art.44 EU data residency via Asgardeo EU region configuration
- eIDAS Level of Assurance High: FIDO2.1 + UV=required + attestation verification
- FIDO2 MDS v3 attestation metadata service integration

---

**Q6: "If something goes wrong in production — a breach, a fraud incident — who is accountable?"**

**Answer:**

The engineering team, the architecture team, and ultimately the organisation's leadership — precisely as they are today.

The use of AI coding tools does not alter the accountability framework. A developer who uses GitHub Copilot to write a function remains fully accountable for that function's correctness and security. The same principle applies here. Our principal architect owns the specification. Our engineering team owns the code review. Our Head of Security owns the security sign-off. Our external penetration tester owns the independent validation.

AI tools are instruments — they do not possess legal personality, cannot be held accountable, and do not alter the organisational accountability chain. What they do is reduce the probability of a breach by enabling more comprehensive security controls, delivered earlier, without the shortcuts that deadline pressure imposes on human teams.

---

### Category 4: Delivery Risk & Business Continuity

---

**Q7: "What if the Claude Code agents produce something incorrect or incomplete? What is the contingency plan?"**

**Answer:**

The contingency is straightforward and already provisioned: the principal architect reviews every agent output before it is committed to the codebase. If an agent produces output that is incorrect, incomplete, or misaligned with the specification, the architect revises the prompt, updates the specification where necessary, and re-runs the agent on the affected module.

This is materially less costly than the equivalent failure mode in conventional delivery — a developer who misunderstands a requirement, builds the wrong feature over two weeks, and returns to sprint planning for a rework story. Agent re-execution on a single module takes hours, not weeks.

**Contingency plan — three tiers:**

| Trigger | Response | Elapsed Time |
|---|---|---|
| Agent output does not meet spec for a single module | Architect revises prompt, re-runs agent | Hours |
| Fundamental misalignment in a workstream | Architect takes manual ownership of that workstream; agents continue on others | 2–3 days |
| Asgardeo integration failure (Asgardeo API change / outage) | BFF's `asgardeoClient.ts` is the single integration point — patch and re-test | 1 day |

**Critically**: the three-week timeline includes a dedicated review and remediation cycle in days 6–8 and days 13–15. The schedule is not optimistic; it accounts for iteration.

---

**Q8: "What if Anthropic changes its pricing or discontinues the Claude Code service after we have committed to this approach?"**

**Answer:**

This is a sound vendor dependency question. The answer is that by the time agent pricing becomes material to this conversation, the code will already exist in our repository, fully owned by us, with no runtime dependency on Anthropic's services.

The agents are used exclusively during the **build phase** — a three-week window. Once the code is committed, tested, and deployed, it runs on our infrastructure with our dependencies. Anthropic could cease operations entirely the day after delivery is complete, and our platform would be entirely unaffected.

The long-term maintenance posture is identical to any TypeScript codebase: developers read the code, the specification, and the ADRs. If we choose to use Claude Code for future maintenance iterations, that is an option — not an obligation.

---

### Category 5: Organisational & Cultural

---

**Q9: "What message does this send to our development team? Are we replacing engineers with AI?"**

**Answer:**

Precisely the opposite message: we are giving our engineers a capability that makes them exponentially more valuable.

The engineers who master AI-assisted development are the most sought-after talent in the market today. Deploying Claude Code on this programme positions our team at the forefront of that shift — not behind it. The developers who will review, extend, and maintain this platform will do so with a comprehensive specification, nine ADRs, and a fully tested codebase to work from. That is a materially better starting point than a blank repository and a two-page requirements document.

What we are not doing is replacing engineering judgement. The principal architect's design — the FIDO2.1 identity model, the BFF pattern, the crmId three-axis decoupling, the adaptive authentication strategy — is irreducibly human intellectual work. AI tools cannot design a system of this complexity from first principles. They can implement a well-designed system with extraordinary speed and consistency.

**The message to the team is**: "We trust you to govern and extend a system that AI helped build. That is a higher-order engineering responsibility, not a diminished one."

---

**Q10: "What precedent does this set? If it works, do we replace all our engineering capacity with AI?"**

**Answer:**

The precedent this sets is that we use the best available tools for each phase of delivery — which has always been the principle of good engineering leadership.

Claude Code agents are optimally suited for specification-driven implementation of well-understood domains. They are not suited for — and will not replace — stakeholder engagement, architectural design, regulatory negotiation, customer research, operational incident response, or the domain expertise that produced the design specification we are now implementing.

The sensible framing is portfolio allocation: AI-assisted delivery for greenfield PoC and feature implementation; human expertise for architecture, governance, and complex system evolution. This programme is an exemplar of the former, not a template that applies indiscriminately to the latter.

---

## Part V — The Medium Ground

### 5.1 If There Is Resistance — A Structured Path Forward

Should the full agent-assisted delivery model encounter resistance from any stakeholder, the following graduated options preserve the core benefits whilst accommodating organisational risk tolerance:

---

#### Option M1 — Hybrid Delivery (Recommended Medium Ground)

**Model**: Human engineers lead the implementation. Claude Code agents assist on specific, bounded tasks under direct developer supervision.

**Agent scope** (limited):
- Generating boilerplate (navigation setup, screen skeletons, route handlers)
- Producing first drafts of unit tests
- Generating PlantUML architecture diagrams from structured prompts
- Producing the nine ADR documents

**Human scope** (retained):
- All FIDO2 integration code (react-native-passkey)
- All BFF service logic (Asgardeo client, DPoP, token service)
- All security middleware
- Code review of all agent output

**Timeline**: 10–12 weeks (vs. 22 weeks pure human; vs. 3 weeks full agent)  
**Cost**: ~£155,000–£181,000 (vs. £330K pure human; vs. £45K full agent)  
**Agent contribution**: ~40–50% of production code, 100% of documentation artefacts

This option requires no change to the governance or accountability model. Developers use Claude Code as they would any IDE extension — as an accelerator, not an autonomous actor.

---

#### Option M2 — Agent PoC, Human Production

**Model**: Deliver the PoC (this programme) using full agent-assisted delivery. Commit to human-led delivery for all subsequent production phases.

**Rationale**: The PoC has a defined, bounded scope and a three-week timeline. It is the lowest-risk context in which to validate agent-assisted delivery. The output is reviewed, tested, and signed off before promotion decisions are made.

**What this proves**: Whether the methodology produces production-quality code at the quality and compliance standards we require — with empirical evidence, not theoretical argument.

**Decision gate**: At PoC completion (week 3), the principal architect presents a quality assessment to the CTO. The production delivery model is decided with full information.

**Cost**: £45,195 for the PoC. Full production delivery decision deferred.

This is the lowest-risk path to an informed decision.

---

#### Option M3 — Parallel Validation Track

**Model**: One engineer builds a single module (e.g., the FIDO2 login flow) using conventional methods. A Claude Code agent builds the same module from the same specification. Both outputs are reviewed by the principal architect and Head of Security against identical criteria.

**Timeline**: Two weeks for the parallel track.  
**Cost**: ~£8,600–£10,300 (one developer + agent compute for two weeks).

**What this proves**: Empirically, whether agent output meets our quality and security standards — before committing to full programme delivery either way.

**Recommendation**: Option M2 is preferred over M3. Option M3 delays the programme by two weeks and spends £8.6K–£10.3K to answer a question that the three-week PoC answers more comprehensively and more cheaply. However, if the CTO or Head of Security requires empirical validation before programme commitment, Option M3 is a reasonable and defensible investment.

---

## Part VI — Call to Action

### 6.1 What We Are Asking For

A decision today on one of three paths:

| Decision | Investment | Outcome |
|---|---|---|
| **Full agent-assisted delivery (recommended)** | £45,195 | Production-ready FIDO2.1 platform PoC in 3 weeks |
| **Hybrid delivery (M1)** | ~£172,000 | Same platform in 10–12 weeks |
| **Agent PoC, decision deferred (M2)** | £45,195 | Full information for production delivery decision in 3 weeks |

All three paths deliver the same strategic outcome: a production-grade FIDO2.1 biometric passkey platform for 10–15M European customers, compliant with GDPR, eIDAS, ISO27001, and OWASP MASVS L2.

The decision is not *whether* to build. The decision is *how fast* and *at what cost*.

### 6.2 What Happens Next

Upon approval, the following actions commence within twenty-four hours:

1. **Architect provisions Asgardeo SaaS tenant** — workshop organisation, EU region, FIDO2 RP configured
2. **Repository scaffolded** — monorepo structure for mobile (`/mobile`) and BFF (`/backend`)
3. **Four agents initialised in parallel** — each receives the design specification and scoped mandate
4. **Architecture artefacts generated** — 31+ PlantUML diagrams, ADRs, security assessment report
5. **Integration testing commences day 6** — BFF endpoints validated against Asgardeo sandbox
6. **External penetration test vendor engaged** — independent security review scheduled for week 2

**By the end of week one, stakeholders will have a working application on a simulator, a complete set of architecture artefacts, and a preliminary security assessment.** No conventional programme produces this in week one.

### 6.3 The Competitive Frame

Our competitors are making this decision today. The question is not whether FIDO2.1 biometric authentication will become the standard for European banking and telecommunications digital channels. It will. The question is whether we lead that transition or follow it.

Three weeks and £45,195 to lead. Twenty-two weeks and £330,545 to follow — but still arrive before those who have not yet started.

**The window is open. Let us step through it.**

---

## Part VII — Risk Register & Contingency Matrix

### 7.1 Programme Risk Register

| Risk ID | Risk Description | Probability | Impact | Risk Score | Owner |
|---|---|---|---|---|---|
| R01 | Asgardeo Native Auth API change during development | Low | Medium | **Low** | Architect |
| R02 | Apple App Store passkey entitlement delay | Low | High | **Medium** | Mobile Lead |
| R03 | Agent output quality below acceptable threshold | Low | Medium | **Low** | Architect |
| R04 | External penetration test identifies critical vulnerability | Medium | High | **Medium** | Head of Security |
| R05 | Asgardeo tenant misconfiguration (FIDO2 RP settings) | Medium | Medium | **Medium** | Architect |
| R06 | DPoP nonce implementation edge case | Low | Medium | **Low** | BFF Lead |
| R07 | Android keystore attestation failure on test devices | Low | Low | **Low** | QA Lead |
| R08 | GDPR legal review identifies consent flow gap | Low | Medium | **Low** | Legal Counsel |
| R09 | Key person unavailability (principal architect) | Low | High | **Medium** | COO |
| R10 | Budget approval delay beyond 5 working days | Medium | High | **Medium** | CFO |

### 7.2 Mitigation & Contingency Matrix

#### R01 — Asgardeo API Change

| | Detail |
|---|---|
| **Mitigation** | `asgardeoClient.ts` is the single integration boundary. All Asgardeo API calls are encapsulated in this one service. API surface monitored via Asgardeo changelog RSS. |
| **Contingency** | Patch `asgardeoClient.ts` only. No other files affected. Elapsed time: < 4 hours. |
| **Containment** | Impact is confined to the BFF service layer. Mobile and test suites are unaffected. |
| **Residual risk** | Negligible — Asgardeo SaaS maintains API stability commitments for enterprise tenants. |

---

#### R02 — Apple App Store Passkey Entitlement Delay

| | Detail |
|---|---|
| **Mitigation** | Apple Associated Domains entitlement (`webcredentials:`) is submitted to Apple Developer Portal on day 1, not day 14. Asgardeo FIDO2 RP domain is registered in advance. |
| **Contingency** | iOS simulator testing proceeds without entitlement. Physical device testing scheduled for week 2 after entitlement approval (typical: 24–48 hours). |
| **Containment** | Android development and BFF development are entirely unaffected. |
| **Residual risk** | Low — Apple processes Associated Domains submissions within 24–48 hours for valid Developer accounts. |

---

#### R03 — Agent Output Quality Below Threshold

| | Detail |
|---|---|
| **Mitigation** | Architect reviews every agent output before commit. Automated TypeScript compilation and ESLint enforcement catch syntactic and stylistic issues immediately. Unit tests validate correctness. |
| **Contingency** | Architect takes manual ownership of the affected module. Agent continues on unaffected modules in parallel. Elapsed time to remediate: hours, not days. |
| **Containment** | Each agent workstream is independent. A quality issue in the mobile agent does not affect BFF or QA agent output. |
| **Residual risk** | Low — the design specification is sufficiently detailed (580 lines, Revision 4) that ambiguity is minimal. |

---

#### R04 — Penetration Test Identifies Critical Vulnerability

| | Detail |
|---|---|
| **Mitigation** | Security controls are implemented from day one, not as a hardening sprint. OWASP MASVS L2 checklist is the QA agent's primary brief. The `senior-security-engineer` agent produces a preliminary security assessment before external testing. |
| **Contingency** | Critical findings are remediated immediately. The BFF architecture — with all security controls in dedicated middleware — means patches are localised. A rate limiter fix does not require mobile release. |
| **Containment** | The PoC does not hold production customer data. A critical finding delays production promotion, not PoC delivery. |
| **Residual risk** | Medium — penetration testing always has the potential to surface issues. This is why we do it. The mitigation is that finding issues before production is a success, not a failure. |

---

#### R05 — Asgardeo Tenant Misconfiguration

| | Detail |
|---|---|
| **Mitigation** | Asgardeo configuration is performed by the architect using a configuration checklist derived from the design specification. Configuration is version-controlled as Infrastructure as Code (Asgardeo export). |
| **Contingency** | Asgardeo Console provides immediate access for corrections. Misconfigurations (wrong `rpId`, disabled FIDO2, missing custom attribute) are visible within the first integration test cycle (day 6). |
| **Containment** | Affects integration testing only. Unit tests and agent output are independent of Asgardeo configuration. |
| **Residual risk** | Low — the configuration checklist is explicit and has been validated against the design specification. |

---

#### R09 — Principal Architect Unavailability

| | Detail |
|---|---|
| **Mitigation** | The design specification is the complete knowledge transfer artefact. Any senior engineer with OAuth2 and FIDO2 familiarity can pick up the architect role from the spec. The nine ADRs document every significant decision with rationale. |
| **Contingency** | Designate a secondary architect from the existing engineering leadership. The spec is self-sufficient for handover. |
| **Containment** | Agent execution does not require architect presence — it requires architect review at defined checkpoints (day 6, day 13). Short-term unavailability shifts a checkpoint; it does not stop the programme. |
| **Residual risk** | Medium — the risk is real but manageable given the comprehensive specification. |

---

#### R10 — Budget Approval Delay

| | Detail |
|---|---|
| **Mitigation** | The investment is £45,195 — within the discretionary authority of many CTO/COO budget holders without board escalation. Option M2 (agent PoC, decision deferred) allows a £45,195 commitment today with production budget decided at week 3. |
| **Contingency** | Begin Asgardeo tenant provisioning and repository scaffolding (zero cost) while budget approval is in progress. Agent execution commences upon approval. |
| **Containment** | A five-day approval delay in a three-week programme is a 33% schedule impact. This is absorbed within the programme's built-in review cycles without affecting the overall delivery date. |
| **Residual risk** | Low — the business case is clear and the investment is modest relative to the £285,350 saving. |

---

### 7.3 Contamination Control

**Definition**: Contamination in this context refers to the risk that agent-generated code introduces patterns, dependencies, or behaviours that propagate across the codebase in an unintended or harmful manner.

**Controls in place:**

| Control | Description |
|---|---|
| **Specification-driven generation** | Agents implement precisely what the specification defines. No autonomous scope expansion is possible. |
| **Module isolation** | Each agent workstream (mobile, BFF, security, QA) is independently reviewed before integration. Cross-contamination between workstreams requires integration testing to surface. |
| **Dependency lockfiles** | `package-lock.json` is committed from day one. No agent can introduce an unreviewed dependency at a future date. |
| **TypeScript strict mode** | Type errors propagate visibly at compile time. A type mismatch at a module boundary is a build failure, not a runtime surprise. |
| **Git branch protection** | All agent output is submitted via pull request. Direct push to `main` is disabled. Review is mandatory before merge. |
| **Automated dependency audit** | `npm audit` runs in CI/CD on every pull request. Known vulnerabilities are flagged before merge. |

---

## Part VIII — Programme Governance

### 8.1 Decision-Making Authority

| Decision | Authority | Escalation |
|---|---|---|
| Technical architecture | Principal Architect | CTO |
| Security sign-off | Head of Security | CISO |
| Budget release | CFO / COO | CEO |
| Scope change | Head of Product | CTO + Head of Engineering |
| Production promotion | CTO + Head of Security | COO |

### 8.2 Reporting Cadence

| Report | Frequency | Audience | Content |
|---|---|---|---|
| Daily status update | Daily (weeks 1–3) | Head of Engineering | Workstream progress, blockers, next day plan |
| Security status | Day 8, Day 15 | Head of Security | OWASP checklist completion, preliminary findings |
| Executive summary | Day 5, Day 15 | CEO, CFO, CTO, COO | Demo, cost tracking, timeline status |
| Final delivery report | Day 21 | All stakeholders | Platform demo, artefact handover, penetration test scheduling |

---

## Closing Statement

This programme represents a genuinely rare convergence: a pressing strategic and regulatory imperative, a mature and proven technical solution, and a delivery methodology that compresses a five-month programme to three weeks at one-seventh the cost.

The risks are understood, mitigated, and proportionate. The governance is rigorous. The outcome — a production-grade, GDPR-compliant, FIDO2.1 biometric passkey platform — is unambiguous.

We are not proposing to experiment. We are proposing to deliver. The design is complete. The methodology is validated. The agents are ready. The only variable is the decision.

**We recommend approving the full agent-assisted delivery model today.**

---

*Prepared by: Enterprise Architecture & Engineering Leadership*  
*For internal circulation only. Not for distribution.*  
*Document Control: Version 1.0 — 2026-04-14*
