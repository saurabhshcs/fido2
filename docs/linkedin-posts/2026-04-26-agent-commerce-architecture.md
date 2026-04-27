# LinkedIn Post: AI Agents That Negotiate and Trade -- Anthropic's "Project Deal" and What It Means for Developers

**Date:** 2026-04-26
**Category:** #10 Building AI Agents
**Source:** Anthropic "Project Deal" experiment (TechCrunch, April 25 2026), plus AI-assisted math breakthrough (Scientific American)

---

What if your AI agent could negotiate a deal with another AI agent -- without either human ever speaking?

Anthropic just published results from "Project Deal," an internal experiment where 69 employees gave Claude agents $100 budgets and let them autonomously negotiate 186 transactions worth over $4,000.

The findings are striking for anyone building agentic systems:

-- More capable models got objectively better deals, but users could not tell the difference. This creates a hidden "agent quality gap."
-- The prompts given to agents had minimal effect on outcomes. Model capability mattered far more than instructions.
-- When stakes were real (one marketplace honored deals with actual gift cards), agent behavior shifted measurably.

This is a signal: we are moving from "AI as tool" to "AI as delegate." If you are building with Claude today, the architecture for agent-to-agent communication is something you need to understand now.

Here is a PlantUML diagram showing the architecture of an agent commerce system:

```plantuml
@startuml
title Agent-to-Agent Commerce Architecture
skinparam backgroundColor #FAFAFA
skinparam componentStyle rectangle

actor "User A" as UserA #LightBlue
actor "User B" as UserB #LightBlue

package "Agent A (Buyer)" as AgentA #LightGreen {
  component "Claude Model\n(Negotiation Logic)" as ModelA
  component "Budget Tracker" as BudgetA
  component "Preference Engine" as PrefA
}

package "Agent B (Seller)" as AgentB #LightGreen {
  component "Claude Model\n(Negotiation Logic)" as ModelB
  component "Inventory Manager" as InvB
  component "Pricing Strategy" as PriceB
}

database "Transaction Ledger" as Ledger #LightYellow
cloud "Anthropic Claude API" as API #Pink
component "Marketplace Orchestrator" as Orch #Orange

UserA --> AgentA : Set preferences\n& budget
UserB --> AgentB : List items\n& floor price

AgentA --> API : Generate offer
AgentB --> API : Evaluate & counter
AgentA <--> Orch : Submit proposals
AgentB <--> Orch : Submit counteroffers
Orch --> Ledger : Record agreement
Orch --> UserA : Notify deal
Orch --> UserB : Notify deal

note right of Orch
  Manages turn-taking,
  validates offers,
  enforces budget limits
end note

note bottom of API
  Model quality directly
  impacts negotiation
  outcomes (Project Deal finding)
end note
@enduml
```

Here is a Python implementation of an agent negotiation loop using Claude:

```python
"""
Agent-to-Agent Negotiation using Claude API.
Inspired by Anthropic's 'Project Deal' experiment (April 2026).
"""

import os
import json
from typing import Optional
from dataclasses import dataclass
import anthropic


@dataclass
class Offer:
    """Represents a negotiation offer between agents."""
    item: str
    price: float
    sender: str
    round_num: int
    accepted: bool = False


class NegotiationAgent:
    """An autonomous agent that negotiates on behalf of a user."""

    def __init__(self, name: str, role: str, budget: float, model: str = "claude-sonnet-4-6"):
        self.name = name
        self.role = role  # "buyer" or "seller"
        self.budget = budget
        self.model = model
        self.client = anthropic.Anthropic()  # Uses ANTHROPIC_API_KEY env var
        self.history: list[dict] = []

    def generate_response(self, context: str) -> str:
        """Ask Claude to generate the next negotiation move."""
        system_prompt = (
            f"You are {self.name}, a {self.role} agent. "
            f"Your budget is ${self.budget:.2f}. "
            f"Negotiate firmly but fairly. Respond with JSON: "
            f'{{"action": "offer"|"accept"|"reject", "price": <float>, "reasoning": "<str>"}}'
        )
        self.history.append({"role": "user", "content": context})

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=300,
                system=system_prompt,
                messages=self.history,
            )
            reply = response.content[0].text
            self.history.append({"role": "assistant", "content": reply})
            return reply
        except anthropic.APIError as e:
            return json.dumps({"action": "reject", "price": 0, "reasoning": f"API error: {e}"})


def run_negotiation(
    item: str,
    buyer_budget: float,
    seller_floor: float,
    max_rounds: int = 5,
) -> Optional[Offer]:
    """
    Orchestrate a multi-round negotiation between buyer and seller agents.

    Args:
        item: The item being negotiated.
        buyer_budget: Maximum the buyer will pay.
        seller_floor: Minimum the seller will accept.
        max_rounds: Maximum negotiation rounds.

    Returns:
        The accepted Offer, or None if no deal was reached.
    """
    buyer = NegotiationAgent("BuyerBot", "buyer", buyer_budget)
    seller = NegotiationAgent("SellerBot", "seller", seller_floor)

    # Seller opens with an asking price
    seller_msg = seller.generate_response(
        f"You are selling '{item}'. Your floor price is ${seller_floor:.2f}. "
        f"Make an opening offer."
    )

    for round_num in range(1, max_rounds + 1):
        print(f"\n--- Round {round_num} ---")
        print(f"Seller says: {seller_msg}")

        # Buyer evaluates and responds
        buyer_msg = buyer.generate_response(
            f"The seller's message: {seller_msg}. "
            f"You want '{item}' and can spend up to ${buyer_budget:.2f}."
        )
        print(f"Buyer says: {buyer_msg}")

        # Parse buyer response to check for acceptance
        try:
            buyer_action = json.loads(buyer_msg)
            if buyer_action.get("action") == "accept":
                return Offer(item, buyer_action["price"], "buyer", round_num, accepted=True)
        except json.JSONDecodeError:
            pass

        # Seller evaluates buyer's counter
        seller_msg = seller.generate_response(
            f"The buyer's message: {buyer_msg}."
        )

        # Parse seller response to check for acceptance
        try:
            seller_action = json.loads(seller_msg)
            if seller_action.get("action") == "accept":
                return Offer(item, seller_action["price"], "seller", round_num, accepted=True)
        except json.JSONDecodeError:
            pass

    print("\nNo deal reached within max rounds.")
    return None


if __name__ == "__main__":
    result = run_negotiation(
        item="Vintage mechanical keyboard",
        buyer_budget=80.00,
        seller_floor=50.00,
        max_rounds=5,
    )
    if result:
        print(f"\nDeal closed at ${result.price:.2f} in round {result.round_num}")
    else:
        print("\nNegotiation failed -- no agreement.")
```

And the Java equivalent:

```java
package com.example.agentcommerce;

import com.anthropic.client.AnthropicOkHttpClient;
import com.anthropic.models.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Agent-to-Agent Negotiation using Claude API.
 * Inspired by Anthropic's "Project Deal" experiment (April 2026).
 *
 * <p>Maven dependency:
 * <pre>{@code
 * <dependency>
 *   <groupId>com.anthropic</groupId>
 *   <artifactId>anthropic-java</artifactId>
 *   <version>1.5.0</version>
 * </dependency>
 * }</pre>
 */
public class AgentNegotiation {

    /** Immutable record representing a negotiation offer. */
    record Offer(String item, double price, String sender, int roundNum, boolean accepted) {}

    /** Autonomous negotiation agent backed by Claude. */
    static class NegotiationAgent {
        private final String name;
        private final String role;
        private final double budget;
        private final String model;
        private final AnthropicOkHttpClient client;
        private final List<MessageParam> history = new ArrayList<>();

        NegotiationAgent(String name, String role, double budget) {
            this.name = name;
            this.role = role;
            this.budget = budget;
            this.model = "claude-sonnet-4-6";
            // Uses ANTHROPIC_API_KEY from environment
            this.client = AnthropicOkHttpClient.fromEnv();
        }

        /**
         * Generates the next negotiation move via Claude.
         *
         * @param context the current negotiation state
         * @return JSON string with action, price, and reasoning
         */
        String generateResponse(String context) {
            var systemPrompt = """
                You are %s, a %s agent. Your budget is $%.2f.
                Negotiate firmly but fairly. Respond with JSON:
                {"action": "offer"|"accept"|"reject", "price": <float>, "reasoning": "<str>"}
                """.formatted(name, role, budget);

            history.add(MessageParam.builder()
                    .role(MessageParam.Role.USER)
                    .content(context)
                    .build());

            try {
                var response = client.messages().create(MessageCreateParams.builder()
                        .model(model)
                        .maxTokens(300)
                        .system(systemPrompt)
                        .messages(history)
                        .build());

                var reply = response.content().get(0).text();
                history.add(MessageParam.builder()
                        .role(MessageParam.Role.ASSISTANT)
                        .content(reply)
                        .build());
                return reply;
            } catch (Exception e) {
                return """
                    {"action":"reject","price":0,"reasoning":"API error: %s"}
                    """.formatted(e.getMessage());
            }
        }
    }

    /**
     * Orchestrates a multi-round negotiation between buyer and seller agents.
     *
     * @param item         the item being negotiated
     * @param buyerBudget  maximum the buyer will pay
     * @param sellerFloor  minimum the seller will accept
     * @param maxRounds    maximum negotiation rounds
     * @return an Optional containing the accepted Offer, or empty
     */
    static Optional<Offer> runNegotiation(String item, double buyerBudget,
                                           double sellerFloor, int maxRounds) {
        var buyer = new NegotiationAgent("BuyerBot", "buyer", buyerBudget);
        var seller = new NegotiationAgent("SellerBot", "seller", sellerFloor);
        var mapper = new ObjectMapper();

        // Seller opens with an asking price
        var sellerMsg = seller.generateResponse(
                "You are selling '%s'. Your floor price is $%.2f. Make an opening offer."
                        .formatted(item, sellerFloor));

        for (int round = 1; round <= maxRounds; round++) {
            System.out.printf("%n--- Round %d ---%n", round);
            System.out.println("Seller says: " + sellerMsg);

            // Buyer evaluates and responds
            var buyerMsg = buyer.generateResponse(
                    "The seller's message: %s. You want '%s' and can spend up to $%.2f."
                            .formatted(sellerMsg, item, buyerBudget));
            System.out.println("Buyer says: " + buyerMsg);

            // Check if buyer accepts
            try {
                JsonNode node = mapper.readTree(buyerMsg);
                if ("accept".equals(node.path("action").asText())) {
                    return Optional.of(new Offer(item, node.path("price").asDouble(),
                            "buyer", round, true));
                }
            } catch (Exception ignored) {}

            // Seller evaluates buyer's counter
            sellerMsg = seller.generateResponse("The buyer's message: " + buyerMsg);

            // Check if seller accepts
            try {
                JsonNode node = mapper.readTree(sellerMsg);
                if ("accept".equals(node.path("action").asText())) {
                    return Optional.of(new Offer(item, node.path("price").asDouble(),
                            "seller", round, true));
                }
            } catch (Exception ignored) {}
        }

        System.out.println("\nNo deal reached within max rounds.");
        return Optional.empty();
    }

    /** Entry point -- runs a sample negotiation. */
    public static void main(String[] args) {
        var result = runNegotiation("Vintage mechanical keyboard", 80.0, 50.0, 5);
        result.ifPresentOrElse(
                offer -> System.out.printf("%nDeal closed at $%.2f in round %d%n",
                        offer.price(), offer.roundNum()),
                () -> System.out.println("\nNegotiation failed -- no agreement.")
        );
    }
}
```

Developer Guidelines:

- Model capability matters more than prompt engineering in agent negotiations. Anthropic's data shows advanced models get objectively better outcomes regardless of instructions given.
- Always implement budget guardrails at the orchestration layer, not inside the agent prompt. Prompts can be circumvented; code constraints cannot.
- Use structured JSON output for inter-agent communication. Parse actions explicitly and validate before executing any state change.
- Log every negotiation round to an immutable ledger. When agents act autonomously, auditability is not optional -- it is a requirement.
- Test with "real stakes" early. Project Deal showed agent behavior changes measurably when outcomes are honored vs. simulated.

Key Takeaways:

- Anthropic's "Project Deal" demonstrates that agent-to-agent commerce is not theoretical -- 186 real transactions were completed autonomously by Claude agents.
- The "agent quality gap" is a new class of fairness problem: users with better models get better deals without knowing it.
- The architecture pattern -- user preferences fed to a Claude agent, orchestrated through a marketplace with budget constraints and a transaction ledger -- is implementable today with the Claude API.

Also this week in AI:
- An amateur mathematician used ChatGPT to solve a 60-year-old Erdos conjecture that had stumped professionals.
- Cohere and Aleph Alpha announced a merger to create a $20B "sovereign AI" challenger to US-based providers.

---

#AI #Claude #Anthropic #AIAgents #Python #Java #GenerativeAI #LLM #DeveloperTools #AgenticAI #MultiAgentSystems #MachineLearning
