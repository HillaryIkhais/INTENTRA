# INTENTRA — a treasury where one agent cannot spend what it already promised to another

You run several autonomous agents on one treasury. Agent A is authorized to spend up to $100. It delegates $60 to Agent B for purchasing and $40 to Agent C for research. Agent A then tries to spend $50 on infrastructure. It should be refused — only $40 remains available to it after the reservations to B and C. On most systems, it is not refused. The parent can over-commit because children's reservations are not checked against the parent's remaining authority.

## What is happening today

An operator funds a shared treasury and delegates budget slices to autonomous agents. Each agent has its own cap, but nothing prevents the parent from promising money it has already reserved for its children. A single budget gets committed twice. The operator faces failed payments, excess commitments, and manual reconciliation to discover who spent what and why the treasury is short.

## Who experiences this

Businesses and operators running multiple autonomous agents that delegate work to other agents — for example, procurement, research, and purchasing agents sharing one treasury. Anyone managing agent teams where authority nests and money moves without a human approving every transfer.

## What it costs them

Duplicate commitments drain the treasury. A child agent spends money its parent had already earmarked elsewhere. Revoking an agent does not automatically disable the descendants it delegated to, so orphaned authority stays live. The operator reconciles by hand instead of relying on the contract to enforce what each agent may collectively commit.

## What INTENTRA changes

INTENTRA reserves delegated budgets against the parent's remaining authority. When a parent delegates to a child, the child's budget is atomically reserved from the parent's available authority. A parent cannot spend money it has already committed to its children. A child cannot expand its inherited permissions. Revoking an ancestor disables the authority inherited by every descendant — transitively and immediately.

The mechanism is one invariant: an agent's total spent plus total allocated must never exceed its maximum total, and its total allocated must equal the sum of its live children's maximum totals. The contract enforces this at every delegation and every transfer.

## Why BNB Chain and Agent ID

BNB Chain provides the shared treasury and enforces transfers onchain — no off-chain ledger that can drift from reality. Agent ID establishes which agents are eligible to receive delegated financial authority. Only verified Agent ID holders may join the delegation tree, and enforcement happens at the contract boundary, not as a badge displayed after the fact. Removing BNB Chain removes the treasury that makes the accounting real; removing Agent ID leaves admission to the delegation tree unverifiable.

## How the user experiences it

1. The owner creates a team and funds the treasury on BNB Chain.
2. The team lead delegates budget slices to verified worker agents — each delegation atomically reserves authority from the parent.
3. A worker agent requests a transfer within its reserved authority; the contract checks the reservation and executes or reverts.
4. The owner views the delegation tree: every node, its reserved and spent amounts, and its Agent ID verification status.
5. Revoking an intermediate agent releases its unused authority back to the parent and disables every descendant beneath it.

## What you can verify

The delegation tree, reservations, and transfers are all readable from the deployed contract. Every state change — grant, delegate, execute, revoke — is an onchain transaction. The vault accounting invariant (committed equals outstanding root authority plus pending executions) can be checked by anyone against the contract state. INTENTRA does not hide accounting behind a dashboard; the contract is the source of truth.

## How to use it

Compile and test locally:

```bash
npm install
npx hardhat compile
npx hardhat test
```

Deploy to BNB Chain and interact with the deployed contract addresses. The interface lets you create a team, delegate to verified Agent ID holders, execute authorized transfers, and revoke authority — with every action reflected in onchain state.
